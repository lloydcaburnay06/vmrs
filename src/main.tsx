import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App'
import { apiBaseFallbackPrefixes, apiBasePrefix, appBasePath } from './config'

const originalFetch = window.fetch.bind(window)
const unsafeMethods = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])
const csrfExemptPaths = new Set(['/api/auth/login', '/api/auth/register', '/api/health'])

const readMetaContent = (name: string): string => {
  const element = document.querySelector(`meta[name="${name}"]`)
  return element?.getAttribute('content') ?? ''
}

let csrfToken = readMetaContent('vmrs-csrf-token')

const updateCsrfToken = (response: Response): void => {
  const nextToken = response.headers.get('X-CSRF-Token')
  if (nextToken && nextToken.trim() !== '') {
    csrfToken = nextToken
  }
}

window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  if (typeof input !== 'string' && !(input instanceof URL)) {
    return originalFetch(input, init)
  }

  const requestUrl = new URL(typeof input === 'string' ? input : input.toString(), window.location.origin)
  const requestMethod = (init?.method ?? 'GET').toUpperCase()

  if (requestUrl.origin !== window.location.origin) {
    return originalFetch(input, init)
  }

  const nextInit: RequestInit = init ? { ...init } : {}
  if (unsafeMethods.has(requestMethod) && !csrfExemptPaths.has(requestUrl.pathname) && csrfToken !== '') {
    const headers = new Headers(nextInit.headers ?? {})
    headers.set('X-CSRF-Token', csrfToken)
    nextInit.headers = headers
  }

  const apiSegmentIndex = requestUrl.pathname.indexOf('/api/')
  if (apiSegmentIndex === -1) {
    const response = await originalFetch(input, nextInit)
    updateCsrfToken(response)
    return response
  }

  const primaryResponse = await originalFetch(input, nextInit)
  updateCsrfToken(primaryResponse)
  if (primaryResponse.status !== 404) {
    return primaryResponse
  }

  const apiSuffix = requestUrl.pathname.slice(apiSegmentIndex)
  const attemptedPrefixes = new Set([
    requestUrl.pathname.slice(0, apiSegmentIndex),
    apiBasePrefix,
  ])

  for (const fallbackPrefix of apiBaseFallbackPrefixes) {
    if (attemptedPrefixes.has(fallbackPrefix)) {
      continue
    }

    const fallbackUrl = new URL(requestUrl.toString())
    fallbackUrl.pathname = `${fallbackPrefix}${apiSuffix}`.replace(/\/{2,}/g, '/')

    const fallbackResponse = await originalFetch(fallbackUrl.toString(), nextInit)
    updateCsrfToken(fallbackResponse)
    if (fallbackResponse.status !== 404) {
      return fallbackResponse
    }
  }

  return primaryResponse
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter basename={appBasePath}>
      <App />
    </BrowserRouter>
  </StrictMode>,
)
