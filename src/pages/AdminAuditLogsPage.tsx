import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Shield } from 'lucide-react'
import { supabase } from '../lib/supabase/client'

interface AuditLogRow {
  id: string
  actor_id: string | null
  action: string
  entity_type: string
  entity_id: string
  old_values: Record<string, unknown> | null
  new_values: Record<string, unknown> | null
  created_at: string
}

const ACTION_LABELS: Record<string, string> = {
  opportunity_created: 'Opportunity Created',
  opportunity_updated: 'Opportunity Updated',
  opportunity_closed: 'Opportunity Closed',
  opportunity_reviewed: 'Opportunity Reviewed',
  application_submitted: 'Application Submitted',
  application_withdrawn: 'Application Withdrawn',
  application_status_updated: 'Application Decision Updated',
  account_status_changed: 'Account Status Changed',
  announcement_created: 'Announcement Published',
  announcement_deleted: 'Announcement Deleted',
  setting_updated: 'Platform Setting Updated',
}

const ENTITY_LABELS: Record<string, string> = {
  opportunity: 'Opportunity',
  application: 'Application',
  profile: 'User Account',
  platform_setting: 'Platform Setting',
  announcement: 'Announcement',
}

function formatKey(key: string): string {
  return key
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

function formatVal(val: unknown): string {
  if (val === null || val === undefined) return '—'
  if (Array.isArray(val)) return val.map((v) => formatVal(v)).join(', ')
  if (typeof val === 'boolean') return val ? 'Yes' : 'No'
  if (typeof val === 'string') {
    return val.includes('_') && !val.includes(' ')
      ? val.replaceAll('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase())
      : val
  }
  return String(val)
}

function buildReadableChanges(
  oldValues: Record<string, unknown> | null,
  newValues: Record<string, unknown> | null,
): { label: string; before?: string; after?: string }[] {
  const keys = Array.from(
    new Set([
      ...Object.keys(oldValues ?? {}),
      ...Object.keys(newValues ?? {}),
    ]),
  )

  return keys
    .filter((k) => k !== 'opportunity_id')
    .map((key) => {
      const before =
        oldValues && key in oldValues ? formatVal(oldValues[key]) : undefined
      const after =
        newValues && key in newValues ? formatVal(newValues[key]) : undefined
      return {
        label: formatKey(key),
        before,
        after,
      }
    })
}

export function AdminAuditLogsPage() {
  const [logs, setLogs] = useState<AuditLogRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!supabase) return
    let active = true
    void supabase
      .from('audit_logs')
      .select('id,actor_id,action,entity_type,entity_id,old_values,new_values,created_at')
      .order('created_at', { ascending: false })
      .limit(100)
      .then(({ data, error: fetchError }) => {
        if (!active) return
        if (fetchError) setError(fetchError.message)
        else setLogs((data ?? []) as AuditLogRow[])
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <Link
          to="/secure-admin/dashboard"
          className="text-xs font-semibold text-edu-600 hover:underline"
        >
          ← Back to Admin Dashboard
        </Link>
        <h1 className="mt-3 font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
          Activity &amp; Audit Logs
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Security and administrative activity history. Records are read-only.
        </p>
      </div>

      {error && (
        <p role="alert" className="rounded-2xl bg-red-50 p-4 text-sm text-red-800">
          {error}
        </p>
      )}

      {loading ? (
        <div className="rounded-3xl border border-slate-100 bg-white p-8 text-sm text-slate-500">
          Loading activity logs…
        </div>
      ) : logs.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          <Shield className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-2">No activity recorded yet.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {logs.map((log) => {
            const changes = buildReadableChanges(log.old_values, log.new_values)
            return (
              <article
                key={log.id}
                className="rounded-2xl border border-slate-100 bg-white p-5 shadow-2xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="rounded-full bg-edu-50 px-3 py-1 text-xs font-semibold text-edu-700">
                      {ACTION_LABELS[log.action] ?? formatKey(log.action)}
                    </span>
                    <span className="text-xs font-medium text-slate-500">
                      {ENTITY_LABELS[log.entity_type] ?? formatKey(log.entity_type)}
                    </span>
                  </div>
                  <span className="text-xs text-slate-400">
                    {new Date(log.created_at).toLocaleString()}
                  </span>
                </div>

                {changes.length > 0 && (
                  <div className="mt-3.5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {changes.map((ch) => (
                      <div
                        key={ch.label}
                        className="rounded-xl bg-slate-50/80 px-3.5 py-2.5 text-xs"
                      >
                        <span className="block text-[11px] font-semibold text-slate-500">
                          {ch.label}
                        </span>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 font-medium text-slate-900">
                          {ch.before && ch.after && ch.before !== ch.after ? (
                            <>
                              <span className="text-slate-500 line-through">
                                {ch.before}
                              </span>
                              <ArrowRight className="h-3 w-3 text-edu-600" />
                              <span className="text-edu-700">{ch.after}</span>
                            </>
                          ) : (
                            <span>{ch.after ?? ch.before ?? '—'}</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
