import { useEffect, useMemo, useState } from 'react'
import type { AuthUser, TripLogItem } from '../types'
import FormModal from '../components/FormModal'
import Pagination from '../components/Pagination'
import { apiBasePrefix } from '../config'
import { formatDateTime, getCurrentMonthRange } from '../utils/dateTime'
import TripTicketModal, { type TripTicketData } from '../components/TripTicketModal'

function TripLogsPage({ currentUser }: { currentUser: AuthUser }) {
  const [items, setItems] = useState<TripLogItem[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [statusTab, setStatusTab] = useState<'all' | 'active' | 'completed'>('all')
  const [referenceFilter, setReferenceFilter] = useState('')
  const [driverFilter, setDriverFilter] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [detailTrip, setDetailTrip] = useState<TripLogItem | null>(null)
  const [selectedTrip, setSelectedTrip] = useState<TripLogItem | null>(null)
  const [printTicketData, setPrintTicketData] = useState<TripTicketData | null>(null)
  const [showPrintModal, setShowPrintModal] = useState(false)
  const [completionError, setCompletionError] = useState('')
  const [startDate, setStartDate] = useState(() => getCurrentMonthRange().start)
  const [endDate, setEndDate] = useState(() => getCurrentMonthRange().end)
  const [completionForm, setCompletionForm] = useState({
    check_in_at: '',
    end_odometer_km: '',
    fuel_used_liters: '',
    incident_report: '',
  })

  const [editingTrip, setEditingTrip] = useState<TripLogItem | null>(null)
  const [editError, setEditError] = useState('')
  const [editSaving, setEditSaving] = useState(false)
  const [editForm, setEditForm] = useState({
    check_out_at: '',
    check_in_at: '',
    start_odometer_km: '',
    end_odometer_km: '',
    fuel_used_liters: '',
    incident_report: '',
    driver_id: '',
  })
  const [driverOptionsList, setDriverOptionsList] = useState<{ id: number; name: string }[]>([])

  const canAccess = ['admin', 'manager', 'driver', 'cao'].includes(currentUser.role)
  const canCompleteTrips = ['admin', 'manager', 'driver'].includes(currentUser.role)
  const isAdmin = currentUser.role === 'admin'
  const isDriver = currentUser.role === 'driver'

  const toSqlDateTime = (value: string): string => value.replace('T', ' ') + ':00'
  const toDateTimeLocal = (value: string): string => value.slice(0, 16).replace(' ', 'T')

  const handlePrintTripTicket = (trip: TripLogItem) => {
    setPrintTicketData({
      reservation_no: trip.reservation_no,
      date: trip.check_out_at ?? trip.actual_start_at ?? trip.scheduled_start_at,
      start_at: trip.scheduled_start_at,
      driver_name: trip.driver_name,
      vehicle_code: trip.vehicle_code,
      vehicle_name: trip.vehicle_name,
      passengers_count: trip.passengers,
      passenger_names: trip.passenger_names ?? [],
      requester_name: trip.requester_name,
      destination: trip.destination,
      purpose: trip.purpose,
      check_out_at: trip.check_out_at ?? trip.actual_start_at,
      check_in_at: trip.check_in_at,
      start_odometer_km: trip.start_odometer_km,
      end_odometer_km: trip.end_odometer_km,
      distance_km: trip.distance_km,
      fuel_used_liters: trip.fuel_used_liters,
      remarks: trip.incident_report || trip.remarks,
    })
    setShowPrintModal(true)
  }

  const loadTripLogs = async () => {
    setLoading(true)
    setError('')

    try {
      const params = new URLSearchParams({
        start_date: startDate,
        end_date: endDate,
      })

      const response = await fetch(`${apiBasePrefix}/api/trip-logs?${params.toString()}`)
      if (!response.ok) {
        const body = (await response.json()) as { error?: string }
        setError(body.error ?? 'Failed to load trip logs.')
        setLoading(false)
        return
      }

      const payload = (await response.json()) as { data: TripLogItem[] }
      setItems(payload.data)
    } catch {
      setError('Unable to connect to trip log endpoints.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!canAccess) {
      return
    }

    loadTripLogs().catch(() => setLoading(false))
  }, [startDate, endDate])

  useEffect(() => {
    if (!isAdmin) {
      return
    }

    const fetchDrivers = async () => {
      try {
        const res = await fetch(`${apiBasePrefix}/api/travel-requests/driver-options`)
        if (res.ok) {
          const body = (await res.json()) as { data?: { id: number; name?: string; driver_name?: string }[] }
          if (Array.isArray(body.data)) {
            setDriverOptionsList(
              body.data.map((d) => ({
                id: d.id,
                name: d.name ?? d.driver_name ?? `Driver #${d.id}`,
              })),
            )
          }
        }
      } catch {
        // Fall back to items-derived driver options
      }
    }

    fetchDrivers().catch(() => {})
  }, [isAdmin])

  const allDriverOptions = useMemo(() => {
    const driverMap = new Map<number, string>()
    for (const d of driverOptionsList) {
      driverMap.set(d.id, d.name)
    }
    for (const item of items) {
      if (item.driver_id && item.driver_name && !driverMap.has(item.driver_id)) {
        driverMap.set(item.driver_id, item.driver_name)
      }
    }
    return Array.from(driverMap.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [driverOptionsList, items])

  const driverOptions = useMemo(
    () =>
      Array.from(
        new Map(
          items
            .filter((item) => item.driver_id !== null && item.driver_name)
            .map((item) => [item.driver_id as number, item.driver_name as string]),
        ).entries(),
      )
        .map(([id, name]) => ({ id, name }))
        .sort((left, right) => left.name.localeCompare(right.name)),
    [items],
  )

  const filteredItems = useMemo(
    () =>
      items.filter((item) => {
        if (statusTab !== 'all' && item.status !== statusTab) {
          return false
        }

        if (
          referenceFilter.trim() !== '' &&
          !item.reservation_no.toLowerCase().includes(referenceFilter.trim().toLowerCase())
        ) {
          return false
        }

        if (driverFilter !== '' && item.driver_id !== Number(driverFilter)) {
          return false
        }

        return true
      }),
    [driverFilter, items, referenceFilter, statusTab],
  )
  const completionDistanceKm = useMemo(() => {
    if (!selectedTrip || selectedTrip.start_odometer_km === null || completionForm.end_odometer_km.trim() === '') {
      return ''
    }

    const startOdometer = Number(selectedTrip.start_odometer_km)
    const endOdometer = Number(completionForm.end_odometer_km)

    if (Number.isNaN(startOdometer) || Number.isNaN(endOdometer) || endOdometer < startOdometer) {
      return ''
    }

    return (endOdometer - startOdometer).toFixed(2)
  }, [completionForm.end_odometer_km, selectedTrip])

  useEffect(() => {
    setCurrentPage(1)
  }, [filteredItems, statusTab, referenceFilter, driverFilter])

  const pageSize = 8
  const pagedItems = useMemo(() => {
    const start = (currentPage - 1) * pageSize
    return filteredItems.slice(start, start + pageSize)
  }, [currentPage, filteredItems])

  const activeCount = items.filter((item) => item.status === 'active').length
  const completedCount = items.filter((item) => item.status === 'completed').length

  const openCompleteModal = (item: TripLogItem) => {
    const baseDateTime = item.check_out_at ?? item.actual_start_at ?? item.scheduled_end_at
    setSelectedTrip(item)
    setCompletionError('')
    setSuccessMessage('')
    setCompletionForm({
      check_in_at: toDateTimeLocal(baseDateTime),
      end_odometer_km: item.start_odometer_km ?? '',
      fuel_used_liters: item.fuel_used_liters ?? '',
      incident_report: item.incident_report ?? '',
    })
  }

  const closeCompleteModal = () => {
    setSelectedTrip(null)
    setCompletionError('')
    setCompletionForm({
      check_in_at: '',
      end_odometer_km: '',
      fuel_used_liters: '',
      incident_report: '',
    })
  }

  const openEditModal = (item: TripLogItem) => {
    const departureDateTime = item.check_out_at ?? item.actual_start_at ?? item.scheduled_start_at
    const returnDateTime = item.check_in_at ?? item.actual_end_at ?? item.scheduled_end_at
    setEditingTrip(item)
    setEditError('')
    setSuccessMessage('')
    setEditForm({
      check_out_at: toDateTimeLocal(departureDateTime),
      check_in_at: toDateTimeLocal(returnDateTime),
      start_odometer_km: item.start_odometer_km ?? '',
      end_odometer_km: item.end_odometer_km ?? '',
      fuel_used_liters: item.fuel_used_liters ?? '',
      incident_report: item.incident_report ?? '',
      driver_id: item.driver_id !== null ? String(item.driver_id) : '',
    })
  }

  const closeEditModal = () => {
    setEditingTrip(null)
    setEditError('')
    setEditForm({
      check_out_at: '',
      check_in_at: '',
      start_odometer_km: '',
      end_odometer_km: '',
      fuel_used_liters: '',
      incident_report: '',
      driver_id: '',
    })
  }

  const editDistanceKm = useMemo(() => {
    if (editForm.start_odometer_km.trim() === '' || editForm.end_odometer_km.trim() === '') {
      return ''
    }

    const start = Number(editForm.start_odometer_km)
    const end = Number(editForm.end_odometer_km)

    if (Number.isNaN(start) || Number.isNaN(end) || end < start) {
      return ''
    }

    return (end - start).toFixed(2)
  }, [editForm.start_odometer_km, editForm.end_odometer_km])

  const saveEditedTrip = async () => {
    if (!editingTrip) {
      return
    }

    setEditError('')
    setEditSaving(true)
    setError('')
    setSuccessMessage('')

    const startOdo = Number(editForm.start_odometer_km)
    const endOdo = Number(editForm.end_odometer_km)
    const fuelUsed = editForm.fuel_used_liters.trim() === '' ? null : Number(editForm.fuel_used_liters)
    const checkOutAt = toSqlDateTime(editForm.check_out_at)
    const checkInAt = toSqlDateTime(editForm.check_in_at)

    if (Number.isNaN(startOdo) || startOdo < 0) {
      setEditError('Starting odometer must be a non-negative number.')
      setEditSaving(false)
      return
    }

    if (Number.isNaN(endOdo) || endOdo < 0) {
      setEditError('Return odometer must be a non-negative number.')
      setEditSaving(false)
      return
    }

    if (endOdo < startOdo) {
      setEditError('Return odometer cannot be lower than departure odometer.')
      setEditSaving(false)
      return
    }

    if (fuelUsed !== null && (Number.isNaN(fuelUsed) || fuelUsed < 0)) {
      setEditError('Fuel consumed must be blank or a non-negative number.')
      setEditSaving(false)
      return
    }

    if (checkInAt < checkOutAt) {
      setEditError('Return date/time cannot be earlier than departure date/time.')
      setEditSaving(false)
      return
    }

    try {
      const response = await fetch(`${apiBasePrefix}/api/trip-logs/update?id=${editingTrip.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          check_out_at: checkOutAt,
          check_in_at: checkInAt,
          start_odometer_km: startOdo,
          end_odometer_km: endOdo,
          fuel_used_liters: fuelUsed,
          incident_report: editForm.incident_report.trim(),
          driver_id: editForm.driver_id ? Number(editForm.driver_id) : null,
        }),
      })

      const body = (await response.json()) as {
        data?: TripLogItem
        error?: string
        message?: string
      }

      if (!response.ok) {
        const message = body.error ?? 'Failed to update trip details.'
        setEditError(message)
        setError(message)
        setEditSaving(false)
        return
      }

      await loadTripLogs()
      if (detailTrip && detailTrip.id === editingTrip.id && body.data) {
        setDetailTrip(body.data)
      }
      closeEditModal()
      setSuccessMessage(body.message ?? 'Completed trip details updated successfully.')
    } catch {
      setEditError('Unable to update completed trip details.')
      setError('Unable to update completed trip details.')
    } finally {
      setEditSaving(false)
    }
  }

  const completeTrip = async () => {
    if (!selectedTrip) {
      return
    }

    setCompletionError('')
    setSaving(true)
    setError('')
    setSuccessMessage('')

    const departureAt = selectedTrip.check_out_at ?? selectedTrip.actual_start_at
    const startOdometer = selectedTrip.start_odometer_km !== null
      ? Number(selectedTrip.start_odometer_km)
      : null
    const endOdometer = Number(completionForm.end_odometer_km)
    const fuelUsed = completionForm.fuel_used_liters.trim() === ''
      ? null
      : Number(completionForm.fuel_used_liters)
    const checkInAt = toSqlDateTime(completionForm.check_in_at)

    if (Number.isNaN(endOdometer)) {
      setCompletionError('Return odometer must be numeric.')
      setSaving(false)
      return
    }

    if (endOdometer < 0) {
      setCompletionError('Return odometer must be non-negative.')
      setSaving(false)
      return
    }

    if (startOdometer !== null && endOdometer < startOdometer) {
      setCompletionError('Return odometer cannot be lower than departure odometer.')
      setSaving(false)
      return
    }

    if (fuelUsed !== null && (Number.isNaN(fuelUsed) || fuelUsed < 0)) {
      setCompletionError('Fuel used must be blank or a non-negative number.')
      setSaving(false)
      return
    }

    if (departureAt !== null && checkInAt < departureAt) {
      setCompletionError('Return date/time cannot be earlier than departure date/time.')
      setSaving(false)
      return
    }

    try {
      const response = await fetch(`${apiBasePrefix}/api/trip-logs/complete?id=${selectedTrip.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          check_in_at: checkInAt,
          end_odometer_km: endOdometer,
          fuel_used_liters: fuelUsed,
          incident_report: completionForm.incident_report.trim(),
        }),
      })

      const body = (await response.json()) as {
        data?: TripLogItem
        error?: string
        message?: string
        vehicle?: {
          id: number
          odometer_km: string
          status: string
          odometer_updated: boolean
        }
      }

      if (!response.ok) {
        const message = body.error ?? 'Failed to complete trip.'
        setCompletionError(message)
        setError(message)
        setSaving(false)
        return
      }

      const responseTrip = body.data
      const submittedIncident = completionForm.incident_report.trim()

      if (
        !responseTrip ||
        responseTrip.status !== 'completed' ||
        responseTrip.check_in_at !== checkInAt ||
        responseTrip.end_odometer_km !== endOdometer.toFixed(2) ||
        (fuelUsed !== null && responseTrip.fuel_used_liters !== fuelUsed.toFixed(2)) ||
        (submittedIncident !== '' && responseTrip.incident_report?.trim() !== submittedIncident)
      ) {
        const message = 'Trip completion was acknowledged, but the returned trip data was not updated. Please refresh and try again.'
        setCompletionError(message)
        setError(message)
        setSaving(false)
        return
      }

      await loadTripLogs()
      closeCompleteModal()
      setSuccessMessage(body.message ?? 'Trip completed successfully.')
    } catch {
      setCompletionError('Unable to complete trip.')
      setError('Unable to complete trip.')
    } finally {
      setSaving(false)
    }
  }

  if (!canAccess) {
    return (
      <section className="rounded-2xl border border-dashed border-teal-200 bg-teal-50/70 p-8 text-center">
        <h3 className="text-xl font-semibold text-slate-900">Trip Logs</h3>
        <p className="mt-2 text-sm text-slate-600">Only manager/admin/driver/CAO can access trip logs.</p>
      </section>
    )
  }

  return (
    <div className="space-y-5">
      <FormModal
        maxWidthClass="max-w-4xl"
        onClose={() => setDetailTrip(null)}
        open={detailTrip !== null}
        subtitle="Official travel itinerary, departure/return timestamps, and odometer tracking."
        title={detailTrip ? `Trip Details: ${detailTrip.reservation_no}` : 'Trip Details'}
      >
        {detailTrip ? (
          <div className="space-y-4">
            {/* Reservation Overview Card */}
            <div className="rounded-2xl border border-teal-100 bg-teal-50/40 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-teal-100/60 pb-3 mb-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-teal-800">Reservation #{detailTrip.reservation_no}</p>
                  <p className="text-sm font-semibold text-slate-800 mt-0.5">{detailTrip.purpose}</p>
                </div>
                <span className="rounded-full bg-teal-100 px-3 py-1 text-xs font-bold text-teal-800">
                  {detailTrip.status}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2 md:grid-cols-3">
                <div>
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">Vehicle</span>
                  <span className="font-bold text-slate-900">{detailTrip.vehicle_code} ({detailTrip.vehicle_name})</span>
                </div>
                <div>
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">Assigned Driver</span>
                  <span className="font-bold text-slate-900">{detailTrip.driver_name ?? 'Unassigned'}</span>
                </div>
                <div>
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">Requester</span>
                  <span className="font-bold text-slate-900">{detailTrip.requester_name}</span>
                </div>
                <div>
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">Pickup Location</span>
                  <span className="text-slate-800">{detailTrip.pickup_location_name ?? '-'}</span>
                </div>
                <div>
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">Destination</span>
                  <span className="text-slate-800">{detailTrip.destination ?? '-'}</span>
                </div>
                <div>
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">Passengers</span>
                  <span className="text-slate-800">{detailTrip.passengers ?? '-'}</span>
                </div>
                {detailTrip.remarks?.trim() ? (
                  <div className="sm:col-span-2 md:col-span-3">
                    <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">Remarks</span>
                    <span className="text-slate-700 text-xs">{detailTrip.remarks}</span>
                  </div>
                ) : null}
              </div>
            </div>

            {/* Travel Time & Metering Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 pb-2 border-b border-slate-100 mb-3">
                Execution & Metering
              </h4>
              <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2 md:grid-cols-4">
                <div>
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">Scheduled Departure</span>
                  <span className="text-slate-800">{formatDateTime(detailTrip.scheduled_start_at)}</span>
                </div>
                <div>
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">Scheduled Return</span>
                  <span className="text-slate-800">{formatDateTime(detailTrip.scheduled_end_at)}</span>
                </div>
                <div>
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">Check-Out At</span>
                  <span className="text-slate-800">{detailTrip.check_out_at ? formatDateTime(detailTrip.check_out_at) : '-'}</span>
                </div>
                <div>
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">Check-In At</span>
                  <span className="text-slate-800">{detailTrip.check_in_at ? formatDateTime(detailTrip.check_in_at) : '-'}</span>
                </div>
                <div>
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">Start Odometer</span>
                  <span className="font-semibold text-slate-900">{detailTrip.start_odometer_km ? `${detailTrip.start_odometer_km} km` : '-'}</span>
                </div>
                <div>
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">End Odometer</span>
                  <span className="font-semibold text-slate-900">{detailTrip.end_odometer_km ? `${detailTrip.end_odometer_km} km` : '-'}</span>
                </div>
                <div>
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">Total Distance</span>
                  <span className="font-semibold text-teal-700">{detailTrip.distance_km ? `${detailTrip.distance_km} km` : '-'}</span>
                </div>
                <div>
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">Fuel Used</span>
                  <span className="font-semibold text-slate-900">{detailTrip.fuel_used_liters ? `${detailTrip.fuel_used_liters} L` : '-'}</span>
                </div>
                {detailTrip.incident_report?.trim() ? (
                  <div className="sm:col-span-2 md:col-span-4 mt-1 p-2.5 rounded-xl bg-amber-50 border border-amber-100">
                    <span className="text-xs font-bold text-amber-800 uppercase tracking-wider block">Incident / Delay Report</span>
                    <p className="text-xs text-amber-900 mt-0.5">{detailTrip.incident_report}</p>
                  </div>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
              <button
                className="inline-flex items-center gap-1.5 rounded-xl border border-teal-300 bg-teal-50 px-4 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100 transition shadow-2xs"
                onClick={() => handlePrintTripTicket(detailTrip)}
                type="button"
              >
                <svg className="h-4 w-4 text-teal-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
                </svg>
                <span>Print Trip Ticket</span>
              </button>
              {isAdmin && detailTrip.status === 'completed' ? (
                <button
                  className="rounded-xl border border-teal-300 bg-teal-50 hover:bg-teal-100 px-4 py-2 text-xs font-semibold text-teal-800 shadow-2xs transition flex items-center gap-1.5"
                  onClick={() => {
                    const tripToEdit = detailTrip
                    setDetailTrip(null)
                    openEditModal(tripToEdit)
                  }}
                  type="button"
                >
                  <svg className="h-3.5 w-3.5 text-teal-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                  </svg>
                  <span>Edit Completed Trip Details</span>
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </FormModal>

      <FormModal
        maxWidthClass="max-w-3xl"
        onClose={closeCompleteModal}
        open={selectedTrip !== null}
        subtitle="Finalize the travel log by verifying the return odometer and fuel consumed."
        title={selectedTrip ? `Complete Trip: ${selectedTrip.reservation_no}` : 'Complete Trip'}
      >
        {selectedTrip ? (
          <div className="space-y-5">
            {completionError ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-medium text-rose-700">
                {completionError}
              </div>
            ) : null}

            {/* Trip Context Card */}
            <div className="rounded-2xl border border-teal-100 bg-teal-50/50 p-4">
              <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                <div>
                  <span className="text-xs font-semibold text-teal-800 uppercase tracking-wider block">Vehicle</span>
                  <span className="font-bold text-slate-900">{selectedTrip.vehicle_code} ({selectedTrip.vehicle_name})</span>
                </div>
                <div>
                  <span className="text-xs font-semibold text-teal-800 uppercase tracking-wider block">Assigned Driver</span>
                  <span className="font-bold text-slate-900">{selectedTrip.driver_name ?? 'Unassigned'}</span>
                </div>
                <div>
                  <span className="text-xs font-semibold text-teal-800 uppercase tracking-wider block">Requester</span>
                  <span className="font-semibold text-slate-800">{selectedTrip.requester_name}</span>
                </div>
                <div>
                  <span className="text-xs font-semibold text-teal-800 uppercase tracking-wider block">Departed At</span>
                  <span className="font-semibold text-slate-800">{formatDateTime(selectedTrip.check_out_at ?? selectedTrip.actual_start_at)}</span>
                </div>
              </div>
            </div>

            {/* Completion Form Fields */}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>Return Date / Time <span className="text-rose-500">*</span></span>
                <input
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  onChange={(event) => setCompletionForm((prev) => ({ ...prev, check_in_at: event.target.value }))}
                  required
                  type="datetime-local"
                  value={completionForm.check_in_at}
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>Odometer on Return (km) <span className="text-rose-500">*</span></span>
                <input
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  min={0}
                  onChange={(event) => setCompletionForm((prev) => ({ ...prev, end_odometer_km: event.target.value }))}
                  placeholder="e.g. 45280"
                  required
                  step="0.01"
                  type="number"
                  value={completionForm.end_odometer_km}
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>Fuel Consumed (Liters)</span>
                <input
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  min={0}
                  onChange={(event) => setCompletionForm((prev) => ({ ...prev, fuel_used_liters: event.target.value }))}
                  placeholder="e.g. 15.5"
                  step="0.01"
                  type="number"
                  value={completionForm.fuel_used_liters}
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>Calculated Distance (km)</span>
                <input
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-bold text-teal-700 outline-none"
                  readOnly
                  value={completionDistanceKm ? `${completionDistanceKm} km` : '0.00 km'}
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 sm:col-span-2">
                <span>Incident / Return Remarks</span>
                <textarea
                  className="min-h-24 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  onChange={(event) => setCompletionForm((prev) => ({ ...prev, incident_report: event.target.value }))}
                  placeholder="Road conditions, unexpected delays, mechanical observations, or leave blank."
                  value={completionForm.incident_report}
                />
              </label>
            </div>

            {/* Modal Action Buttons */}
            <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
              <button
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 hover:border-slate-300"
                onClick={closeCompleteModal}
                type="button"
              >
                Cancel
              </button>
              <button
                className="rounded-xl bg-emerald-600 hover:bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:shadow transition disabled:cursor-not-allowed disabled:opacity-60 flex items-center gap-2"
                disabled={saving || completionForm.check_in_at === '' || completionForm.end_odometer_km === ''}
                onClick={() => completeTrip().catch(() => setError('Failed to complete trip.'))}
                type="button"
              >
                {saving ? (
                  <>
                    <svg className="h-4 w-4 animate-spin text-white" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                    </svg>
                    <span>Completing...</span>
                  </>
                ) : (
                  'Complete Trip'
                )}
              </button>
            </div>
          </div>
        ) : null}
      </FormModal>

      <FormModal
        maxWidthClass="max-w-3xl"
        onClose={closeEditModal}
        open={editingTrip !== null}
        subtitle="Modify departure/return timestamps, odometer readings, fuel consumption, or remarks for this completed trip."
        title={editingTrip ? `Edit Completed Trip: ${editingTrip.reservation_no}` : 'Edit Trip'}
      >
        {editingTrip ? (
          <div className="space-y-5">
            {editError ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-medium text-rose-700">
                {editError}
              </div>
            ) : null}

            {/* Admin Notice */}
            <div className="rounded-2xl border border-teal-200 bg-teal-50/50 p-3.5 text-xs text-teal-900 flex items-start gap-2.5">
              <svg className="h-4 w-4 text-teal-600 mt-0.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <div>
                <p className="font-semibold text-teal-950">Administrative Trip Correction</p>
                <p className="text-teal-800/90 mt-0.5">
                  Updates will amend the official trip logs, update travel timestamps, and recalculate vehicle distance/odometer progression.
                </p>
              </div>
            </div>

            {/* Trip Context Card */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
              <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2 md:grid-cols-3">
                <div>
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">Reservation</span>
                  <span className="font-bold text-slate-900">#{editingTrip.reservation_no}</span>
                </div>
                <div>
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">Vehicle</span>
                  <span className="font-bold text-slate-900">{editingTrip.vehicle_code} ({editingTrip.vehicle_name})</span>
                </div>
                <div>
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">Requester</span>
                  <span className="font-semibold text-slate-800">{editingTrip.requester_name}</span>
                </div>
                <div className="sm:col-span-2 md:col-span-3">
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">Purpose & Destination</span>
                  <span className="text-slate-800 text-xs">{editingTrip.purpose} {editingTrip.destination ? `— ${editingTrip.destination}` : ''}</span>
                </div>
              </div>
            </div>

            {/* Edit Form Fields */}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>Assigned Driver</span>
                <select
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  onChange={(event) => setEditForm((prev) => ({ ...prev, driver_id: event.target.value }))}
                  value={editForm.driver_id}
                >
                  <option value="">Unassigned</option>
                  {allDriverOptions.map((driver) => (
                    <option key={driver.id} value={driver.id}>
                      {driver.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>Fuel Consumed (Liters)</span>
                <input
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  min={0}
                  onChange={(event) => setEditForm((prev) => ({ ...prev, fuel_used_liters: event.target.value }))}
                  placeholder="e.g. 15.5"
                  step="0.01"
                  type="number"
                  value={editForm.fuel_used_liters}
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>Departure Date / Time <span className="text-rose-500">*</span></span>
                <input
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  onChange={(event) => setEditForm((prev) => ({ ...prev, check_out_at: event.target.value }))}
                  required
                  type="datetime-local"
                  value={editForm.check_out_at}
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>Return Date / Time <span className="text-rose-500">*</span></span>
                <input
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  onChange={(event) => setEditForm((prev) => ({ ...prev, check_in_at: event.target.value }))}
                  required
                  type="datetime-local"
                  value={editForm.check_in_at}
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>Departure Odometer (km) <span className="text-rose-500">*</span></span>
                <input
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  min={0}
                  onChange={(event) => setEditForm((prev) => ({ ...prev, start_odometer_km: event.target.value }))}
                  placeholder="e.g. 45200"
                  required
                  step="0.01"
                  type="number"
                  value={editForm.start_odometer_km}
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>Return Odometer (km) <span className="text-rose-500">*</span></span>
                <input
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  min={0}
                  onChange={(event) => setEditForm((prev) => ({ ...prev, end_odometer_km: event.target.value }))}
                  placeholder="e.g. 45280"
                  required
                  step="0.01"
                  type="number"
                  value={editForm.end_odometer_km}
                />
              </label>

              <div className="flex flex-col gap-1 text-xs font-semibold text-slate-700 sm:col-span-2">
                <span>Calculated Distance Traveled</span>
                <div className="flex items-center justify-between rounded-xl border border-teal-200 bg-teal-50/60 px-4 py-2.5">
                  <span className="text-xs text-teal-800 font-medium">Automatic Calculation:</span>
                  <span className="text-base font-bold text-teal-900">
                    {editDistanceKm ? `${editDistanceKm} km` : '0.00 km'}
                  </span>
                </div>
              </div>

              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 sm:col-span-2">
                <span>Incident / Remarks / Notes</span>
                <textarea
                  className="min-h-24 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  onChange={(event) => setEditForm((prev) => ({ ...prev, incident_report: event.target.value }))}
                  placeholder="Road conditions, mechanical observations, delays, or reason for edit..."
                  value={editForm.incident_report}
                />
              </label>
            </div>

            {/* Modal Action Buttons */}
            <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
              <button
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 hover:border-slate-300"
                onClick={closeEditModal}
                type="button"
              >
                Cancel
              </button>
              <button
                className="rounded-xl bg-teal-700 hover:bg-teal-800 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:shadow transition disabled:cursor-not-allowed disabled:opacity-60 flex items-center gap-2"
                disabled={editSaving || editForm.check_out_at === '' || editForm.check_in_at === '' || editForm.start_odometer_km === '' || editForm.end_odometer_km === ''}
                onClick={() => saveEditedTrip().catch(() => setEditError('Failed to save trip edits.'))}
                type="button"
              >
                {editSaving ? (
                  <>
                    <svg className="h-4 w-4 animate-spin text-white" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                    </svg>
                    <span>Saving Edits...</span>
                  </>
                ) : (
                  'Save Changes'
                )}
              </button>
            </div>
          </div>
        ) : null}
      </FormModal>

      <article className="rounded-2xl border border-teal-100 bg-white p-4 md:p-5">
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-[auto_auto_1fr_auto_auto]">
          <label className="flex items-center gap-2 rounded-xl border border-teal-200 px-3 py-2 text-xs text-slate-600 ring-teal-400 focus-within:ring">
            <span className="whitespace-nowrap">Start Date</span>
            <input className="w-full border-0 bg-transparent p-0 text-xs outline-none" onChange={(event) => setStartDate(event.target.value)} type="date" value={startDate} />
          </label>
          <label className="flex items-center gap-2 rounded-xl border border-teal-200 px-3 py-2 text-xs text-slate-600 ring-teal-400 focus-within:ring">
            <span className="whitespace-nowrap">End Date</span>
            <input className="w-full border-0 bg-transparent p-0 text-xs outline-none" onChange={(event) => setEndDate(event.target.value)} type="date" value={endDate} />
          </label>
          <input
            className="rounded-xl border border-teal-200 px-3 py-2 text-xs outline-none ring-teal-400 focus:ring"
            onChange={(event) => setReferenceFilter(event.target.value)}
            placeholder="Search reservation no"
            value={referenceFilter}
          />
          {!isDriver ? (
            <select
              className="rounded-xl border border-teal-200 px-3 py-2 text-xs outline-none ring-teal-400 focus:ring"
              onChange={(event) => setDriverFilter(event.target.value)}
              value={driverFilter}
            >
              <option value="">All drivers</option>
              {driverOptions.map((driver) => (
                <option key={driver.id} value={driver.id}>
                  {driver.name}
                </option>
              ))}
            </select>
          ) : null}
          <button
            className="rounded-xl border border-teal-200 px-3 py-2 text-xs font-medium text-teal-800"
            onClick={() => loadTripLogs()}
            type="button"
          >
            Refresh
          </button>
        </div>
      </article>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <article className="rounded-2xl border border-teal-100 bg-white p-4">
          <p className="text-xs uppercase tracking-wide text-slate-500">Total Logs</p>
          <p className="mt-2 text-3xl font-semibold text-slate-900">{items.length}</p>
        </article>
        <article className="rounded-2xl border border-amber-100 bg-amber-50/60 p-4">
          <p className="text-xs uppercase tracking-wide text-amber-700">Active Trips</p>
          <p className="mt-2 text-3xl font-semibold text-amber-900">{activeCount}</p>
        </article>
        <article className="rounded-2xl border border-emerald-100 bg-emerald-50/60 p-4">
          <p className="text-xs uppercase tracking-wide text-emerald-700">Completed Trips</p>
          <p className="mt-2 text-3xl font-semibold text-emerald-900">{completedCount}</p>
        </article>
      </div>

      {error ? <p className="text-sm font-medium text-red-600">{error}</p> : null}
      {successMessage ? <p className="text-sm font-medium text-emerald-700">{successMessage}</p> : null}

      <article className="rounded-2xl border border-teal-100 bg-white">
        <div className="flex flex-wrap gap-2 border-b border-teal-100 px-4 py-3">
          {[
            { key: 'all', label: `All (${items.length})` },
            { key: 'active', label: `Active (${activeCount})` },
            { key: 'completed', label: `Completed (${completedCount})` },
          ].map((tab) => (
            <button
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                statusTab === tab.key
                  ? 'bg-teal-700 text-white'
                  : 'border border-teal-200 bg-white text-teal-800 hover:bg-teal-50'
              }`}
              key={tab.key}
              onClick={() => setStatusTab(tab.key as 'all' | 'active' | 'completed')}
              type="button"
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-teal-50 text-xs uppercase tracking-wide text-slate-600">
              <tr>
                <th className="px-4 py-3">Reservation</th>
                <th className="px-4 py-3">Vehicle</th>
                <th className="px-4 py-3">Driver</th>
                <th className="px-4 py-3">Departure</th>
                <th className="px-4 py-3">Return</th>
                <th className="px-4 py-3">Distance</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td className="px-4 py-6 text-slate-500" colSpan={8}>
                    Loading trip logs...
                  </td>
                </tr>
              ) : null}

              {!loading && filteredItems.length === 0 ? (
                <tr>
                  <td className="px-4 py-6 text-slate-500" colSpan={8}>
                    No trip logs found for this range.
                  </td>
                </tr>
              ) : null}

              {!loading
                ? pagedItems.map((item) => (
                    <tr className="border-t border-slate-100" key={item.id}>
                      <td className="px-4 py-3 align-top">
                        <p className="font-medium text-slate-900">{item.reservation_no}</p>
                        <p className="mt-1 text-xs text-slate-500">{item.purpose}</p>
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {item.vehicle_code} ({item.vehicle_name})
                      </td>
                      <td className="px-4 py-3 text-slate-700">{item.driver_name ?? '-'}</td>
                      <td className="px-4 py-3 text-slate-700">{formatDateTime(item.check_out_at ?? item.actual_start_at)}</td>
                      <td className="px-4 py-3 text-slate-700">{formatDateTime(item.check_in_at ?? item.actual_end_at)}</td>
                      <td className="px-4 py-3 text-slate-700">{item.distance_km ?? '-'}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                            item.status === 'active'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-2">
                          <button
                            className="rounded-lg border border-teal-200 px-2.5 py-1 text-xs font-medium text-teal-800 hover:bg-teal-50 transition"
                            onClick={() => setDetailTrip(item)}
                            type="button"
                          >
                            View Details
                          </button>
                          <button
                            className="rounded-lg border border-teal-200 bg-teal-50/50 px-2.5 py-1 text-xs font-medium text-teal-800 hover:bg-teal-100 transition inline-flex items-center gap-1"
                            onClick={() => handlePrintTripTicket(item)}
                            title="Print Driver's Trip Ticket"
                            type="button"
                          >
                            <svg className="h-3 w-3 text-teal-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
                            </svg>
                            <span>Ticket</span>
                          </button>
                          {item.status === 'active' && canCompleteTrips ? (
                            <button
                              className="rounded-lg border border-emerald-200 px-2.5 py-1 text-xs font-semibold text-emerald-700"
                              onClick={() => openCompleteModal(item)}
                              type="button"
                            >
                              Complete Trip
                            </button>
                          ) : item.status === 'completed' && isAdmin ? (
                            <button
                              className="rounded-lg border border-teal-300 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-100 hover:border-teal-400 transition shadow-2xs"
                              onClick={() => openEditModal(item)}
                              type="button"
                            >
                              Edit Trip
                            </button>
                          ) : (
                            <span className="self-center text-xs text-slate-400">
                              {item.status === 'active' ? 'View only' : 'Completed'}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                : null}
            </tbody>
          </table>
        </div>
        {!loading ? (
          <Pagination
            currentPage={currentPage}
            onPageChange={setCurrentPage}
            pageSize={pageSize}
            totalItems={filteredItems.length}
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

export default TripLogsPage
