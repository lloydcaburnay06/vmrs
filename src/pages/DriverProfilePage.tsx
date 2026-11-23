import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import Pagination from '../components/Pagination'
import { apiBasePrefix } from '../config'
import type {
  AuthUser,
  DriverOptionItem,
  DriverProfileResponseData,
  DriverTripActivity,
} from '../types'
import { formatDate, formatDateTime } from '../utils/dateTime'

type TabType = 'history' | 'upcoming' | 'vehicles' | 'shifts' | 'safety'

function DriverProfilePage({ currentUser }: { currentUser: AuthUser }) {
  const [searchParams, setSearchParams] = useSearchParams()
  const queryDriverId = searchParams.get('id')

  const [profileData, setProfileData] = useState<DriverProfileResponseData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [activeTab, setActiveTab] = useState<TabType>('history')
  const [historySearch, setHistorySearch] = useState('')
  const [historyStatusFilter, setHistoryStatusFilter] = useState<string>('all')
  const [historyPage, setHistoryPage] = useState(1)
  const [hoveredMonthIndex, setHoveredMonthIndex] = useState<number | null>(null)

  const canManageAny = currentUser.role === 'admin' || currentUser.role === 'manager' || currentUser.role === 'cao'
  const isDriverUser = currentUser.role === 'driver'

  const loadProfile = async (driverId?: string | number | null) => {
    setLoading(true)
    setError('')

    try {
      const url = new URL(`${apiBasePrefix}/api/drivers/profile`, window.location.origin)
      if (driverId) {
        url.searchParams.set('id', String(driverId))
      }

      const response = await fetch(url.toString())

      if (!response.ok) {
        if (response.status === 403) {
          setError('You do not have permission to view driver profile analytics.')
        } else if (response.status === 404) {
          setError('Driver profile not found.')
        } else {
          setError('Failed to load driver profile data.')
        }
        setProfileData(null)
        setLoading(false)
        return
      }

      const payload = (await response.json()) as { data: DriverProfileResponseData }
      setProfileData(payload.data)

      // If URL didn't have ID and we loaded a driver, sync the URL if user is manager/admin/cao
      if (!driverId && payload.data.driver?.id && canManageAny) {
        setSearchParams({ id: String(payload.data.driver.id) }, { replace: true })
      }
    } catch {
      setError('Unable to connect to driver profile endpoints.')
      setProfileData(null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadProfile(queryDriverId).catch(() => setLoading(false))
  }, [queryDriverId])

  const handleSelectDriver = (id: number) => {
    setSearchParams({ id: String(id) })
  }

  const driver = profileData?.driver
  const metrics = profileData?.metrics
  const monthlyTrips = profileData?.monthly_trips ?? []
  const mostDrivenVehicle = profileData?.most_driven_vehicle
  const vehicleBreakdown = profileData?.vehicle_breakdown ?? []
  const tripHistory = profileData?.trip_history ?? []
  const upcomingTrips = profileData?.upcoming_trips ?? []
  const recentShifts = profileData?.recent_shifts ?? []
  const driverOptions = profileData?.driver_options ?? []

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
        trip.vehicle_name,
        trip.vehicle_code,
        trip.plate_no,
        trip.requester_name,
      ].some((val) => val.toLowerCase().includes(needle))
    })
  }, [historySearch, historyStatusFilter, tripHistory])

  const pageSize = 10
  const pagedHistory = useMemo(() => {
    const start = (historyPage - 1) * pageSize
    return filteredHistory.slice(start, start + pageSize)
  }, [filteredHistory, historyPage])

  // Monthly Travels Chart Calculations
  const maxMonthTrips = useMemo(() => {
    const max = Math.max(...monthlyTrips.map((m) => m.trip_count), 0)
    return max === 0 ? 5 : Math.ceil(max * 1.2)
  }, [monthlyTrips])

  const peakMonth = useMemo(() => {
    if (monthlyTrips.length === 0) return null
    return monthlyTrips.reduce((peak, curr) => (curr.trip_count > peak.trip_count ? curr : peak))
  }, [monthlyTrips])

  const averageMonthlyTrips = useMemo(() => {
    if (monthlyTrips.length === 0) return 0
    const total = monthlyTrips.reduce((acc, curr) => acc + curr.trip_count, 0)
    return (total / monthlyTrips.length).toFixed(1)
  }, [monthlyTrips])

  // Incidents history
  const incidentTrips = useMemo(() => {
    return tripHistory.filter((t) => t.incident_report && t.incident_report.trim() !== '')
  }, [tripHistory])

  return (
    <div className="space-y-6 pb-12">
      {/* Top Bar: Navigation & Driver Selector */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Link
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-teal-200 bg-white text-teal-800 transition hover:bg-teal-50"
            title="Back to Drivers"
            to="/drivers"
          >
            <svg aria-hidden="true" className="h-4 w-4" fill="none" viewBox="0 0 24 24">
              <path d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
            </svg>
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-semibold text-teal-800">
                Driver Analytics
              </span>
              {isDriverUser ? (
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                  Your Personal Profile
                </span>
              ) : null}
            </div>
            <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
              {loading ? 'Loading Profile...' : driver ? `${driver.full_name}'s Profile` : 'Driver Profile'}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Driver Switcher for Admin / Manager / CAO */}
          {canManageAny && driverOptions.length > 0 ? (
            <div className="flex items-center gap-2">
              <label className="text-xs font-medium text-slate-600" htmlFor="driver-select">
                Driver:
              </label>
              <select
                className="rounded-xl border border-teal-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 shadow-sm outline-none ring-teal-400 focus:ring"
                id="driver-select"
                onChange={(e) => handleSelectDriver(Number(e.target.value))}
                value={driver?.id ?? ''}
              >
                {driverOptions.map((opt: DriverOptionItem) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.name} ({opt.assignment_type})
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <button
            className="flex items-center gap-1.5 rounded-xl border border-teal-200 bg-white px-3 py-1.5 text-xs font-medium text-teal-800 transition hover:bg-teal-50"
            onClick={() => loadProfile(queryDriverId)}
            type="button"
          >
            <svg aria-hidden="true" className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24">
              <path d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
            </svg>
            Refresh
          </button>

          <button
            className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-teal-700 to-cyan-700 px-3 py-1.5 text-xs font-medium text-white shadow-sm transition hover:brightness-110"
            onClick={() => window.print()}
            type="button"
          >
            <svg aria-hidden="true" className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24">
              <path d="M6.72 13.829c-.24.03-.48.062-.72.096m.72-.096a42.415 42.415 0 0 1 10.56 0m-10.56 0L6.34 18m10.94-4.171c.24.03.48.062.72.096m-.72-.096L17.66 18m0 0 .229 2.523a1.125 1.125 0 0 1-1.12 1.227H7.231c-.662 0-1.18-.568-1.12-1.227L6.34 18m11.318 0h1.091A2.25 2.25 0 0 0 21 15.75V9.456c0-1.081-.768-2.015-1.837-2.175a48.055 48.055 0 0 0-1.913-.247M6.34 18H5.25A2.25 2.25 0 0 1 3 15.75V9.456c0-1.081.768-2.015 1.837-2.175a48.041 48.041 0 0 1 1.913-.247m10.5 0a48.536 48.536 0 0 0-10.5 0m10.5 0V3.375c0-.621-.504-1.125-1.125-1.125h-8.25c-.621 0-1.125.504-1.125 1.125v3.659M18 10.5h.008v.008H18V10.5Zm-3 0h.008v.008H15V10.5Z" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
            </svg>
            Print Report
          </button>
        </div>
      </div>

      {error ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700">
          {error}
        </div>
      ) : null}

      {/* Driver Header Profile Card */}
      {driver ? (
        <div className="relative overflow-hidden rounded-3xl border border-teal-100 bg-gradient-to-br from-slate-900 via-teal-950 to-slate-900 p-6 text-white shadow-xl">
          <div className="absolute right-0 top-0 -mr-16 -mt-16 h-64 w-64 rounded-full bg-teal-500/10 blur-3xl pointer-events-none" />
          <div className="absolute bottom-0 left-1/3 -mb-16 h-64 w-64 rounded-full bg-cyan-500/10 blur-3xl pointer-events-none" />

          <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            {/* Left: Driver Identity */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-5">
              <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-tr from-teal-500 to-cyan-400 text-2xl font-bold text-white shadow-lg shadow-teal-900/40">
                {driver.first_name.charAt(0)}
                {driver.last_name.charAt(0)}
              </div>

              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
                    {driver.full_name}
                  </h2>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wider ${
                      driver.status === 'active'
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                        : 'bg-amber-500/20 text-amber-300 border border-amber-400/30'
                    }`}
                  >
                    {driver.status}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wider ${
                      driver.assignment_type === 'ambulance'
                        ? 'bg-red-500/20 text-red-300 border border-red-400/30'
                        : 'bg-blue-500/20 text-blue-300 border border-blue-400/30'
                    }`}
                  >
                    {driver.assignment_type === 'ambulance' ? 'Ambulance Driver' : 'Admin Transport'}
                  </span>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-300">
                  <span className="flex items-center gap-1.5">
                    <svg aria-hidden="true" className="h-4 w-4 text-teal-400" fill="none" viewBox="0 0 24 24">
                      <path d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
                    </svg>
                    Employee ID: <strong className="text-white">{driver.employee_no ?? 'N/A'}</strong>
                  </span>

                  <span className="flex items-center gap-1.5">
                    <svg aria-hidden="true" className="h-4 w-4 text-teal-400" fill="none" viewBox="0 0 24 24">
                      <path d="M21.75 6.75v10.5a2.25 2.25 0 0 1-2.25 2.25h-15a2.25 2.25 0 0 1-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25m19.5 0v.243a2.25 2.25 0 0 1-1.07 1.916l-7.5 4.615a2.25 2.25 0 0 1-2.36 0L3.32 8.91a2.25 2.25 0 0 1-1.07-1.916V6.75" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
                    </svg>
                    {driver.email}
                  </span>

                  {driver.phone ? (
                    <span className="flex items-center gap-1.5">
                      <svg aria-hidden="true" className="h-4 w-4 text-teal-400" fill="none" viewBox="0 0 24 24">
                        <path d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 0 0 2.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 0 1-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 0 0-1.091-.852H4.5A2.25 2.25 0 0 0 2.25 4.5v2.25Z" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
                      </svg>
                      {driver.phone}
                    </span>
                  ) : null}
                </div>
              </div>
            </div>

            {/* Right: Driver License Card */}
            <div className="flex flex-col sm:flex-row gap-3 rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-sm">
              <div className="space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-teal-300">
                  Driver's License Info
                </p>
                <p className="font-mono text-base font-bold text-white tracking-wide">
                  {driver.dl_id_number ?? 'No DL on record'}
                </p>
                <div className="flex items-center gap-2 pt-1">
                  <span className="text-xs text-slate-300">
                    Expires: {driver.license_expiry ? formatDate(driver.license_expiry) : 'N/A'}
                  </span>
                  {driver.license_status === 'valid' ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                      Valid ({driver.days_to_license_expiry}d left)
                    </span>
                  ) : driver.license_status === 'expiring_soon' ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[11px] font-medium text-amber-300">
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse" />
                      Expiring soon ({driver.days_to_license_expiry}d)
                    </span>
                  ) : driver.license_status === 'expired' ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-red-500/20 px-2 py-0.5 text-[11px] font-medium text-red-300">
                      <span className="h-1.5 w-1.5 rounded-full bg-red-400" />
                      Expired
                    </span>
                  ) : null}
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* KPI Metrics Cards Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {/* Card 1: Total Trips */}
        <div className="rounded-2xl border border-teal-100 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Trips
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <svg aria-hidden="true" className="h-4 w-4" fill="none" viewBox="0 0 24 24">
                <path d="M8.25 18.75a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 0 1-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m3 0h1.125c.621 0 1.129-.504 1.09-1.124a17.902 17.902 0 0 0-3.213-9.193 2.056 2.056 0 0 0-1.58-.86H14.25M16.5 18.75h-2.25m0-11.25V3.75m0 3.75h-4.5m4.5 0v3m-4.5-3V3.75m0 3.75H4.875c-.621 0-1.125.504-1.125 1.125v4.5m0 0h14.25" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
              </svg>
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {loading ? '--' : metrics?.total_trips ?? 0}
          </p>
          <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500">
            <span className="text-emerald-700 font-semibold">{metrics?.completed_trips ?? 0} completed</span>
            <span>•</span>
            <span className="text-cyan-700 font-semibold">{metrics?.scheduled_trips ?? 0} scheduled</span>
          </div>
        </div>

        {/* Card 2: Travels This Month */}
        <div className="rounded-2xl border border-cyan-100 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wider text-cyan-800">
              This Month
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-50 text-cyan-700">
              <svg aria-hidden="true" className="h-4 w-4" fill="none" viewBox="0 0 24 24">
                <path d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
              </svg>
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {loading ? '--' : metrics?.trips_this_month ?? 0}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Last month: <span className="font-semibold">{metrics?.trips_last_month ?? 0} travels</span>
          </p>
        </div>

        {/* Card 3: Total Distance Traveled */}
        <div className="rounded-2xl border border-teal-100 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Distance
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <svg aria-hidden="true" className="h-4 w-4" fill="none" viewBox="0 0 24 24">
                <path d="M9 6.75V15m6-6v8.25m.503 3.498 4.875-2.437c.381-.19.622-.58.622-1.006V4.82c0-.836-.88-1.38-1.628-1.006l-3.869 1.934a1.12 1.12 0 0 1-1.006 0L9.503 3.814a1.12 1.12 0 0 0-1.006 0L3.622 5.748A1.125 1.125 0 0 0 3 6.754v11.535c0 .837.88 1.38 1.628 1.007l3.869-1.935a1.12 1.12 0 0 1 1.006 0l4.994 2.497c.317.158.69.158 1.006 0Z" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
              </svg>
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {loading ? '--' : `${(metrics?.total_distance_km ?? 0).toLocaleString()} km`}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Avg: <span className="font-semibold">{metrics?.average_distance_km ?? 0} km</span>/trip
          </p>
        </div>

        {/* Card 4: Most Driven Vehicle */}
        <div className="rounded-2xl border border-amber-100 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wider text-amber-800">
              Top Vehicle
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
              <svg aria-hidden="true" className="h-4 w-4" fill="none" viewBox="0 0 24 24">
                <path d="M11.48 3.499a.562.562 0 0 1 1.04 0l2.125 5.111a.563.563 0 0 0 .475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 0 0-.182.557l1.285 5.385a.562.562 0 0 1-.84.61l-4.725-2.885a.562.562 0 0 0-.586 0L6.982 20.54a.562.562 0 0 1-.84-.61l1.285-5.386a.562.562 0 0 0-.182-.557l-4.204-3.602a.562.562 0 0 1 .321-.988l5.518-.442a.563.563 0 0 0 .475-.345L11.48 3.5Z" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
              </svg>
            </div>
          </div>
          <p className="mt-2 truncate text-base font-bold text-slate-900" title={mostDrivenVehicle ? mostDrivenVehicle.vehicle_name : 'None'}>
            {loading ? '--' : mostDrivenVehicle ? mostDrivenVehicle.vehicle_name : 'None yet'}
          </p>
          <p className="mt-1 truncate text-[11px] text-slate-500">
            {mostDrivenVehicle ? `${mostDrivenVehicle.plate_no} (${mostDrivenVehicle.trip_count} trips • ${mostDrivenVehicle.percentage}%)` : 'No travels logged'}
          </p>
        </div>

        {/* Card 5: Fuel & Road Hours */}
        <div className="rounded-2xl border border-blue-100 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wider text-blue-800">
              Fuel & Hours
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
              <svg aria-hidden="true" className="h-4 w-4" fill="none" viewBox="0 0 24 24">
                <path d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
              </svg>
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {loading ? '--' : `${metrics?.total_travel_hours ?? 0} hrs`}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Fuel: <span className="font-semibold">{metrics?.total_fuel_liters ?? 0} L</span> logged
          </p>
        </div>

        {/* Card 6: Safety & Incident Record */}
        <div className="rounded-2xl border border-emerald-100 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-800">
              Safety Record
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <svg aria-hidden="true" className="h-4 w-4" fill="none" viewBox="0 0 24 24">
                <path d="M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
              </svg>
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {loading ? '--' : (metrics?.total_incidents ?? 0) === 0 ? 'Clean' : `${metrics?.total_incidents} Incidents`}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {(metrics?.total_incidents ?? 0) === 0 ? (
              <span className="font-semibold text-emerald-700">0 reported incidents</span>
            ) : (
              <span className="font-semibold text-amber-700">Review incident logs</span>
            )}
          </p>
        </div>
      </div>

      {/* Analytics Visualizations: Monthly Travels Chart & Vehicle Distribution */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Monthly Travels Chart (7 Cols) */}
        <div className="rounded-3xl border border-teal-100 bg-white p-5 shadow-sm lg:col-span-7">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">Travel Volume Analytics</p>
              <h3 className="text-base font-bold text-slate-900">Number of Travels Per Month (Past 12 Months)</h3>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-500">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-teal-600" /> Total Travels
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" /> Completed
              </span>
            </div>
          </div>

          <div className="mt-4">
            {/* SVG Column / Bar Chart */}
            <div className="relative h-64 w-full">
              <svg className="h-full w-full overflow-visible" preserveAspectRatio="none" viewBox="0 0 600 200">
                {/* Horizontal grid lines */}
                {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                  const y = 170 - ratio * 150
                  const label = Math.round(ratio * maxMonthTrips)
                  return (
                    <g key={ratio}>
                      <line
                        stroke="#f1f5f9"
                        strokeDasharray="4 4"
                        strokeWidth="1"
                        x1="30"
                        x2="590"
                        y1={y}
                        y2={y}
                      />
                      <text
                        fill="#94a3b8"
                        fontSize="10"
                        textAnchor="end"
                        x="24"
                        y={y + 3}
                      >
                        {label}
                      </text>
                    </g>
                  )
                })}

                {/* Bars for each month */}
                {monthlyTrips.map((m, idx) => {
                  const barWidth = 32
                  const groupWidth = 560 / monthlyTrips.length
                  const x = 35 + idx * groupWidth + (groupWidth - barWidth) / 2
                  const totalHeight = (m.trip_count / maxMonthTrips) * 150
                  const completedHeight = (m.completed_count / maxMonthTrips) * 150
                  const isHovered = hoveredMonthIndex === idx
                  const isPeak = peakMonth && peakMonth.month_key === m.month_key && m.trip_count > 0

                  return (
                    <g
                      className="cursor-pointer transition-all duration-150"
                      key={m.month_key}
                      onMouseEnter={() => setHoveredMonthIndex(idx)}
                      onMouseLeave={() => setHoveredMonthIndex(null)}
                    >
                      {/* Background highlight pill on hover */}
                      {isHovered ? (
                        <rect
                          className="animate-fade-in"
                          fill="#f0fdfa"
                          height="165"
                          rx="6"
                          width={groupWidth - 4}
                          x={35 + idx * groupWidth + 2}
                          y="10"
                        />
                      ) : null}

                      {/* Total Trips Bar (Back) */}
                      <rect
                        className="transition-all duration-300"
                        fill={isPeak ? '#0d9488' : isHovered ? '#0f766e' : '#14b8a6'}
                        height={Math.max(totalHeight, m.trip_count > 0 ? 4 : 0)}
                        rx="4"
                        width={barWidth}
                        x={x}
                        y={170 - totalHeight}
                      />

                      {/* Completed Trips Bar (Front overlap / accent) */}
                      {m.completed_count > 0 ? (
                        <rect
                          className="transition-all duration-300"
                          fill="#10b981"
                          height={Math.max(completedHeight, 4)}
                          rx="4"
                          width={barWidth}
                          x={x}
                          y={170 - completedHeight}
                        />
                      ) : null}

                      {/* Value label on top of bar */}
                      {m.trip_count > 0 ? (
                        <text
                          className="font-bold"
                          fill={isHovered ? '#0f766e' : '#475569'}
                          fontSize="10"
                          textAnchor="middle"
                          x={x + barWidth / 2}
                          y={165 - totalHeight}
                        >
                          {m.trip_count}
                        </text>
                      ) : null}

                      {/* X-axis Month Label */}
                      <text
                        className="transition-colors"
                        fill={isHovered ? '#0f766e' : '#64748b'}
                        fontSize="10"
                        fontWeight={isHovered ? '600' : 'normal'}
                        textAnchor="middle"
                        x={x + barWidth / 2}
                        y="188"
                      >
                        {m.month_label.split(' ')[0]}
                      </text>
                    </g>
                  )
                })}
              </svg>
            </div>

            {/* Hover Tooltip or Trend Summary */}
            <div className="mt-3 flex flex-wrap items-center justify-between rounded-2xl bg-slate-50 px-4 py-3 text-xs text-slate-600">
              {hoveredMonthIndex !== null && monthlyTrips[hoveredMonthIndex] ? (
                <div className="flex flex-wrap items-center gap-4">
                  <span className="font-semibold text-slate-900">
                    {monthlyTrips[hoveredMonthIndex].month_label}:
                  </span>
                  <span>
                    Total: <strong className="text-teal-800">{monthlyTrips[hoveredMonthIndex].trip_count}</strong> travels
                  </span>
                  <span>
                    Completed: <strong className="text-emerald-700">{monthlyTrips[hoveredMonthIndex].completed_count}</strong>
                  </span>
                  <span>
                    Distance: <strong className="text-slate-800">{monthlyTrips[hoveredMonthIndex].distance_km} km</strong>
                  </span>
                  <span>
                    Fuel: <strong className="text-slate-800">{monthlyTrips[hoveredMonthIndex].fuel_liters} L</strong>
                  </span>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-5">
                  <span>
                    Avg/Month: <strong className="text-slate-900">{averageMonthlyTrips} trips</strong>
                  </span>
                  {peakMonth && peakMonth.trip_count > 0 ? (
                    <span className="flex items-center gap-1 text-teal-800">
                      <span className="h-2 w-2 rounded-full bg-teal-500" />
                      Peak Month: <strong>{peakMonth.month_label} ({peakMonth.trip_count} travels)</strong>
                    </span>
                  ) : null}
                  <span className="text-slate-400">Hover over any column for monthly metrics</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Most Driven Vehicle & Fleet Utilization Breakdown (5 Cols) */}
        <div className="flex flex-col rounded-3xl border border-teal-100 bg-white p-5 shadow-sm lg:col-span-5">
          <div className="border-b border-slate-100 pb-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">Vehicle Assignment Breakdown</p>
            <h3 className="text-base font-bold text-slate-900">Most Driven Vehicles</h3>
          </div>

          {/* Featured Most Driven Vehicle Card */}
          {mostDrivenVehicle ? (
            <div className="mt-4 rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50/60 to-orange-50/40 p-4">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-tr from-amber-400 to-orange-400 text-white shadow-md shadow-amber-900/10">
                  <svg aria-hidden="true" className="h-6 w-6" fill="none" viewBox="0 0 24 24">
                    <path d="M8.25 18.75a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 0 1-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m3 0h1.125c.621 0 1.129-.504 1.09-1.124a17.902 17.902 0 0 0-3.213-9.193 2.056 2.056 0 0 0-1.58-.86H14.25M16.5 18.75h-2.25m0-11.25V3.75m0 3.75h-4.5m4.5 0v3m-4.5-3V3.75m0 3.75H4.875c-.621 0-1.125.504-1.125 1.125v4.5m0 0h14.25" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
                  </svg>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-white uppercase tracking-wider">
                      #1 Most Driven
                    </span>
                    <span className="text-xs font-semibold text-amber-900">{mostDrivenVehicle.percentage}% of all travels</span>
                  </div>
                  <h4 className="mt-1 truncate text-sm font-bold text-slate-900">
                    {mostDrivenVehicle.vehicle_name}
                  </h4>
                  <p className="text-xs text-slate-600">
                    Plate: <strong className="font-mono">{mostDrivenVehicle.plate_no}</strong> ({mostDrivenVehicle.vehicle_code})
                  </p>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-amber-200/60 pt-3 text-center text-xs">
                <div className="rounded-xl bg-white/80 p-2">
                  <span className="block text-[10px] uppercase tracking-wider text-slate-500">Trip Count</span>
                  <span className="font-bold text-slate-900">{mostDrivenVehicle.trip_count} travels</span>
                </div>
                <div className="rounded-xl bg-white/80 p-2">
                  <span className="block text-[10px] uppercase tracking-wider text-slate-500">Distance Logged</span>
                  <span className="font-bold text-slate-900">{mostDrivenVehicle.total_distance_km} km</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-4 rounded-2xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-400">
              No vehicle trips logged for this driver yet.
            </div>
          )}

          {/* All Vehicles Breakdown List */}
          <div className="mt-4 flex-1 space-y-3 overflow-y-auto max-h-56 pr-1">
            <p className="text-xs font-semibold text-slate-700">Fleet Vehicles Operated ({vehicleBreakdown.length})</p>
            {vehicleBreakdown.map((veh, index) => (
              <div
                className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 transition hover:bg-slate-100/80"
                key={veh.vehicle_id}
              >
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[10px] font-bold text-slate-700">
                      {index + 1}
                    </span>
                    <span className="truncate font-semibold text-slate-900">{veh.vehicle_name}</span>
                    <span className="font-mono text-[11px] text-slate-500">{veh.plate_no}</span>
                  </div>
                  <span className="shrink-0 font-bold text-teal-800">{veh.trip_count} trips ({veh.percentage}%)</span>
                </div>

                {/* Progress bar */}
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-teal-500 to-cyan-500"
                    style={{ width: `${Math.max(veh.percentage, 4)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Activities & History Tabs */}
      <div className="rounded-3xl border border-teal-100 bg-white shadow-sm overflow-hidden">
        {/* Tab Headers */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-slate-50/70 px-4 pt-3 sm:px-6">
          <button
            className={`flex items-center gap-2 border-b-2 px-4 py-3 text-xs font-semibold transition ${
              activeTab === 'history'
                ? 'border-teal-700 text-teal-800'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
            onClick={() => setActiveTab('history')}
            type="button"
          >
            <svg aria-hidden="true" className="h-4 w-4" fill="none" viewBox="0 0 24 24">
              <path d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
            </svg>
            Travel & Trip History ({tripHistory.length})
          </button>

          <button
            className={`flex items-center gap-2 border-b-2 px-4 py-3 text-xs font-semibold transition ${
              activeTab === 'upcoming'
                ? 'border-teal-700 text-teal-800'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
            onClick={() => setActiveTab('upcoming')}
            type="button"
          >
            <svg aria-hidden="true" className="h-4 w-4" fill="none" viewBox="0 0 24 24">
              <path d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
            </svg>
            Upcoming Travels ({upcomingTrips.length})
          </button>

          <button
            className={`flex items-center gap-2 border-b-2 px-4 py-3 text-xs font-semibold transition ${
              activeTab === 'shifts'
                ? 'border-teal-700 text-teal-800'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
            onClick={() => setActiveTab('shifts')}
            type="button"
          >
            <svg aria-hidden="true" className="h-4 w-4" fill="none" viewBox="0 0 24 24">
              <path d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 0 0 2.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 0 0-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 0 0 .75-.75 2.25 2.25 0 0 0-.1-.664m-5.8 0A2.251 2.251 0 0 1 13.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25Z" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
            </svg>
            Duty Shifts ({recentShifts.length})
          </button>

          <button
            className={`flex items-center gap-2 border-b-2 px-4 py-3 text-xs font-semibold transition ${
              activeTab === 'safety'
                ? 'border-teal-700 text-teal-800'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
            onClick={() => setActiveTab('safety')}
            type="button"
          >
            <svg aria-hidden="true" className="h-4 w-4" fill="none" viewBox="0 0 24 24">
              <path d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
            </svg>
            Incidents & Safety ({incidentTrips.length})
          </button>
        </div>

        {/* Tab Content 1: Trip History */}
        {activeTab === 'history' ? (
          <div className="p-4 sm:p-6">
            {/* Filter / Search Bar */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-1 items-center gap-2">
                <input
                  className="w-full max-w-sm rounded-xl border border-teal-200 px-3.5 py-2 text-xs outline-none ring-teal-400 focus:ring"
                  onChange={(e) => {
                    setHistorySearch(e.target.value)
                    setHistoryPage(1)
                  }}
                  placeholder="Search destination, vehicle, reservation..."
                  value={historySearch}
                />
                <select
                  className="rounded-xl border border-teal-200 px-3 py-2 text-xs outline-none ring-teal-400 focus:ring"
                  onChange={(e) => {
                    setHistoryStatusFilter(e.target.value)
                    setHistoryPage(1)
                  }}
                  value={historyStatusFilter}
                >
                  <option value="all">All Statuses</option>
                  <option value="completed">Completed</option>
                  <option value="active">Active</option>
                  <option value="approved">Approved (Scheduled)</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>

              <span className="text-xs text-slate-500">
                Showing {filteredHistory.length} travels
              </span>
            </div>

            {/* Trip History Table */}
            <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-100">
              <table className="min-w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Reservation / Trip #</th>
                    <th className="px-4 py-3">Travel Date / Time</th>
                    <th className="px-4 py-3">Vehicle</th>
                    <th className="px-4 py-3">Destination & Purpose</th>
                    <th className="px-4 py-3">Requester</th>
                    <th className="px-4 py-3">Distance & Fuel</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedHistory.length === 0 ? (
                    <tr>
                      <td className="px-4 py-8 text-center text-slate-400" colSpan={7}>
                        No travel history records found matching criteria.
                      </td>
                    </tr>
                  ) : (
                    pagedHistory.map((trip: DriverTripActivity) => (
                      <tr className="transition hover:bg-teal-50/40" key={trip.reservation_id}>
                        <td className="px-4 py-3 font-mono font-semibold text-teal-800">
                          {trip.reservation_no}
                        </td>
                        <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                          {formatDateTime(trip.check_out_at ?? trip.actual_start_at ?? trip.scheduled_start_at)}
                        </td>
                        <td className="px-4 py-3">
                          <span className="block font-semibold text-slate-900">{trip.vehicle_name}</span>
                          <span className="font-mono text-[11px] text-slate-500">{trip.plate_no}</span>
                        </td>
                        <td className="px-4 py-3 max-w-xs">
                          <span className="block truncate font-medium text-slate-900">
                            {trip.destination || 'No destination specified'}
                          </span>
                          <span className="block truncate text-[11px] text-slate-500">{trip.purpose}</span>
                        </td>
                        <td className="px-4 py-3 text-slate-700">{trip.requester_name}</td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {trip.distance_km ? (
                            <span className="font-semibold text-slate-900">{trip.distance_km} km</span>
                          ) : (
                            <span className="text-slate-400">-- km</span>
                          )}
                          {trip.fuel_used_liters ? (
                            <span className="block text-[11px] text-slate-500">{trip.fuel_used_liters} L</span>
                          ) : null}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                              trip.status === 'completed'
                                ? 'bg-emerald-100 text-emerald-800'
                                : trip.status === 'active'
                                ? 'bg-cyan-100 text-cyan-800'
                                : trip.status === 'approved'
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {trip.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {filteredHistory.length > pageSize ? (
              <Pagination
                currentPage={historyPage}
                onPageChange={setHistoryPage}
                pageSize={pageSize}
                totalItems={filteredHistory.length}
              />
            ) : null}
          </div>
        ) : null}

        {/* Tab Content 2: Upcoming Travels */}
        {activeTab === 'upcoming' ? (
          <div className="p-4 sm:p-6">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-4">
              Scheduled & Active Assignments ({upcomingTrips.length})
            </h4>

            {upcomingTrips.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
                No upcoming travel assignments currently scheduled for this driver.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {upcomingTrips.map((up) => (
                  <div
                    className="rounded-2xl border border-teal-100 bg-gradient-to-br from-white to-teal-50/30 p-4 shadow-sm"
                    key={up.reservation_id}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-teal-800">{up.reservation_no}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                          up.status === 'active'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-blue-100 text-blue-800'
                        }`}
                      >
                        {up.status}
                      </span>
                    </div>

                    <h5 className="mt-2 text-sm font-bold text-slate-900">{up.destination || 'Unspecified Destination'}</h5>
                    <p className="text-xs text-slate-600 mt-0.5">{up.purpose}</p>

                    <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-600">
                      <p className="flex items-center gap-1.5">
                        <span className="text-slate-400">Time:</span>
                        <strong className="text-slate-800">{formatDateTime(up.start_at)}</strong>
                      </p>
                      <p className="flex items-center gap-1.5">
                        <span className="text-slate-400">Vehicle:</span>
                        <strong className="text-slate-800">{up.vehicle_name} ({up.plate_no})</strong>
                      </p>
                      <p className="flex items-center gap-1.5">
                        <span className="text-slate-400">Requester:</span>
                        <span>{up.requester_name}</span>
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {/* Tab Content 3: Work Shifts */}
        {activeTab === 'shifts' ? (
          <div className="p-4 sm:p-6">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-4">
              Driver Duty Schedule (Past 30 Days & Upcoming 30 Days)
            </h4>

            {recentShifts.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
                No work schedule shifts recorded in this time range.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-slate-100">
                <table className="min-w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Work Date</th>
                      <th className="px-4 py-3">Shift Code</th>
                      <th className="px-4 py-3">Shift Type</th>
                      <th className="px-4 py-3">Time Window</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {recentShifts.map((shift) => (
                      <tr className="hover:bg-slate-50/50" key={shift.id}>
                        <td className="px-4 py-3 font-semibold text-slate-900 whitespace-nowrap">
                          {formatDate(shift.work_date)}
                        </td>
                        <td className="px-4 py-3 font-mono font-bold text-teal-800">
                          {shift.shift_code}
                        </td>
                        <td className="px-4 py-3 capitalize text-slate-700">{shift.shift_type}</td>
                        <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                          {shift.start_time && shift.end_time ? `${shift.start_time} - ${shift.end_time}` : 'Standard shift'}
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-slate-700">
                            {shift.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-500">{shift.notes || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : null}

        {/* Tab Content 4: Incidents & Safety */}
        {activeTab === 'safety' ? (
          <div className="p-4 sm:p-6">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-4">
              Driver Safety & Incident History
            </h4>

            {incidentTrips.length === 0 ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-8 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 mb-3">
                  <svg aria-hidden="true" className="h-8 w-8" fill="none" viewBox="0 0 24 24">
                    <path d="M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
                  </svg>
                </div>
                <h5 className="text-base font-bold text-emerald-900">100% Clean Driving & Safety Record</h5>
                <p className="mt-1 text-xs text-emerald-700 max-w-md mx-auto">
                  No accident, road violation, or vehicle damage incidents have been filed for this driver across all logged travels.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {incidentTrips.map((inc) => (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4" key={inc.reservation_id}>
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-slate-900">{inc.reservation_no}</span>
                      <span className="text-xs text-slate-500">{formatDateTime(inc.check_out_at ?? inc.scheduled_start_at)}</span>
                    </div>
                    <p className="mt-2 text-xs font-semibold text-slate-800">Incident Report:</p>
                    <p className="mt-1 text-xs text-slate-700 rounded-xl bg-white/80 p-3 border border-amber-200/60 font-sans">
                      {inc.incident_report}
                    </p>
                    <div className="mt-2 text-[11px] text-slate-500">
                      Vehicle: {inc.vehicle_name} ({inc.plate_no}) • Destination: {inc.destination}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  )
}

export default DriverProfilePage
