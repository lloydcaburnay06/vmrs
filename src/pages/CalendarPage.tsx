import { useEffect, useMemo, useState } from 'react'
import FormModal from '../components/FormModal'
import Pagination from '../components/Pagination'
import { apiBasePrefix } from '../config'
import type { CalendarTravelItem } from '../types'
import { formatDate, formatDateRange, formatMonthYear, getCurrentMonthCursor } from '../utils/dateTime'

function CalendarPage() {
  const [entries, setEntries] = useState<CalendarTravelItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null)
  const [detailPage, setDetailPage] = useState(1)
  const [monthCursor, setMonthCursor] = useState(() => getCurrentMonthCursor())

  useEffect(() => {
    const loadCalendar = async () => {
      setLoading(true)
      setError('')

      try {
        const response = await fetch(`${apiBasePrefix}/api/travel-requests/calendar`)

        if (!response.ok) {
          setError('Failed to load approved travel schedules.')
          setLoading(false)
          return
        }

        const payload = (await response.json()) as { data: CalendarTravelItem[] }
        setEntries(payload.data)
      } catch {
        setError('Unable to connect to calendar endpoint.')
      } finally {
        setLoading(false)
      }
    }

    loadCalendar().catch(() => setLoading(false))
  }, [])

  const year = monthCursor.getFullYear()
  const month = monthCursor.getMonth()
  const firstDayOfMonth = new Date(year, month, 1)
  const firstWeekday = firstDayOfMonth.getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const gridSize = 42

  const monthLabel = formatMonthYear(monthCursor)
  const weekdayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

  const toDateKey = (value: Date) => {
    const y = value.getFullYear()
    const m = String(value.getMonth() + 1).padStart(2, '0')
    const d = String(value.getDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
  }

  const getDateKeysInRange = (startAt: string, endAt: string) => {
    const startKey = startAt.slice(0, 10)
    const endKey = endAt.slice(0, 10)
    const keys: string[] = []

    const cursor = new Date(`${startKey}T00:00:00`)
    const lastDate = new Date(`${endKey}T00:00:00`)

    while (cursor <= lastDate) {
      keys.push(toDateKey(cursor))
      cursor.setDate(cursor.getDate() + 1)
    }

    return keys
  }

  const entryBuckets = useMemo(() => {
    const bucket = new Map<string, CalendarTravelItem[]>()

    for (const entry of entries) {
      for (const dateKey of getDateKeysInRange(entry.start_at, entry.end_at)) {
        const list = bucket.get(dateKey) ?? []
        list.push(entry)
        bucket.set(dateKey, list)
      }
    }

    return bucket
  }, [entries])

  const cells = Array.from({ length: gridSize }, (_, index) => {
    const dayNumber = index - firstWeekday + 1
    const inMonth = dayNumber >= 1 && dayNumber <= daysInMonth
    const date = new Date(year, month, dayNumber)
    const dateKey = toDateKey(date)
    const dayEntries = inMonth ? entryBuckets.get(dateKey) ?? [] : []

    return {
      key: `${dateKey}-${index}`,
      dateKey,
      inMonth,
      dayNumber,
      dayEntries,
    }
  })
  const selectedEntries = selectedDateKey ? entryBuckets.get(selectedDateKey) ?? [] : []
  const detailPageSize = 6
  const pagedSelectedEntries = useMemo(() => {
    const start = (detailPage - 1) * detailPageSize
    return selectedEntries.slice(start, start + detailPageSize)
  }, [detailPage, selectedEntries])
  const selectedDateLabel = selectedDateKey ? formatDate(selectedDateKey) : ''

  useEffect(() => {
    setDetailPage(1)
  }, [selectedDateKey])

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-slate-900">Approved Travel Calendar</h3>
        <div className="flex items-center gap-2">
          <button
            className="rounded-xl border border-teal-200 px-3 py-2 text-sm font-medium text-teal-800"
            onClick={() => setMonthCursor((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))}
            type="button"
          >
            Prev
          </button>
          <span className="rounded-xl bg-teal-50 px-3 py-2 text-sm font-semibold text-teal-900">{monthLabel}</span>
          <button
            className="rounded-xl border border-teal-200 px-3 py-2 text-sm font-medium text-teal-800"
            onClick={() => setMonthCursor((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))}
            type="button"
          >
            Next
          </button>
        </div>
      </div>

      {error ? <p className="text-sm font-medium text-red-600">{error}</p> : null}

      <article className="rounded-2xl border border-teal-100 bg-white p-3 md:p-4">
        {loading ? <p className="px-2 py-4 text-sm text-slate-500">Loading calendar...</p> : null}

        {!loading ? (
          <div className="grid grid-cols-7 gap-2">
            {weekdayLabels.map((label) => (
              <div className="rounded-lg bg-teal-50 px-2 py-2 text-center text-xs font-semibold uppercase tracking-wide text-slate-600" key={label}>
                {label}
              </div>
            ))}

            {cells.map((cell) => (
              cell.inMonth ? (
                <button
                  className={`min-h-28 rounded-lg border p-2 text-left transition ${
                    selectedDateKey === cell.dateKey
                      ? 'border-teal-400 bg-teal-50'
                      : 'border-teal-100 bg-white hover:border-teal-300 hover:bg-teal-50/40'
                  }`}
                  key={cell.key}
                  onClick={() => setSelectedDateKey(cell.dateKey)}
                  type="button"
                >
                  <p className="mb-1 text-xs font-semibold text-slate-700">{cell.dayNumber}</p>
                  <div className="space-y-1">
                    {cell.dayEntries.slice(0, 3).map((entry) => {
                      const isAmbulance = entry.service_type === 'ambulance'
                      const patientName = entry.passenger_names?.[0]

                      return (
                        <div
                          className={`rounded-md px-2 py-1 text-[11px] ${
                            isAmbulance
                              ? 'border border-rose-200 bg-rose-50 text-rose-900'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                          key={entry.id}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <p className="font-semibold truncate">{entry.vehicle_code}</p>
                            {isAmbulance ? (
                              <span className="shrink-0 rounded bg-rose-200/80 px-1 py-0.2 text-[9px] font-bold uppercase tracking-wider text-rose-800">
                                Amb
                              </span>
                            ) : null}
                          </div>
                          {isAmbulance ? (
                            <p className="font-semibold text-rose-800 truncate">
                              Patient: <span className="font-normal">{patientName || 'Unspecified'}</span>
                            </p>
                          ) : null}
                          <p className="truncate">{entry.destination ?? '-'}</p>
                          <p className="truncate">{entry.driver_name ?? '-'}</p>
                        </div>
                      )
                    })}
                    {cell.dayEntries.length > 3 ? (
                      <p className="text-[11px] font-medium text-slate-500">+{cell.dayEntries.length - 3} more</p>
                    ) : null}
                  </div>
                </button>
              ) : (
                <div className="min-h-28 rounded-lg border border-slate-100 bg-slate-50 p-2 text-slate-400" key={cell.key} />
              )
            ))}
          </div>
        ) : null}

      </article>

      <FormModal
        maxWidthClass="max-w-2xl"
        onClose={() => setSelectedDateKey(null)}
        open={!loading && selectedDateKey !== null}
        subtitle="All hospital transport reservations and assignments scheduled on this date."
        title={`Schedule Details: ${selectedDateLabel}`}
      >
        {selectedEntries.length === 0 ? (
          <div className="py-8 text-center">
            <p className="text-sm font-medium text-slate-500">No schedules recorded for this date.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {pagedSelectedEntries.map((entry) => {
              const isAmbulance = entry.service_type === 'ambulance'
              const patientName = entry.passenger_names?.[0]
              const otherPassengers = entry.passenger_names && entry.passenger_names.length > 1
                ? entry.passenger_names.slice(1)
                : []

              return (
                <div
                  className={`rounded-2xl border p-3.5 space-y-2 ${
                    isAmbulance
                      ? 'border-rose-200 bg-rose-50/40'
                      : 'border-teal-100/80 bg-teal-50/40'
                  }`}
                  key={`detail-${entry.id}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-bold text-slate-900">{entry.vehicle_code} ({entry.vehicle_name})</p>
                      {isAmbulance ? (
                        <span className="rounded-full bg-rose-100 border border-rose-200 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-rose-800">
                          Ambulance
                        </span>
                      ) : null}
                    </div>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      entry.status === 'active'
                        ? 'bg-blue-100 text-blue-800'
                        : entry.status === 'completed'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-teal-100 text-teal-800'
                    }`}>
                      {entry.status === 'active' ? 'In Transit' : entry.status === 'completed' ? 'Completed' : 'Approved'}
                    </span>
                  </div>

                  <p className="text-xs font-medium text-teal-900">{formatDateRange(entry.start_at, entry.end_at)}</p>

                  {isAmbulance ? (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-xs space-y-1">
                      <p className="font-bold text-rose-900 text-sm">
                        Patient: <span className="font-semibold text-rose-800">{patientName || 'Unspecified'}</span>
                      </p>
                      {otherPassengers.length > 0 ? (
                        <p className="text-slate-700 pt-1 border-t border-rose-200/60">
                          <span className="font-semibold text-slate-600">Accompanying Staff / Relatives:</span>{' '}
                          {otherPassengers.join(', ')}
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  <div className="grid grid-cols-1 gap-1 text-xs text-slate-700 sm:grid-cols-2 pt-1 border-t border-teal-100/50">
                    <p><span className="font-semibold text-slate-600">Purpose:</span> {entry.purpose}</p>
                    <p><span className="font-semibold text-slate-600">Destination:</span> {entry.destination ?? '-'}</p>
                    <p><span className="font-semibold text-slate-600">Requester:</span> {entry.requester_name}</p>
                    <p><span className="font-semibold text-slate-600">Driver:</span> {entry.driver_name ?? '-'}</p>
                    <p><span className="font-semibold text-slate-600">Pickup:</span> {entry.pickup_location_name ?? '-'}</p>
                    <p><span className="font-semibold text-slate-600">Dropoff:</span> {entry.dropoff_location_name ?? '-'}</p>
                    {!isAmbulance && entry.passenger_names && entry.passenger_names.length > 0 ? (
                      <p className="sm:col-span-2">
                        <span className="font-semibold text-slate-600">Passengers:</span> {entry.passenger_names.join(', ')}
                      </p>
                    ) : null}
                  </div>
                </div>
              )
            })}
            <div className="pt-2">
              <Pagination
                currentPage={detailPage}
                onPageChange={setDetailPage}
                pageSize={detailPageSize}
                totalItems={selectedEntries.length}
              />
            </div>
          </div>
        )}
      </FormModal>
    </div>
  )
}

export default CalendarPage


