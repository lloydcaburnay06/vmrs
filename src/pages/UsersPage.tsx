import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import FormModal from '../components/FormModal'
import Pagination from '../components/Pagination'
import PasswordField from '../components/PasswordField'
import { apiBasePrefix } from '../config'
import type { AuthUser, ManagedUser, RoleOption, UnitItem, UserStatus } from '../types'

function UsersPage({ currentUser }: { currentUser: AuthUser }) {
  const [users, setUsers] = useState<ManagedUser[]>([])
  const [roles, setRoles] = useState<RoleOption[]>([])
  const [units, setUnits] = useState<UnitItem[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [searchFilter, setSearchFilter] = useState('')
  const [roleFilter, setRoleFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState<'all' | UserStatus>('all')
  const [currentPage, setCurrentPage] = useState(1)
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form, setForm] = useState({
    role_id: '',
    employee_no: '',
    first_name: '',
    last_name: '',
    email: '',
    phone: '',
    unit_id: '',
    other_unit: '',
    status: 'active' as UserStatus,
    password: '',
  })

  const loadUsersData = async () => {
    setLoading(true)
    setError('')

    try {
      const [usersResponse, rolesResponse, unitsResponse] = await Promise.all([
        fetch(`${apiBasePrefix}/api/users`),
        fetch(`${apiBasePrefix}/api/roles`),
        fetch(`${apiBasePrefix}/api/units`),
      ])

      if (!usersResponse.ok || !rolesResponse.ok) {
        const statusCode = !usersResponse.ok ? usersResponse.status : rolesResponse.status
        setError(
          statusCode === 403
            ? 'Only admin users can access user management.'
            : 'Failed to load users and roles.',
        )
        setLoading(false)
        return
      }

      const usersPayload = (await usersResponse.json()) as { data: ManagedUser[] }
      const rolesPayload = (await rolesResponse.json()) as { data: RoleOption[] }
      const unitsPayload = unitsResponse.ok
        ? ((await unitsResponse.json()) as { data: UnitItem[] })
        : { data: [] }

      setUsers(usersPayload.data)
      setRoles(rolesPayload.data)
      setUnits(unitsPayload.data ?? [])
    } catch {
      setError('Unable to connect to user management endpoints.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadUsersData().catch(() => setLoading(false))
  }, [])

  useEffect(() => {
    setCurrentPage(1)
  }, [roleFilter, searchFilter, statusFilter, users])

  const pageSize = 10
  const filteredUsers = useMemo(() => {
    const needle = searchFilter.trim().toLowerCase()

    return users.filter((user) => {
      if (roleFilter !== 'all' && String(user.role_id) !== roleFilter) {
        return false
      }

      if (statusFilter !== 'all' && user.status !== statusFilter) {
        return false
      }

      if (needle === '') {
        return true
      }

      return [
        user.first_name,
        user.last_name,
        user.email,
        user.employee_no ?? '',
        user.phone ?? '',
        user.role_name,
        user.unit_name ?? '',
      ].some((value) => value.toLowerCase().includes(needle))
    })
  }, [roleFilter, searchFilter, statusFilter, users])

  const pagedUsers = useMemo(() => {
    const start = (currentPage - 1) * pageSize
    return filteredUsers.slice(start, start + pageSize)
  }, [currentPage, filteredUsers])

  const resetForm = () => {
    setShowForm(false)
    setEditingId(null)
    setForm({
      role_id: '',
      employee_no: '',
      first_name: '',
      last_name: '',
      email: '',
      phone: '',
      unit_id: '',
      other_unit: '',
      status: 'active',
      password: '',
    })
  }

  const submitForm = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setError('')

    const payload = {
      role_id: Number(form.role_id),
      employee_no: form.employee_no.trim(),
      first_name: form.first_name.trim(),
      last_name: form.last_name.trim(),
      email: form.email.trim(),
      phone: form.phone.trim(),
      unit_id: form.unit_id && form.unit_id !== 'other' ? Number(form.unit_id) : null,
      other_unit: form.unit_id === 'other' ? form.other_unit.trim() : '',
      status: form.status,
      password: form.password,
    }

    const method = editingId ? 'PUT' : 'POST'
    const endpoint = editingId
      ? `${apiBasePrefix}/api/users/item?id=${editingId}`
      : `${apiBasePrefix}/api/users`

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
        setError(body.error ?? 'Failed to save user.')
        setSaving(false)
        return
      }

      await loadUsersData()
      resetForm()
    } catch {
      setError('Unable to save user.')
    } finally {
      setSaving(false)
    }
  }

  const startEdit = async (id: number) => {
    setError('')

    try {
      const response = await fetch(`${apiBasePrefix}/api/users/item?id=${id}`)
      if (!response.ok) {
        const body = (await response.json()) as { error?: string }
        setError(body.error ?? 'Failed to load user.')
        return
      }

      const payload = (await response.json()) as { data: ManagedUser }
      const user = payload.data
      setShowForm(true)
      setEditingId(user.id)
      setForm({
        role_id: String(user.role_id),
        employee_no: user.employee_no ?? '',
        first_name: user.first_name,
        last_name: user.last_name,
        email: user.email,
        phone: user.phone ?? '',
        unit_id: user.unit_id ? String(user.unit_id) : '',
        other_unit: '',
        status: user.status,
        password: '',
      })
    } catch {
      setError('Unable to load user.')
    }
  }

  const deleteUser = async (id: number) => {
    const confirmed = window.confirm('Delete this user account?')

    if (!confirmed) {
      return
    }

    setError('')

    try {
      const response = await fetch(`${apiBasePrefix}/api/users/item?id=${id}`, {
        method: 'DELETE',
      })

      if (!response.ok) {
        const body = (await response.json()) as { error?: string }
        setError(body.error ?? 'Failed to delete user.')
        return
      }

      await loadUsersData()
      if (editingId === id) {
        resetForm()
      }
    } catch {
      setError('Unable to delete user.')
    }
  }

  return (
    <div className="space-y-5">
      <FormModal
        maxWidthClass="max-w-4xl"
        onClose={resetForm}
        open={showForm}
        subtitle={editingId ? 'Modify user credentials, role permissions, and hospital department assignment.' : 'Create a new hospital employee or administrator account.'}
        title={editingId ? `Edit User #${editingId}` : 'Create User'}
      >
        <form className="space-y-6" onSubmit={submitForm}>
          {/* Section 1: User Identity & Contact */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-teal-800 pb-2 border-b border-slate-100 flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-teal-100 text-teal-700 text-[10px]">1</span>
              User Identity & Contact Information
            </h4>
            <div className="mt-3 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>First Name <span className="text-rose-500">*</span></span>
                <input
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  onChange={(event) => setForm((prev) => ({ ...prev, first_name: event.target.value }))}
                  placeholder="e.g. Juan"
                  required
                  value={form.first_name}
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>Last Name <span className="text-rose-500">*</span></span>
                <input
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  onChange={(event) => setForm((prev) => ({ ...prev, last_name: event.target.value }))}
                  placeholder="e.g. Dela Cruz"
                  required
                  value={form.last_name}
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>Email Address <span className="text-rose-500">*</span></span>
                <input
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  onChange={(event) => setForm((prev) => ({ ...prev, email: event.target.value }))}
                  placeholder="user@hospital.gov.ph"
                  required
                  type="email"
                  value={form.email}
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>Phone Number (Optional)</span>
                <input
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  onChange={(event) => setForm((prev) => ({ ...prev, phone: event.target.value }))}
                  placeholder="e.g. 0917-123-4567"
                  value={form.phone}
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>Employee ID Number (Optional)</span>
                <input
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  onChange={(event) => setForm((prev) => ({ ...prev, employee_no: event.target.value }))}
                  placeholder="e.g. EMP-2024-001"
                  value={form.employee_no}
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>{editingId ? 'Change Password (leave blank to keep current)' : 'Account Password'} {!editingId ? <span className="text-rose-500">*</span> : null}</span>
                <PasswordField
                  inputClassName="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  minLength={editingId ? 0 : 8}
                  onChange={(event) => setForm((prev) => ({ ...prev, password: event.target.value }))}
                  placeholder={editingId ? 'Leave blank to preserve password' : 'Minimum 8 characters'}
                  required={!editingId}
                  value={form.password}
                />
              </label>
            </div>
          </div>

          {/* Section 2: Role & Status */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-teal-800 pb-2 border-b border-slate-100 flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-teal-100 text-teal-700 text-[10px]">2</span>
              System Role & Account Status
            </h4>
            <div className="mt-3 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>System Role <span className="text-rose-500">*</span></span>
                <select
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  onChange={(event) => setForm((prev) => ({ ...prev, role_id: event.target.value }))}
                  required
                  value={form.role_id}
                >
                  <option value="">Select system role</option>
                  {roles.map((role) => (
                    <option key={role.id} value={role.id}>
                      {role.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>Account Status</span>
                <select
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  onChange={(event) => setForm((prev) => ({ ...prev, status: event.target.value as UserStatus }))}
                  value={form.status}
                >
                  <option value="pending">pending</option>
                  <option value="active">active</option>
                  <option value="inactive">inactive</option>
                  <option value="suspended">suspended</option>
                </select>
              </label>
            </div>
          </div>

          {/* Section 3: Hospital Department / Unit */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-teal-800 pb-2 border-b border-slate-100 flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-teal-100 text-teal-700 text-[10px]">3</span>
              Hospital Department / Unit Assignment
            </h4>
            <div className="mt-3 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                <span>Assigned Unit / Office</span>
                <select
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 shadow-2xs transition-all hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                  onChange={(event) => setForm((prev) => ({ ...prev, unit_id: event.target.value }))}
                  value={form.unit_id}
                >
                  <option value="">Select unit / office (optional)</option>
                  {units.map((unit) => (
                    <option key={unit.id} value={unit.id}>
                      {unit.name}
                    </option>
                  ))}
                  <option value="other">Other (Specify new unit)</option>
                </select>
              </label>

              {form.unit_id === 'other' && (
                <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 animate-in fade-in duration-150">
                  <span>Custom Unit Name <span className="text-rose-500">*</span></span>
                  <input
                    className="rounded-xl border border-teal-300 bg-teal-50/40 px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 shadow-2xs transition-all hover:border-teal-400 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 focus:outline-none"
                    onChange={(event) => setForm((prev) => ({ ...prev, other_unit: event.target.value }))}
                    placeholder="Type new hospital unit name"
                    required
                    value={form.other_unit}
                  />
                </label>
              )}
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
                'Update User'
              ) : (
                'Create User'
              )}
            </button>
          </div>
        </form>
      </FormModal>

      {error ? <p className="text-sm font-medium text-red-600">{error}</p> : null}

      <article className="rounded-2xl border border-teal-100 bg-white">
        <div className="flex items-center justify-between border-b border-teal-100 px-4 py-3">
          <h3 className="text-sm font-semibold text-slate-900">User Accounts</h3>
          <div className="flex items-center gap-2">
            <button
              className="rounded-xl bg-teal-700 px-3 py-2 text-xs font-semibold text-white transition hover:bg-teal-800"
              onClick={() => {
                setEditingId(null)
                setForm({
                  role_id: '',
                  employee_no: '',
                  first_name: '',
                  last_name: '',
                  email: '',
                  phone: '',
                  unit_id: '',
                  other_unit: '',
                  status: 'active',
                  password: '',
                })
                setShowForm(true)
              }}
              type="button"
            >
              Create New
            </button>
            <button
              className="rounded-xl border border-teal-200 px-3 py-2 text-xs font-medium text-teal-800"
              onClick={() => loadUsersData()}
              type="button"
            >
              Refresh
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 border-b border-teal-100 px-4 py-3 md:grid-cols-3">
          <input
            className="rounded-xl border border-teal-200 px-3 py-2 text-xs outline-none ring-teal-400 focus:ring"
            onChange={(event) => setSearchFilter(event.target.value)}
            placeholder="Search name, email, employee no, unit"
            value={searchFilter}
          />
          <select
            className="rounded-xl border border-teal-200 px-3 py-2 text-xs outline-none ring-teal-400 focus:ring"
            onChange={(event) => setRoleFilter(event.target.value)}
            value={roleFilter}
          >
            <option value="all">All roles</option>
            {roles.map((role) => (
              <option key={role.id} value={role.id}>
                {role.name}
              </option>
            ))}
          </select>
          <select
            className="rounded-xl border border-teal-200 px-3 py-2 text-xs outline-none ring-teal-400 focus:ring"
            onChange={(event) => setStatusFilter(event.target.value as 'all' | UserStatus)}
            value={statusFilter}
          >
            <option value="all">All statuses</option>
            <option value="pending">pending</option>
            <option value="active">active</option>
            <option value="inactive">inactive</option>
            <option value="suspended">suspended</option>
          </select>
          <div className="md:col-span-3">
            <button
              className="rounded-xl border border-teal-200 px-3 py-2 text-xs font-medium text-teal-800 transition hover:bg-teal-50"
              onClick={() => {
                setSearchFilter('')
                setRoleFilter('all')
                setStatusFilter('all')
              }}
              type="button"
            >
              Clear Filters
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-teal-50 text-xs uppercase tracking-wide text-slate-600">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Unit / Office</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td className="px-4 py-6 text-slate-500" colSpan={6}>
                    Loading users...
                  </td>
                </tr>
              ) : null}

              {!loading && filteredUsers.length === 0 ? (
                <tr>
                  <td className="px-4 py-6 text-slate-500" colSpan={6}>
                    No users found for current filters.
                  </td>
                </tr>
              ) : null}

              {!loading
                ? pagedUsers.map((managedUser) => (
                    <tr className="border-t border-slate-100" key={managedUser.id}>
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {managedUser.first_name} {managedUser.last_name}
                      </td>
                      <td className="px-4 py-3 text-slate-700">{managedUser.email}</td>
                      <td className="px-4 py-3 text-slate-700">{managedUser.role_name}</td>
                      <td className="px-4 py-3 text-slate-700">
                        {managedUser.unit_name ? (
                          <span className="inline-flex items-center rounded-lg bg-teal-50 border border-teal-200/80 px-2.5 py-1 text-xs font-medium text-teal-900">
                            {managedUser.unit_name}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400 italic">Unassigned</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-full bg-teal-100 px-2.5 py-1 text-xs font-semibold text-teal-900">
                          {managedUser.status}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex gap-2">
                          <button
                            className="rounded-lg border border-teal-200 px-2.5 py-1 text-xs font-medium text-teal-800"
                            onClick={() => startEdit(managedUser.id)}
                            type="button"
                          >
                            Edit
                          </button>
                          <button
                            className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 disabled:cursor-not-allowed disabled:opacity-60"
                            disabled={managedUser.id === currentUser.id}
                            onClick={() => deleteUser(managedUser.id)}
                            type="button"
                          >
                            Delete
                          </button>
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
            totalItems={filteredUsers.length}
          />
        ) : null}
      </article>
    </div>
  )
}

export default UsersPage
