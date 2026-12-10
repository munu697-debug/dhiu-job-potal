import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Settings } from 'lucide-react'
import { supabase } from '../lib/supabase/client'

export function AdminSettingsPage() {
  const [supportEmail, setSupportEmail] = useState('ogea@dhiu.in')
  const [applicationsOpen, setApplicationsOpen] = useState(true)
  const [maintenanceMode, setMaintenanceMode] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!supabase) return
    let active = true
    void supabase
      .from('platform_settings')
      .select('key,value')
      .then(({ data }) => {
        if (!active || !data) {
          if (active) setLoading(false)
          return
        }
        for (const row of data) {
          if (row.key === 'support_email' && typeof row.value === 'string') {
            setSupportEmail(row.value)
          } else if (row.key === 'applications_open') {
            setApplicationsOpen(Boolean(row.value))
          } else if (row.key === 'maintenance_mode') {
            setMaintenanceMode(Boolean(row.value))
          }
        }
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!supabase) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const results = await Promise.all([
        supabase.rpc('admin_update_setting', {
          p_key: 'support_email',
          p_value: supportEmail.trim(),
        }),
        supabase.rpc('admin_update_setting', {
          p_key: 'applications_open',
          p_value: applicationsOpen,
        }),
        supabase.rpc('admin_update_setting', {
          p_key: 'maintenance_mode',
          p_value: maintenanceMode,
        }),
      ])
      const firstErr = results.find((r) => r.error)?.error
      if (firstErr) throw new Error(firstErr.message)
      setMessage('Platform settings updated and recorded in audit logs.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update settings.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link
          to="/secure-admin/dashboard"
          className="text-xs font-semibold text-edu-600 hover:underline"
        >
          ← Back to Admin Dashboard
        </Link>
        <h1 className="mt-3 font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
          Platform Settings
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Configure global DHIU Career Connect operational controls.
        </p>
      </div>

      {loading ? (
        <div className="rounded-3xl border border-slate-100 bg-white p-8 text-sm text-slate-500">
          Loading settings…
        </div>
      ) : (
        <form
          onSubmit={save}
          className="space-y-5 rounded-3xl border border-slate-100 bg-white p-6 shadow-xs sm:p-8"
        >
          <div className="flex items-center gap-2 font-display text-base font-bold text-slate-900">
            <Settings className="h-5 w-5 text-edu-600" />
            General Configuration
          </div>

          <label className="block text-xs font-semibold text-slate-700">
            Official Support Email
            <input
              type="email"
              required
              value={supportEmail}
              onChange={(e) => setSupportEmail(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal focus:border-edu-600 focus:outline-none"
            />
          </label>

          <label className="flex items-center justify-between rounded-2xl border border-slate-100 p-4">
            <div>
              <span className="block text-sm font-semibold text-slate-900">
                Allow New Applications
              </span>
              <span className="block text-xs text-slate-500">
                Enable verified users to apply for published opportunities.
              </span>
            </div>
            <input
              type="checkbox"
              checked={applicationsOpen}
              onChange={(e) => setApplicationsOpen(e.target.checked)}
              className="h-4 w-4 accent-edu-600"
            />
          </label>

          <label className="flex items-center justify-between rounded-2xl border border-slate-100 p-4">
            <div>
              <span className="block text-sm font-semibold text-slate-900">
                Maintenance Mode
              </span>
              <span className="block text-xs text-slate-500">
                Display a maintenance notice during scheduled platform updates.
              </span>
            </div>
            <input
              type="checkbox"
              checked={maintenanceMode}
              onChange={(e) => setMaintenanceMode(e.target.checked)}
              className="h-4 w-4 accent-edu-600"
            />
          </label>

          {error && (
            <p role="alert" className="rounded-xl bg-red-50 p-3 text-xs font-medium text-red-800">
              {error}
            </p>
          )}
          {message && (
            <p role="status" className="rounded-xl bg-edu-50 p-3 text-xs font-medium text-edu-800">
              {message}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="rounded-full bg-edu-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-edu-700 disabled:opacity-50"
          >
            {busy ? 'Saving…' : 'Save Settings'}
          </button>
        </form>
      )}
    </div>
  )
}
