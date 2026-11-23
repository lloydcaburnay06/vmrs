import { useEffect, useMemo, useState } from 'react'
import FormModal from '../components/FormModal'
import Pagination from '../components/Pagination'
import TripTicketModal, { type TripTicketData } from '../components/TripTicketModal'
import { apiBasePrefix } from '../config'
import type { AuthUser, DriverScheduleItem, VehicleOption } from '../types'
import { formatDateRange, formatDateTime, getCurrentMonthRange } from '../utils/dateTime'

function DriverSchedulesPage({ currentUser }: { currentUser: AuthUser }) {
  const [items, setItems] = useState<DriverScheduleItem[]>([])
  const [drivers, setDrivers] = useState<VehicleOption[]>([])
  const [loading, setLoading] = useState(true)
  const [reassigningId, setReassigningId] = useState<number | null>(null)
  const [reassignSelections, setReassignSelections] = useState<Record<number, string>>({})
  const [startingTravel, setStartingTravel] = useState(false)
  const [startingTravelItem, setStartingTravelItem] = useState<DriverScheduleItem | null>(null)
  const [selectedItem, setSelectedItem] = useState<DriverScheduleItem | null>(null)
  const [printTicketData, setPrintTicketData] = useState<TripTicketData | null>(null)
  const [showPrintModal, setShowPrintModal] = useState(false)
  const [error, setError] = useState('')
  const [startTravelForm, setStartTravelForm] = useState({
    check_out_at: '',
    start_odometer_km: '',
    remarks: '',
  })
  const [startDate, setStartDate] = useState(() => getCurrentMonthRange().start)
  const [endDate, setEndDate] = useState(() => getCurrentMonthRange().end)
  const [currentPage, setCurrentPage] = useState(1)

  const prepareTripTicket = (
    item: DriverScheduleItem,
    overrides?: Partial<TripTicketData>,
  ): TripTicketData => {
    return {
      reservation_no: item.reservation_no,
      date: item.check_out_at ?? item.actual_start_at ?? item.start_at,
      start_at: item.start_at,
      driver_name: item.driver_name,
      vehicle_code: item.vehicle_code,
      vehicle_name: item.vehicle_name,
      passengers_count: item.passengers,
      passenger_names: item.passenger_names ?? [],
      requester_name: item.requester_name,
      destination: item.destination,
      purpose: item.purpose,
      check_out_at: item.check_out_at ?? item.actual_start_at,
      check_in_at: item.check_in_at,
      start_odometer_km: item.start_odometer_km,
      end_odometer_km: item.end_odometer_km,
      distance_km: item.distance_km,
      fuel_used_liters: item.fuel_used_liters,
      remarks: item.remarks,
      ...overrides,
    }
  }

  const canManage = currentUser.role === 'admin' || currentUser.role === 'manager'
  const canAccess = canManage || currentUser.role === 'driver'
  const toSqlDateTime = (value: string): string => value.replace('T', ' ') + ':00'
  const toDateTimeLocalValue = (value: string): string => value.slice(0, 16).replace(' ', 'T')

  const loadSchedule = async () => {
    setLoading(true)
    setError('')

    try {
      const schedulePromise = fetch(`${apiBasePrefix}/api/driver-schedules?start_date=${startDate}&end_date=${endDate}`)
      const driversPromise = canManage
        ? fetch(`${apiBasePrefix}/api/travel-requests/driver-options`)
        : Promise.resolve(null)
      const [scheduleRes, driversRes] = await Promise.all([schedulePromise, driversPromise])

      if (!scheduleRes.ok || (driversRes !== null && !driversRes.ok)) {
        const statusCode = !scheduleRes.ok ? scheduleRes.status : driversRes?.status ?? 500
        setError(
          statusCode === 403
            ? 'Only manager/admin/driver can access driver schedules.'
            : 'Failed to load driver schedules.',
        )
        setLoading(false)
        return
      }

      const schedulePayload = (await scheduleRes.json()) as { data: DriverScheduleItem[] }
      setItems(schedulePayload.data)
      setReassignSelections({})
      if (driversRes !== null) {
        const driversPayload = (await driversRes.json()) as { data: VehicleOption[] }
        setDrivers(driversPayload.data)
      } else {
        setDrivers([])
      }
    } catch {
      setError('Unable to connect to driver schedule endpoints.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadSchedule().catch(() => setLoading(false))
  }, [startDate, endDate])

  const readyItems = useMemo(
    () => [...items].sort((left, right) => left.start_at.localeCompare(right.start_at)),
    [items],
  )
  const pageSize = 8
  const pagedReadyItems = useMemo(() => {
    const start = (currentPage - 1) * pageSize
    return readyItems.slice(start, start + pageSize)
  }, [currentPage, readyItems])

  useEffect(() => {
    setCurrentPage(1)
  }, [readyItems])

  const openStartTravel = (item: DriverScheduleItem) => {
    setStartingTravelItem(item)
    setStartTravelForm({
      check_out_at: toDateTimeLocalValue(item.start_at),
      start_odometer_km: '',
      remarks: '',
    })
    setError('')
  }

  const closeStartTravel = () => {
    setStartingTravelItem(null)
    setStartTravelForm({
      check_out_at: '',
      start_odometer_km: '',
      remarks: '',
    })
  }

  const reassign = async (id: number, driverId: number) => {
    setReassigningId(id)
    setError('')

    try {
      const response = await fetch(`${apiBasePrefix}/api/driver-schedules/reassign?id=${id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ driver_id: driverId }),
      })
      if (!response.ok) {
        const body = (await response.json()) as { error?: string }
        setError(body.error ?? 'Failed to reassign driver.')
        return
      }

      await loadSchedule()
    } catch {
      setError('Unable to reassign driver.')
    } finally {
      setReassigningId(null)
    }
  }

  const unassign = async (id: number) => {
    const response = await fetch(`${apiBasePrefix}/api/driver-schedules/unassign?id=${id}`, {
      method: 'POST',
    })
    if (!response.ok) {
      const body = (await response.json()) as { error?: string }
      setError(body.error ?? 'Failed to unassign driver.')
      return
    }
    await loadSchedule()
  }

  const startTravel = async (id: number) => {
    setStartingTravel(true)
    setError('')

    const checkOutAtSql = toSqlDateTime(startTravelForm.check_out_at)
    const startOdoNum = Number(startTravelForm.start_odometer_km)
    const remarksText = startTravelForm.remarks.trim()
    const targetItem = startingTravelItem

    try {
      const response = await fetch(`${apiBasePrefix}/api/driver-schedules/start-travel?id=${id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          check_out_at: checkOutAtSql,
          start_odometer_km: startOdoNum,
          remarks: remarksText,
        }),
      })

      if (!response.ok) {
        const body = (await response.json()) as { error?: string }
        setError(body.error ?? 'Failed to start travel.')
        setStartingTravel(false)
        return
      }

      await loadSchedule()
      closeStartTravel()

      if (targetItem) {
        setPrintTicketData(
          prepareTripTicket(targetItem, {
            check_out_at: checkOutAtSql,
            start_odometer_km: startOdoNum,
            remarks: remarksText || targetItem.remarks,
          }),
        )
        setShowPrintModal(true)
      }
    } catch {
      setError('Unable to start travel.')
    } finally {
      setStartingTravel(false)
    }
  }

  if (!canAccess) {
    return (
      <section className="rounded-2xl border border-dashed border-teal-200 bg-teal-50/70 p-8 text-center">
        <h3 className="text-xl font-semibold text-slate-900">Driver Schedules</h3>
        <p className="mt-2 text-sm text-slate-600">Only manager/admin/driver can access driver schedules.</p>
      </section>
    )
  }

  return (
    <div className="space-y-5">
      {/* Trip Details Modal */}
      <FormModal
        maxWidthClass="max-w-4xl"
        onClose={() => setSelectedItem(null)}
        open={selectedItem !== null}
        subtitle="Assigned travel mission itinerary, destination, and passenger details."
        title={selectedItem ? `Trip Details: ${selectedItem.reservation_no}` : 'Trip Details'}
      >
        {selectedItem ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-teal-100 bg-teal-50/40 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-teal-100/60 pb-3 mb-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-teal-800">Reservation #{selectedItem.reservation_no}</p>
                  <p className="text-sm font-semibold text-slate-800 mt-0.5">{selectedItem.purpose}</p>
                </div>
                <span className="rounded-full bg-teal-100 px-3 py-1 text-xs font-bold text-teal-800">
                  {selectedItem.status}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-3.5 text-sm sm:grid-cols-2 md:grid-cols-3">
                <div>
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">Assigned Vehicle</span>
                  <span className="font-bold text-slate-900">{selectedItem.vehicle_code} ({selectedItem.vehicle_name})</span>
                </div>
                <div>
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">Driver</span>
                  <span className="font-bold text-slate-900">{selectedItem.driver_name ?? 'Unassigned'}</span>
                </div>
                <div>
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">Requester</span>
                  <span className="font-bold text-slate-900">{selectedItem.requester_name}</span>
                </div>
                <div>
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">Scheduled Departure</span>
                  <span className="text-slate-800 font-medium">{formatDateTime(selectedItem.start_at)}</span>
                </div>
                <div>
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">Expected Return</span>
                  <span className="text-slate-800 font-medium">{formatDateTime(selectedItem.end_at)}</span>
                </div>
                <div>
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">Passengers</span>
                  <span className="text-slate-800">{selectedItem.passengers ?? '-'}</span>
                </div>
                <div>
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">Pickup Location</span>
                  <span className="text-slate-800">{selectedItem.pickup_location_name ?? '-'}</span>
                </div>
                <div>
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">Destination</span>
                  <span className="text-slate-800">{selectedItem.destination ?? '-'}</span>
                </div>
                {selectedItem.remarks?.trim() ? (
                  <div className="sm:col-span-2 md:col-span-3 pt-2 border-t border-teal-100/50">
                    <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">Special Remarks</span>
                    <span className="text-xs text-slate-700">{selectedItem.remarks}</span>
                  </div>
                ) : null}
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                className="inline-flex items-center gap-1.5 rounded-xl border border-teal-300 bg-teal-50 px-4 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100 transition shadow-2xs cursor-pointer"
                onClick={() => {
                  setPrintTicketData(prepareTripTicket(selectedItem))
                  setShowPrintModal(true)
                }}
                type="button"
              >
                <svg className="h-4 w-4 text-teal-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
                </svg>
                <span>Print Trip Ticket</span>
              </button>
            </div>
          </div>
        ) : null}
      </FormModal>

      {/* Start Travel Modal */}
      <FormModal
        maxWidthClass="max-w-xl"
        onClose={closeStartTravel}
        open={startingTravelItem !== null}
        subtitle="Verify departure timestamp and record starting odometer reading before departure."
        title={startingTravelItem ? `Start Travel: ${startingTravelItem.reservation_no}` : 'Start Travel'}
      >
        {startingTravelItem ? (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault()
              if (startingTravelItem) {
                startTravel(startingTravelItem.id).catch(() => setError('Failed to start travel.'))
              }
            }}
          >
            <div className="rounded-2xl border border-teal-100 bg-teal-50/40 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-teal-100/70 pb-2.5 mb-2.5">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-teal-800">Mission</span>
                  <p className="text-sm font-semibold text-slate-800">{startingTravelItem.purpose}</p>
                </div>
                <span className="rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-bold text-teal-800">
                  {startingTravelItem.reservation_no}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2">
                <div>
                  <span className="font-semibold text-slate-500 uppercase tracking-wider block">Assigned Vehicle</span>
                  <span className="font-bold text-slate-900">{startingTravelItem.vehicle_code} - {startingTravelItem.vehicle_name}</span>
                </div>
                <div>
                  <span className="font-semibold text-slate-500 uppercase tracking-wider block">Assigned Driver</span>
                  <span className="font-semibold text-slate-800">{startingTravelItem.driver_name ?? 'Current Driver'}</span>
                </div>
                <div>
                  <span className="font-semibold text-slate-500 uppercase tracking-wider block">Requester</span>
                  <span className="text-slate-800">{startingTravelItem.requester_name}</span>
                </div>
                <div>
                  <span className="font-semibold text-slate-500 uppercase tracking-wider block">Destination</span>
                  <span className="text-slate-800">{startingTravelItem.destination ?? '-'}</span>
                </div>
              </div>
            </div>

            {error ? (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
                {error}
              </div>
            ) : null}

            <div className="space-y-3.5">
              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Departure Date &amp; Time <span className="text-red-500">*</span>
                </span>
                <input
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm font-medium text-slate-800 transition focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                  onChange={(event) =>
                    setStartTravelForm((prev) => ({ ...prev, check_out_at: event.target.value }))
                  }
                  required
                  type="datetime-local"
                  value={startTravelForm.check_out_at}
                />
              </label>

              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Departure Odometer Reading (km) <span className="text-red-500">*</span>
                </span>
                <input
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm font-medium text-slate-800 placeholder:text-slate-400 transition focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                  min={0}
                  onChange={(event) =>
                    setStartTravelForm((prev) => ({ ...prev, start_odometer_km: event.target.value }))
                  }
                  placeholder="e.g. 45250.00"
                  required
                  step="0.01"
                  type="number"
                  value={startTravelForm.start_odometer_km}
                />
              </label>

              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Remarks / Pre-Trip Notes
                </span>
                <textarea
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 transition focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                  onChange={(event) =>
                    setStartTravelForm((prev) => ({ ...prev, remarks: event.target.value }))
                  }
                  placeholder="Pre-trip inspection notes, vehicle condition, route adjustments (optional)..."
                  rows={3}
                  value={startTravelForm.remarks}
                />
              </label>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
              <button
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                onClick={closeStartTravel}
                type="button"
              >
                Cancel
              </button>
              <button
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 transition disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                disabled={startingTravel || !startTravelForm.check_out_at || !startTravelForm.start_odometer_km}
                type="submit"
              >
                {startingTravel ? (
                  <>
                    <svg className="h-4 w-4 animate-spin text-white" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    <span>Starting Travel...</span>
                  </>
                ) : (
                  <>
                    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 5l7 7-7 7M5 5l7 7-7 7" />
                    </svg>
                    <span>Confirm &amp; Depart</span>
                  </>
                )}
              </button>
            </div>
          </form>
        ) : null}
      </FormModal>

      <article className="rounded-2xl border border-teal-100 bg-white p-4 md:p-5">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 rounded-xl border border-teal-200 px-3 py-2 text-xs text-slate-600 ring-teal-400 focus-within:ring">
            <span className="whitespace-nowrap">Start Date</span>
            <input className="w-full border-0 bg-transparent p-0 text-xs outline-none" onChange={(event) => setStartDate(event.target.value)} type="date" value={startDate} />
          </label>
          <label className="flex items-center gap-2 rounded-xl border border-teal-200 px-3 py-2 text-xs text-slate-600 ring-teal-400 focus-within:ring">
            <span className="whitespace-nowrap">End Date</span>
            <input className="w-full border-0 bg-transparent p-0 text-xs outline-none" onChange={(event) => setEndDate(event.target.value)} type="date" value={endDate} />
          </label>
        </div>
      </article>

      {error ? <p className="text-sm font-medium text-red-600">{error}</p> : null}

      <article className="rounded-2xl border border-teal-100 bg-white p-4 md:p-5">
        {loading ? <p className="text-sm text-slate-500">Loading driver schedules...</p> : null}
        {!loading && readyItems.length === 0 ? <p className="text-sm text-slate-500">No approved trips ready for travel in this range.</p> : null}

        {!loading
          ? pagedReadyItems.map((item) => (
              <div className="mb-4 rounded-xl border border-teal-100 bg-teal-50/40 p-3" key={item.id}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-900">
                    {item.reservation_no} - {item.vehicle_code} ({item.vehicle_name})
                  </p>
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                      item.status === 'active'
                        ? 'bg-amber-100 text-amber-900 border border-amber-200'
                        : 'bg-teal-100 text-teal-900'
                    }`}
                  >
                    {item.status === 'active' ? 'in progress' : item.status}
                  </span>
                </div>
                <p className="mt-1 text-sm text-slate-700">{formatDateRange(item.start_at, item.end_at)}</p>
                <p className="mt-1 text-sm text-slate-700">Requester: {item.requester_name}</p>
                <p className="mt-1 text-sm text-slate-700">Assigned Driver: {item.driver_name ?? 'Unassigned'}</p>
                <p className="mt-1 text-sm text-slate-700">{item.purpose}</p>

                {canManage && item.status === 'approved' ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <select
                      className="rounded-lg border border-teal-200 px-2 py-1 text-xs text-teal-800"
                      onChange={(event) =>
                        setReassignSelections((prev) => ({ ...prev, [item.id]: event.target.value }))
                      }
                      value={reassignSelections[item.id] ?? String(item.assigned_driver_id ?? '')}
                    >
                      <option value="">Select driver</option>
                      {drivers.map((driver) => (
                        <option key={driver.id} value={driver.id}>{driver.name}</option>
                      ))}
                    </select>
                    <button
                      className="rounded-lg border border-teal-200 px-2.5 py-1 text-xs font-medium text-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
                      disabled={
                        reassigningId === item.id ||
                        (reassignSelections[item.id] ?? String(item.assigned_driver_id ?? '')) === '' ||
                        Number(reassignSelections[item.id] ?? item.assigned_driver_id ?? 0) === (item.assigned_driver_id ?? 0)
                      }
                      onClick={() =>
                        reassign(item.id, Number(reassignSelections[item.id] ?? item.assigned_driver_id ?? 0)).catch(() =>
                          setError('Failed to reassign driver.'),
                        )
                      }
                      type="button"
                    >
                      {reassigningId === item.id ? 'Saving...' : 'Reassign'}
                    </button>
                    {item.assigned_driver_id ? (
                      <button className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 disabled:cursor-not-allowed disabled:opacity-60" disabled={reassigningId === item.id} onClick={() => unassign(item.id).catch(() => setError('Failed to unassign driver.'))} type="button">
                        Unassign
                      </button>
                    ) : null}
                  </div>
                ) : null}

                <div className="mt-3 flex flex-wrap items-center gap-2 pt-2 border-t border-teal-100/60">
                  <button
                    className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-white px-3 py-1.5 text-xs font-medium text-teal-800 hover:bg-teal-50 transition cursor-pointer"
                    onClick={() => setSelectedItem(item)}
                    type="button"
                  >
                    <svg className="h-3.5 w-3.5 text-teal-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                    </svg>
                    <span>View Details</span>
                  </button>
                  {item.status === 'approved' ? (
                    <button
                      className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 shadow-sm hover:bg-emerald-100 hover:border-emerald-400 transition cursor-pointer"
                      onClick={() => openStartTravel(item)}
                      type="button"
                    >
                      <svg className="h-3.5 w-3.5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      <span>Start Travel</span>
                    </button>
                  ) : null}
                  {item.status === 'active' || item.status === 'completed' || item.status === 'approved' ? (
                    <button
                      className="inline-flex items-center gap-1.5 rounded-xl border border-teal-300 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 shadow-sm hover:bg-teal-100 hover:border-teal-400 transition cursor-pointer"
                      onClick={() => {
                        setPrintTicketData(prepareTripTicket(item))
                        setShowPrintModal(true)
                      }}
                      type="button"
                    >
                      <svg className="h-3.5 w-3.5 text-teal-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
                      </svg>
                      <span>Print Trip Ticket</span>
                    </button>
                  ) : null}
                </div>
              </div>
            ))
          : null}
        {!loading ? (
          <Pagination
            currentPage={currentPage}
            onPageChange={setCurrentPage}
            pageSize={pageSize}
            totalItems={readyItems.length}
          />
        ) : null}
      </article>

      {/* Printable Trip Ticket Modal */}
      <TripTicketModal
        data={printTicketData}
        onClose={() => setShowPrintModal(false)}
        open={showPrintModal}
      />
    </div>
  )
}

export default DriverSchedulesPage
