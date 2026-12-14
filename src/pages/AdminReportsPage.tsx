import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { BarChart3, Megaphone, Trash2 } from 'lucide-react'
import { supabase } from '../lib/supabase/client'

interface AnnouncementRow {
  id: string
  title: string
  content: string
  is_published: boolean
  created_at: string
}

export function AdminReportsPage() {
  const [counts, setCounts] = useState({
    users: 0,
    institutions: 0,
    opportunities: 0,
    applications: 0,
  })
  const [announcements, setAnnouncements] = useState<AnnouncementRow[]>([])
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const reloadAnnouncements = useCallback(async () => {
    if (!supabase) return
    const { data, error: loadError } = await supabase
      .from('announcements')
      .select('id,title,content,is_published,created_at')
      .order('created_at', { ascending: false })
    if (loadError) setError(loadError.message)
    else setAnnouncements((data ?? []) as AnnouncementRow[])
  }, [])

  const reload = useCallback(async () => {
    if (!supabase) return
    const [u, i, o, a] = await Promise.all([
      supabase.from('profiles').select('id', { count: 'exact', head: true }),
      supabase.from('institutions').select('id', { count: 'exact', head: true }),
      supabase.from('opportunities').select('id', { count: 'exact', head: true }),
      supabase.from('applications').select('id', { count: 'exact', head: true }),
      reloadAnnouncements(),
    ])

    setCounts({
      users: u.count ?? 0,
      institutions: i.count ?? 0,
      opportunities: o.count ?? 0,
      applications: a.count ?? 0,
    })
  }, [reloadAnnouncements])

  useEffect(() => {
    void Promise.resolve().then(reload)
  }, [reload])

  async function publishAnnouncement(e: FormEvent) {
    e.preventDefault()
    if (!supabase) return
    setBusy(true)
    setError('')
    const { error: rpcError } = await supabase.rpc('admin_save_announcement', {
      p_title: title,
      p_content: content,
      p_is_published: true,
    })
    if (rpcError) setError(rpcError.message)
    else {
      setTitle('')
      setContent('')
      await reloadAnnouncements()
    }
    setBusy(false)
  }

  async function deleteAnnouncement(id: string) {
    if (!supabase) return
    const { error: deleteError } = await supabase.rpc('admin_delete_announcement', { p_id: id })
    if (deleteError) setError(deleteError.message)
    else await reloadAnnouncements()
  }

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
          Reports &amp; Announcements
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Platform summary metrics and public announcement management.
        </p>
      </div>

      {/* Summary Counts */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { label: 'Total Users', value: counts.users },
          { label: 'Total Institutions', value: counts.institutions },
          { label: 'Total Opportunities', value: counts.opportunities },
          { label: 'Total Applications', value: counts.applications },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-2xl border border-slate-100 bg-white p-5 shadow-xs"
          >
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>{stat.label}</span>
              <BarChart3 className="h-4 w-4 text-edu-600" />
            </div>
            <p className="mt-2 font-display text-3xl font-extrabold text-slate-900">
              {stat.value}
            </p>
          </div>
        ))}
      </div>

      {/* Publish Announcement */}
      <form
        onSubmit={publishAnnouncement}
        className="space-y-4 rounded-3xl border border-slate-100 bg-white p-6 shadow-xs"
      >
        <div className="flex items-center gap-2 font-display text-base font-bold text-slate-900">
          <Megaphone className="h-5 w-5 text-edu-600" />
          Publish Public Announcement
        </div>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
          minLength={3}
          placeholder="Announcement title"
          className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-edu-600 focus:outline-none"
        />
        <textarea
          rows={3}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          required
          minLength={5}
          placeholder="Announcement details..."
          className="w-full rounded-xl border border-slate-200 p-3.5 text-sm focus:border-edu-600 focus:outline-none"
        />
        {error && <p className="text-xs font-medium text-red-700">{error}</p>}
        <button
          type="submit"
          disabled={busy}
          className="rounded-full bg-edu-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-edu-700 disabled:opacity-50"
        >
          {busy ? 'Publishing…' : 'Publish Announcement'}
        </button>
      </form>

      {/* Announcements List */}
      <div className="space-y-3">
        <h2 className="font-display text-lg font-bold text-slate-900">
          Published Announcements ({announcements.length})
        </h2>
        {announcements.map((ann) => (
          <div
            key={ann.id}
            className="flex items-start justify-between gap-4 rounded-2xl border border-slate-100 bg-white p-5 shadow-2xs"
          >
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900">
                {ann.title}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                {ann.content}
              </p>
              <p className="mt-2 text-[11px] text-slate-400">
                {new Date(ann.created_at).toLocaleString()}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void deleteAnnouncement(ann.id)}
              className="rounded-full border border-red-200 p-2 text-red-700 hover:bg-red-50"
              aria-label="Delete announcement"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
