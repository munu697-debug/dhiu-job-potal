import { useCallback, useEffect, useState } from 'react'
import { Bell, Check, CheckCheck } from 'lucide-react'
import { useAuth } from '../features/auth/AuthContext'
import { supabase } from '../lib/supabase/client'

interface InAppNotification {
  id: string
  event_type: string
  subject: string | null
  body: string | null
  read_at: string | null
  created_at: string
}

export function NotificationsPage() {
  const { session } = useAuth()
  const userId = session?.user.id
  const [items, setItems] = useState<InAppNotification[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const reload = useCallback(async () => {
    if (!supabase || !userId) return
    setLoading(true)
    setError('')
    const { data, error: fetchError } = await supabase
      .from('notifications')
      .select('id,event_type,subject,body,read_at,created_at')
      .eq('recipient_id', userId)
      .eq('channel', 'in_app')
      .order('created_at', { ascending: false })
      .limit(50)

    if (fetchError) setError(fetchError.message)
    else setItems((data ?? []) as InAppNotification[])
    setLoading(false)
  }, [userId])

  useEffect(() => {
    void Promise.resolve().then(reload)
  }, [reload])

  async function markRead(id: string) {
    if (!supabase) return
    await supabase.rpc('mark_notification_read', { p_notification_id: id })
    setItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, read_at: new Date().toISOString() } : item,
      ),
    )
  }

  async function markAllRead() {
    if (!supabase) return
    await supabase.rpc('mark_all_notifications_read')
    const now = new Date().toISOString()
    setItems((prev) => prev.map((item) => ({ ...item, read_at: item.read_at ?? now })))
  }

  const unreadCount = items.filter((i) => !i.read_at).length

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
            Notifications
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            In-app updates for your verification, applications, and platform activity.
          </p>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={() => void markAllRead()}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <CheckCheck className="h-3.5 w-3.5 text-edu-600" />
            Mark all as read ({unreadCount})
          </button>
        )}
      </div>

      {error && (
        <p role="alert" className="rounded-2xl bg-red-50 p-4 text-sm text-red-800">
          {error}
        </p>
      )}

      {loading ? (
        <div className="rounded-3xl border border-slate-100 bg-white p-8 text-sm text-slate-500">
          Loading notifications…
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-12 text-center">
          <Bell className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-3 font-display text-base font-bold text-slate-900">
            No notifications yet
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Updates on verifications and applications will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const unread = !item.read_at
            return (
              <article
                key={item.id}
                className={`flex flex-wrap items-start justify-between gap-4 rounded-2xl border p-5 transition-colors ${
                  unread
                    ? 'border-edu-200 bg-edu-50/40'
                    : 'border-slate-100 bg-white'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    {unread && (
                      <span className="h-2 w-2 rounded-full bg-edu-600" />
                    )}
                    <h2 className="font-display text-sm font-bold text-slate-900">
                      {item.subject ?? 'Notification'}
                    </h2>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600 sm:text-sm">
                    {item.body}
                  </p>
                  <p className="pt-1 text-[11px] text-slate-400">
                    {new Date(item.created_at).toLocaleString()}
                  </p>
                </div>

                {unread && (
                  <button
                    type="button"
                    onClick={() => void markRead(item.id)}
                    className="inline-flex items-center gap-1 rounded-full border border-edu-200 bg-white px-3 py-1 text-xs font-semibold text-edu-700 hover:bg-edu-50"
                  >
                    <Check className="h-3 w-3" />
                    Mark read
                  </button>
                )}
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
