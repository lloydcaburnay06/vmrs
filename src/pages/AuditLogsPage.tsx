import { useEffect, useMemo, useState } from 'react'
import FormModal from '../components/FormModal'
import Pagination from '../components/Pagination'
import { apiBasePrefix } from '../config'
import type { AuditLogItem, AuthUser } from '../types'
import { formatDateTime } from '../utils/dateTime'
import { formatAuditSummary, type AuditCategory } from '../utils/auditLogFormatter'

function AuditLogsPage({ currentUser }: { currentUser: AuthUser }) {
  const [items, setItems] = useState<AuditLogItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<string>('all')
  const [actionFilter, setActionFilter] = useState('')
  const [searchFilter, setSearchFilter] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [selectedLog, setSelectedLog] = useState<AuditLogItem | null>(null)
  const [showTechnicalDetails, setShowTechnicalDetails] = useState(false)

  const canAccess = currentUser.role === 'admin' || currentUser.role === 'manager'

  const loadAuditLogs = async () => {
    setLoading(true)
    setError('')

    try {
      const response = await fetch(`${apiBasePrefix}/api/audit-logs`)
      if (!response.ok) {
        const body = (await response.json()) as { error?: string }
        setError(body.error ?? 'Failed to load audit logs.')
        setLoading(false)
        return
      }

      const payload = (await response.json()) as { data: AuditLogItem[] }
      setItems(payload.data)
    } catch {
      setError('Unable to connect to audit log endpoint.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!canAccess) {
      return
    }

    loadAuditLogs().catch(() => setLoading(false))
  }, [canAccess])

  // Map each log item with its non-technical formatting
  const formattedItems = useMemo(() => {
    return items.map((item) => ({
      item,
      formatted: formatAuditSummary(item),
    }))
  }, [items])

  // Distinct categories available in current logs
  const categoryOptions = useMemo(() => {
    const set = new Set<AuditCategory>()
    formattedItems.forEach(({ formatted }) => set.add(formatted.category))
    return Array.from(set).sort()
  }, [formattedItems])

  // Distinct friendly actions available in current logs
  const actionOptions = useMemo(() => {
    const map = new Map<string, string>()
    formattedItems.forEach(({ item, formatted }) => {
      if (categoryFilter === 'all' || formatted.category === categoryFilter) {
        map.set(item.action, formatted.actionTitle)
      }
    })
    return Array.from(map.entries())
      .map(([actionKey, actionTitle]) => ({ actionKey, actionTitle }))
      .sort((a, b) => a.actionTitle.localeCompare(b.actionTitle))
  }, [formattedItems, categoryFilter])

  const filteredItems = useMemo(() => {
    const needle = searchFilter.trim().toLowerCase()

    return formattedItems.filter(({ item, formatted }) => {
      if (categoryFilter !== 'all' && formatted.category !== categoryFilter) {
        return false
      }

      if (actionFilter !== '' && item.action !== actionFilter) {
        return false
      }

      if (needle === '') {
        return true
      }

      return [
        formatted.plainSummary,
        formatted.actionTitle,
        formatted.category,
        item.user_name ?? '',
        item.user_email ?? '',
        item.action,
        item.entity_type,
        String(item.entity_id ?? ''),
        item.payload ?? '',
      ].some((value) => value.toLowerCase().includes(needle))
    })
  }, [formattedItems, categoryFilter, actionFilter, searchFilter])

  useEffect(() => {
    setCurrentPage(1)
  }, [categoryFilter, actionFilter, searchFilter])

  const pageSize = 12
  const pagedItems = useMemo(() => {
    const start = (currentPage - 1) * pageSize
    return filteredItems.slice(start, start + pageSize)
  }, [currentPage, filteredItems])

  const openLog = async (id: number) => {
    setError('')
    setShowTechnicalDetails(false)

    try {
      const response = await fetch(`${apiBasePrefix}/api/audit-logs/item?id=${id}`)
      if (!response.ok) {
        const body = (await response.json()) as { error?: string }
        setError(body.error ?? 'Failed to load audit log details.')
        return
      }

      const payload = (await response.json()) as { data: AuditLogItem }
      setSelectedLog(payload.data)
    } catch {
      setError('Unable to load audit log details.')
    }
  }

  const selectedLogMeta = useMemo(() => {
    if (!selectedLog) return null
    return formatAuditSummary(selectedLog)
  }, [selectedLog])

  if (!canAccess) {
    return (
      <section className="rounded-2xl border border-dashed border-teal-200 bg-teal-50/70 p-8 text-center">
        <h3 className="text-xl font-semibold text-slate-900">Audit Logs</h3>
        <p className="mt-2 text-sm text-slate-600">Only admin and manager users can access audit logs.</p>
      </section>
    )
  }

  return (
    <div className="space-y-5">
      {/* Friendly Detail Modal */}
      <FormModal
        maxWidthClass="max-w-3xl"
        onClose={() => {
          setSelectedLog(null)
          setShowTechnicalDetails(false)
        }}
        open={selectedLog !== null}
        subtitle="Plain-English summary, actor identity, and system event metadata."
        title={selectedLogMeta ? selectedLogMeta.actionTitle : 'Activity Details'}
      >
        {selectedLog && selectedLogMeta ? (
          <div className="space-y-4">
            {/* Friendly Plain-English Narrative Banner */}
            <div className="rounded-2xl border border-teal-200/80 bg-teal-50/70 p-4">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-teal-600 text-white shadow-sm">
                  <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-teal-800">Activity Overview</p>
                  <p className="mt-1 text-sm font-semibold leading-relaxed text-slate-800">
                    {selectedLogMeta.plainSummary}
                  </p>
                </div>
              </div>
            </div>

            {/* General Information Grid */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Performed By</p>
                <p className="mt-1 text-sm font-bold text-slate-900">
                  {selectedLog.user_name || 'Automated System'}
                </p>
                {selectedLog.user_email ? (
                  <p className="text-xs text-slate-600">{selectedLog.user_email}</p>
                ) : null}
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Date & Time</p>
                <p className="mt-1 text-sm font-bold text-slate-900">
                  {formatDateTime(selectedLog.created_at)}
                </p>
                <span className={`mt-1 inline-flex rounded-md border px-2 py-0.5 text-xs font-medium ${selectedLogMeta.badgeClass}`}>
                  {selectedLogMeta.category}
                </span>
              </div>
            </div>

            {/* Visual Friendly Activity Details */}
            {selectedLogMeta.friendlyDetails.length > 0 ? (
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-600">Recorded Information</p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {selectedLogMeta.friendlyDetails.map((detail, idx) => (
                    <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-white p-3 shadow-xs" key={idx}>
                      <span className="text-xs font-medium text-slate-500">{detail.label}</span>
                      <span className="text-sm font-semibold text-slate-900">{detail.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Technical Details Accordion (For IT Staff) */}
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
              <button
                className="flex w-full items-center justify-between text-xs font-semibold text-slate-700 transition hover:text-teal-700"
                onClick={() => setShowTechnicalDetails((prev) => !prev)}
                type="button"
              >
                <span className="flex items-center gap-1.5">
                  <svg className="h-4 w-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
                  </svg>
                  Technical Details (For IT & Troubleshooting)
                </span>
                <span className="text-xs text-teal-600 font-medium">
                  {showTechnicalDetails ? 'Hide IT Data ▲' : 'Show IT Data ▼'}
                </span>
              </button>

              {showTechnicalDetails ? (
                <div className="mt-3 space-y-3 border-t border-slate-200 pt-3 text-xs animate-in fade-in">
                  <div className="grid grid-cols-2 gap-2 text-slate-600">
                    <div>
                      <span className="font-semibold text-slate-700">Action Code:</span> {selectedLog.action}
                    </div>
                    <div>
                      <span className="font-semibold text-slate-700">Entity:</span> {selectedLog.entity_type} #{selectedLog.entity_id ?? 'N/A'}
                    </div>
                    <div>
                      <span className="font-semibold text-slate-700">IP Address:</span> {selectedLog.ip_address ?? 'Not captured'}
                    </div>
                    <div>
                      <span className="font-semibold text-slate-700">Audit Record ID:</span> #{selectedLog.id}
                    </div>
                  </div>

                  <div>
                    <span className="font-semibold text-slate-700">User Agent / Browser:</span>
                    <p className="mt-1 rounded-lg border border-slate-200 bg-white p-2 font-mono text-[11px] text-slate-600">
                      {selectedLog.user_agent ?? 'None'}
                    </p>
                  </div>

                  <div>
                    <span className="font-semibold text-slate-700">Raw JSON Payload:</span>
                    <pre className="mt-1 max-h-[220px] overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-[11px] text-emerald-400">
                      {selectedLog.payload
                        ? JSON.stringify(JSON.parse(selectedLog.payload), null, 2)
                        : 'No payload data'}
                    </pre>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </FormModal>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <article className="rounded-2xl border border-teal-100 bg-gradient-to-br from-teal-50/80 to-teal-100/40 p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-800">Total Recorded Activities</p>
          <p className="mt-2 text-3xl font-bold text-teal-950">{items.length}</p>
          <p className="mt-1 text-xs text-teal-700">User actions & system modifications</p>
        </article>

        <article className="rounded-2xl border border-cyan-100 bg-gradient-to-br from-cyan-50/80 to-cyan-100/40 p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-cyan-800">Filtered Entries</p>
          <p className="mt-2 text-3xl font-bold text-cyan-950">{filteredItems.length}</p>
          <p className="mt-1 text-xs text-cyan-700">Matching current search & filters</p>
        </article>

        <article className="rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50/80 to-indigo-100/40 p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-800">Hospital Departments</p>
          <p className="mt-2 text-3xl font-bold text-indigo-950">{categoryOptions.length}</p>
          <p className="mt-1 text-xs text-indigo-700">Active operational categories</p>
        </article>
      </div>

      {error ? <p className="text-sm font-medium text-red-600">{error}</p> : null}

      {/* Main Activity Table */}
      <article className="rounded-2xl border border-teal-100 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-teal-100 px-4 py-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Hospital System Activity Log</h3>
            <p className="mt-1 text-xs text-slate-500">
              Plain-English history of vehicle travel requests, fleet changes, fuel logs, and user activity
            </p>
          </div>
          <button
            className="rounded-xl border border-teal-200 px-3 py-2 text-xs font-medium text-teal-800 transition hover:bg-teal-50"
            onClick={() => loadAuditLogs()}
            type="button"
          >
            Refresh Logs
          </button>
        </div>

        {/* Filter Bar */}
        <div className="grid grid-cols-1 gap-2 border-b border-teal-100 px-4 py-3 md:grid-cols-4">
          <input
            className="rounded-xl border border-teal-200 px-3 py-2 text-xs outline-none ring-teal-400 focus:ring"
            onChange={(event) => setSearchFilter(event.target.value)}
            placeholder="Search by person, description, or action..."
            value={searchFilter}
          />

          <select
            className="rounded-xl border border-teal-200 px-3 py-2 text-xs outline-none ring-teal-400 focus:ring"
            onChange={(event) => {
              setCategoryFilter(event.target.value)
              setActionFilter('')
            }}
            value={categoryFilter}
          >
            <option value="all">All Operational Categories</option>
            {categoryOptions.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            className="rounded-xl border border-teal-200 px-3 py-2 text-xs outline-none ring-teal-400 focus:ring"
            onChange={(event) => setActionFilter(event.target.value)}
            value={actionFilter}
          >
            <option value="">All Action Types</option>
            {actionOptions.map(({ actionKey, actionTitle }) => (
              <option key={actionKey} value={actionKey}>
                {actionTitle}
              </option>
            ))}
          </select>

          <button
            className="rounded-xl border border-teal-200 px-3 py-2 text-xs font-medium text-teal-800 transition hover:bg-teal-50"
            onClick={() => {
              setSearchFilter('')
              setCategoryFilter('all')
              setActionFilter('')
            }}
            type="button"
          >
            Reset Filters
          </button>
        </div>

        {/* Table Content */}
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-teal-50/80 text-xs uppercase tracking-wide text-slate-600">
              <tr>
                <th className="px-4 py-3">Time & Date</th>
                <th className="px-4 py-3">Staff / User</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">What Happened (Summary)</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td className="px-4 py-8 text-center text-slate-500" colSpan={5}>
                    Loading activity history...
                  </td>
                </tr>
              ) : null}

              {!loading && filteredItems.length === 0 ? (
                <tr>
                  <td className="px-4 py-8 text-center text-slate-500" colSpan={5}>
                    No activities matched the chosen filters.
                  </td>
                </tr>
              ) : null}

              {!loading
                ? pagedItems.map(({ item, formatted }) => (
                    <tr className="border-t border-slate-100 transition hover:bg-teal-50/20" key={item.id}>
                      <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                        <p className="font-semibold text-slate-900">{formatDateTime(item.created_at)}</p>
                      </td>

                      <td className="px-4 py-3">
                        <p className="text-xs font-semibold text-slate-900">
                          {item.user_name || 'Automated System'}
                        </p>
                        {item.user_email ? (
                          <p className="text-[11px] text-slate-500">{item.user_email}</p>
                        ) : null}
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className={`inline-flex rounded-lg border px-2.5 py-1 text-xs font-semibold ${formatted.badgeClass}`}>
                          {formatted.actionTitle}
                        </span>
                        <p className="mt-0.5 text-[10px] text-slate-500">{formatted.category}</p>
                      </td>

                      <td className="px-4 py-3 text-xs leading-relaxed text-slate-700">
                        <p className="font-medium text-slate-800">{formatted.plainSummary}</p>
                      </td>

                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          className="rounded-lg border border-teal-200 bg-white px-2.5 py-1 text-xs font-medium text-teal-800 shadow-2xs transition hover:bg-teal-50 hover:border-teal-300"
                          onClick={() => openLog(item.id)}
                          type="button"
                        >
                          View Details
                        </button>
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
    </div>
  )
}

export default AuditLogsPage
