import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, CheckCheck, Mail, RefreshCw } from 'lucide-react'
import { useAuth } from '../features/auth/AuthContext'
import { supabase } from '../lib/supabase/client'

interface NotificationLogRow {
  id: string
  recipient_id: string | null
  recipient_email: string | null
  event_type: string
  channel: 'email' | 'in_app'
  subject: string | null
  delivery_status: 'pending' | 'processing' | 'sent' | 'failed'
  attempts: number
  last_error: string | null
  provider_message_id: string | null
  created_at: string
  sent_at: string | null
  read_at: string | null
}

export function AdminNotificationsPage() {
  const { session } = useAuth()
  const userId = session?.user.id
  const [logs, setLogs] = useState<NotificationLogRow[]>([])
  const [channelFilter, setChannelFilter] = useState<'all' | 'email' | 'in_app'>('email')
  const [loading, setLoading] = useState(true)
  const [retrying, setRetrying] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const reload = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setError('')
    const { data, error: fetchError } = await supabase
      .from('notifications')
      .select(
        'id,recipient_id,recipient_email,event_type,channel,subject,delivery_status,attempts,last_error,provider_message_id,created_at,sent_at,read_at',
      )
      .order('created_at', { ascending: false })
      .limit(100)

    if (fetchError) setError(fetchError.message)
    else setLogs((data ?? []) as NotificationLogRow[])
    setLoading(false)
  }, [])

  useEffect(() => {
    void Promise.resolve().then(reload)
  }, [reload])

  async function markRead(id: string) {
    if (!supabase) return
    const { error: rpcErr } = await supabase.rpc('mark_notification_read', {
      p_notification_id: id,
    })
    if (rpcErr) {
      setError(rpcErr.message)
      return
    }
    const now = new Date().toISOString()
    setLogs((prev) => prev.map((row) => (row.id === id ? { ...row, read_at: now } : row)))
    window.dispatchEvent(new CustomEvent('notifications-updated'))
  }

  async function markAllRead() {
    if (!supabase) return
    const { error: rpcErr } = await supabase.rpc('mark_all_notifications_read')
    if (rpcErr) {
      setError(rpcErr.message)
      return
    }
    const now = new Date().toISOString()
    setLogs((prev) =>
      prev.map((row) =>
        row.channel === 'in_app' && row.recipient_id === userId && !row.read_at
          ? { ...row, read_at: now }
          : row,
      ),
    )
    window.dispatchEvent(new CustomEvent('notifications-updated'))
  }

  const unreadCount = logs.filter(
    (l) => l.channel === 'in_app' && l.recipient_id === userId && !l.read_at,
  ).length

  async function processOutbox() {
    if (!supabase) return
    setRetrying(true)
    setError('')
    setMessage('')
    const { data, error: fnError } = await supabase.functions.invoke<{
      processed?: number
      sent?: number
      failed?: number
      skipped?: string
    }>('send-notifications')

    if (fnError) setError(fnError.message)
    else if (data?.skipped) setMessage(data.skipped)
    else {
      setMessage(
        `Processed ${data?.processed ?? 0}: ${data?.sent ?? 0} sent, ${data?.failed ?? 0} failed.`,
      )
    }
    await reload()
    setRetrying(false)
  }

  const visible =
    channelFilter === 'all' ? logs : logs.filter((l) => l.channel === channelFilter)

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            to="/secure-admin/dashboard"
            className="text-xs font-semibold text-edu-600 hover:underline"
          >
            ← Back to Admin Dashboard
          </Link>
          <h1 className="mt-3 font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
            Notification &amp; Email Delivery Logs
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={() => void markAllRead()}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <CheckCheck className="h-3.5 w-3.5 text-edu-600" />
              Mark all as read ({unreadCount})
            </button>
          )}
          <button
            type="button"
            disabled={retrying}
            onClick={() => void processOutbox()}
            className="inline-flex items-center gap-2 rounded-full bg-edu-600 px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-edu-700 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${retrying ? 'animate-spin' : ''}`} />
            {retrying ? 'Processing…' : 'Process / Retry Outbox'}
          </button>
        </div>
      </div>

      <div className="flex gap-2">
        {(['email', 'in_app', 'all'] as const).map((ch) => (
          <button
            key={ch}
            type="button"
            onClick={() => setChannelFilter(ch)}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold capitalize ${
              channelFilter === ch
                ? 'bg-edu-600 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {ch.replace('_', ' ')}
          </button>
        ))}
      </div>

      {error && (
        <p role="alert" className="rounded-2xl bg-red-50 p-4 text-sm text-red-800">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="rounded-2xl bg-edu-50 p-4 text-sm text-edu-800">
          {message}
        </p>
      )}

      {loading ? (
        <div className="rounded-3xl border border-slate-100 bg-white p-8 text-sm text-slate-500">
          Loading delivery logs…
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          <Mail className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-2">No notification records found.</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-3xl border border-slate-100 bg-white shadow-xs">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-5 py-3.5">Recipient</th>
                <th className="px-5 py-3.5">Event / Subject</th>
                <th className="px-5 py-3.5">Channel</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">Attempts</th>
                <th className="px-5 py-3.5">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visible.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/50">
                  <td className="px-5 py-3.5 text-xs font-medium text-slate-900">
                    {row.recipient_email ?? 'N/A'}
                  </td>
                  <td className="px-5 py-3.5">
                    <p className="text-xs font-semibold text-slate-900">
                      {row.subject ?? row.event_type}
                    </p>
                    <p className="text-[11px] text-slate-500">{row.event_type}</p>
                  </td>
                  <td className="px-5 py-3.5 text-xs capitalize text-slate-600">
                    {row.channel.replace('_', ' ')}
                  </td>
                  <td className="px-5 py-3.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                        row.delivery_status === 'sent'
                          ? 'bg-emerald-50 text-emerald-700'
                          : row.delivery_status === 'failed'
                            ? 'bg-red-50 text-red-700'
                            : 'bg-amber-50 text-amber-800'
                      }`}
                    >
                      {row.delivery_status}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-xs text-slate-600">{row.attempts}</td>
                  <td className="px-5 py-3.5 text-xs text-slate-500">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>
                        {row.last_error
                          ? row.last_error
                          : row.provider_message_id
                            ? `ID: ${row.provider_message_id}`
                            : new Date(row.created_at).toLocaleString()}
                      </span>
                      {row.channel === 'in_app' && row.recipient_id === userId && !row.read_at && (
                        <button
                          type="button"
                          onClick={() => void markRead(row.id)}
                          className="inline-flex items-center gap-1 rounded-full border border-edu-200 bg-edu-50 px-2.5 py-1 text-[11px] font-semibold text-edu-700 hover:bg-edu-100"
                        >
                          <Check className="h-3 w-3" />
                          Mark read
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
