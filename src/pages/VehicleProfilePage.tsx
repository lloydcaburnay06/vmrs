import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import Pagination from '../components/Pagination'
import { apiBasePrefix } from '../config'
import type {
  AuthUser,
  VehicleProfileResponseData,
} from '../types'
import { formatDate, formatDateTime } from '../utils/dateTime'

type TabType = 'history' | 'upcoming' | 'drivers' | 'maintenance' | 'fuel' | 'safety'

const statusTone: Record<string, string> = {
  available: 'bg-emerald-100 text-emerald-800',
  in_use: 'bg-cyan-100 text-cyan-800',
  reserved: 'bg-sky-100 text-sky-800',
  maintenance: 'bg-amber-100 text-amber-800',
  inactive: 'bg-slate-200 text-slate-700',
  pending: 'bg-amber-100 text-amber-800',
  approved: 'bg-sky-100 text-sky-800',
  active: 'bg-cyan-100 text-cyan-800',
  completed: 'bg-emerald-100 text-emerald-800',
  rejected: 'bg-rose-100 text-rose-800',
  cancelled: 'bg-slate-200 text-slate-700',
  no_show: 'bg-purple-100 text-purple-800',
}

const formatLabel = (value: string) =>
  value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')

const formatDays = (value: number | null) => {
  if (value === null) return 'N/A'
  if (value < 0) return `${Math.abs(value)}d overdue`
  if (value === 0) return 'Due today'
  return `${value}d left`
}

const formatKm = (value: number | null) => {
  if (value === null) return 'N/A'
  if (value <= 0) return `${Math.abs(value).toLocaleString()} km exceeded`
  return `${value.toLocaleString()} km left`
}

function VehicleProfilePage({ currentUser: _currentUser }: { currentUser: AuthUser }) {
  const [searchParams, setSearchParams] = useSearchParams()
  const queryVehicleId = searchParams.get('id')
  const queryVehicleCode = searchParams.get('code')

  const [profileData, setProfileData] = useState<VehicleProfileResponseData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [activeTab, setActiveTab] = useState<TabType>('history')
  const [historySearch, setHistorySearch] = useState('')
  const [historyStatusFilter, setHistoryStatusFilter] = useState<string>('all')
  const [historyPage, setHistoryPage] = useState(1)
  const [hoveredMonthIndex, setHoveredMonthIndex] = useState<number | null>(null)

  const loadProfile = async (idOrCode?: string | number | null) => {
    setLoading(true)
    setError('')

    try {
      const url = new URL(`${apiBasePrefix}/api/vehicles/profile`, window.location.origin)
      if (idOrCode) {
        if (typeof idOrCode === 'number' || /^\d+$/.test(String(idOrCode))) {
          url.searchParams.set('id', String(idOrCode))
        } else {
          url.searchParams.set('code', String(idOrCode))
        }
      }

      const response = await fetch(url.toString())

      if (!response.ok) {
        if (response.status === 403) {
          setError('You do not have permission to view vehicle profile analytics.')
        } else if (response.status === 404) {
          setError('Vehicle profile not found.')
        } else {
          setError('Failed to load vehicle profile data.')
        }
        setProfileData(null)
        setLoading(false)
        return
      }

      const payload = (await response.json()) as { data: VehicleProfileResponseData }
      setProfileData(payload.data)

      // Sync URL id if needed
      if (!idOrCode && payload.data.vehicle?.id) {
        setSearchParams({ id: String(payload.data.vehicle.id) }, { replace: true })
      }
    } catch {
      setError('Unable to connect to vehicle profile endpoint.')
      setProfileData(null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const target = queryVehicleId || queryVehicleCode
    loadProfile(target).catch(() => setLoading(false))
  }, [queryVehicleId, queryVehicleCode])

  const handleSelectVehicle = (id: number) => {
    setSearchParams({ id: String(id) })
  }

  const vehicle = profileData?.vehicle
  const metrics = profileData?.metrics
  const nextPm = profileData?.next_preventive_maintenance
  const monthlyActivity = profileData?.monthly_activity ?? []
  const driverBreakdown = profileData?.driver_breakdown ?? []
  const mostFrequentDriver = profileData?.most_frequent_driver
  const tripHistory = profileData?.trip_history ?? []
  const upcomingTrips = profileData?.upcoming_trips ?? []
  const maintenanceHistory = profileData?.maintenance_history ?? []
  const fuelHistory = profileData?.fuel_history ?? []
  const incidents = profileData?.incidents ?? []
  const vehicleOptions = profileData?.vehicle_options ?? []

  // Filtered trip history
  const filteredHistory = useMemo(() => {
    const needle = historySearch.trim().toLowerCase()
    return tripHistory.filter((trip) => {
      if (historyStatusFilter !== 'all' && trip.status !== historyStatusFilter) {
        return false
      }
      if (!needle) return true
      return [
        trip.reservation_no,
        trip.purpose,
        trip.destination ?? '',
        trip.requester_name,
        trip.driver_name ?? '',
      ].some((val) => val.toLowerCase().includes(needle))
    })
  }, [tripHistory, historySearch, historyStatusFilter])

  useEffect(() => {
    setHistoryPage(1)
  }, [filteredHistory])

  const historyPageSize = 10
  const pagedHistory = useMemo(() => {
    const start = (historyPage - 1) * historyPageSize
    return filteredHistory.slice(start, start + historyPageSize)
  }, [filteredHistory, historyPage])

  const maxMonthTrips = useMemo(() => {
    const vals = monthlyActivity.map((m) => m.trip_count)
    return Math.max(...vals, 5)
  }, [monthlyActivity])

  const monthDifference = (metrics?.trips_this_month ?? 0) - (metrics?.trips_last_month ?? 0)

  return (
    <div className="space-y-6">
      {/* Top Header & Vehicle Switcher */}
      <section className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Link
              className="text-xs font-semibold uppercase tracking-wider text-teal-700 hover:underline"
              to="/vehicles"
            >
              ← Fleet Vehicles
            </Link>
            <span className="text-slate-300">/</span>
            <span className="text-xs font-medium text-slate-500">Vehicle Profile & Analytics</span>
          </div>
          <h2 className="mt-1 text-2xl font-bold text-slate-900">
            {vehicle ? `${vehicle.vehicle_code} — ${vehicle.make} ${vehicle.model}` : 'Vehicle Profile'}
          </h2>
          <p className="text-xs text-slate-500">
            Comprehensive vehicle history, mileage, preventive service schedule, drivers, and fuel analytics
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {vehicleOptions.length > 0 && (
            <div className="flex items-center gap-2">
              <label className="text-xs font-medium text-slate-600" htmlFor="vehicle-select">
                Vehicle:
              </label>
              <select
                className="rounded-xl border border-teal-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 shadow-sm outline-none ring-teal-500 focus:ring-2"
                id="vehicle-select"
                onChange={(e) => handleSelectVehicle(Number(e.target.value))}
                value={vehicle?.id ?? ''}
              >
                {vehicleOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.vehicle_code} ({opt.vehicle_name}) — {opt.status}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            className="rounded-xl border border-teal-200 bg-white px-3 py-2 text-xs font-semibold text-teal-800 shadow-sm transition hover:bg-teal-50"
            onClick={() => loadProfile(vehicle?.id || queryVehicleId || queryVehicleCode)}
            type="button"
          >
            Refresh Data
          </button>
        </div>
      </section>

      {error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-rose-800">
          <p className="text-sm font-semibold">{error}</p>
        </div>
      ) : null}

      {loading && !profileData ? (
        <div className="rounded-2xl border border-teal-100 bg-white p-12 text-center text-slate-500">
          <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-4 border-teal-600 border-t-transparent" />
          <p className="text-sm font-medium">Loading vehicle analytics & profile...</p>
        </div>
      ) : null}

      {vehicle && metrics ? (
        <>
          {/* Main Hero & Compliance Card */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Left 2 Cols: Vehicle Overview */}
            <article className="rounded-2xl border border-teal-100 bg-white p-5 shadow-sm lg:col-span-2">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-500 to-teal-800 font-bold text-white shadow-md">
                    <span className="text-lg tracking-wider">
                      {vehicle.service_type === 'ambulance' ? '🚑' : '🚗'}
                    </span>
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-lg font-bold text-slate-900">{vehicle.vehicle_code}</h3>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          statusTone[vehicle.status] ?? 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {formatLabel(vehicle.status)}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium uppercase text-slate-600">
                        {vehicle.service_type}
                      </span>
                    </div>
                    <p className="text-sm text-slate-600">
                      {vehicle.make} {vehicle.model} {vehicle.year ? `(${vehicle.year})` : ''} · Plate{' '}
                      <strong className="font-semibold text-slate-800">{vehicle.plate_no}</strong>
                    </p>
                  </div>
                </div>

                <div className="text-right">
                  <p className="text-xs uppercase tracking-wider text-slate-400">Current Odometer</p>
                  <p className="text-xl font-bold text-teal-900">
                    {Number(vehicle.odometer_km).toLocaleString()} <span className="text-xs font-normal text-slate-500">km</span>
                  </p>
                </div>
              </div>

              {/* Vehicle Specifications Grid */}
              <div className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                <div className="rounded-xl bg-slate-50 p-2.5">
                  <span className="block text-[11px] text-slate-400">Type</span>
                  <span className="font-semibold text-slate-700">{vehicle.type_name}</span>
                </div>
                <div className="rounded-xl bg-slate-50 p-2.5">
                  <span className="block text-[11px] text-slate-400">Location</span>
                  <span className="font-semibold text-slate-700">{vehicle.location_name ?? 'Not set'}</span>
                </div>
                <div className="rounded-xl bg-slate-50 p-2.5">
                  <span className="block text-[11px] text-slate-400">Transmission</span>
                  <span className="font-semibold text-slate-700 capitalize">{vehicle.transmission ?? '-'}</span>
                </div>
                <div className="rounded-xl bg-slate-50 p-2.5">
                  <span className="block text-[11px] text-slate-400">Fuel Type</span>
                  <span className="font-semibold text-slate-700 capitalize">{vehicle.fuel_type ?? '-'}</span>
                </div>
                <div className="rounded-xl bg-slate-50 p-2.5">
                  <span className="block text-[11px] text-slate-400">Passenger Seats</span>
                  <span className="font-semibold text-slate-700">{vehicle.seats ?? '-'} seats</span>
                </div>
                <div className="rounded-xl bg-slate-50 p-2.5">
                  <span className="block text-[11px] text-slate-400">Payload Capacity</span>
                  <span className="font-semibold text-slate-700">
                    {vehicle.payload_kg ? `${Number(vehicle.payload_kg).toLocaleString()} kg` : '-'}
                  </span>
                </div>
                <div className="rounded-xl bg-slate-50 p-2.5">
                  <span className="block text-[11px] text-slate-400">Color</span>
                  <span className="font-semibold text-slate-700 capitalize">{vehicle.color ?? '-'}</span>
                </div>
                <div className="rounded-xl bg-slate-50 p-2.5">
                  <span className="block text-[11px] text-slate-400">VIN / Chassis</span>
                  <span className="font-semibold text-slate-700">{vehicle.vin ?? '-'}</span>
                </div>
              </div>

              {vehicle.notes && (
                <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs text-slate-600">
                  <span className="font-semibold text-slate-700">Notes: </span>
                  {vehicle.notes}
                </div>
              )}
            </article>

            {/* Right Col: Preventive Maintenance Status & Compliance Card */}
            <article className="flex flex-col justify-between rounded-2xl border border-teal-100 bg-white p-5 shadow-sm">
              <div>
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <h4 className="text-sm font-bold text-slate-900">Next Preventive Service</h4>
                  {nextPm?.is_overdue ? (
                    <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-800">
                      Overdue
                    </span>
                  ) : nextPm?.is_due_soon ? (
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                      Due Soon
                    </span>
                  ) : (
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                      On Schedule
                    </span>
                  )}
                </div>

                {nextPm ? (
                  <div className="mt-3 space-y-2.5 text-xs">
                    <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">Service Date:</span>
                        <span className="font-semibold text-slate-800">
                          {nextPm.next_service_date ? formatDate(nextPm.next_service_date) : 'N/A'}
                        </span>
                      </div>
                      <div className="mt-1 text-right">
                        <span
                          className={`text-[11px] font-semibold ${
                            nextPm.days_remaining !== null && nextPm.days_remaining < 0
                              ? 'text-rose-600'
                              : 'text-slate-600'
                          }`}
                        >
                          ({formatDays(nextPm.days_remaining)})
                        </span>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">Service Odometer:</span>
                        <span className="font-semibold text-slate-800">
                          {nextPm.next_service_odometer_km !== null
                            ? `${Number(nextPm.next_service_odometer_km).toLocaleString()} km`
                            : 'N/A'}
                        </span>
                      </div>
                      <div className="mt-1 text-right">
                        <span
                          className={`text-[11px] font-semibold ${
                            nextPm.km_remaining !== null && nextPm.km_remaining <= 0
                              ? 'text-rose-600'
                              : 'text-slate-600'
                          }`}
                        >
                          ({formatKm(nextPm.km_remaining)})
                        </span>
                      </div>
                    </div>

                    <p className="text-[11px] text-slate-500">
                      Alert Rule: <strong>Whichever comes first</strong> (within 30 days OR under 500 km).
                    </p>
                  </div>
                ) : (
                  <div className="mt-4 rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-500">
                    No active preventive maintenance schedule found for this vehicle.
                  </div>
                )}
              </div>

              {/* Registration & Insurance Expiries */}
              <div className="mt-4 border-t border-slate-100 pt-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Legal Compliance
                </p>
                <div className="mt-2 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">LTO Registration:</span>
                    <span
                      className={`font-semibold ${
                        vehicle.registration_status === 'expired'
                          ? 'text-rose-600'
                          : vehicle.registration_status === 'expiring_soon'
                            ? 'text-amber-600'
                            : 'text-slate-800'
                      }`}
                    >
                      {vehicle.registration_expiry ? formatDate(vehicle.registration_expiry) : 'N/A'}{' '}
                      <span className="text-[11px]">({formatDays(vehicle.days_to_registration)})</span>
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Insurance Policy:</span>
                    <span
                      className={`font-semibold ${
                        vehicle.insurance_status === 'expired'
                          ? 'text-rose-600'
                          : vehicle.insurance_status === 'expiring_soon'
                            ? 'text-amber-600'
                            : 'text-slate-800'
                      }`}
                    >
                      {vehicle.insurance_expiry ? formatDate(vehicle.insurance_expiry) : 'N/A'}{' '}
                      <span className="text-[11px]">({formatDays(vehicle.days_to_insurance)})</span>
                    </span>
                  </div>
                </div>
              </div>
            </article>
          </div>

          {/* 8 Primary KPI Metric Cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
            <article className="rounded-2xl border border-teal-100 bg-white p-3.5 shadow-sm">
              <span className="block text-[11px] font-medium uppercase text-slate-400">Total Trips</span>
              <p className="mt-1 text-2xl font-bold text-teal-900">{metrics.total_trips}</p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                {metrics.completed_trips} completed
              </p>
            </article>

            <article className="rounded-2xl border border-teal-100 bg-white p-3.5 shadow-sm">
              <span className="block text-[11px] font-medium uppercase text-slate-400">Total Distance</span>
              <p className="mt-1 text-2xl font-bold text-teal-900">
                {Math.round(metrics.total_distance_km).toLocaleString()}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">km traveled</p>
            </article>

            <article className="rounded-2xl border border-teal-100 bg-white p-3.5 shadow-sm">
              <span className="block text-[11px] font-medium uppercase text-slate-400">Avg Trip Dist.</span>
              <p className="mt-1 text-2xl font-bold text-slate-800">{metrics.avg_distance_km}</p>
              <p className="mt-0.5 text-[11px] text-slate-500">km per trip</p>
            </article>

            <article className="rounded-2xl border border-teal-100 bg-white p-3.5 shadow-sm">
              <span className="block text-[11px] font-medium uppercase text-slate-400">Travel Hours</span>
              <p className="mt-1 text-2xl font-bold text-slate-800">{metrics.total_travel_hours}</p>
              <p className="mt-0.5 text-[11px] text-slate-500">hours on road</p>
            </article>

            <article className="rounded-2xl border border-teal-100 bg-white p-3.5 shadow-sm">
              <span className="block text-[11px] font-medium uppercase text-slate-400">Trips This Mo.</span>
              <p className="mt-1 text-2xl font-bold text-slate-800">{metrics.trips_this_month}</p>
              <p
                className={`mt-0.5 text-[11px] font-semibold ${
                  monthDifference >= 0 ? 'text-emerald-600' : 'text-rose-600'
                }`}
              >
                {monthDifference >= 0 ? `+${monthDifference}` : monthDifference} vs last mo.
              </p>
            </article>

            <article className="rounded-2xl border border-teal-100 bg-white p-3.5 shadow-sm">
              <span className="block text-[11px] font-medium uppercase text-slate-400">Fuel Consumed</span>
              <p className="mt-1 text-2xl font-bold text-slate-800">
                {Math.round(metrics.total_fuel_liters).toLocaleString()}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">liters logged</p>
            </article>

            <article className="rounded-2xl border border-teal-100 bg-white p-3.5 shadow-sm">
              <span className="block text-[11px] font-medium uppercase text-slate-400">Fuel Efficiency</span>
              <p className="mt-1 text-2xl font-bold text-slate-800">
                {metrics.fuel_efficiency_kml ? `${metrics.fuel_efficiency_kml}` : 'N/A'}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">km / liter</p>
            </article>

            <article className="rounded-2xl border border-teal-100 bg-white p-3.5 shadow-sm">
              <span className="block text-[11px] font-medium uppercase text-slate-400">Maintenance</span>
              <p className="mt-1 text-2xl font-bold text-slate-800">
                {metrics.total_maintenance_records}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                ₱{Math.round(metrics.total_maintenance_cost).toLocaleString()}
              </p>
            </article>
          </div>

          {/* 12-Month Activity Chart / Visual */}
          <article className="rounded-2xl border border-teal-100 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">12-Month Vehicle Activity Trends</h3>
                <p className="text-xs text-slate-500">Monthly completed trips and kilometers traveled</p>
              </div>
              <div className="flex items-center gap-4 text-xs">
                <span className="flex items-center gap-1.5 text-slate-600">
                  <span className="h-3 w-3 rounded-sm bg-teal-600" /> Trips Completed
                </span>
              </div>
            </div>

            <div className="mt-4">
              <div className="grid grid-cols-12 gap-1.5 sm:gap-2">
                {monthlyActivity.map((month, idx) => {
                  const heightPct = Math.max(8, Math.round((month.trip_count / maxMonthTrips) * 100))
                  const isHovered = hoveredMonthIndex === idx

                  return (
                    <div
                      className="group flex flex-col items-center justify-end"
                      key={month.month_key}
                      onMouseEnter={() => setHoveredMonthIndex(idx)}
                      onMouseLeave={() => setHoveredMonthIndex(null)}
                    >
                      <div className="relative flex h-32 w-full items-end justify-center rounded-lg bg-slate-50 p-1 transition group-hover:bg-teal-50/50">
                        {isHovered && (
                          <div className="absolute -top-14 z-20 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-center text-[11px] text-white shadow-xl">
                            <p className="font-semibold">{month.month_label}</p>
                            <p className="text-teal-300">
                              {month.trip_count} trips ({month.distance_km} km)
                            </p>
                            {month.fuel_liters > 0 && <p className="text-[10px] text-slate-300">{month.fuel_liters} L fuel</p>}
                          </div>
                        )}
                        <div
                          className="w-full rounded-md bg-teal-600 transition-all duration-300 group-hover:bg-teal-700"
                          style={{ height: `${heightPct}%` }}
                        />
                      </div>
                      <span className="mt-1.5 text-[10px] font-medium text-slate-600">
                        {month.month_label.split(' ')[0]}
                      </span>
                      <span className="text-[10px] font-bold text-teal-800">{month.trip_count}</span>
                    </div>
                  )
                })}
              </div>
            </div>
          </article>

          {/* Detailed Navigation Tabs */}
          <article className="rounded-2xl border border-teal-100 bg-white shadow-sm">
            <div className="flex flex-wrap border-b border-slate-100 px-4 pt-3">
              {[
                { key: 'history', label: `Trip History (${tripHistory.length})` },
                { key: 'upcoming', label: `Scheduled (${upcomingTrips.length})` },
                { key: 'drivers', label: `Drivers (${driverBreakdown.length})` },
                { key: 'maintenance', label: `Maintenance Records (${maintenanceHistory.length})` },
                { key: 'fuel', label: `Fuel Logs (${fuelHistory.length})` },
                { key: 'safety', label: `Incidents (${incidents.length})` },
              ].map((tab) => (
                <button
                  className={`border-b-2 px-4 py-2.5 text-xs font-semibold transition ${
                    activeTab === tab.key
                      ? 'border-teal-700 text-teal-800'
                      : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800'
                  }`}
                  key={tab.key}
                  onClick={() => setActiveTab(tab.key as TabType)}
                  type="button"
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* TAB: TRIP HISTORY */}
            {activeTab === 'history' && (
              <div className="space-y-3 p-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <input
                    className="rounded-xl border border-teal-200 px-3 py-2 text-xs outline-none ring-teal-400 focus:ring-2 sm:w-80"
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder="Search ref, purpose, requester, or driver..."
                    value={historySearch}
                  />

                  <div className="flex items-center gap-2">
                    <label className="text-xs font-medium text-slate-500" htmlFor="status-filter">
                      Status:
                    </label>
                    <select
                      className="rounded-xl border border-teal-200 bg-white px-3 py-2 text-xs outline-none ring-teal-400 focus:ring-2"
                      id="status-filter"
                      onChange={(e) => setHistoryStatusFilter(e.target.value)}
                      value={historyStatusFilter}
                    >
                      <option value="all">All statuses</option>
                      <option value="completed">Completed</option>
                      <option value="active">Active</option>
                      <option value="approved">Approved</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-xl border border-slate-100">
                  <table className="min-w-full text-left text-xs">
                    <thead className="bg-teal-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                      <tr>
                        <th className="px-3 py-2.5">Ref / Requester</th>
                        <th className="px-3 py-2.5">Driver</th>
                        <th className="px-3 py-2.5">Purpose & Destination</th>
                        <th className="px-3 py-2.5">Date & Time</th>
                        <th className="px-3 py-2.5">Distance</th>
                        <th className="px-3 py-2.5">Fuel</th>
                        <th className="px-3 py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pagedHistory.length > 0 ? (
                        pagedHistory.map((trip) => (
                          <tr className="hover:bg-teal-50/30" key={trip.reservation_id}>
                            <td className="px-3 py-2.5">
                              <p className="font-semibold text-slate-900">{trip.reservation_no}</p>
                              <p className="text-slate-500">{trip.requester_name}</p>
                            </td>
                            <td className="px-3 py-2.5">
                              {trip.driver_name ? (
                                <span className="font-medium text-slate-800">{trip.driver_name}</span>
                              ) : (
                                <span className="text-slate-400 italic">No driver</span>
                              )}
                            </td>
                            <td className="px-3 py-2.5">
                              <p className="font-medium text-slate-800 line-clamp-1">{trip.purpose}</p>
                              <p className="text-slate-500 line-clamp-1">{trip.destination ?? '-'}</p>
                            </td>
                            <td className="px-3 py-2.5 text-slate-600">
                              <p>{formatDate(trip.start_at)}</p>
                              <p className="text-[11px] text-slate-400">{formatDateTime(trip.start_at).split(' ')[1]}</p>
                            </td>
                            <td className="px-3 py-2.5 font-medium text-slate-800">
                              {trip.distance_km ? `${trip.distance_km} km` : '-'}
                            </td>
                            <td className="px-3 py-2.5 text-slate-600">
                              {trip.fuel_used_liters ? `${trip.fuel_used_liters} L` : '-'}
                            </td>
                            <td className="px-3 py-2.5">
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                  statusTone[trip.status] ?? 'bg-slate-100 text-slate-700'
                                }`}
                              >
                                {formatLabel(trip.status)}
                              </span>
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td className="px-3 py-6 text-center text-slate-500" colSpan={7}>
                            No trip records match the criteria.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <Pagination
                  currentPage={historyPage}
                  onPageChange={setHistoryPage}
                  pageSize={historyPageSize}
                  totalItems={filteredHistory.length}
                />
              </div>
            )}

            {/* TAB: UPCOMING TRIPS */}
            {activeTab === 'upcoming' && (
              <div className="p-4">
                {upcomingTrips.length > 0 ? (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                    {upcomingTrips.map((uTrip) => (
                      <div
                        className="rounded-xl border border-sky-100 bg-sky-50/40 p-3.5 text-xs shadow-sm"
                        key={uTrip.reservation_id}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-sky-900">{uTrip.reservation_no}</span>
                          <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-semibold text-sky-800">
                            {formatLabel(uTrip.status)}
                          </span>
                        </div>
                        <p className="mt-2 font-medium text-slate-800">{uTrip.purpose}</p>
                        <p className="mt-0.5 text-slate-500">To: {uTrip.destination ?? 'Destination unspecified'}</p>
                        <div className="mt-3 border-t border-sky-100 pt-2 text-[11px] text-slate-600">
                          <p>
                            <strong>Schedule:</strong> {formatDateTime(uTrip.start_at)}
                          </p>
                          <p className="mt-0.5">
                            <strong>Driver:</strong> {uTrip.driver_name ?? 'Pending Assignment'}
                          </p>
                          <p className="mt-0.5">
                            <strong>Requester:</strong> {uTrip.requester_name}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="py-6 text-center text-xs text-slate-500">
                    No upcoming scheduled trips for this vehicle.
                  </p>
                )}
              </div>
            )}

            {/* TAB: DRIVERS BREAKDOWN */}
            {activeTab === 'drivers' && (
              <div className="space-y-4 p-4">
                {mostFrequentDriver && (
                  <div className="flex items-center gap-3 rounded-xl border border-teal-200 bg-teal-50/70 p-3 text-xs">
                    <span className="text-xl">⭐</span>
                    <div>
                      <span className="font-bold text-teal-900">
                        Primary Driver: {mostFrequentDriver.driver_name}
                      </span>
                      <p className="text-slate-600">
                        Has driven this vehicle for {mostFrequentDriver.trip_count} trips (
                        {mostFrequentDriver.percentage}% of all trips) covering{' '}
                        {mostFrequentDriver.total_distance_km.toLocaleString()} km.
                      </p>
                    </div>
                  </div>
                )}

                <div className="overflow-x-auto rounded-xl border border-slate-100">
                  <table className="min-w-full text-left text-xs">
                    <thead className="bg-teal-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                      <tr>
                        <th className="px-3 py-2.5">Driver</th>
                        <th className="px-3 py-2.5">Employee No</th>
                        <th className="px-3 py-2.5">Trips with Vehicle</th>
                        <th className="px-3 py-2.5">Distance (km)</th>
                        <th className="px-3 py-2.5">Share of Trips</th>
                        <th className="px-3 py-2.5">Last Driven</th>
                        <th className="px-3 py-2.5">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {driverBreakdown.map((d) => (
                        <tr className="hover:bg-teal-50/30" key={d.driver_id}>
                          <td className="px-3 py-2.5 font-semibold text-slate-900">{d.driver_name}</td>
                          <td className="px-3 py-2.5 text-slate-500">{d.employee_no ?? '-'}</td>
                          <td className="px-3 py-2.5 font-medium text-slate-800">
                            {d.trip_count} ({d.completed_count} completed)
                          </td>
                          <td className="px-3 py-2.5 font-medium text-slate-800">
                            {d.total_distance_km.toLocaleString()} km
                          </td>
                          <td className="px-3 py-2.5 text-slate-700">{d.percentage}%</td>
                          <td className="px-3 py-2.5 text-slate-500">
                            {d.last_driven_at ? formatDate(d.last_driven_at) : '-'}
                          </td>
                          <td className="px-3 py-2.5">
                            <Link
                              className="rounded-lg border border-teal-200 px-2 py-1 text-[11px] font-semibold text-teal-800 transition hover:bg-teal-50"
                              to={`/driver-profile?id=${d.driver_id}`}
                            >
                              View Driver →
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB: MAINTENANCE HISTORY */}
            {activeTab === 'maintenance' && (
              <div className="p-4">
                <div className="overflow-x-auto rounded-xl border border-slate-100">
                  <table className="min-w-full text-left text-xs">
                    <thead className="bg-teal-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                      <tr>
                        <th className="px-3 py-2.5">Service Date</th>
                        <th className="px-3 py-2.5">Type & Description</th>
                        <th className="px-3 py-2.5">Vendor</th>
                        <th className="px-3 py-2.5">Odometer</th>
                        <th className="px-3 py-2.5">Cost</th>
                        <th className="px-3 py-2.5">Next Service Due</th>
                        <th className="px-3 py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {maintenanceHistory.length > 0 ? (
                        maintenanceHistory.map((rec) => (
                          <tr className="hover:bg-teal-50/30" key={rec.id}>
                            <td className="px-3 py-2.5 font-medium text-slate-800">
                              {formatDate(rec.service_date)}
                            </td>
                            <td className="px-3 py-2.5">
                              <span className="font-semibold capitalize text-slate-900">
                                {rec.maintenance_type}
                              </span>
                              <p className="text-slate-500 line-clamp-1">{rec.description}</p>
                            </td>
                            <td className="px-3 py-2.5 text-slate-600">{rec.vendor ?? '-'}</td>
                            <td className="px-3 py-2.5 text-slate-800">
                              {rec.odometer_km ? `${Number(rec.odometer_km).toLocaleString()} km` : '-'}
                            </td>
                            <td className="px-3 py-2.5 font-medium text-slate-800">
                              {rec.cost ? `₱${Number(rec.cost).toLocaleString()}` : '-'}
                            </td>
                            <td className="px-3 py-2.5 text-slate-600">
                              {rec.next_service_date && <p>Date: {formatDate(rec.next_service_date)}</p>}
                              {rec.next_service_odometer_km && (
                                <p>Odo: {Number(rec.next_service_odometer_km).toLocaleString()} km</p>
                              )}
                              {!rec.next_service_date && !rec.next_service_odometer_km && '-'}
                            </td>
                            <td className="px-3 py-2.5">
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                  statusTone[rec.status] ?? 'bg-slate-100 text-slate-700'
                                }`}
                              >
                                {rec.status}
                              </span>
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td className="px-3 py-6 text-center text-slate-500" colSpan={7}>
                            No maintenance records on file for this vehicle.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB: FUEL LOGS */}
            {activeTab === 'fuel' && (
              <div className="p-4">
                <div className="overflow-x-auto rounded-xl border border-slate-100">
                  <table className="min-w-full text-left text-xs">
                    <thead className="bg-teal-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                      <tr>
                        <th className="px-3 py-2.5">Date Fueled</th>
                        <th className="px-3 py-2.5">Liters</th>
                        <th className="px-3 py-2.5">Unit Price</th>
                        <th className="px-3 py-2.5">Total Cost</th>
                        <th className="px-3 py-2.5">Station</th>
                        <th className="px-3 py-2.5">Odometer</th>
                        <th className="px-3 py-2.5">Recorded By</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {fuelHistory.length > 0 ? (
                        fuelHistory.map((fl) => (
                          <tr className="hover:bg-teal-50/30" key={fl.id}>
                            <td className="px-3 py-2.5 font-medium text-slate-800">
                              {formatDateTime(fl.fueled_at)}
                            </td>
                            <td className="px-3 py-2.5 font-semibold text-slate-900">{fl.liters} L</td>
                            <td className="px-3 py-2.5 text-slate-600">
                              {fl.unit_price ? `₱${fl.unit_price}` : '-'}
                            </td>
                            <td className="px-3 py-2.5 font-semibold text-slate-900">
                              {fl.total_cost ? `₱${Number(fl.total_cost).toLocaleString()}` : '-'}
                            </td>
                            <td className="px-3 py-2.5 text-slate-600">{fl.fuel_station ?? '-'}</td>
                            <td className="px-3 py-2.5 text-slate-800">
                              {fl.odometer_km ? `${Number(fl.odometer_km).toLocaleString()} km` : '-'}
                            </td>
                            <td className="px-3 py-2.5 text-slate-500">{fl.recorded_by_name ?? '-'}</td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td className="px-3 py-6 text-center text-slate-500" colSpan={7}>
                            No fuel log entries on file for this vehicle.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB: SAFETY & INCIDENTS */}
            {activeTab === 'safety' && (
              <div className="p-4">
                {incidents.length > 0 ? (
                  <div className="space-y-3">
                    {incidents.map((inc) => (
                      <div
                        className="rounded-xl border border-rose-200 bg-rose-50/60 p-4 text-xs shadow-sm"
                        key={inc.reservation_id}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-rose-900">{inc.reservation_no}</span>
                          <span className="text-[11px] text-slate-500">
                            {formatDateTime(inc.start_at)}
                          </span>
                        </div>
                        <p className="mt-1 font-semibold text-slate-800">Driver: {inc.driver_name ?? 'N/A'}</p>
                        <div className="mt-2 rounded-lg bg-white p-3 text-slate-700">
                          <p className="font-medium text-rose-800">Incident Details:</p>
                          <p className="mt-1">{inc.incident_report}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="py-8 text-center text-xs text-slate-500">
                    <span className="text-2xl">🛡️</span>
                    <p className="mt-2 font-medium text-emerald-700">Clean Safety Record</p>
                    <p className="text-slate-400">No trip incidents have been reported for this vehicle.</p>
                  </div>
                )}
              </div>
            )}
          </article>
        </>
      ) : null}
    </div>
  )
}

export default VehicleProfilePage
