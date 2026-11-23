import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import FormModal from '../components/FormModal'
import Pagination from '../components/Pagination'
import { apiBasePrefix } from '../config'
import type { AuthUser, ManagedVehicle, TravelRequestItem, VehicleOption } from '../types'
import { formatDateRange } from '../utils/dateTime'

const createEmptyRequestForm = () => ({
  vehicle_id: '',
  pickup_location_id: '',
  dropoff_location_id: '',
  purpose: '',
  destination: '',
  start_at: '',
  end_at: '',
  passengers: '',
  passenger_names: [] as string[],
  priority: 'normal',
  remarks: '',
})

const buildVehicleGroups = (vehicleList: ManagedVehicle[]) => {
  const serviceTypeLabels: Record<ManagedVehicle['service_type'], string> = {
    ambulance: 'Ambulance',
    administrative: 'Administrative',
  }

  return (['ambulance', 'administrative'] as const)
    .map((serviceType) => ({
      serviceType,
      label: serviceTypeLabels[serviceType],
      items: vehicleList
        .filter((vehicle) => vehicle.service_type === serviceType)
        .sort((left, right) => {
          const leftLabel = `${left.vehicle_code} ${left.make} ${left.model}`.trim()
          const rightLabel = `${right.vehicle_code} ${right.make} ${right.model}`.trim()
          return leftLabel.localeCompare(rightLabel)
        }),
    }))
    .filter((group) => group.items.length > 0)
}

const mergeSelectedVehicle = (
  vehicleList: ManagedVehicle[],
  selectedVehicle: ManagedVehicle | null,
) => {
  if (selectedVehicle === null) {
    return vehicleList
  }

  return vehicleList.some((vehicle) => vehicle.id === selectedVehicle.id)
    ? vehicleList
    : [selectedVehicle, ...vehicleList]
}

const mergeSelectedDriver = (
  driverList: VehicleOption[],
  selectedDriver: VehicleOption | null,
) => {
  if (selectedDriver === null) {
    return driverList
  }

  return driverList.some((driver) => driver.id === selectedDriver.id)
    ? driverList
    : [selectedDriver, ...driverList]
}

const notifyPendingChange = () => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('vmrs:refresh-pending-count'))
  }
}

function TravelRequestsPage({
  currentUser,
  mode = 'active_only',
}: {
  currentUser: AuthUser
  mode?: 'active_only' | 'all'
}) {
  const [requests, setRequests] = useState<TravelRequestItem[]>([])
  const [vehicles, setVehicles] = useState<ManagedVehicle[]>([])
  const [availableVehicles, setAvailableVehicles] = useState<ManagedVehicle[]>([])
  const [locations, setLocations] = useState<VehicleOption[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [availableVehiclesLoading, setAvailableVehiclesLoading] = useState(false)
  const [error, setError] = useState('')
  const [availableVehiclesError, setAvailableVehiclesError] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [selectedRequestId, setSelectedRequestId] = useState<number | null>(null)
  const [rejectReason, setRejectReason] = useState('')
  const [cancelApprovedReason, setCancelApprovedReason] = useState('')
  const [approvalVehicleId, setApprovalVehicleId] = useState('')
  const [approvalDriverId, setApprovalDriverId] = useState('')
  const [adminStartAt, setAdminStartAt] = useState('')
  const [adminEndAt, setAdminEndAt] = useState('')
  const [adminScheduleSaving, setAdminScheduleSaving] = useState(false)
  const [approvalAvailableVehicles, setApprovalAvailableVehicles] = useState<ManagedVehicle[]>([])
  const [approvalAvailableVehiclesLoading, setApprovalAvailableVehiclesLoading] = useState(false)
  const [approvalAvailableVehiclesError, setApprovalAvailableVehiclesError] = useState('')
  const [approvalAvailableDrivers, setApprovalAvailableDrivers] = useState<VehicleOption[]>([])
  const [approvalAvailableDriversLoading, setApprovalAvailableDriversLoading] = useState(false)
  const [approvalAvailableDriversError, setApprovalAvailableDriversError] = useState('')
  const [statusTab, setStatusTab] = useState<'all' | TravelRequestItem['status']>('all')
  const [filterUnitId, setFilterUnitId] = useState('')
  const [filterVehicleId, setFilterVehicleId] = useState('')
  const [filterStartDate, setFilterStartDate] = useState('')
  const [filterEndDate, setFilterEndDate] = useState('')
  const [filterDriverId, setFilterDriverId] = useState('')
  const [filterReference, setFilterReference] = useState('')
  const [unitList, setUnitList] = useState<Array<{ id: number; name: string }>>([])
  const [currentPage, setCurrentPage] = useState(1)
  const [showRequesterForm, setShowRequesterForm] = useState(false)
  const [form, setForm] = useState(createEmptyRequestForm)
  const passengerCount = useMemo(() => {
    const parsed = Number.parseInt(form.passengers, 10)
    return Number.isNaN(parsed) || parsed < 1 ? 0 : parsed
  }, [form.passengers])

  const isRequester = currentUser.role === 'requester'
  const isAdmin = currentUser.role === 'admin'
  const isCao = currentUser.role === 'cao'
  const selectedRequest = selectedRequestId !== null
    ? requests.find((item) => item.id === selectedRequestId) ?? null
    : null

  const baseRequests = useMemo(() => {
    if (mode === 'active_only') {
      return requests.filter((item) => ['pending', 'approved', 'active'].includes(item.status))
    }
    return requests
  }, [mode, requests])

  const statusTabs: Array<{ key: 'all' | TravelRequestItem['status']; label: string }> = useMemo(() => {
    if (mode === 'active_only') {
      return [
        { key: 'all', label: 'All Active' },
        { key: 'pending', label: 'Pending' },
        { key: 'approved', label: 'Approved' },
        { key: 'active', label: 'Active' },
      ]
    }
    return [
      { key: 'all', label: 'All' },
      { key: 'pending', label: 'Pending' },
      { key: 'approved', label: 'Approved' },
      { key: 'active', label: 'Active' },
      { key: 'completed', label: 'Completed' },
      { key: 'rejected', label: 'Rejected' },
      { key: 'cancelled', label: 'Cancelled' },
      { key: 'no_show', label: 'No Show' },
    ]
  }, [mode])

  const unitOptions = useMemo(() => {
    const map = new Map<string, { id: string; name: string }>()
    for (const u of unitList) {
      map.set(String(u.id), { id: String(u.id), name: u.name })
    }
    for (const r of baseRequests) {
      if (r.requester_unit_id && r.requester_unit_name) {
        map.set(String(r.requester_unit_id), { id: String(r.requester_unit_id), name: r.requester_unit_name })
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name))
  }, [unitList, baseRequests])

  const driverOptions = useMemo(
    () =>
      Array.from(
        new Map(
          baseRequests
            .filter((item) => item.assigned_driver_id !== null && item.driver_name)
            .map((item) => [item.assigned_driver_id as number, item.driver_name as string]),
        ).entries(),
      )
        .map(([id, name]) => ({ id, name }))
        .sort((left, right) => left.name.localeCompare(right.name)),
    [baseRequests],
  )

  const groupedVehicles = useMemo(
    () => buildVehicleGroups(vehicles),
    [vehicles],
  )
  const formSelectedVehicle = useMemo(
    () => (form.vehicle_id === '' ? null : vehicles.find((vehicle) => vehicle.id === Number(form.vehicle_id)) ?? null),
    [form.vehicle_id, vehicles],
  )
  const isAmbulanceSelected = formSelectedVehicle?.service_type === 'ambulance'
  const availableVehicleGroups = useMemo(
    () => buildVehicleGroups(mergeSelectedVehicle(availableVehicles, formSelectedVehicle)),
    [availableVehicles, formSelectedVehicle],
  )
  const approvalSelectedVehicle = useMemo(
    () => (selectedRequest === null ? null : vehicles.find((vehicle) => vehicle.id === selectedRequest.vehicle_id) ?? null),
    [selectedRequest, vehicles],
  )
  const approvalAvailableVehicleGroups = useMemo(
    () => buildVehicleGroups(mergeSelectedVehicle(approvalAvailableVehicles, approvalSelectedVehicle)),
    [approvalAvailableVehicles, approvalSelectedVehicle],
  )
  const approvalSelectedDriver = useMemo(
    () => (selectedRequest?.assigned_driver_id ? {
      id: selectedRequest.assigned_driver_id,
      name: selectedRequest.driver_name?.trim() || 'Assigned driver',
    } : null),
    [selectedRequest],
  )
  const approvalAvailableDriverOptions = useMemo(
    () => mergeSelectedDriver(approvalAvailableDrivers, approvalSelectedDriver),
    [approvalAvailableDrivers, approvalSelectedDriver],
  )

  const filteredRequests = useMemo(
    () =>
      baseRequests.filter((item) => {
        if (statusTab !== 'all' && item.status !== statusTab) {
          return false
        }
        if (filterUnitId !== '') {
          if (filterUnitId === 'none') {
            if (item.requester_unit_id) return false
          } else if (String(item.requester_unit_id ?? '') !== filterUnitId) {
            return false
          }
        }
        if (filterVehicleId !== '' && item.vehicle_id !== Number(filterVehicleId)) {
          return false
        }
        if (filterDriverId !== '' && item.assigned_driver_id !== Number(filterDriverId)) {
          return false
        }
        if (filterStartDate !== '') {
          const tripEnd = item.end_at.slice(0, 10)
          if (tripEnd < filterStartDate) {
            return false
          }
        }
        if (filterEndDate !== '') {
          const tripStart = item.start_at.slice(0, 10)
          if (tripStart > filterEndDate) {
            return false
          }
        }
        if (
          filterReference.trim() !== '' &&
          !item.reservation_no.toLowerCase().includes(filterReference.trim().toLowerCase())
        ) {
          return false
        }

        return true
      }),
    [baseRequests, filterDriverId, filterReference, filterUnitId, filterStartDate, filterEndDate, filterVehicleId, statusTab],
  )
  const pageSize = 10
  const pagedFilteredRequests = useMemo(() => {
    const start = (currentPage - 1) * pageSize
    return filteredRequests.slice(start, start + pageSize)
  }, [currentPage, filteredRequests])
  const requestStatusBadgeClass = (status: TravelRequestItem['status']) => {
    switch (status) {
      case 'approved':
        return 'bg-emerald-100 text-emerald-800'
      case 'rejected':
        return 'bg-red-100 text-red-800'
      case 'cancelled':
        return 'bg-slate-200 text-slate-700'
      case 'pending':
        return 'bg-amber-100 text-amber-800'
      case 'active':
        return 'bg-sky-100 text-sky-800'
      case 'completed':
        return 'bg-teal-100 text-teal-800'
      case 'no_show':
        return 'bg-rose-100 text-rose-800'
      default:
        return 'bg-slate-100 text-slate-700'
    }
  }
  const getCancellationReason = (item: TravelRequestItem) => {
    const explicitReason = item.rejection_reason?.trim()
    if (explicitReason) {
      return explicitReason
    }

    const fallbackRemark = item.remarks?.trim()
    if (fallbackRemark) {
      return fallbackRemark
    }

    return 'No cancellation reason provided.'
  }
  const getRejectionReason = (item: TravelRequestItem) => {
    const explicitReason = item.rejection_reason?.trim()
    if (explicitReason) {
      return explicitReason
    }

    return 'No rejection reason provided.'
  }
  const toSqlDateTime = (value: string): string => value.replace('T', ' ') + ':00'
  const fromSqlDateTime = (value: string): string => value.slice(0, 16).replace(' ', 'T')
  const hasTravelWindow = form.start_at !== '' && form.end_at !== ''
  const hasValidTravelWindow = hasTravelWindow && new Date(form.end_at).getTime() > new Date(form.start_at).getTime()
  const vehicleSelectPlaceholder = !hasTravelWindow
    ? 'Select start and end time first'
    : !hasValidTravelWindow
      ? 'End time must be later than start time'
      : availableVehiclesLoading
        ? 'Loading available vehicles...'
        : availableVehiclesError !== ''
          ? 'Unable to load available vehicles'
          : availableVehicleGroups.length === 0
            ? 'No vehicles available for this schedule'
            : 'Select vehicle'
  const vehicleAvailabilityHint = availableVehiclesError !== ''
    ? availableVehiclesError
    : !hasTravelWindow
      ? 'Choose the travel date and time first to filter the vehicle list.'
      : !hasValidTravelWindow
        ? 'Set an end time later than the start time to load available vehicles.'
        : availableVehiclesLoading
          ? 'Checking vehicle availability for the selected travel window.'
        : availableVehicleGroups.length === 0
          ? 'No active vehicle is available for the selected travel window.'
          : `${availableVehicles.length} vehicle${availableVehicles.length === 1 ? '' : 's'} available for the selected travel window.`
  const approvalVehiclePlaceholder = approvalAvailableVehiclesLoading
    ? 'Loading available vehicles...'
    : approvalAvailableVehiclesError !== ''
      ? 'Unable to load available vehicles'
      : approvalAvailableVehicleGroups.length === 0
        ? 'No vehicles available for this request'
        : 'Assigned vehicle'
  const canAdminEditTravelDates = isAdmin && selectedRequest !== null && ['pending', 'approved'].includes(selectedRequest.status)

  const loadData = async () => {
    setLoading(true)
    setError('')

    try {
      const requestsPromise = fetch(`${apiBasePrefix}/api/travel-requests`)
      const vehiclesPromise = fetch(`${apiBasePrefix}/api/vehicles`)
      const locationsPromise = fetch(`${apiBasePrefix}/api/locations`)
      const unitsPromise = fetch(`${apiBasePrefix}/api/units`)

      const [requestsRes, vehiclesRes, locationsRes, unitsRes] = await Promise.all([
        requestsPromise,
        vehiclesPromise,
        locationsPromise,
        unitsPromise,
      ])

      if (!requestsRes.ok || !vehiclesRes.ok || !locationsRes.ok) {
        setError('Failed to load travel request data.')
        setLoading(false)
        return
      }

      const requestsPayload = (await requestsRes.json()) as { data: TravelRequestItem[] }
      const vehiclesPayload = (await vehiclesRes.json()) as { data: ManagedVehicle[] }
      const locationsPayload = (await locationsRes.json()) as { data: VehicleOption[] }

      if (unitsRes.ok) {
        const unitsPayload = (await unitsRes.json()) as { data: Array<{ id: number; name: string }> }
        setUnitList(unitsPayload.data)
      }

      setRequests(requestsPayload.data)
      setVehicles(vehiclesPayload.data)
      setLocations(locationsPayload.data)
      notifyPendingChange()
    } catch {
      setError('Unable to connect to travel request endpoints.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData().catch(() => setLoading(false))
  }, [])

  useEffect(() => {
    setCurrentPage(1)
  }, [statusTab, filterUnitId, filterVehicleId, filterStartDate, filterEndDate, filterDriverId, filterReference, requests])

  const resetForm = () => {
    setEditingId(null)
    setShowRequesterForm(false)
    setAvailableVehicles([])
    setAvailableVehiclesError('')
    setAvailableVehiclesLoading(false)
    setForm(createEmptyRequestForm())
  }

  useEffect(() => {
    setForm((prev) => {
      if (prev.passenger_names.length === passengerCount) {
        return prev
      }

      return {
        ...prev,
        passenger_names: Array.from({ length: passengerCount }, (_, index) => prev.passenger_names[index] ?? ''),
      }
    })
  }, [passengerCount])

  useEffect(() => {
    if (isAmbulanceSelected) {
      setForm((prev) => {
        const count = Number.parseInt(prev.passengers, 10)
        if (Number.isNaN(count) || count < 1) {
          return {
            ...prev,
            passengers: '1',
            passenger_names: prev.passenger_names.length === 0 ? [''] : prev.passenger_names,
          }
        }
        return prev
      })
    }
  }, [isAmbulanceSelected])

  useEffect(() => {
    if (!showRequesterForm) {
      return
    }

    if (!hasTravelWindow || !hasValidTravelWindow) {
      setAvailableVehicles([])
      setAvailableVehiclesError('')
      setAvailableVehiclesLoading(false)
      return
    }

    const controller = new AbortController()

    const loadAvailableVehicles = async () => {
      setAvailableVehiclesLoading(true)
      setAvailableVehiclesError('')

      try {
        const params = new URLSearchParams({
          start_at: toSqlDateTime(form.start_at),
          end_at: toSqlDateTime(form.end_at),
        })

        if (editingId !== null) {
          params.set('exclude_request_id', String(editingId))
        }

        const response = await fetch(`${apiBasePrefix}/api/travel-requests/available-vehicles?${params.toString()}`, {
          signal: controller.signal,
        })

        if (!response.ok) {
          const body = (await response.json()) as { error?: string }
          setAvailableVehicles([])
          setAvailableVehiclesError(body.error ?? 'Failed to load available vehicles.')
          return
        }

        const payload = (await response.json()) as { data: ManagedVehicle[] }
        setAvailableVehicles(payload.data)
      } catch (loadError) {
        if (loadError instanceof Error && loadError.name === 'AbortError') {
          return
        }

        setAvailableVehicles([])
        setAvailableVehiclesError('Unable to load available vehicles.')
      } finally {
        if (!controller.signal.aborted) {
          setAvailableVehiclesLoading(false)
        }
      }
    }

    loadAvailableVehicles().catch(() => {
      setAvailableVehicles([])
      setAvailableVehiclesError('Unable to load available vehicles.')
      setAvailableVehiclesLoading(false)
    })

    return () => controller.abort()
  }, [editingId, form.end_at, form.start_at, hasTravelWindow, hasValidTravelWindow, showRequesterForm])

  useEffect(() => {
    if (!showRequesterForm || form.vehicle_id === '') {
      return
    }

    if (!hasTravelWindow || !hasValidTravelWindow) {
      setForm((prev) => ({ ...prev, vehicle_id: '' }))
      return
    }

    if (availableVehiclesLoading || availableVehiclesError !== '') {
      return
    }

    const isStillAvailable = mergeSelectedVehicle(availableVehicles, formSelectedVehicle)
      .some((vehicle) => vehicle.id === Number(form.vehicle_id))

    if (!isStillAvailable) {
      setForm((prev) => ({ ...prev, vehicle_id: '' }))
    }
  }, [
    availableVehicles,
    availableVehiclesError,
    availableVehiclesLoading,
    form.vehicle_id,
    formSelectedVehicle,
    hasTravelWindow,
    hasValidTravelWindow,
    showRequesterForm,
  ])

  const submitRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setError('')

    if (isAmbulanceSelected) {
      const pCount = Number.parseInt(form.passengers, 10)
      if (Number.isNaN(pCount) || pCount < 1) {
        setError('Ambulance travel requests require at least 1 passenger (the patient).')
        setSaving(false)
        return
      }
      if (!form.passenger_names[0] || form.passenger_names[0].trim() === '') {
        setError('The patient name is required as Passenger 1 for ambulance requests.')
        setSaving(false)
        return
      }
    }

    const payload = {
      vehicle_id: Number(form.vehicle_id),
      pickup_location_id: form.pickup_location_id ? Number(form.pickup_location_id) : null,
      dropoff_location_id: form.dropoff_location_id ? Number(form.dropoff_location_id) : null,
      purpose: form.purpose.trim(),
      destination: form.destination.trim(),
      start_at: toSqlDateTime(form.start_at),
      end_at: toSqlDateTime(form.end_at),
      passengers: form.passengers ? Number(form.passengers) : null,
      passenger_names: form.passenger_names.map((name) => name.trim()),
      priority: form.priority,
      remarks: form.remarks.trim(),
    }

    const method = editingId ? 'PUT' : 'POST'
    const url = editingId
      ? `${apiBasePrefix}/api/travel-requests/item?id=${editingId}`
      : `${apiBasePrefix}/api/travel-requests`

    try {
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      if (!response.ok) {
        const body = (await response.json()) as { error?: string }
        setError(body.error ?? 'Failed to save request.')
        setSaving(false)
        return
      }

      await loadData()
      resetForm()
    } catch {
      setError('Unable to save request.')
    } finally {
      setSaving(false)
    }
  }

  const startEdit = (item: TravelRequestItem) => {
    setEditingId(item.id)
    setShowRequesterForm(true)
    setAvailableVehiclesError('')
    setForm({
      vehicle_id: String(item.vehicle_id),
      pickup_location_id: item.pickup_location_id ? String(item.pickup_location_id) : '',
      dropoff_location_id: item.dropoff_location_id ? String(item.dropoff_location_id) : '',
      purpose: item.purpose,
      destination: item.destination ?? '',
      start_at: fromSqlDateTime(item.start_at),
      end_at: fromSqlDateTime(item.end_at),
      passengers: item.passengers ? String(item.passengers) : '',
      passenger_names: Array.from({ length: item.passengers ?? 0 }, (_, index) => item.passenger_names?.[index] ?? ''),
      priority: item.priority,
      remarks: item.remarks ?? '',
    })
  }

  const remakeRequest = (item: TravelRequestItem) => {
    setEditingId(null)
    setShowRequesterForm(true)
    setAvailableVehicles([])
    setAvailableVehiclesError('')
    setAvailableVehiclesLoading(false)
    setForm({
      vehicle_id: String(item.vehicle_id),
      pickup_location_id: item.pickup_location_id ? String(item.pickup_location_id) : '',
      dropoff_location_id: item.dropoff_location_id ? String(item.dropoff_location_id) : '',
      purpose: item.purpose,
      destination: item.destination ?? '',
      start_at: fromSqlDateTime(item.start_at),
      end_at: fromSqlDateTime(item.end_at),
      passengers: item.passengers ? String(item.passengers) : '',
      passenger_names: Array.from({ length: item.passengers ?? 0 }, (_, index) => item.passenger_names?.[index] ?? ''),
      priority: item.priority,
      remarks: item.remarks ?? '',
    })
    closeRequestView()
  }

  const cancelRequest = async (id: number) => {
    const confirmed = window.confirm('Cancel this pending travel request?')
    if (!confirmed) return

    const response = await fetch(`${apiBasePrefix}/api/travel-requests/cancel?id=${id}`, { method: 'POST' })
    if (!response.ok) {
      const body = (await response.json()) as { error?: string }
      setError(body.error ?? 'Failed to cancel request.')
      return
    }
    await loadData()
  }

  const openRequestView = async (id: number) => {
    setError('')

    try {
      const response = await fetch(`${apiBasePrefix}/api/travel-requests/item?id=${id}`)
      if (!response.ok) {
        const body = (await response.json()) as { error?: string }
        setError(body.error ?? 'Failed to load request details.')
        return
      }

      const payload = (await response.json()) as { data?: TravelRequestItem; error?: string }
      setSelectedRequestId(id)
      setRejectReason('')
      setCancelApprovedReason('')
      setApprovalDriverId(payload.data?.assigned_driver_id ? String(payload.data.assigned_driver_id) : '')
      setApprovalVehicleId(payload.data?.vehicle_id ? String(payload.data.vehicle_id) : '')
      setAdminStartAt(payload.data ? fromSqlDateTime(payload.data.start_at) : '')
      setAdminEndAt(payload.data ? fromSqlDateTime(payload.data.end_at) : '')
    } catch {
      setError('Unable to load request details.')
    }
  }

  const closeRequestView = () => {
    setSelectedRequestId(null)
    setRejectReason('')
    setCancelApprovedReason('')
    setApprovalVehicleId('')
    setApprovalDriverId('')
    setAdminStartAt('')
    setAdminEndAt('')
    setAdminScheduleSaving(false)
    setApprovalAvailableVehicles([])
    setApprovalAvailableVehiclesLoading(false)
    setApprovalAvailableVehiclesError('')
    setApprovalAvailableDrivers([])
    setApprovalAvailableDriversLoading(false)
    setApprovalAvailableDriversError('')
  }

  const approveRequest = async (id: number) => {
    const response = await fetch(`${apiBasePrefix}/api/travel-requests/approve?id=${id}`, {
      method: 'POST',
    })
    if (!response.ok) {
      const body = (await response.json()) as { error?: string }
      setError(body.error ?? 'Failed to approve request.')
      return
    }
    await loadData()
  }

  const submitReject = async (id: number) => {
    const response = await fetch(`${apiBasePrefix}/api/travel-requests/reject?id=${id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: rejectReason.trim() }),
    })
    if (!response.ok) {
      const body = (await response.json()) as { error?: string }
      setError(body.error ?? 'Failed to reject request.')
      return
    }
    setRejectReason('')
    await loadData()
  }

  const updateApprovedAssignment = async (requestId: number) => {
    const response = await fetch(`${apiBasePrefix}/api/travel-requests/update-approved-assignment?id=${requestId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        vehicle_id: approvalVehicleId === '' ? undefined : Number(approvalVehicleId),
        driver_id: approvalDriverId === '' ? null : Number(approvalDriverId),
      }),
    })
    if (!response.ok) {
      const body = (await response.json()) as { error?: string }
      setError(body.error ?? 'Failed to update assignment.')
      return
    }
    await loadData()
  }

  const updateTravelDates = async (requestId: number) => {
    setAdminScheduleSaving(true)
    setError('')

    try {
      const response = await fetch(`${apiBasePrefix}/api/travel-requests/update-schedule-window?id=${requestId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          start_at: toSqlDateTime(adminStartAt),
          end_at: toSqlDateTime(adminEndAt),
        }),
      })

      if (!response.ok) {
        const body = (await response.json()) as { error?: string }
        setError(body.error ?? 'Failed to update travel dates.')
        return
      }

      const payload = (await response.json()) as { data?: TravelRequestItem }
      await loadData()
      if (payload.data) {
        setSelectedRequestId(payload.data.id)
        setAdminStartAt(fromSqlDateTime(payload.data.start_at))
        setAdminEndAt(fromSqlDateTime(payload.data.end_at))
      }
    } catch {
      setError('Unable to update travel dates.')
    } finally {
      setAdminScheduleSaving(false)
    }
  }

  const managerCancelApproved = async (requestId: number) => {
    if (cancelApprovedReason.trim() === '') {
      setError('Cancellation remark is required.')
      return
    }

    const response = await fetch(`${apiBasePrefix}/api/travel-requests/manager-cancel?id=${requestId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: cancelApprovedReason.trim() }),
    })

    if (!response.ok) {
      const body = (await response.json()) as { error?: string }
      setError(body.error ?? 'Failed to cancel approved request.')
      return
    }

    setCancelApprovedReason('')
    await loadData()
  }

  const openNewRequestForm = () => {
    setEditingId(null)
    setAvailableVehicles([])
    setAvailableVehiclesError('')
    setAvailableVehiclesLoading(false)
    setForm(createEmptyRequestForm())
    setShowRequesterForm(true)
  }

  useEffect(() => {
    if (!selectedRequest || !isAdmin || !['pending', 'approved'].includes(selectedRequest.status)) {
      setApprovalAvailableVehicles([])
      setApprovalAvailableVehiclesLoading(false)
      setApprovalAvailableVehiclesError('')
      setApprovalAvailableDrivers([])
      setApprovalAvailableDriversLoading(false)
      setApprovalAvailableDriversError('')
      return
    }

    const controller = new AbortController()

    const loadApprovalAvailableVehicles = async () => {
      setApprovalAvailableVehiclesLoading(true)
      setApprovalAvailableVehiclesError('')

      try {
        const params = new URLSearchParams({
          start_at: selectedRequest.start_at,
          end_at: selectedRequest.end_at,
          exclude_request_id: String(selectedRequest.id),
        })

        const response = await fetch(`${apiBasePrefix}/api/travel-requests/available-vehicles?${params.toString()}`, {
          signal: controller.signal,
        })

        if (!response.ok) {
          const body = (await response.json()) as { error?: string }
          setApprovalAvailableVehicles([])
          setApprovalAvailableVehiclesError(body.error ?? 'Failed to load available vehicles.')
          return
        }

        const payload = (await response.json()) as { data: ManagedVehicle[] }
        setApprovalAvailableVehicles(payload.data)
      } catch (loadError) {
        if (loadError instanceof Error && loadError.name === 'AbortError') {
          return
        }

        setApprovalAvailableVehicles([])
        setApprovalAvailableVehiclesError('Unable to load available vehicles.')
      } finally {
        if (!controller.signal.aborted) {
          setApprovalAvailableVehiclesLoading(false)
        }
      }
    }

    loadApprovalAvailableVehicles().catch(() => {
      setApprovalAvailableVehicles([])
      setApprovalAvailableVehiclesError('Unable to load available vehicles.')
      setApprovalAvailableVehiclesLoading(false)
    })

    return () => controller.abort()
  }, [isAdmin, selectedRequest])

  useEffect(() => {
    if (!selectedRequest || !isAdmin || !['pending', 'approved'].includes(selectedRequest.status)) {
      return
    }

    const controller = new AbortController()

    const loadApprovalAvailableDrivers = async () => {
      setApprovalAvailableDriversLoading(true)
      setApprovalAvailableDriversError('')

      try {
        const params = new URLSearchParams({
          start_at: selectedRequest.start_at,
          end_at: selectedRequest.end_at,
          exclude_request_id: String(selectedRequest.id),
        })

        const response = await fetch(`${apiBasePrefix}/api/travel-requests/available-drivers?${params.toString()}`, {
          signal: controller.signal,
        })

        if (!response.ok) {
          const body = (await response.json()) as { error?: string }
          setApprovalAvailableDrivers([])
          setApprovalAvailableDriversError(body.error ?? 'Failed to load available drivers.')
          return
        }

        const payload = (await response.json()) as { data: VehicleOption[] }
        setApprovalAvailableDrivers(payload.data)
      } catch (loadError) {
        if (loadError instanceof Error && loadError.name === 'AbortError') {
          return
        }

        setApprovalAvailableDrivers([])
        setApprovalAvailableDriversError('Unable to load available drivers.')
      } finally {
        if (!controller.signal.aborted) {
          setApprovalAvailableDriversLoading(false)
        }
      }
    }

    loadApprovalAvailableDrivers().catch(() => {
      setApprovalAvailableDrivers([])
      setApprovalAvailableDriversError('Unable to load available drivers.')
      setApprovalAvailableDriversLoading(false)
    })

    return () => controller.abort()
  }, [isAdmin, selectedRequest])

  useEffect(() => {
    if (!selectedRequest || !['pending', 'approved'].includes(selectedRequest.status)) {
      return
    }

    if (approvalVehicleId === '') {
      return
    }

    if (approvalAvailableVehiclesLoading || approvalAvailableVehiclesError !== '') {
      return
    }

    const isStillAvailable = mergeSelectedVehicle(approvalAvailableVehicles, approvalSelectedVehicle)
      .some((vehicle) => vehicle.id === Number(approvalVehicleId))

    if (!isStillAvailable) {
      setApprovalVehicleId('')
    }
  }, [
    approvalAvailableVehicles,
    approvalAvailableVehiclesError,
    approvalAvailableVehiclesLoading,
    approvalVehicleId,
    approvalSelectedVehicle,
    selectedRequest,
  ])

  return (
    <div className="space-y-5">
      <FormModal
        maxWidthClass="max-w-4xl"
        onClose={resetForm}
        open={showRequesterForm}
        subtitle={editingId ? 'Modify travel dates, vehicle requirement, and passenger list.' : 'Submit an official hospital travel reservation for vehicle and driver dispatch.'}
        title={editingId ? `Edit Request #${editingId}` : 'Travel Request Form'}
      >
        <form className="space-y-6" onSubmit={submitRequest}>
          {/* Section 1: Travel Schedule & Urgency */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-teal-800 pb-2 border-b border-slate-100 flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-teal-100 text-teal-700 text-[10px]">1</span>
              Travel Window & Priority
            </h4>
            <div className="mt-3 grid grid-cols-1 gap-3.5 sm:grid-cols-3">
              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>Departure Date/Time <span className="text-rose-500">*</span></span>
                <input
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  onChange={(event) => setForm((prev) => ({ ...prev, start_at: event.target.value }))}
                  required
                  type="datetime-local"
                  value={form.start_at}
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>Expected Return Date/Time <span className="text-rose-500">*</span></span>
                <input
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  onChange={(event) => setForm((prev) => ({ ...prev, end_at: event.target.value }))}
                  required
                  type="datetime-local"
                  value={form.end_at}
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>Priority Level</span>
                <select
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  onChange={(event) => setForm((prev) => ({ ...prev, priority: event.target.value }))}
                  value={form.priority}
                >
                  <option value="low">low</option>
                  <option value="normal">normal</option>
                  <option value="high">high</option>
                  <option value="urgent">urgent</option>
                </select>
              </label>
            </div>
          </div>

          {/* Section 2: Vehicle Selection */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-teal-800 pb-2 border-b border-slate-100 flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-teal-100 text-teal-700 text-[10px]">2</span>
              Vehicle Assignment
            </h4>
            <div className="mt-3">
              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>Vehicle Requested <span className="text-rose-500">*</span></span>
                <select
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
                  disabled={!hasValidTravelWindow || availableVehiclesLoading || availableVehiclesError !== ''}
                  onChange={(event) => {
                    const nextId = event.target.value
                    const targetVeh = vehicles.find((v) => String(v.id) === nextId)
                    const isAmb = targetVeh?.service_type === 'ambulance'
                    setForm((prev) => {
                      const currentCount = Number.parseInt(prev.passengers, 10)
                      const needsAuto = isAmb && (Number.isNaN(currentCount) || currentCount < 1)
                      return {
                        ...prev,
                        vehicle_id: nextId,
                        passengers: needsAuto ? '1' : prev.passengers,
                        passenger_names: needsAuto && prev.passenger_names.length === 0 ? [''] : prev.passenger_names,
                      }
                    })
                  }}
                  required
                  value={form.vehicle_id}
                >
                  <option value="">{vehicleSelectPlaceholder}</option>
                  {availableVehicleGroups.map((group) => (
                    <optgroup key={group.serviceType} label={group.label}>
                      {group.items.map((vehicle) => (
                        <option key={vehicle.id} value={vehicle.id}>
                          {vehicle.vehicle_code} - {vehicle.make} {vehicle.model}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <p className={`mt-1 text-xs ${availableVehiclesError !== '' ? 'text-red-600 font-medium' : 'text-slate-500'}`}>
                  {vehicleAvailabilityHint}
                </p>
                {isAmbulanceSelected ? (
                  <div className="mt-2.5 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/90 p-3 text-xs text-amber-900 shadow-2xs">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-200 text-amber-800 text-[11px] font-black">!</span>
                    <div>
                      <p className="font-bold text-amber-950">Ambulance Dispatch Notice</p>
                      <p className="mt-0.5 text-amber-800">
                        1 passenger has been automatically activated. <strong>The first passenger is required to be the Patient's Name.</strong>
                      </p>
                    </div>
                  </div>
                ) : null}
              </label>
            </div>
          </div>

          {/* Section 3: Route & Purpose */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-teal-800 pb-2 border-b border-slate-100 flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-teal-100 text-teal-700 text-[10px]">3</span>
              Route, Location & Official Purpose
            </h4>
            <div className="mt-3 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 sm:col-span-2">
                <span>Official Purpose <span className="text-rose-500">*</span></span>
                <input
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  onChange={(event) => setForm((prev) => ({ ...prev, purpose: event.target.value }))}
                  placeholder="e.g. Patient transfer to Zamboanga Medical Center, or official administrative mission"
                  required
                  value={form.purpose}
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 sm:col-span-2">
                <span>Destination (Address / Hospital / Landmark)</span>
                <input
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  onChange={(event) => setForm((prev) => ({ ...prev, destination: event.target.value }))}
                  placeholder="Specific destination address or institution"
                  value={form.destination}
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>Pickup Location</span>
                <select
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  onChange={(event) => setForm((prev) => ({ ...prev, pickup_location_id: event.target.value }))}
                  value={form.pickup_location_id}
                >
                  <option value="">Select pickup location (optional)</option>
                  {locations.map((location) => (
                    <option key={location.id} value={location.id}>{location.name}</option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>Dropoff Location</span>
                <select
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  onChange={(event) => setForm((prev) => ({ ...prev, dropoff_location_id: event.target.value }))}
                  value={form.dropoff_location_id}
                >
                  <option value="">Select dropoff location (optional)</option>
                  {locations.map((location) => (
                    <option key={location.id} value={location.id}>{location.name}</option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          {/* Section 4: Passengers & Special Remarks */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-teal-800 pb-2 border-b border-slate-100 flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-teal-100 text-teal-700 text-[10px]">4</span>
              Passengers & Additional Instructions
            </h4>
            <div className="mt-3 space-y-3.5">
              {isAmbulanceSelected ? (
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/90 p-3 text-xs text-amber-900 shadow-2xs">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-200 text-amber-800 text-[11px] font-black">!</span>
                  <div>
                    <p className="font-bold text-amber-950">Patient Identification Required</p>
                    <p className="mt-0.5 text-amber-800">
                      For ambulance dispatch, <strong>the first passenger is required to be the Patient's Name</strong>. Any additional passengers may be accompanying nurses, medical staff, or relatives.
                    </p>
                  </div>
                </div>
              ) : null}

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                  <span>Number of Passengers {isAmbulanceSelected ? <span className="text-rose-600 font-bold">(Min 1 - Patient)</span> : null}</span>
                  <input
                    className={`rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 shadow-2xs transition-all hover:border-slate-300 focus:ring-4 focus:outline-none ${
                      isAmbulanceSelected ? 'border-amber-300 focus:border-amber-500 focus:ring-amber-500/10' : 'border-slate-200 focus:border-teal-500 focus:ring-teal-500/10'
                    }`}
                    min={isAmbulanceSelected ? 1 : 1}
                    onBlur={() => {
                      if (isAmbulanceSelected) {
                        setForm((prev) => {
                          const parsed = Number.parseInt(prev.passengers, 10)
                          if (Number.isNaN(parsed) || parsed < 1) {
                            return { ...prev, passengers: '1' }
                          }
                          return prev
                        })
                      }
                    }}
                    onChange={(event) => setForm((prev) => ({ ...prev, passengers: event.target.value }))}
                    placeholder={isAmbulanceSelected ? '1 (Patient)' : 'e.g. 3'}
                    type="number"
                    value={form.passengers}
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 sm:col-span-2">
                  <span>Remarks / Special Equipment / Instructions</span>
                  <input
                    className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                    onChange={(event) => setForm((prev) => ({ ...prev, remarks: event.target.value }))}
                    placeholder={isAmbulanceSelected ? 'e.g. Patient diagnosis, portable oxygen, stretcher case' : 'e.g. Special equipment, route, or instructions'}
                    value={form.remarks}
                  />
                </label>
              </div>

              {passengerCount > 0 ? (
                <div className="rounded-2xl border border-slate-200/70 bg-slate-50/70 p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2.5">
                    Passenger Manifest ({passengerCount} {passengerCount === 1 ? 'Person' : 'People'})
                  </p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {form.passenger_names.map((name, index) => {
                      const isPatient = isAmbulanceSelected && index === 0

                      return (
                        <div className="flex flex-col gap-1" key={`passenger-${index}`}>
                          <label className="flex items-center justify-between text-[11px] font-semibold text-slate-700">
                            <span>
                              {isPatient ? (
                                <span className="flex items-center gap-1.5 font-bold text-rose-700">
                                  <span>Passenger 1: Patient Name</span>
                                  <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-rose-700">
                                    Required
                                  </span>
                                </span>
                              ) : (
                                <span>Passenger {index + 1} Name {isAmbulanceSelected ? '(Accompanying / Medical)' : ''}</span>
                              )}
                            </span>
                          </label>
                          <input
                            className={`rounded-xl border px-3.5 py-2 text-sm text-slate-800 placeholder:text-slate-400 shadow-2xs transition-all focus:ring-4 focus:outline-none ${
                              isPatient
                                ? 'border-rose-300 bg-white hover:border-rose-400 focus:border-rose-500 focus:ring-rose-500/10'
                                : 'border-slate-200 bg-white hover:border-slate-300 focus:border-teal-500 focus:ring-teal-500/10'
                            }`}
                            onChange={(event) => {
                              const nextName = event.target.value
                              setForm((prev) => ({
                                ...prev,
                                passenger_names: prev.passenger_names.map((existing, currentIndex) => (
                                  currentIndex === index ? nextName : existing
                                )),
                              }))
                            }}
                            placeholder={isPatient ? 'Patient full name (Required)' : `Passenger ${index + 1} full name`}
                            required
                            value={name}
                          />
                        </div>
                      )
                    })}
                  </div>
                </div>
              ) : null}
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
                  <span>Submitting...</span>
                </>
              ) : editingId ? (
                'Update Request'
              ) : (
                'Submit Request'
              )}
            </button>
          </div>
        </form>
      </FormModal>

      {isRequester ? (
        <article className="rounded-2xl border border-teal-100 bg-white p-4 md:p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-lg font-semibold text-slate-900">Travel Request Form</h3>
            <button className="rounded-xl bg-teal-700 px-3 py-2 text-sm font-semibold text-white transition hover:bg-teal-800" onClick={openNewRequestForm} type="button">
              Request New Travel
            </button>
          </div>
          <p className="text-sm text-slate-600">Create and manage your travel requests from the modal form.</p>
        </article>
      ) : null}

      {error ? <p className="text-sm font-medium text-red-600">{error}</p> : null}

      <FormModal
        maxWidthClass="max-w-4xl"
        onClose={closeRequestView}
        open={selectedRequest !== null}
        subtitle="Complete reservation itinerary, dispatch assignment, and approval controls."
        title={selectedRequest ? `Request View: ${selectedRequest.reservation_no}` : 'Request View'}
      >
        {selectedRequest ? (
          <>
            <div className="grid grid-cols-1 gap-3 text-sm md:grid-cols-2">
              <p>
                <span className="font-semibold text-slate-700">Requester:</span> {selectedRequest.requester_name}
                {selectedRequest.requester_unit_name ? (
                  <span className="ml-1.5 rounded-md bg-teal-50 px-1.5 py-0.5 text-xs font-semibold text-teal-800 border border-teal-200">
                    {selectedRequest.requester_unit_name}
                  </span>
                ) : null}
                <span className="text-slate-500"> ({selectedRequest.requester_phone ?? 'No contact number'})</span>
              </p>
              <p><span className="font-semibold text-slate-700">Vehicle:</span> {selectedRequest.vehicle_code} ({selectedRequest.vehicle_name})</p>
              <p><span className="font-semibold text-slate-700">Travel Date:</span> {formatDateRange(selectedRequest.start_at, selectedRequest.end_at)}</p>
              <p><span className="font-semibold text-slate-700">Status:</span> {selectedRequest.status}</p>
              <p><span className="font-semibold text-slate-700">Purpose:</span> {selectedRequest.purpose}</p>
              <p><span className="font-semibold text-slate-700">Destination:</span> {selectedRequest.destination ?? '-'}</p>
              <p><span className="font-semibold text-slate-700">Pickup:</span> {selectedRequest.pickup_location_name ?? '-'}</p>
              <p><span className="font-semibold text-slate-700">Dropoff:</span> {selectedRequest.dropoff_location_name ?? '-'}</p>
              {selectedRequest.service_type === 'ambulance' ? (
                <div className="md:col-span-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs space-y-1">
                  <p className="font-bold text-rose-900 text-sm">
                    Patient: <span className="font-semibold text-rose-800">{selectedRequest.passenger_names?.[0] || 'Unspecified'}</span>
                  </p>
                  {selectedRequest.passenger_names && selectedRequest.passenger_names.length > 1 ? (
                    <p className="text-slate-700 pt-1 border-t border-rose-200/60">
                      <span className="font-semibold text-slate-600">Accompanying Passengers:</span>{' '}
                      {selectedRequest.passenger_names.slice(1).join(', ')}
                    </p>
                  ) : null}
                </div>
              ) : (
                <>
                  <p><span className="font-semibold text-slate-700">Passengers:</span> {selectedRequest.passengers ?? '-'}</p>
                  <p className="md:col-span-2">
                    <span className="font-semibold text-slate-700">Passenger List:</span>{' '}
                    {selectedRequest.passenger_names && selectedRequest.passenger_names.length > 0
                      ? selectedRequest.passenger_names.join(', ')
                      : '-'}
                  </p>
                </>
              )}
              <p><span className="font-semibold text-slate-700">Priority:</span> {selectedRequest.priority}</p>
              <p>
                <span className="font-semibold text-slate-700">Assigned Driver:</span> {selectedRequest.driver_name ?? '-'}
                {selectedRequest.driver_name ? (
                  <span className="text-slate-500"> ({selectedRequest.driver_phone ?? 'No contact number'})</span>
                ) : null}
              </p>
              <p><span className="font-semibold text-slate-700">Remarks:</span> {selectedRequest.remarks ?? '-'}</p>
              {selectedRequest.status === 'rejected' ? (
                <p className="md:col-span-2">
                  <span className="font-semibold text-slate-700">Rejection Reason:</span>{' '}
                  {getRejectionReason(selectedRequest)}
                </p>
              ) : null}
              {selectedRequest.status === 'cancelled' ? (
                <p className="md:col-span-2">
                  <span className="font-semibold text-slate-700">Cancellation Reason:</span>{' '}
                  {getCancellationReason(selectedRequest)}
                </p>
              ) : null}
            </div>
            {canAdminEditTravelDates ? (
              <div className="mt-4 rounded-2xl border border-teal-100 bg-teal-50/40 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-teal-700">Admin Date Edit</p>
                    <p className="text-xs text-slate-600">Update the travel schedule window for pending or approved requests.</p>
                  </div>
                  <button
                    className="rounded-lg border border-teal-200 bg-white px-3 py-2 text-xs font-medium text-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
                    disabled={adminScheduleSaving || adminStartAt === '' || adminEndAt === ''}
                    onClick={() => updateTravelDates(selectedRequest.id).catch(() => setError('Failed to update travel dates.'))}
                    type="button"
                  >
                    {adminScheduleSaving ? 'Saving...' : 'Save Dates'}
                  </button>
                </div>
                <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                  <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
                    Start Date / Time
                    <input
                      className="rounded-xl border border-teal-200 px-3 py-2.5 text-sm outline-none ring-teal-400 focus:ring"
                      onChange={(event) => setAdminStartAt(event.target.value)}
                      type="datetime-local"
                      value={adminStartAt}
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
                    End Date / Time
                    <input
                      className="rounded-xl border border-teal-200 px-3 py-2.5 text-sm outline-none ring-teal-400 focus:ring"
                      onChange={(event) => setAdminEndAt(event.target.value)}
                      type="datetime-local"
                      value={adminEndAt}
                    />
                  </label>
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  Vehicle and driver conflict checks will run before saving.
                </p>
              </div>
            ) : null}
            <div className="mt-4 flex flex-wrap gap-2">
              {isRequester && selectedRequest.status === 'pending' ? (
                <>
                  <button className="rounded-lg border border-teal-200 px-2.5 py-1 text-xs font-medium text-teal-800" onClick={() => startEdit(selectedRequest)} type="button">Edit Request</button>
                  <button className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700" onClick={() => cancelRequest(selectedRequest.id).catch(() => setError('Failed to cancel request.'))} type="button">Cancel Request</button>
                </>
              ) : null}
              {isRequester && ['cancelled', 'rejected'].includes(selectedRequest.status) ? (
                <button className="rounded-lg border border-teal-200 px-2.5 py-1 text-xs font-medium text-teal-800" onClick={() => remakeRequest(selectedRequest)} type="button">Remake Request</button>
              ) : null}
              {isAdmin && selectedRequest.status === 'pending' ? (
                <div className="grid w-full gap-3 lg:grid-cols-2">
                  <div className="rounded-2xl border border-teal-100 bg-teal-50/40 p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-teal-700">Vehicle Assignment</p>
                    <select
                      className="mt-2 w-full rounded-xl border border-teal-200 px-3 py-2 text-xs text-teal-800 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
                      disabled={approvalAvailableVehiclesLoading || approvalAvailableVehiclesError !== ''}
                      onChange={(event) => setApprovalVehicleId(event.target.value)}
                      value={approvalVehicleId}
                    >
                      <option value="">{approvalVehiclePlaceholder}</option>
                      {approvalAvailableVehicleGroups.map((group) => (
                        <optgroup key={group.serviceType} label={group.label}>
                          {group.items.map((vehicle) => (
                            <option key={vehicle.id} value={vehicle.id}>{vehicle.vehicle_code} - {vehicle.make} {vehicle.model}</option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                    <p className={`mt-2 text-xs ${approvalAvailableVehiclesError !== '' ? 'text-red-600' : 'text-slate-500'}`}>
                      {approvalAvailableVehiclesError !== ''
                        ? approvalAvailableVehiclesError
                        : approvalAvailableVehiclesLoading
                          ? 'Loading available vehicles...'
                          : approvalAvailableVehicleGroups.length === 0
                            ? 'No vehicle is available for this request window.'
                            : `${approvalAvailableVehicles.length} vehicle${approvalAvailableVehicles.length === 1 ? '' : 's'} available for this request window.`}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-cyan-100 bg-cyan-50/40 p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-cyan-700">Driver Assignment</p>
                    <select
                      className="mt-2 w-full rounded-xl border border-teal-200 px-3 py-2 text-xs text-teal-800 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
                      disabled={approvalAvailableDriversLoading || approvalAvailableDriversError !== ''}
                      onChange={(event) => setApprovalDriverId(event.target.value)}
                      value={approvalDriverId}
                    >
                      <option value="">No driver assigned</option>
                      {approvalAvailableDriverOptions.map((driver) => (
                        <option key={driver.id} value={driver.id}>{driver.name}</option>
                      ))}
                    </select>
                    <p className={`mt-2 text-xs ${approvalAvailableDriversError !== '' ? 'text-red-600' : 'text-slate-500'}`}>
                      {approvalAvailableDriversError !== ''
                        ? approvalAvailableDriversError
                        : approvalAvailableDriversLoading
                          ? 'Loading available drivers...'
                          : approvalAvailableDriverOptions.length === 0
                            ? 'No driver is available for this request window.'
                            : `${approvalAvailableDrivers.length} driver${approvalAvailableDrivers.length === 1 ? '' : 's'} available for this request window.`}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-teal-100 bg-white p-3 lg:col-span-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button className="rounded-lg border border-teal-200 px-3 py-2 text-xs font-medium text-teal-800 disabled:cursor-not-allowed disabled:opacity-60" disabled={approvalVehicleId === '' || approvalAvailableVehiclesLoading || approvalAvailableVehiclesError !== '' || approvalAvailableDriversLoading || approvalAvailableDriversError !== ''} onClick={() => updateApprovedAssignment(selectedRequest.id).catch(() => setError('Failed to save assignment.'))} type="button">Assign</button>
                      <p className={`text-xs ${approvalAvailableVehiclesError !== '' || approvalAvailableDriversError !== '' ? 'text-red-600' : 'text-slate-500'}`}>
                        Select both fields to assign the request before approval.
                      </p>
                    </div>
                  </div>
                </div>
              ) : null}
              {isCao && selectedRequest.status === 'pending' ? (
                <>
                  <p className={`self-center text-xs ${selectedRequest.assigned_driver_id === null ? 'text-amber-700' : 'text-slate-500'}`}>
                    {selectedRequest.assigned_driver_id === null
                      ? 'Admin must assign a driver before CAO approval.'
                      : `Assigned vehicle ${selectedRequest.vehicle_code} and driver ${selectedRequest.driver_name ?? 'Pending assignment'} ready for approval.`}
                  </p>
                  <button className="rounded-lg border border-teal-200 px-2.5 py-1 text-xs font-medium text-teal-800 disabled:cursor-not-allowed disabled:opacity-60" disabled={selectedRequest.assigned_driver_id === null} onClick={() => approveRequest(selectedRequest.id).catch(() => setError('Failed to approve request.'))} type="button">Approve Request</button>
                  <input className="rounded-lg border border-red-200 px-2 py-1 text-xs" onChange={(event) => setRejectReason(event.target.value)} placeholder="Reject reason" value={rejectReason} />
                  <button className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700" onClick={() => submitReject(selectedRequest.id).catch(() => setError('Failed to reject request.'))} type="button">Reject</button>
                </>
              ) : null}
              {isAdmin && selectedRequest.status === 'approved' ? (
                <div className="grid w-full gap-3 lg:grid-cols-2">
                  <div className="rounded-2xl border border-teal-100 bg-teal-50/40 p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-teal-700">Vehicle Reassignment</p>
                    <select
                      className="mt-2 w-full rounded-xl border border-teal-200 px-3 py-2 text-xs text-teal-800 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
                      disabled={approvalAvailableVehiclesLoading || approvalAvailableVehiclesError !== ''}
                      onChange={(event) => setApprovalVehicleId(event.target.value)}
                      value={approvalVehicleId}
                    >
                      <option value="">Assigned vehicle</option>
                      {approvalAvailableVehicleGroups.map((group) => (
                        <optgroup key={group.serviceType} label={group.label}>
                          {group.items.map((vehicle) => (
                            <option key={vehicle.id} value={vehicle.id}>{vehicle.vehicle_code} - {vehicle.make} {vehicle.model}</option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                    <p className={`mt-2 text-xs ${approvalAvailableVehiclesError !== '' ? 'text-red-600' : 'text-slate-500'}`}>
                      {approvalAvailableVehiclesError !== ''
                        ? approvalAvailableVehiclesError
                        : approvalAvailableVehiclesLoading
                          ? 'Loading available vehicles...'
                          : approvalAvailableVehicleGroups.length === 0
                            ? 'No vehicle is available for this request window.'
                            : `${approvalAvailableVehicles.length} vehicle${approvalAvailableVehicles.length === 1 ? '' : 's'} available for this request window.`}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-cyan-100 bg-cyan-50/40 p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-cyan-700">Driver Reassignment</p>
                    <select
                      className="mt-2 w-full rounded-xl border border-teal-200 px-3 py-2 text-xs text-teal-800 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
                      disabled={approvalAvailableDriversLoading || approvalAvailableDriversError !== ''}
                      onChange={(event) => setApprovalDriverId(event.target.value)}
                      value={approvalDriverId}
                    >
                      <option value="">No driver assigned</option>
                      {approvalAvailableDriverOptions.map((driver) => (
                        <option key={driver.id} value={driver.id}>{driver.name}</option>
                      ))}
                    </select>
                    <p className={`mt-2 text-xs ${approvalAvailableDriversError !== '' ? 'text-red-600' : 'text-slate-500'}`}>
                      {approvalAvailableDriversError !== ''
                        ? approvalAvailableDriversError
                        : approvalAvailableDriversLoading
                          ? 'Loading available drivers...'
                          : approvalAvailableDriverOptions.length === 0
                            ? 'No driver is available for this request window.'
                            : `${approvalAvailableDrivers.length} driver${approvalAvailableDrivers.length === 1 ? '' : 's'} available for this request window.`}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-teal-100 bg-white p-3 lg:col-span-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button className="rounded-lg border border-teal-200 px-3 py-2 text-xs font-medium text-teal-800 disabled:cursor-not-allowed disabled:opacity-60" disabled={approvalVehicleId === '' || approvalAvailableVehiclesLoading || approvalAvailableVehiclesError !== '' || approvalAvailableDriversLoading || approvalAvailableDriversError !== ''} onClick={() => updateApprovedAssignment(selectedRequest.id).catch(() => setError('Failed to update assignment.'))} type="button">Reassign</button>
                      <input className="min-w-[220px] flex-1 rounded-lg border border-red-200 px-3 py-2 text-xs" onChange={(event) => setCancelApprovedReason(event.target.value)} placeholder="Cancellation remark" value={cancelApprovedReason} />
                      <button className="rounded-lg border border-red-200 px-3 py-2 text-xs font-medium text-red-700 disabled:cursor-not-allowed disabled:opacity-60" disabled={cancelApprovedReason.trim() === ''} onClick={() => managerCancelApproved(selectedRequest.id).catch(() => setError('Failed to cancel approved request.'))} type="button">Cancel Approved</button>
                    </div>
                    <p className={`mt-2 text-xs ${approvalAvailableVehiclesError !== '' || approvalAvailableDriversError !== '' ? 'text-red-600' : 'text-slate-500'}`}>
                      Both selectors above are limited to the selected request window.
                    </p>
                  </div>
                </div>
              ) : null}
            </div>
          </>
        ) : null}
      </FormModal>

      <article className="rounded-2xl border border-teal-100 bg-white">
        <div className="flex items-center justify-between border-b border-teal-100 px-4 py-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              {mode === 'active_only' ? 'Travel Requests' : 'All Travels'}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              {mode === 'active_only'
                ? 'Active travel registry showing pending, active, and approved dispatches.'
                : 'Complete registry of all institutional travel reservations across all operational statuses.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              className="rounded-xl border border-teal-200 px-3 py-2 text-xs font-medium text-teal-800 transition hover:bg-teal-50"
              onClick={() => {
                setFilterReference('')
                setFilterUnitId('')
                setFilterVehicleId('')
                setFilterStartDate('')
                setFilterEndDate('')
                setFilterDriverId('')
              }}
              type="button"
            >
              Clear Filters
            </button>
            <button className="rounded-xl border border-teal-200 px-3 py-2 text-xs font-medium text-teal-800" onClick={() => loadData()} type="button">
              Refresh
            </button>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 border-b border-teal-100 px-4 py-3">
          {statusTabs.map((tab) => {
            const count = tab.key === 'all'
              ? baseRequests.length
              : baseRequests.filter((item) => item.status === tab.key).length
            const active = statusTab === tab.key

            return (
              <button
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-teal-700 text-white shadow-xs'
                    : 'border border-teal-200 bg-white text-teal-800 hover:bg-teal-50'
                }`}
                key={tab.key}
                onClick={() => setStatusTab(tab.key)}
                type="button"
              >
                {tab.label} ({count})
              </button>
            )
          })}
        </div>
        <div className="grid grid-cols-1 gap-2 border-b border-teal-100 px-4 py-3 md:grid-cols-6">
          <input
            className="rounded-xl border border-teal-200 px-3 py-2 text-xs outline-none ring-teal-400 focus:ring"
            onChange={(event) => setFilterReference(event.target.value)}
            placeholder="Search reference #"
            value={filterReference}
          />
          <select
            className="rounded-xl border border-teal-200 px-3 py-2 text-xs outline-none ring-teal-400 focus:ring"
            onChange={(event) => setFilterUnitId(event.target.value)}
            value={filterUnitId}
          >
            <option value="">All offices / units</option>
            {unitOptions.map((unit) => (
              <option key={unit.id} value={unit.id}>{unit.name}</option>
            ))}
          </select>
          <select
            className="rounded-xl border border-teal-200 px-3 py-2 text-xs outline-none ring-teal-400 focus:ring"
            onChange={(event) => setFilterVehicleId(event.target.value)}
            value={filterVehicleId}
          >
            <option value="">All vehicles</option>
            {groupedVehicles.map((group) => (
              <optgroup key={group.serviceType} label={group.label}>
                {group.items.map((vehicle) => (
                  <option key={vehicle.id} value={vehicle.id}>
                    {vehicle.vehicle_code} ({vehicle.make} {vehicle.model})
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <select
            className="rounded-xl border border-teal-200 px-3 py-2 text-xs outline-none ring-teal-400 focus:ring"
            onChange={(event) => setFilterDriverId(event.target.value)}
            value={filterDriverId}
          >
            <option value="">All drivers</option>
            {driverOptions.map((driver) => (
              <option key={driver.id} value={driver.id}>{driver.name}</option>
            ))}
          </select>
          <label className="flex w-full min-w-0 items-center gap-1.5 rounded-xl border border-teal-200 px-3 py-2 text-xs text-slate-600 ring-teal-400 focus-within:ring">
            <span className="whitespace-nowrap font-medium text-slate-500">From</span>
            <input
              className="min-w-0 flex-1 border-0 bg-transparent p-0 text-xs text-slate-800 outline-none"
              onChange={(event) => setFilterStartDate(event.target.value)}
              type="date"
              value={filterStartDate}
            />
          </label>
          <label className="flex w-full min-w-0 items-center gap-1.5 rounded-xl border border-teal-200 px-3 py-2 text-xs text-slate-600 ring-teal-400 focus-within:ring">
            <span className="whitespace-nowrap font-medium text-slate-500">To</span>
            <input
              className="min-w-0 flex-1 border-0 bg-transparent p-0 text-xs text-slate-800 outline-none"
              onChange={(event) => setFilterEndDate(event.target.value)}
              type="date"
              value={filterEndDate}
            />
          </label>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-teal-50 text-xs uppercase tracking-wide text-slate-600">
              <tr>
                <th className="px-4 py-3">Ref</th>
                <th className="px-4 py-3">Requester</th>
                <th className="px-4 py-3">Vehicle</th>
                <th className="px-4 py-3">Schedule</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Driver</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? <tr><td className="px-4 py-6 text-slate-500" colSpan={7}>Loading requests...</td></tr> : null}
              {!loading && filteredRequests.length === 0 ? <tr><td className="px-4 py-6 text-slate-500" colSpan={7}>No travel requests found for current filters.</td></tr> : null}
              {!loading ? pagedFilteredRequests.map((item) => (
                <tr
                  className="cursor-pointer border-t border-slate-100 transition hover:bg-teal-50/40"
                  key={item.id}
                  onClick={() => openRequestView(item.id).catch(() => setError('Failed to load request view.'))}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      openRequestView(item.id).catch(() => setError('Failed to load request view.'))
                    }
                  }}
                  role="button"
                  tabIndex={0}
                >
                  <td className="px-4 py-3 font-medium text-slate-900">{item.reservation_no}</td>
                  <td className="px-4 py-3 text-slate-700">
                    <p className="font-medium text-slate-900">{item.requester_name}</p>
                    {item.requester_unit_name ? (
                      <p className="text-[11px] font-semibold text-teal-800">{item.requester_unit_name}</p>
                    ) : null}
                    <p className="mt-0.5 text-xs text-slate-500">{item.requester_phone ?? 'No contact number'}</p>
                  </td>
                  <td className="px-4 py-3 text-slate-700">{item.vehicle_code} ({item.vehicle_name})</td>
                  <td className="px-4 py-3 text-slate-700">{formatDateRange(item.start_at, item.end_at)}</td>
                  <td className="px-4 py-3">
                    <div className="space-y-1">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${requestStatusBadgeClass(item.status)}`}>
                        {item.status}
                      </span>
                      {item.status === 'cancelled' ? (
                        <p className="max-w-xs text-xs leading-5 text-slate-500">
                          Reason: {getCancellationReason(item)}
                        </p>
                      ) : null}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-slate-700">
                    <p>{item.driver_name ?? '-'}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {item.driver_name ? (item.driver_phone ?? 'No contact number') : '-'}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-2">
                      {isAdmin && ['pending', 'approved'].includes(item.status) ? (
                        <button
                          className="rounded-lg border border-cyan-200 px-2.5 py-1 text-xs font-medium text-cyan-800"
                          onClick={(event) => {
                            event.stopPropagation()
                            openRequestView(item.id).catch(() => setError('Failed to load request view.'))
                          }}
                          type="button"
                        >
                          Edit Dates
                        </button>
                      ) : null}
                      <button
                        className="rounded-lg border border-teal-200 px-2.5 py-1 text-xs font-medium text-teal-800"
                        onClick={(event) => {
                          event.stopPropagation()
                          openRequestView(item.id).catch(() => setError('Failed to load request view.'))
                        }}
                        type="button"
                      >
                        View
                      </button>
                      {isRequester && item.status === 'pending' ? (
                        <button
                          className="rounded-lg border border-teal-200 px-2.5 py-1 text-xs font-medium text-teal-800"
                          onClick={(event) => {
                            event.stopPropagation()
                            startEdit(item)
                          }}
                          type="button"
                        >
                          Edit
                        </button>
                      ) : null}
                      {isRequester && ['cancelled', 'rejected'].includes(item.status) ? (
                        <button
                          className="rounded-lg border border-teal-200 px-2.5 py-1 text-xs font-medium text-teal-800"
                          onClick={(event) => {
                            event.stopPropagation()
                            remakeRequest(item)
                          }}
                          type="button"
                        >
                          Remake
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              )) : null}
            </tbody>
          </table>
        </div>
        {!loading ? (
          <Pagination
            currentPage={currentPage}
            onPageChange={setCurrentPage}
            pageSize={pageSize}
            totalItems={filteredRequests.length}
          />
        ) : null}
      </article>
    </div>
  )
}


export default TravelRequestsPage

