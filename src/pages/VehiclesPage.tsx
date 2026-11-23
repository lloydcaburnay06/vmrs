import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import FormModal from '../components/FormModal'
import Pagination from '../components/Pagination'
import { apiBasePrefix } from '../config'
import type {
  AuthUser,
  FuelLogItem,
  MaintenanceRecordItem,
  ManagedVehicle,
  TripLogItem,
  VehicleOption,
} from '../types'

const createEmptyVehicleForm = () => ({
  vehicle_code: '',
  plate_no: '',
  vin: '',
  type_id: '',
  service_type: 'administrative',
  current_location_id: '',
  make: '',
  model: '',
  year: '',
  color: '',
  transmission: '',
  fuel_type: '',
  seats: '',
  payload_kg: '',
  odometer_km: '0',
  status: 'available',
  registration_expiry: '',
  insurance_expiry: '',
  notes: '',
})

function VehiclesPage({ currentUser }: { currentUser: AuthUser }) {
  const navigate = useNavigate()
  const [vehicles, setVehicles] = useState<ManagedVehicle[]>([])
  const [vehicleTypes, setVehicleTypes] = useState<VehicleOption[]>([])
  const [locations, setLocations] = useState<VehicleOption[]>([])
  const [maintenanceRecords, setMaintenanceRecords] = useState<MaintenanceRecordItem[]>([])
  const [fuelLogs, setFuelLogs] = useState<FuelLogItem[]>([])
  const [tripLogs, setTripLogs] = useState<TripLogItem[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [searchFilter, setSearchFilter] = useState('')
  const [serviceFilter, setServiceFilter] = useState<'all' | ManagedVehicle['service_type']>('all')
  const [statusFilter, setStatusFilter] = useState<'all' | ManagedVehicle['status']>('all')
  const [currentPage, setCurrentPage] = useState(1)
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form, setForm] = useState(createEmptyVehicleForm)
  const canView = ['admin', 'manager', 'cao'].includes(currentUser.role)
  const canManage = currentUser.role === 'admin'

  const loadVehicleData = async () => {
    setLoading(true)
    setError('')

    try {
      const tripParams = new URLSearchParams({
        start_date: '2000-01-01',
        end_date: '2100-12-31',
      })

      const [
        vehiclesResponse,
        typesResponse,
        locationsResponse,
        maintenanceResponse,
        fuelLogsResponse,
        tripLogsResponse,
      ] = await Promise.all([
        fetch(`${apiBasePrefix}/api/vehicles`),
        fetch(`${apiBasePrefix}/api/vehicle-types`),
        fetch(`${apiBasePrefix}/api/locations`),
        fetch(`${apiBasePrefix}/api/maintenance-records`),
        fetch(`${apiBasePrefix}/api/fuel-logs`),
        fetch(`${apiBasePrefix}/api/trip-logs?${tripParams.toString()}`),
      ])

      if (
        !vehiclesResponse.ok ||
        !typesResponse.ok ||
        !locationsResponse.ok ||
        !maintenanceResponse.ok ||
        !fuelLogsResponse.ok ||
        !tripLogsResponse.ok
      ) {
        const statusCode = !vehiclesResponse.ok
          ? vehiclesResponse.status
          : !typesResponse.ok
            ? typesResponse.status
            : !locationsResponse.ok
              ? locationsResponse.status
              : !maintenanceResponse.ok
                ? maintenanceResponse.status
                : !fuelLogsResponse.ok
                  ? fuelLogsResponse.status
                  : tripLogsResponse.status

        setError(
          statusCode === 403
            ? 'Only admin, manager, and CAO users can access vehicle records.'
            : 'Failed to load vehicle data.',
        )
        setLoading(false)
        return
      }

      const vehiclesPayload = (await vehiclesResponse.json()) as { data: ManagedVehicle[] }
      const typesPayload = (await typesResponse.json()) as { data: VehicleOption[] }
      const locationsPayload = (await locationsResponse.json()) as { data: VehicleOption[] }
      const maintenancePayload = (await maintenanceResponse.json()) as { data: MaintenanceRecordItem[] }
      const fuelLogsPayload = (await fuelLogsResponse.json()) as { data: FuelLogItem[] }
      const tripLogsPayload = (await tripLogsResponse.json()) as { data: TripLogItem[] }

      setVehicles(vehiclesPayload.data)
      setVehicleTypes(typesPayload.data)
      setLocations(locationsPayload.data)
      setMaintenanceRecords(maintenancePayload.data)
      setFuelLogs(fuelLogsPayload.data)
      setTripLogs(tripLogsPayload.data)
    } catch {
      setError('Unable to connect to vehicle management endpoints.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!canView) {
      return
    }

    loadVehicleData().catch(() => setLoading(false))
  }, [canView])

  const filteredVehicles = useMemo(
    () =>
      vehicles.filter((vehicle) => {
        if (serviceFilter !== 'all' && vehicle.service_type !== serviceFilter) {
          return false
        }

        if (statusFilter !== 'all' && vehicle.status !== statusFilter) {
          return false
        }

        if (searchFilter.trim() !== '') {
          const needle = searchFilter.trim().toLowerCase()
          const haystacks = [
            vehicle.vehicle_code,
            vehicle.plate_no,
            vehicle.make,
            vehicle.model,
            vehicle.type_name,
            vehicle.location_name ?? '',
            vehicle.notes ?? '',
          ]

          if (!haystacks.some((value) => value.toLowerCase().includes(needle))) {
            return false
          }
        }

        return true
      }),
    [searchFilter, serviceFilter, statusFilter, vehicles],
  )

  useEffect(() => {
    setCurrentPage(1)
  }, [filteredVehicles])

  const pageSize = 10
  const pagedVehicles = useMemo(() => {
    const start = (currentPage - 1) * pageSize
    return filteredVehicles.slice(start, start + pageSize)
  }, [currentPage, filteredVehicles])


  const resetForm = () => {
    setShowForm(false)
    setEditingId(null)
    setForm(createEmptyVehicleForm())
  }

  const submitForm = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setError('')

    const payload = {
      ...form,
      type_id: Number(form.type_id),
      current_location_id: form.current_location_id === '' ? null : Number(form.current_location_id),
    }

    const method = editingId ? 'PUT' : 'POST'
    const endpoint = editingId
      ? `${apiBasePrefix}/api/vehicles/item?id=${editingId}`
      : `${apiBasePrefix}/api/vehicles`

    try {
      const response = await fetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      })

      if (!response.ok) {
        const body = (await response.json()) as { error?: string }
        setError(body.error ?? 'Failed to save vehicle.')
        setSaving(false)
        return
      }

      await loadVehicleData()
      resetForm()
    } catch {
      setError('Unable to save vehicle.')
    } finally {
      setSaving(false)
    }
  }

  const startEdit = async (id: number) => {
    setError('')

    try {
      const response = await fetch(`${apiBasePrefix}/api/vehicles/item?id=${id}`)
      if (!response.ok) {
        const body = (await response.json()) as { error?: string }
        setError(body.error ?? 'Failed to load vehicle.')
        return
      }

      const payload = (await response.json()) as { data: ManagedVehicle }
      const vehicle = payload.data
      setShowForm(true)
      setEditingId(vehicle.id)
      setForm({
        vehicle_code: vehicle.vehicle_code,
        plate_no: vehicle.plate_no,
        vin: vehicle.vin ?? '',
        type_id: String(vehicle.type_id),
        service_type: vehicle.service_type ?? 'administrative',
        current_location_id: vehicle.current_location_id ? String(vehicle.current_location_id) : '',
        make: vehicle.make,
        model: vehicle.model,
        year: vehicle.year ? String(vehicle.year) : '',
        color: vehicle.color ?? '',
        transmission: vehicle.transmission ?? '',
        fuel_type: vehicle.fuel_type ?? '',
        seats: vehicle.seats ? String(vehicle.seats) : '',
        payload_kg: vehicle.payload_kg ?? '',
        odometer_km: vehicle.odometer_km,
        status: vehicle.status,
        registration_expiry: vehicle.registration_expiry ?? '',
        insurance_expiry: vehicle.insurance_expiry ?? '',
        notes: vehicle.notes ?? '',
      })
    } catch {
      setError('Unable to load vehicle.')
    }
  }

  const deleteVehicle = async (id: number) => {
    const confirmed = window.confirm('Delete this vehicle?')
    if (!confirmed) {
      return
    }

    setError('')

    try {
      const response = await fetch(`${apiBasePrefix}/api/vehicles/item?id=${id}`, {
        method: 'DELETE',
      })

      if (!response.ok) {
        const body = (await response.json()) as { error?: string }
        setError(body.error ?? 'Failed to delete vehicle.')
        return
      }

      await loadVehicleData()
      if (editingId === id) {
        resetForm()
      }
    } catch {
      setError('Unable to delete vehicle.')
    }
  }

  const vehicleStatusBadgeClass = (status: ManagedVehicle['status']) => {
    switch (status) {
      case 'available':
        return 'bg-emerald-100 text-emerald-800'
      case 'reserved':
        return 'bg-sky-100 text-sky-800'
      case 'in_use':
        return 'bg-cyan-100 text-cyan-800'
      case 'maintenance':
        return 'bg-amber-100 text-amber-800'
      case 'inactive':
        return 'bg-slate-200 text-slate-700'
      default:
        return 'bg-slate-100 text-slate-700'
    }
  }

  const vehicleCounts = useMemo(() => ({
    total: vehicles.length,
    maintenance: maintenanceRecords.length,
    fuel: fuelLogs.length,
    trips: tripLogs.length,
  }), [fuelLogs.length, maintenanceRecords.length, tripLogs.length, vehicles.length])

  const getVehicleCounts = (vehicleId: number) => ({
    maintenance: maintenanceRecords.filter((item) => item.vehicle_id === vehicleId).length,
    fuel: fuelLogs.filter((item) => item.vehicle_id === vehicleId).length,
    trips: tripLogs.filter((item) => item.vehicle_id === vehicleId).length,
  })

  if (!canView) {
    return (
      <section className="rounded-2xl border border-dashed border-teal-200 bg-teal-50/70 p-8 text-center">
        <h3 className="text-xl font-semibold text-slate-900">Vehicles</h3>
        <p className="mt-2 text-sm text-slate-600">Only admin, manager, and CAO users can access vehicles.</p>
      </section>
    )
  }

  return (
    <div className="space-y-5">
      <FormModal
        maxWidthClass="max-w-4xl"
        onClose={resetForm}
        open={showForm && canManage}
        subtitle={editingId ? 'Modify vehicle specifications, assignments, and operational status.' : 'Register a new vehicle into the hospital fleet.'}
        title={editingId ? `Edit Vehicle #${editingId}` : 'Create Vehicle'}
      >
        <form className="space-y-6" onSubmit={submitForm}>
          {/* Section 1: Identification & Classification */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-teal-800 pb-2 border-b border-slate-100 flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-teal-100 text-teal-700 text-[10px]">1</span>
              Identification & Classification
            </h4>
            <div className="mt-3 grid grid-cols-1 gap-3.5 sm:grid-cols-2 md:grid-cols-3">
              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>Vehicle Code <span className="text-rose-500">*</span></span>
                <input
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  onChange={(event) => setForm((prev) => ({ ...prev, vehicle_code: event.target.value }))}
                  placeholder="e.g. AMB-01"
                  required
                  value={form.vehicle_code}
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>Plate Number <span className="text-rose-500">*</span></span>
                <input
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  onChange={(event) => setForm((prev) => ({ ...prev, plate_no: event.target.value }))}
                  placeholder="e.g. SAA-1234"
                  required
                  value={form.plate_no}
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>VIN / Chassis (Optional)</span>
                <input
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  onChange={(event) => setForm((prev) => ({ ...prev, vin: event.target.value }))}
                  placeholder="17-digit VIN"
                  value={form.vin}
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>Vehicle Type <span className="text-rose-500">*</span></span>
                <select
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  onChange={(event) => setForm((prev) => ({ ...prev, type_id: event.target.value }))}
                  required
                  value={form.type_id}
                >
                  <option value="">Select type</option>
                  {vehicleTypes.map((type) => (
                    <option key={type.id} value={type.id}>{type.name}</option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>Service Category</span>
                <select
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  onChange={(event) => setForm((prev) => ({ ...prev, service_type: event.target.value as 'ambulance' | 'administrative' }))}
                  value={form.service_type}
                >
                  <option value="administrative">administrative</option>
                  <option value="ambulance">ambulance</option>
                </select>
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>Operational Status</span>
                <select
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  onChange={(event) => setForm((prev) => ({ ...prev, status: event.target.value }))}
                  value={form.status}
                >
                  <option value="available">available</option>
                  <option value="reserved">reserved</option>
                  <option value="in_use">in_use</option>
                  <option value="maintenance">maintenance</option>
                  <option value="inactive">inactive</option>
                </select>
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 sm:col-span-2 md:col-span-3">
                <span>Station / Location</span>
                <select
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  onChange={(event) => setForm((prev) => ({ ...prev, current_location_id: event.target.value }))}
                  value={form.current_location_id}
                >
                  <option value="">No designated location</option>
                  {locations.map((location) => (
                    <option key={location.id} value={location.id}>{location.name}</option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          {/* Section 2: Technical Specifications */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-teal-800 pb-2 border-b border-slate-100 flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-teal-100 text-teal-700 text-[10px]">2</span>
              Technical Specifications
            </h4>
            <div className="mt-3 grid grid-cols-1 gap-3.5 sm:grid-cols-2 md:grid-cols-4">
              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>Make <span className="text-rose-500">*</span></span>
                <input
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  onChange={(event) => setForm((prev) => ({ ...prev, make: event.target.value }))}
                  placeholder="e.g. Toyota"
                  required
                  value={form.make}
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>Model <span className="text-rose-500">*</span></span>
                <input
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  onChange={(event) => setForm((prev) => ({ ...prev, model: event.target.value }))}
                  placeholder="e.g. Hiace"
                  required
                  value={form.model}
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>Year</span>
                <input
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  onChange={(event) => setForm((prev) => ({ ...prev, year: event.target.value }))}
                  placeholder="e.g. 2023"
                  value={form.year}
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>Color</span>
                <input
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  onChange={(event) => setForm((prev) => ({ ...prev, color: event.target.value }))}
                  placeholder="e.g. White"
                  value={form.color}
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>Transmission</span>
                <select
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  onChange={(event) => setForm((prev) => ({ ...prev, transmission: event.target.value }))}
                  value={form.transmission}
                >
                  <option value="">Select transmission</option>
                  <option value="manual">manual</option>
                  <option value="automatic">automatic</option>
                  <option value="cvt">cvt</option>
                  <option value="other">other</option>
                </select>
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>Fuel Type</span>
                <select
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  onChange={(event) => setForm((prev) => ({ ...prev, fuel_type: event.target.value }))}
                  value={form.fuel_type}
                >
                  <option value="">Select fuel type</option>
                  <option value="diesel">diesel</option>
                  <option value="gasoline">gasoline</option>
                  <option value="electric">electric</option>
                  <option value="hybrid">hybrid</option>
                  <option value="lpg">lpg</option>
                  <option value="other">other</option>
                </select>
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>Passenger Seats</span>
                <input
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  onChange={(event) => setForm((prev) => ({ ...prev, seats: event.target.value }))}
                  placeholder="e.g. 12"
                  value={form.seats}
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>Payload (kg)</span>
                <input
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  onChange={(event) => setForm((prev) => ({ ...prev, payload_kg: event.target.value }))}
                  placeholder="e.g. 1000"
                  value={form.payload_kg}
                />
              </label>
            </div>
          </div>

          {/* Section 3: Compliance & Metering */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-teal-800 pb-2 border-b border-slate-100 flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-teal-100 text-teal-700 text-[10px]">3</span>
              Compliance & Metering
            </h4>
            <div className="mt-3 grid grid-cols-1 gap-3.5 sm:grid-cols-3">
              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>Current Odometer (km) <span className="text-rose-500">*</span></span>
                <input
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  onChange={(event) => setForm((prev) => ({ ...prev, odometer_km: event.target.value }))}
                  placeholder="e.g. 45000"
                  required
                  value={form.odometer_km}
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>Registration Expiry</span>
                <input
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  onChange={(event) => setForm((prev) => ({ ...prev, registration_expiry: event.target.value }))}
                  type="date"
                  value={form.registration_expiry}
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>Insurance Expiry</span>
                <input
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  onChange={(event) => setForm((prev) => ({ ...prev, insurance_expiry: event.target.value }))}
                  type="date"
                  value={form.insurance_expiry}
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 sm:col-span-3">
                <span>Notes & Remarks</span>
                <input
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  onChange={(event) => setForm((prev) => ({ ...prev, notes: event.target.value }))}
                  placeholder="Special equipment, hospital department assignment notes, or remarks"
                  value={form.notes}
                />
              </label>
            </div>
          </div>

          {/* Modal Action Buttons */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
            <button
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 hover:border-slate-300"
              onClick={resetForm}
              type="button"
            >
              Cancel
            </button>
            <button
              className="rounded-xl bg-teal-700 hover:bg-teal-800 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:shadow transition disabled:cursor-not-allowed disabled:opacity-60 flex items-center gap-2"
              disabled={saving}
              type="submit"
            >
              {saving ? (
                <>
                  <svg className="h-4 w-4 animate-spin text-white" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                  </svg>
                  <span>Saving...</span>
                </>
              ) : editingId ? (
                'Update Vehicle'
              ) : (
                'Create Vehicle'
              )}
            </button>
          </div>
        </form>
      </FormModal>



      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <article className="rounded-2xl border border-cyan-100 bg-cyan-50/60 p-4">
          <p className="text-xs uppercase tracking-wide text-cyan-700">Vehicles</p>
          <p className="mt-2 text-3xl font-semibold text-cyan-900">{vehicleCounts.total}</p>
        </article>
        <article className="rounded-2xl border border-amber-100 bg-amber-50/60 p-4">
          <p className="text-xs uppercase tracking-wide text-amber-700">Maintenance Entries</p>
          <p className="mt-2 text-3xl font-semibold text-amber-900">{vehicleCounts.maintenance}</p>
        </article>
        <article className="rounded-2xl border border-sky-100 bg-sky-50/60 p-4">
          <p className="text-xs uppercase tracking-wide text-sky-700">Fuel Logs</p>
          <p className="mt-2 text-3xl font-semibold text-sky-900">{vehicleCounts.fuel}</p>
        </article>
        <article className="rounded-2xl border border-emerald-100 bg-emerald-50/60 p-4">
          <p className="text-xs uppercase tracking-wide text-emerald-700">Trip Logs</p>
          <p className="mt-2 text-3xl font-semibold text-emerald-900">{vehicleCounts.trips}</p>
        </article>
      </div>

      {error ? <p className="text-sm font-medium text-red-600">{error}</p> : null}
      {!canManage ? <p className="text-sm text-slate-600">Manager and CAO access is view-only for vehicles, but full record history is available per vehicle.</p> : null}

      <article className="rounded-2xl border border-teal-100 bg-white">
        <div className="flex items-center justify-between border-b border-teal-100 px-4 py-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Vehicles</h3>
            <p className="mt-1 text-xs text-slate-500">Click any vehicle to view its comprehensive profile, specifications, and analytics.</p>
          </div>
          <div className="flex items-center gap-2">
            {canManage ? (
              <button
                className="rounded-xl bg-teal-700 px-3 py-2 text-xs font-semibold text-white transition hover:bg-teal-800"
                onClick={() => {
                  setEditingId(null)
                  setForm(createEmptyVehicleForm())
                  setShowForm(true)
                }}
                type="button"
              >
                Create New
              </button>
            ) : null}
            <button className="rounded-xl border border-teal-200 px-3 py-2 text-xs font-medium text-teal-800" onClick={() => loadVehicleData()} type="button">
              Refresh
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 border-b border-teal-100 px-4 py-3 md:grid-cols-4">
          <input
            className="rounded-xl border border-teal-200 px-3 py-2 text-xs outline-none ring-teal-400 focus:ring"
            onChange={(event) => setSearchFilter(event.target.value)}
            placeholder="Search code, plate, make, model"
            value={searchFilter}
          />
          <select
            className="rounded-xl border border-teal-200 px-3 py-2 text-xs outline-none ring-teal-400 focus:ring"
            onChange={(event) => setServiceFilter(event.target.value as 'all' | ManagedVehicle['service_type'])}
            value={serviceFilter}
          >
            <option value="all">All services</option>
            <option value="administrative">administrative</option>
            <option value="ambulance">ambulance</option>
          </select>
          <select
            className="rounded-xl border border-teal-200 px-3 py-2 text-xs outline-none ring-teal-400 focus:ring"
            onChange={(event) => setStatusFilter(event.target.value as 'all' | ManagedVehicle['status'])}
            value={statusFilter}
          >
            <option value="all">All statuses</option>
            <option value="available">available</option>
            <option value="reserved">reserved</option>
            <option value="in_use">in_use</option>
            <option value="maintenance">maintenance</option>
            <option value="inactive">inactive</option>
          </select>
          <button
            className="rounded-xl border border-teal-200 px-3 py-2 text-xs font-medium text-teal-800 transition hover:bg-teal-50"
            onClick={() => {
              setSearchFilter('')
              setServiceFilter('all')
              setStatusFilter('all')
            }}
            type="button"
          >
            Clear Filters
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-teal-50 text-xs uppercase tracking-wide text-slate-600">
              <tr>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Plate</th>
                <th className="px-4 py-3">Vehicle</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">History</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td className="px-4 py-6 text-slate-500" colSpan={7}>Loading vehicles...</td></tr>
              ) : null}
              {!loading && filteredVehicles.length === 0 ? (
                <tr><td className="px-4 py-6 text-slate-500" colSpan={7}>No vehicles found.</td></tr>
              ) : null}
              {!loading
                ? pagedVehicles.map((vehicle) => {
                    const counts = getVehicleCounts(vehicle.id)

                    return (
                      <tr
                        className="border-t border-slate-100 hover:bg-teal-50/40 transition-colors cursor-pointer"
                        key={vehicle.id}
                        onClick={() => navigate(`/vehicle-profile?id=${vehicle.id}`)}
                      >
                        <td className="px-4 py-3 font-medium text-slate-900">
                          <Link
                            className="font-bold text-teal-700 hover:text-teal-900 hover:underline inline-flex items-center gap-1.5"
                            onClick={(event) => event.stopPropagation()}
                            to={`/vehicle-profile?id=${vehicle.id}`}
                          >
                            {vehicle.vehicle_code}
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-slate-700 font-mono text-xs">{vehicle.plate_no}</td>
                        <td className="px-4 py-3 text-slate-700">
                          <Link
                            className="font-semibold text-slate-900 hover:text-teal-700 hover:underline block"
                            onClick={(event) => event.stopPropagation()}
                            to={`/vehicle-profile?id=${vehicle.id}`}
                          >
                            {vehicle.make} {vehicle.model}
                          </Link>
                          <p className="mt-0.5 text-xs text-slate-500">{vehicle.location_name ?? 'No location assigned'}</p>
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          <p className="font-medium text-slate-800">{vehicle.type_name}</p>
                          <p className="mt-0.5 text-xs text-slate-500 capitalize">{vehicle.service_type}</p>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${vehicleStatusBadgeClass(vehicle.status)}`}>
                            {vehicle.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          <p className="text-xs">Maintenance: <span className="font-semibold text-slate-800">{counts.maintenance}</span></p>
                          <p className="mt-0.5 text-xs">Fuel: <span className="font-semibold text-slate-800">{counts.fuel}</span></p>
                          <p className="mt-0.5 text-xs">Trips: <span className="font-semibold text-slate-800">{counts.trips}</span></p>
                        </td>
                        <td className="px-4 py-3" onClick={(event) => event.stopPropagation()}>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Link
                              className="inline-flex items-center gap-1.5 rounded-lg border border-teal-300 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800 transition hover:bg-teal-100 hover:border-teal-400 shadow-sm"
                              to={`/vehicle-profile?id=${vehicle.id}`}
                            >
                              <svg className="h-3.5 w-3.5 text-teal-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                              </svg>
                              <span>View Profile</span>
                            </Link>
                            {canManage ? (
                              <>
                                <button className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 transition" onClick={() => startEdit(vehicle.id)} type="button">Edit</button>
                                <button className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50 transition" onClick={() => deleteVehicle(vehicle.id)} type="button">Delete</button>
                              </>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    )
                  })
                : null}
            </tbody>
          </table>
        </div>
        {!loading ? (
          <Pagination
            currentPage={currentPage}
            onPageChange={setCurrentPage}
            pageSize={pageSize}
            totalItems={filteredVehicles.length}
          />
        ) : null}
      </article>
    </div>
  )
}

export default VehiclesPage
