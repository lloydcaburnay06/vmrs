import type { AuditLogItem } from '../types'
import { formatDateTime } from './dateTime'

export type AuditCategory =
  | 'Travel & Reservations'
  | 'Fleet & Vehicles'
  | 'Fuel & Maintenance'
  | 'Drivers & Duty Shifts'
  | 'User Accounts & Security'
  | 'General Operations'

export type FormattedAuditLog = {
  category: AuditCategory
  actionTitle: string
  badgeClass: string
  plainSummary: string
  friendlyDetails: Array<{ label: string; value: string }>
}

/**
 * Maps technical action codes to non-technical, human-friendly titles and badge styles.
 */
export function getActionMeta(action: string, entityType: string): {
  category: AuditCategory
  title: string
  badgeClass: string
} {
  const normalized = action.toLowerCase().trim()

  switch (normalized) {
    // Auth & Access
    case 'auth.login':
      return { category: 'User Accounts & Security', title: 'User Signed In', badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200' }
    case 'auth.logout':
      return { category: 'User Accounts & Security', title: 'User Signed Out', badgeClass: 'bg-slate-100 text-slate-700 border-slate-200' }
    case 'auth.registered':
      return { category: 'User Accounts & Security', title: 'Registration Submitted', badgeClass: 'bg-cyan-100 text-cyan-800 border-cyan-200' }
    case 'auth.profile_updated':
      return { category: 'User Accounts & Security', title: 'Profile Updated', badgeClass: 'bg-teal-100 text-teal-800 border-teal-200' }

    // Registrations & Users
    case 'registration.approved':
      return { category: 'User Accounts & Security', title: 'Registration Approved', badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200' }
    case 'registration.rejected':
      return { category: 'User Accounts & Security', title: 'Registration Rejected', badgeClass: 'bg-rose-100 text-rose-800 border-rose-200' }
    case 'user.created':
      return { category: 'User Accounts & Security', title: 'Account Created', badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200' }
    case 'user.updated':
      return { category: 'User Accounts & Security', title: 'Account Updated', badgeClass: 'bg-teal-100 text-teal-800 border-teal-200' }
    case 'user.deleted':
      return { category: 'User Accounts & Security', title: 'Account Deleted', badgeClass: 'bg-rose-100 text-rose-800 border-rose-200' }

    // Travel Requests & Reservations
    case 'travel_request.created':
      return { category: 'Travel & Reservations', title: 'Travel Request Submitted', badgeClass: 'bg-cyan-100 text-cyan-800 border-cyan-200' }
    case 'travel_request.updated':
      return { category: 'Travel & Reservations', title: 'Travel Request Updated', badgeClass: 'bg-teal-100 text-teal-800 border-teal-200' }
    case 'travel_request.approved':
      return { category: 'Travel & Reservations', title: 'Travel Request Approved', badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200' }
    case 'travel_request.rejected':
      return { category: 'Travel & Reservations', title: 'Travel Request Rejected', badgeClass: 'bg-rose-100 text-rose-800 border-rose-200' }
    case 'travel_request.cancelled':
    case 'travel_request.cancelled_by_manager':
      return { category: 'Travel & Reservations', title: 'Travel Request Cancelled', badgeClass: 'bg-amber-100 text-amber-800 border-amber-200' }
    case 'travel_request.driver_assigned':
      return { category: 'Travel & Reservations', title: 'Driver & Vehicle Assigned', badgeClass: 'bg-blue-100 text-blue-800 border-blue-200' }
    case 'travel_request.assignment_updated':
      return { category: 'Travel & Reservations', title: 'Driver/Vehicle Reassigned', badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-200' }
    case 'travel_request.schedule_updated':
      return { category: 'Travel & Reservations', title: 'Travel Schedule Updated', badgeClass: 'bg-purple-100 text-purple-800 border-purple-200' }
    case 'driver_schedule.travel_started':
      return { category: 'Travel & Reservations', title: 'Trip Departed', badgeClass: 'bg-sky-100 text-sky-800 border-sky-200' }
    case 'driver_schedule.reassigned':
      return { category: 'Travel & Reservations', title: 'Driver Reassigned', badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-200' }
    case 'driver_schedule.unassigned':
      return { category: 'Travel & Reservations', title: 'Driver Unassigned', badgeClass: 'bg-amber-100 text-amber-800 border-amber-200' }
    case 'trip_log.completed':
      return { category: 'Travel & Reservations', title: 'Trip Completed & Logged', badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200' }
    case 'trip_log.updated':
      return { category: 'Travel & Reservations', title: 'Completed Trip Details Edited', badgeClass: 'bg-teal-100 text-teal-800 border-teal-200' }

    // Fleet & Vehicles
    case 'vehicle.created':
      return { category: 'Fleet & Vehicles', title: 'Vehicle Added to Fleet', badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200' }
    case 'vehicle.updated':
      return { category: 'Fleet & Vehicles', title: 'Vehicle Details Updated', badgeClass: 'bg-teal-100 text-teal-800 border-teal-200' }
    case 'vehicle.deleted':
      return { category: 'Fleet & Vehicles', title: 'Vehicle Removed from Fleet', badgeClass: 'bg-rose-100 text-rose-800 border-rose-200' }
    case 'vehicle_type.created':
      return { category: 'Fleet & Vehicles', title: 'Vehicle Category Added', badgeClass: 'bg-teal-100 text-teal-800 border-teal-200' }
    case 'vehicle_type.updated':
      return { category: 'Fleet & Vehicles', title: 'Vehicle Category Updated', badgeClass: 'bg-teal-100 text-teal-800 border-teal-200' }
    case 'vehicle_type.deleted':
      return { category: 'Fleet & Vehicles', title: 'Vehicle Category Removed', badgeClass: 'bg-rose-100 text-rose-800 border-rose-200' }

    // Maintenance & Fuel
    case 'maintenance_record.created':
      return { category: 'Fuel & Maintenance', title: 'Maintenance Scheduled', badgeClass: 'bg-amber-100 text-amber-800 border-amber-200' }
    case 'maintenance_record.updated':
      return { category: 'Fuel & Maintenance', title: 'Maintenance Record Updated', badgeClass: 'bg-teal-100 text-teal-800 border-teal-200' }
    case 'maintenance_record.deleted':
      return { category: 'Fuel & Maintenance', title: 'Maintenance Record Removed', badgeClass: 'bg-rose-100 text-rose-800 border-rose-200' }
    case 'fuel_log.created':
      return { category: 'Fuel & Maintenance', title: 'Refuel Recorded', badgeClass: 'bg-cyan-100 text-cyan-800 border-cyan-200' }
    case 'fuel_log.updated':
      return { category: 'Fuel & Maintenance', title: 'Fuel Entry Updated', badgeClass: 'bg-teal-100 text-teal-800 border-teal-200' }
    case 'fuel_log.deleted':
      return { category: 'Fuel & Maintenance', title: 'Fuel Entry Removed', badgeClass: 'bg-rose-100 text-rose-800 border-rose-200' }

    // Drivers & Duty Schedules
    case 'driver.created':
      return { category: 'Drivers & Duty Shifts', title: 'Driver Registered', badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200' }
    case 'driver.updated':
      return { category: 'Drivers & Duty Shifts', title: 'Driver Profile Updated', badgeClass: 'bg-teal-100 text-teal-800 border-teal-200' }
    case 'driver.deleted':
      return { category: 'Drivers & Duty Shifts', title: 'Driver Profile Removed', badgeClass: 'bg-rose-100 text-rose-800 border-rose-200' }
    case 'driver_work_schedule.created':
      return { category: 'Drivers & Duty Shifts', title: 'Duty Shift Assigned', badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-200' }
    case 'driver_work_schedule.updated':
      return { category: 'Drivers & Duty Shifts', title: 'Duty Shift Updated', badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-200' }
    case 'driver_work_schedule.deleted':
      return { category: 'Drivers & Duty Shifts', title: 'Duty Shift Removed', badgeClass: 'bg-rose-100 text-rose-800 border-rose-200' }
    case 'driver_work_schedule.generated':
      return { category: 'Drivers & Duty Shifts', title: 'Duty Shifts Auto-Generated', badgeClass: 'bg-purple-100 text-purple-800 border-purple-200' }
    case 'driver_work_schedule.weekly_upserted':
      return { category: 'Drivers & Duty Shifts', title: 'Weekly Roster Updated', badgeClass: 'bg-purple-100 text-purple-800 border-purple-200' }

    // Locations
    case 'location.created':
      return { category: 'General Operations', title: 'Hospital Location Added', badgeClass: 'bg-teal-100 text-teal-800 border-teal-200' }
    case 'location.updated':
      return { category: 'General Operations', title: 'Location Updated', badgeClass: 'bg-teal-100 text-teal-800 border-teal-200' }
    case 'location.deleted':
      return { category: 'General Operations', title: 'Location Removed', badgeClass: 'bg-rose-100 text-rose-800 border-rose-200' }

    default: {
      const fallbackTitle = action
        .split('.')
        .map((part) => part.replace(/_/g, ' '))
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' - ')

      const category: AuditCategory = entityType.includes('travel') || entityType.includes('trip')
        ? 'Travel & Reservations'
        : entityType.includes('vehicle')
          ? 'Fleet & Vehicles'
          : entityType.includes('driver')
            ? 'Drivers & Duty Shifts'
            : entityType.includes('fuel') || entityType.includes('maintenance')
              ? 'Fuel & Maintenance'
              : 'General Operations'

      return {
        category,
        title: fallbackTitle,
        badgeClass: 'bg-slate-100 text-slate-800 border-slate-200',
      }
    }
  }
}

/**
 * Generates an easy-to-read, natural English narrative sentence for what actually happened.
 */
export function formatAuditSummary(item: AuditLogItem): FormattedAuditLog {
  const { category, title: actionTitle, badgeClass } = getActionMeta(item.action, item.entity_type)
  const userDisplay = item.user_name?.trim() || item.user_email || 'System'

  let data: Record<string, unknown> = {}
  if (item.payload) {
    try {
      data = JSON.parse(item.payload) as Record<string, unknown>
    } catch {
      data = {}
    }
  }

  let plainSummary = ''
  const friendlyDetails: Array<{ label: string; value: string }> = []

  const action = item.action.toLowerCase().trim()

  switch (action) {
    case 'auth.login': {
      const roleStr = data.role ? ` as ${String(data.role).toUpperCase()}` : ''
      plainSummary = `${userDisplay} signed in to the system${roleStr}.`
      if (data.email) friendlyDetails.push({ label: 'Email Account', value: String(data.email) })
      if (data.role) friendlyDetails.push({ label: 'System Role', value: String(data.role).toUpperCase() })
      break
    }

    case 'auth.logout': {
      plainSummary = `${userDisplay} signed out.`
      if (data.email) friendlyDetails.push({ label: 'Email Account', value: String(data.email) })
      break
    }

    case 'auth.registered': {
      const emp = data.employee_no ? `(Emp #${data.employee_no})` : ''
      const email = data.email ? String(data.email) : ''
      plainSummary = `New requester account registered for ${email} ${emp}. Pending administrator review.`
      if (data.email) friendlyDetails.push({ label: 'Applicant Email', value: String(data.email) })
      if (data.role) friendlyDetails.push({ label: 'Requested Role', value: String(data.role) })
      if (data.status) friendlyDetails.push({ label: 'Account Status', value: 'Pending Approval' })
      break
    }

    case 'auth.profile_updated': {
      plainSummary = `${userDisplay} updated their personal profile settings.`
      if (data.email) friendlyDetails.push({ label: 'Email Address', value: String(data.email) })
      break
    }

    case 'registration.approved': {
      const targetEmail = data.email ? String(data.email) : `User #${item.entity_id}`
      plainSummary = `${userDisplay} approved account registration for ${targetEmail}.`
      if (data.email) friendlyDetails.push({ label: 'Approved User Email', value: String(data.email) })
      if (data.role_name) friendlyDetails.push({ label: 'Assigned Role', value: String(data.role_name).toUpperCase() })
      break
    }

    case 'registration.rejected': {
      const targetEmail = data.email ? String(data.email) : `User #${item.entity_id}`
      plainSummary = `${userDisplay} rejected registration application for ${targetEmail}.`
      if (data.email) friendlyDetails.push({ label: 'Rejected User Email', value: String(data.email) })
      break
    }

    case 'user.created': {
      const targetEmail = data.email ? String(data.email) : `User #${item.entity_id}`
      plainSummary = `${userDisplay} created new user account for ${targetEmail}.`
      if (data.email) friendlyDetails.push({ label: 'User Email', value: String(data.email) })
      if (data.status) friendlyDetails.push({ label: 'Initial Status', value: String(data.status) })
      break
    }

    case 'user.updated': {
      const targetEmail = data.email ? String(data.email) : `User #${item.entity_id}`
      plainSummary = `${userDisplay} updated account details for ${targetEmail}.`
      if (data.email) friendlyDetails.push({ label: 'User Email', value: String(data.email) })
      if (data.status) friendlyDetails.push({ label: 'Status', value: String(data.status) })
      break
    }

    case 'user.deleted': {
      const targetEmail = data.email ? String(data.email) : `User #${item.entity_id}`
      plainSummary = `${userDisplay} deleted user account for ${targetEmail}.`
      break
    }

    case 'travel_request.created': {
      const tripNo = data.reservation_no ? String(data.reservation_no) : `#${item.entity_id}`
      const prio = data.priority ? ` (${String(data.priority).toUpperCase()} priority)` : ''
      plainSummary = `${userDisplay} submitted new travel request ${tripNo}${prio}.`
      if (data.reservation_no) friendlyDetails.push({ label: 'Trip Reference', value: String(data.reservation_no) })
      if (data.start_at) friendlyDetails.push({ label: 'Departure Schedule', value: formatDateTime(String(data.start_at)) })
      if (data.end_at) friendlyDetails.push({ label: 'Return Schedule', value: formatDateTime(String(data.end_at)) })
      if (data.priority) friendlyDetails.push({ label: 'Priority', value: String(data.priority).toUpperCase() })
      break
    }

    case 'travel_request.approved': {
      const tripNo = data.reservation_no ? String(data.reservation_no) : `#${item.entity_id}`
      plainSummary = `${userDisplay} approved travel request ${tripNo}.`
      if (data.reservation_no) friendlyDetails.push({ label: 'Trip Reference', value: String(data.reservation_no) })
      if (data.status) friendlyDetails.push({ label: 'New Status', value: 'Approved' })
      break
    }

    case 'travel_request.rejected': {
      const tripNo = data.reservation_no ? String(data.reservation_no) : `#${item.entity_id}`
      const reason = data.reason ? ` Reason: "${data.reason}"` : ''
      plainSummary = `${userDisplay} rejected travel request ${tripNo}.${reason}`
      if (data.reservation_no) friendlyDetails.push({ label: 'Trip Reference', value: String(data.reservation_no) })
      if (data.reason) friendlyDetails.push({ label: 'Rejection Reason', value: String(data.reason) })
      break
    }

    case 'travel_request.cancelled':
    case 'travel_request.cancelled_by_manager': {
      const tripNo = data.reservation_no ? String(data.reservation_no) : `#${item.entity_id}`
      plainSummary = `${userDisplay} cancelled travel request ${tripNo}.`
      if (data.reservation_no) friendlyDetails.push({ label: 'Trip Reference', value: String(data.reservation_no) })
      break
    }

    case 'travel_request.driver_assigned':
    case 'travel_request.assignment_updated': {
      const tripNo = data.reservation_no ? String(data.reservation_no) : `#${item.entity_id}`
      plainSummary = `${userDisplay} assigned driver and vehicle to travel request ${tripNo}.`
      if (data.reservation_no) friendlyDetails.push({ label: 'Trip Reference', value: String(data.reservation_no) })
      if (data.driver_id) friendlyDetails.push({ label: 'Assigned Driver ID', value: String(data.driver_id) })
      if (data.vehicle_id) friendlyDetails.push({ label: 'Assigned Vehicle ID', value: String(data.vehicle_id) })
      break
    }

    case 'travel_request.schedule_updated': {
      const tripNo = data.reservation_no ? String(data.reservation_no) : `#${item.entity_id}`
      plainSummary = `${userDisplay} updated the itinerary schedule for travel request ${tripNo}.`
      if (data.start_at) friendlyDetails.push({ label: 'New Departure', value: formatDateTime(String(data.start_at)) })
      if (data.end_at) friendlyDetails.push({ label: 'New Return', value: formatDateTime(String(data.end_at)) })
      break
    }

    case 'driver_schedule.travel_started': {
      const tripNo = `#${item.entity_id}`
      plainSummary = `${userDisplay} confirmed departure for travel request ${tripNo}. Trip is now active.`
      break
    }

    case 'trip_log.completed': {
      const tripNo = data.reservation_no ? String(data.reservation_no) : `#${item.entity_id}`
      const distance = data.distance_km ? ` (${data.distance_km} km traveled)` : ''
      plainSummary = `${userDisplay} logged trip completion for travel request ${tripNo}${distance}.`
      if (data.reservation_no) friendlyDetails.push({ label: 'Trip Reference', value: String(data.reservation_no) })
      if (data.distance_km) friendlyDetails.push({ label: 'Distance Covered', value: `${data.distance_km} km` })
      if (data.check_in_at) friendlyDetails.push({ label: 'Arrival Time', value: formatDateTime(String(data.check_in_at)) })
      break
    }

    case 'trip_log.updated': {
      const tripNo = data.reservation_no ? String(data.reservation_no) : `#${item.entity_id}`
      plainSummary = `${userDisplay} edited trip log details for completed travel request ${tripNo}.`
      if (data.reservation_no) friendlyDetails.push({ label: 'Trip Reference', value: String(data.reservation_no) })
      if (data.check_out_at) friendlyDetails.push({ label: 'Departure Time', value: formatDateTime(String(data.check_out_at)) })
      if (data.check_in_at) friendlyDetails.push({ label: 'Arrival Time', value: formatDateTime(String(data.check_in_at)) })
      if (data.start_odometer_km !== undefined && data.start_odometer_km !== null) friendlyDetails.push({ label: 'Start Odometer', value: `${data.start_odometer_km} km` })
      if (data.end_odometer_km !== undefined && data.end_odometer_km !== null) friendlyDetails.push({ label: 'End Odometer', value: `${data.end_odometer_km} km` })
      if (data.distance_km) friendlyDetails.push({ label: 'Calculated Distance', value: `${data.distance_km} km` })
      if (data.fuel_used_liters) friendlyDetails.push({ label: 'Fuel Consumed', value: `${data.fuel_used_liters} L` })
      break
    }

    case 'fuel_log.created': {
      const liters = data.liters ? `${data.liters} L` : ''
      const cost = data.total_amount ? ` (₱${Number(data.total_amount).toLocaleString('en-PH', { minimumFractionDigits: 2 })})` : ''
      plainSummary = `${userDisplay} logged a fuel purchase of ${liters}${cost}.`
      if (data.vehicle_id) friendlyDetails.push({ label: 'Vehicle ID', value: `#${data.vehicle_id}` })
      if (data.liters) friendlyDetails.push({ label: 'Volume Purchased', value: `${data.liters} Liters` })
      if (data.total_amount) friendlyDetails.push({ label: 'Total Cost', value: `₱${Number(data.total_amount).toLocaleString('en-PH', { minimumFractionDigits: 2 })}` })
      if (data.fuel_date) friendlyDetails.push({ label: 'Date of Refuel', value: String(data.fuel_date) })
      break
    }

    case 'maintenance_record.created': {
      const type = data.maintenance_type ? String(data.maintenance_type) : 'Service'
      plainSummary = `${userDisplay} scheduled ${type} maintenance for Vehicle #${data.vehicle_id ?? item.entity_id}.`
      if (data.maintenance_type) friendlyDetails.push({ label: 'Maintenance Type', value: String(data.maintenance_type).toUpperCase() })
      if (data.vehicle_id) friendlyDetails.push({ label: 'Vehicle ID', value: `#${data.vehicle_id}` })
      if (data.status) friendlyDetails.push({ label: 'Status', value: String(data.status) })
      break
    }

    case 'maintenance_record.updated': {
      const status = data.status ? ` marked as ${String(data.status).toUpperCase()}` : ' updated'
      plainSummary = `${userDisplay} updated maintenance record #${item.entity_id}${status}.`
      if (data.maintenance_type) friendlyDetails.push({ label: 'Maintenance Type', value: String(data.maintenance_type).toUpperCase() })
      if (data.status) friendlyDetails.push({ label: 'Status', value: String(data.status).toUpperCase() })
      break
    }

    case 'vehicle.created': {
      const code = data.vehicle_code ? String(data.vehicle_code) : `#${item.entity_id}`
      const make = data.make && data.model ? ` (${data.make} ${data.model})` : ''
      plainSummary = `${userDisplay} added new vehicle ${code}${make} to the hospital fleet.`
      if (data.vehicle_code) friendlyDetails.push({ label: 'Vehicle Code', value: String(data.vehicle_code) })
      if (data.plate_no) friendlyDetails.push({ label: 'License Plate', value: String(data.plate_no) })
      if (data.status) friendlyDetails.push({ label: 'Fleet Status', value: String(data.status) })
      break
    }

    case 'driver_work_schedule.created': {
      const shift = data.shift_code ? `Shift ${data.shift_code}` : 'duty shift'
      const date = data.shift_date ? ` for ${data.shift_date}` : ''
      plainSummary = `${userDisplay} scheduled driver duty ${shift}${date}.`
      if (data.shift_code) friendlyDetails.push({ label: 'Shift Code', value: String(data.shift_code) })
      if (data.shift_date) friendlyDetails.push({ label: 'Scheduled Date', value: String(data.shift_date) })
      break
    }

    case 'driver_work_schedule.generated': {
      plainSummary = `${userDisplay} auto-generated driver work schedules for upcoming period.`
      break
    }

    default: {
      const entityStr = item.entity_type ? item.entity_type.replace(/_/g, ' ') : 'item'
      const idStr = item.entity_id !== null ? ` #${item.entity_id}` : ''
      plainSummary = `${userDisplay} performed ${actionTitle.toLowerCase()} on ${entityStr}${idStr}.`
      break
    }
  }

  // Fallback if friendlyDetails is empty and data has entries
  if (friendlyDetails.length === 0 && Object.keys(data).length > 0) {
    Object.entries(data).slice(0, 6).forEach(([k, v]) => {
      if (v !== null && typeof v !== 'object') {
        const cleanLabel = k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
        friendlyDetails.push({ label: cleanLabel, value: String(v) })
      }
    })
  }

  return {
    category,
    actionTitle,
    badgeClass,
    plainSummary,
    friendlyDetails,
  }
}
