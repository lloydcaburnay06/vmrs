export const navigationSections = [
  {
    label: 'Operations',
    items: [
      { label: 'Dashboard', path: '/dashboard' },
      { label: 'Calendar', path: '/calendar' },
      { label: 'Travel Requests', path: '/travel-requests' },
      { label: 'All Travels', path: '/all-travels' },
      { label: 'Driver Schedules', path: '/driver-schedules' },
      { label: 'Driver Work Schedules', path: '/driver-work-schedules' },
      { label: 'Driver Profiles', path: '/driver-profile' },
      { label: 'Trip Logs', path: '/trip-logs' },
    ],
  },
  {
    label: 'Fleet',
    items: [
      { label: 'Vehicles', path: '/vehicles' },
      { label: 'Maintenance', path: '/maintenance-records' },
      { label: 'Fuel Logs', path: '/fuel-logs' },
      { label: 'Locations', path: '/locations' },
      { label: 'Vehicle Types', path: '/vehicle-types' },
    ],
  },
  {
    label: 'Administration',
    items: [
      { label: 'Registrations', path: '/registrations' },
      { label: 'Users', path: '/users' },
      { label: 'Drivers', path: '/drivers' },
      { label: 'Reports', path: '/reports' },
      { label: 'Audit Logs', path: '/audit-logs' },
      { label: 'Settings', path: '/settings' },
    ],
  },
]

export const navigation = navigationSections.flatMap((section) => section.items)

declare global {
  interface Window {
    __VMRS_BASE_PATH__?: string
    __VMRS_API_BASE_URL__?: string
  }
}

const normalizeBasePath = (value: string | undefined): string => {
  if (!value) {
    return ''
  }

  const trimmed = value.trim().replace(/^\/+|\/+$/g, '')
  return trimmed === '' ? '' : `/${trimmed}`
}

const normalizeApiBase = (value: string | undefined): string => {
  if (!value) {
    return ''
  }

  const trimmed = value.trim()
  if (trimmed === '') {
    return ''
  }

  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed.replace(/\/+$/g, '')
  }

  return normalizeBasePath(trimmed)
}

const readMetaContent = (name: string): string | undefined => {
  if (typeof document === 'undefined') {
    return undefined
  }

  return document.querySelector(`meta[name="${name}"]`)?.getAttribute('content') ?? undefined
}

export const appBasePath = normalizeBasePath(readMetaContent('vmrs-base-path') ?? window.__VMRS_BASE_PATH__)
export const apiBasePrefix =
  normalizeApiBase(import.meta.env.VITE_API_BASE_URL) ||
  normalizeApiBase(readMetaContent('vmrs-api-base-url')) ||
  normalizeApiBase(window.__VMRS_API_BASE_URL__) ||
  appBasePath

const withPublicSuffix = (value: string): string => {
  const normalized = normalizeBasePath(value)
  if (normalized === '') {
    return '/public'
  }

  return normalized.endsWith('/public') ? normalized : `${normalized}/public`
}

export const apiBaseFallbackPrefixes = Array.from(
  new Set(
    [
      apiBasePrefix,
      withPublicSuffix(appBasePath),
      '/public',
    ].filter((value) => value !== ''),
  ),
)
