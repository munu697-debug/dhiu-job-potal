import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  KeyRound,
  LayoutGrid,
  List,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react'
import { supabase } from '../lib/supabase/client'
import {
  DEFAULT_IDSP_CONFIG,
  DEFAULT_INSTITUTION_CATEGORIES,
  loadProgrammeConfig,
  type InstitutionCategoryOption,
} from '../data/programmeFormsData'
import { ExportButtons } from '../components/common/ExportButtons'
import { ConfirmDeleteModal } from '../components/common/ConfirmDeleteModal'
import { StatRingCard } from '../components/dashboard/StatRingCard'
import type { ExportSection } from '../lib/utils/exportDetails'

type InstStatus = 'pending' | 'approved' | 'rejected' | 'suspended'
type InstType = 'institute' | 'mosque' | 'smf' | 'other'

interface BulkInstitutionRow {
  rowNumber: number
  name: string
  institution_type: InstType
  official_email: string
  phone: string
  address: string
  website: string
  description: string
  error: string | null
}

function generateInstitutionPassword(length = 12): string {
  const charset = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$%'
  const values = new Uint32Array(length)
  crypto.getRandomValues(values)
  return Array.from(values, (v) => charset[v % charset.length]).join('')
}

function normalizeInstType(raw: unknown): InstType {
  const val = String(raw ?? '').trim().toLowerCase()
  if (val === 'mosque' || val === 'masjid') return 'mosque'
  if (val === 'smf') return 'smf'
  if (val === 'other' || val === 'other organisation') return 'other'
  return 'institute'
}

async function downloadSampleExcel() {
  const XLSX = await import('xlsx')
  const sample = [
    {
      name: 'Darul Huda Islamic University',
      institution_type: 'institute',
      official_email: 'info@dhiu.in',
      phone: '+91 494 2463155',
      address: 'Hidaya Nagar, Chemmad, Malappuram, Kerala',
      website: 'https://dhiu.in',
      description: 'Islamic and modern higher education university',
    },
  ]
  const ws = XLSX.utils.json_to_sheet(sample)
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Institutions')
  XLSX.writeFile(wb, 'dhiu-institutions-template.xlsx')
}

interface InstitutionRow {
  id: string
  name: string
  institution_type: string
  description: string | null
  official_email: string
  phone: string | null
  address: string | null
  website: string | null
  verification_status: InstStatus
  review_notes: string | null
  created_at: string
  verified_at: string | null
}

const FILTER_TABS: (InstStatus | 'all')[] = [
  'all',
  'pending',
  'approved',
  'rejected',
  'suspended',
]

function institutionToSection(inst: InstitutionRow): ExportSection {
  return {
    heading: inst.name,
    fields: [
      { label: 'Institution Type', value: inst.institution_type },
      { label: 'Verification Status', value: inst.verification_status },
      { label: 'Official Email', value: inst.official_email },
      { label: 'Phone', value: inst.phone ?? 'Not provided' },
      { label: 'Address / Location', value: inst.address ?? 'Not provided' },
      { label: 'Website', value: inst.website ?? 'Not provided' },
      { label: 'Description', value: inst.description ?? '—' },
      { label: 'Review Notes', value: inst.review_notes ?? '—' },
      { label: 'Registered On', value: new Date(inst.created_at).toLocaleString() },
    ],
  }
}

export function AdminInstitutionsPage() {
  const [items, setItems] = useState<InstitutionRow[]>([])
  const [filter, setFilter] = useState<InstStatus | 'all'>('all')
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [deleteTarget, setDeleteTarget] = useState<InstitutionRow[] | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [showAdd, setShowAdd] = useState(false)
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  const [addMode, setAddMode] = useState<'single' | 'excel'>('single')
  const [creating, setCreating] = useState(false)
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [createdCredentials, setCreatedCredentials] = useState<{
    institutionName: string
    email: string
    password: string
  } | null>(null)
  const [copiedCreds, setCopiedCreds] = useState(false)
  const [excelRows, setExcelRows] = useState<BulkInstitutionRow[]>([])
  const [excelFileName, setExcelFileName] = useState('')
  const [importing, setImporting] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [categories, setCategories] = useState<InstitutionCategoryOption[]>(
    DEFAULT_INSTITUTION_CATEGORIES,
  )

  const reload = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setError('')
    const { data, error: fetchError } = await supabase
      .from('institutions')
      .select(
        'id,name,institution_type,description,official_email,phone,address,website,verification_status,review_notes,created_at,verified_at',
      )
      .order('created_at', { ascending: false })
      .limit(100)

    if (fetchError) {
      setError(fetchError.message)
    } else {
      setItems((data ?? []) as InstitutionRow[])
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    void Promise.resolve().then(reload)
    void loadProgrammeConfig('idsp', DEFAULT_IDSP_CONFIG).then((rec) => {
      if (rec.config.institutionCategories?.length) {
        setCategories(rec.config.institutionCategories)
      }
    })
  }, [reload])

  async function handleDecision(
    id: string,
    decision: 'approved' | 'rejected' | 'suspended',
  ) {
    if (!supabase) return
    const note = (notes[id] ?? '').trim()
    if ((decision === 'rejected' || decision === 'suspended') && !note) {
      setError('Enter a reason before rejecting or suspending an institution.')
      return
    }
    setBusyId(id)
    setError('')
    setMessage('')

    const { error: rpcError } = await supabase.rpc('review_institution', {
      p_institution_id: id,
      p_decision: decision,
      p_review_notes: note || null,
    })

    if (rpcError) {
      setError(rpcError.message)
    } else {
      setMessage(`Institution marked as ${decision}.`)
      await reload()
    }
    setBusyId(null)
  }

  async function confirmDeleteInstitutions() {
    if (!supabase || !deleteTarget || deleteTarget.length === 0) return
    setDeleting(true)
    setError('')
    setMessage('')
    const ids = deleteTarget.map((i) => i.id)
    const { error: rpcError } = await supabase.rpc('admin_delete_institutions', {
      p_institution_ids: ids,
    })
    if (rpcError) {
      setError(rpcError.message)
    } else {
      setMessage(
        ids.length === 1
          ? `Deleted ${deleteTarget[0].name}.`
          : `Deleted ${ids.length} selected institutions.`,
      )
      setSelectedIds((prev) => {
        const next = new Set(prev)
        ids.forEach((id) => next.delete(id))
        return next
      })
      await reload()
    }
    setDeleting(false)
    setDeleteTarget(null)
  }

  async function handleCreateInstitution(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!supabase) return
    const formEl = e.currentTarget
    const form = new FormData(formEl)
    setCreating(true)
    setError('')
    setMessage('')
    setCreatedCredentials(null)

    const name = String(form.get('name') ?? '').trim()
    const officialEmail = String(form.get('official_email') ?? '').trim()
    const selectedCatId = String(form.get('institution_type') ?? 'institute')
    const matchedCat = categories.find((c) => c.id === selectedCatId)

    if (password.length < 6) {
      setError('Password must be at least 6 characters.')
      setCreating(false)
      return
    }

    const { data, error: fnError } = await supabase.functions.invoke<{
      ok?: boolean
      error?: string
    }>('admin-create-institution-account', {
      body: {
        name,
        institution_type: matchedCat?.dbType ?? 'institute',
        official_email: officialEmail,
        password,
        description: String(form.get('description') ?? '').trim() || null,
        phone: String(form.get('phone') ?? '').trim() || null,
        address: String(form.get('address') ?? '').trim() || null,
        website: String(form.get('website') ?? '').trim() || null,
      },
    })

    if (fnError || !data?.ok) {
      let errMsg = data?.error || fnError?.message || 'Could not create institution.'
      const fnContext = (fnError as { context?: Response } | null)?.context
      if (fnContext && typeof fnContext.json === 'function') {
        try {
          const parsed = (await fnContext.json()) as { error?: string }
          if (parsed?.error) errMsg = parsed.error
        } catch {
          // ignore parse failure and keep fallback message
        }
      }
      setError(errMsg)
    } else {
      setCreatedCredentials({
        institutionName: name,
        email: officialEmail.toLowerCase(),
        password,
      })
      setCopiedCreds(false)
      setMessage('Institution created and approved with login credentials.')
      setShowAdd(false)
      setPassword('')
      setShowPassword(false)
      if (filter !== 'all' && filter !== 'approved') {
        setFilter('approved')
      }
      formEl.reset()
      await reload()
    }
    setCreating(false)
  }

  async function handleExcelFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setError('')
    setMessage('')
    setExcelFileName(file.name)

    try {
      const buffer = await file.arrayBuffer()
      const XLSX = await import('xlsx')
      const workbook = XLSX.read(buffer, { type: 'array' })
      const firstSheet = workbook.SheetNames[0]
      if (!firstSheet) {
        setError('The uploaded Excel file has no sheets.')
        setExcelRows([])
        return
      }
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
        workbook.Sheets[firstSheet],
        { defval: '' },
      )
      if (rawRows.length === 0) {
        setError('The uploaded file is empty.')
        setExcelRows([])
        return
      }

      const parsed: BulkInstitutionRow[] = rawRows.map((raw, idx) => {
        const lower: Record<string, string> = {}
        for (const [k, v] of Object.entries(raw)) {
          lower[k.trim().toLowerCase().replace(/\s+/g, '_')] = String(v ?? '').trim()
        }

        const name = lower.name || lower.institution_name || lower.institution || ''
        const official_email =
          lower.official_email || lower.email || lower.official_mail || ''
        const phone = lower.phone || lower.mobile || lower.contact || ''
        const address = lower.address || lower.location || ''
        const website = lower.website || lower.url || ''
        const description = lower.description || lower.about || ''
        const institution_type = normalizeInstType(
          lower.institution_type || lower.type || 'institute',
        )

        let rowError: string | null = null
        if (name.length < 2) {
          rowError = 'Institution name is required (min 2 chars).'
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(official_email)) {
          rowError = 'Valid official email is required.'
        }

        return {
          rowNumber: idx + 2,
          name,
          institution_type,
          official_email,
          phone,
          address,
          website,
          description,
          error: rowError,
        }
      })

      setExcelRows(parsed)
    } catch {
      setError('Could not read the Excel/CSV file. Please check the format.')
      setExcelRows([])
    }
  }

  async function handleBulkImport() {
    if (!supabase) return
    const validRows = excelRows.filter((r) => !r.error)
    if (validRows.length === 0) {
      setError('No valid rows to import.')
      return
    }

    setImporting(true)
    setError('')
    setMessage('')

    let successCount = 0
    const failedMessages: string[] = []

    for (const row of validRows) {
      const { error: rpcError } = await supabase.rpc('admin_create_institution', {
        p_name: row.name,
        p_institution_type: row.institution_type,
        p_official_email: row.official_email,
        p_description: row.description || null,
        p_phone: row.phone || null,
        p_address: row.address || null,
        p_website: row.website || null,
      })
      if (rpcError) {
        failedMessages.push(`Row ${row.rowNumber} (${row.name}): ${rpcError.message}`)
      } else {
        successCount += 1
      }
    }

    if (failedMessages.length > 0) {
      setError(failedMessages.slice(0, 3).join(' | '))
    }
    if (successCount > 0) {
      setMessage(`${successCount} institution(s) imported and approved.`)
      setExcelRows([])
      setExcelFileName('')
      setShowAdd(false)
      await reload()
    }
    setImporting(false)
  }

  const visible =
    filter === 'all'
      ? items
      : items.filter((item) => item.verification_status === filter)

  const allVisibleSelected =
    visible.length > 0 && visible.every((inst) => selectedIds.has(inst.id))
  const selectedInstitutions = items.filter((inst) => selectedIds.has(inst.id))

  function toggleSelectAll() {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (allVisibleSelected) {
        visible.forEach((inst) => next.delete(inst.id))
      } else {
        visible.forEach((inst) => next.add(inst.id))
      }
      return next
    })
  }

  function toggleSelectOne(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link
            to="/secure-admin/dashboard"
            className="text-xs font-semibold text-edu-600 hover:underline"
          >
            ← Back to Admin Dashboard
          </Link>
          <h1 className="mt-3 font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
            Institution Management &amp; Verification
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAdd((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-full bg-edu-600 px-4 py-2 text-xs font-semibold text-white hover:bg-edu-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Institution
          </button>
          {visible.length > 0 && (
            <ExportButtons
              filename="dhiu-institutions-report"
              title="Registered Institutions Report"
              subtitle={`Filter: ${filter} (${visible.length} institution(s))`}
              sections={() => visible.map(institutionToSection)}
            />
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatRingCard
          title="Total Institutions"
          value={items.length}
          total={items.length}
          subtitle="registered"
          icon={Building2}
        />
        <StatRingCard
          title="Active"
          value={items.filter((i) => i.verification_status === 'approved').length}
          total={items.length}
          subtitle="approved"
          icon={CheckCircle2}
          highlighted
        />
        <StatRingCard
          title="Pending"
          value={items.filter((i) => i.verification_status === 'pending').length}
          total={items.length}
          subtitle="awaiting review"
          icon={Clock}
        />
        <StatRingCard
          title="Rejected / Suspended"
          value={
            items.filter(
              (i) => i.verification_status === 'rejected' || i.verification_status === 'suspended',
            ).length
          }
          total={items.length}
          subtitle="inactive"
          icon={ShieldAlert}
        />
      </div>

      {showAdd && (
        <div className="space-y-4 rounded-3xl border border-edu-100 bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <h2 className="font-display text-base font-bold text-slate-900">
              Add &amp; Approve Institution
            </h2>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setAddMode('single')}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  addMode === 'single'
                    ? 'bg-edu-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                Single Institution
              </button>
              <button
                type="button"
                onClick={() => setAddMode('excel')}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  addMode === 'excel'
                    ? 'bg-edu-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                Bulk Excel / CSV Import
              </button>
            </div>
          </div>

          {addMode === 'single' ? (
            <form onSubmit={handleCreateInstitution} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <input name="name" required minLength={2} placeholder="Institution Name *" className="rounded-xl border border-slate-200 px-3.5 py-2 text-sm" />
                <select name="institution_type" className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm">
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  ))}
                </select>
                <input name="official_email" type="email" required placeholder="Official Email *" className="rounded-xl border border-slate-200 px-3.5 py-2 text-sm" />
                <div className="flex items-center gap-1.5">
                  <div className="relative flex-1">
                    <input
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      maxLength={128}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Login Password * (min 6 chars)"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2 pr-9 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      title={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPassword(generateInstitutionPassword())
                      setShowPassword(true)
                    }}
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    title="Generate strong password"
                  >
                    <RefreshCw className="h-3.5 w-3.5 text-edu-600" />
                    Generate
                  </button>
                </div>
                <input name="phone" type="tel" placeholder="Phone (optional)" className="rounded-xl border border-slate-200 px-3.5 py-2 text-sm" />
                <input name="address" placeholder="Address / Location" className="rounded-xl border border-slate-200 px-3.5 py-2 text-sm" />
                <input name="website" type="url" placeholder="Website (optional)" className="rounded-xl border border-slate-200 px-3.5 py-2 text-sm sm:col-span-2" />
              </div>
              <textarea name="description" rows={2} placeholder="Description (optional)" className="w-full rounded-xl border border-slate-200 p-3 text-sm" />
              <p className="text-xs text-slate-500">
                The institution will be able to sign in immediately using the Official Email and Password above.
              </p>
              <div className="flex gap-2">
                <button type="submit" disabled={creating} className="rounded-full bg-edu-600 px-5 py-2 text-xs font-semibold text-white hover:bg-edu-700 disabled:opacity-50">
                  {creating ? 'Creating…' : 'Create & Approve'}
                </button>
                <button type="button" onClick={() => setShowAdd(false)} className="rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600">
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-edu-200 bg-edu-50/40 p-4">
                <div>
                  <p className="text-xs font-semibold text-slate-800">
                    Upload an Excel (.xlsx, .xls) or CSV (.csv) file
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void downloadSampleExcel()}
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Download className="h-3.5 w-3.5 text-edu-600" />
                    Sample Excel
                  </button>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-edu-600 px-4 py-2 text-xs font-semibold text-white hover:bg-edu-700">
                    <Upload className="h-3.5 w-3.5" />
                    {excelFileName ? 'Change File' : 'Choose Excel File'}
                    <input
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      onChange={handleExcelFileChange}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {excelFileName && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                  <span>
                    File: <strong className="text-slate-900">{excelFileName}</strong> — {excelRows.length} row(s) found ({excelRows.filter((r) => !r.error).length} valid)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setExcelRows([])
                      setExcelFileName('')
                    }}
                    className="font-semibold text-red-600 hover:underline"
                  >
                    Clear Preview
                  </button>
                </div>
              )}

              {excelRows.length > 0 && (
                <div className="overflow-x-auto rounded-2xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-3 py-2.5 font-semibold">Row</th>
                        <th className="px-3 py-2.5 font-semibold">Institution Name</th>
                        <th className="px-3 py-2.5 font-semibold">Type</th>
                        <th className="px-3 py-2.5 font-semibold">Official Email</th>
                        <th className="px-3 py-2.5 font-semibold">Location</th>
                        <th className="px-3 py-2.5 font-semibold">Status</th>
                        <th className="px-3 py-2.5 font-semibold text-right">Remove</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {excelRows.map((row) => (
                        <tr key={row.rowNumber} className={row.error ? 'bg-red-50/50' : 'bg-white'}>
                          <td className="px-3 py-2 text-slate-500">{row.rowNumber}</td>
                          <td className="px-3 py-2 font-medium text-slate-900">{row.name || '—'}</td>
                          <td className="px-3 py-2 capitalize text-slate-600">{row.institution_type}</td>
                          <td className="px-3 py-2 text-slate-600">{row.official_email || '—'}</td>
                          <td className="px-3 py-2 text-slate-600">{row.address || '—'}</td>
                          <td className="px-3 py-2">
                            {row.error ? (
                              <span className="font-semibold text-red-600">{row.error}</span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
                                <CheckCircle2 className="h-3 w-3" /> Ready
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setExcelRows((prev) =>
                                  prev.filter((r) => r.rowNumber !== row.rowNumber),
                                )
                              }
                              className="rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                              title="Remove row"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={importing || excelRows.filter((r) => !r.error).length === 0}
                  onClick={handleBulkImport}
                  className="rounded-full bg-edu-600 px-5 py-2 text-xs font-semibold text-white hover:bg-edu-700 disabled:opacity-50"
                >
                  {importing
                    ? 'Importing…'
                    : `Import & Approve (${excelRows.filter((r) => !r.error).length})`}
                </button>
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Filter Tabs & View Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {FILTER_TABS.map((tab) => {
            const count =
              tab === 'all'
                ? items.length
                : items.filter((i) => i.verification_status === tab).length
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`rounded-full px-4 py-2 text-xs font-semibold capitalize transition-colors ${
                  filter === tab
                    ? 'bg-edu-600 text-white'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {tab} ({count})
              </button>
            )
          })}
        </div>

        <div className="inline-flex items-center rounded-full border border-slate-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setViewMode('list')}
            aria-label="List view"
            className={`rounded-full p-1.5 transition-colors ${
              viewMode === 'list' ? 'bg-edu-600 text-white' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <List className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            aria-label="Grid view"
            className={`rounded-full p-1.5 transition-colors ${
              viewMode === 'grid' ? 'bg-edu-600 text-white' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {visible.length > 0 && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 transition-colors ${
            selectedInstitutions.length > 0
              ? 'border-edu-200 bg-edu-50/80 shadow-2xs'
              : 'border-slate-100 bg-white shadow-2xs'
          }`}
        >
          <label className="inline-flex cursor-pointer items-center gap-2.5 text-xs font-semibold text-slate-700 select-none">
            <input
              type="checkbox"
              checked={allVisibleSelected}
              onChange={toggleSelectAll}
              className="h-4 w-4 cursor-pointer rounded border-slate-300 accent-edu-600"
            />
            <span>Select all ({visible.length})</span>
            {selectedInstitutions.length > 0 && (
              <span className="ml-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-edu-600 px-2 text-[11px] font-bold text-white">
                {selectedInstitutions.length} selected
              </span>
            )}
          </label>

          {selectedInstitutions.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Clear
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(selectedInstitutions)}
                className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-4 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-red-700 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Selected
              </button>
            </div>
          )}
        </div>
      )}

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
      {createdCredentials && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4">
          <div className="space-y-1 text-sm text-emerald-950">
            <p className="flex items-center gap-1.5 font-bold">
              <KeyRound className="h-4 w-4 text-emerald-700" />
              Login Credentials for {createdCredentials.institutionName}
            </p>
            <p className="text-xs text-emerald-900">
              Email: <span className="font-mono font-semibold">{createdCredentials.email}</span>
              {' · '}
              Password: <span className="font-mono font-semibold">{createdCredentials.password}</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const text = `Institution: ${createdCredentials.institutionName}\nEmail: ${createdCredentials.email}\nPassword: ${createdCredentials.password}`
                void navigator.clipboard.writeText(text).then(() => {
                  setCopiedCreds(true)
                })
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              {copiedCreds ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedCreds ? 'Copied' : 'Copy Credentials'}
            </button>
            <button
              type="button"
              onClick={() => setCreatedCredentials(null)}
              className="rounded-full border border-emerald-300 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="rounded-3xl border border-slate-100 bg-white p-8 text-sm text-slate-500">
          Loading institutions…
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          No institutions found in this category.
        </div>
      ) : (
        <div className={viewMode === 'grid' ? 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3' : 'space-y-4'}>
          {visible.map((inst) => {
            const isSelected = selectedIds.has(inst.id)
            return (
            <article
              key={inst.id}
              className={`rounded-3xl border bg-white p-6 shadow-xs transition-all ${
                isSelected
                  ? 'border-edu-500 ring-2 ring-edu-100'
                  : 'border-slate-100'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => toggleSelectOne(inst.id)}
                    aria-label={`Select ${inst.name}`}
                    className="mt-3 h-4 w-4 shrink-0 cursor-pointer rounded border-slate-300 accent-edu-600"
                  />
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-edu-50 text-edu-600">
                    <Building2 className="h-5 w-5" />
                  </span>
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-900">
                      {inst.name}
                    </h2>
                    <p className="text-xs text-slate-500 capitalize">
                      {inst.institution_type} · {inst.official_email}
                      {inst.address ? ` · ${inst.address}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <ExportButtons
                    compact
                    filename={`institution-${inst.name}`}
                    title={`Institution Details — ${inst.name}`}
                    subtitle={inst.official_email}
                    sections={() => [institutionToSection(inst)]}
                  />
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold capitalize ${
                      inst.verification_status === 'approved'
                        ? 'bg-emerald-50 text-emerald-700'
                        : inst.verification_status === 'pending'
                          ? 'bg-amber-50 text-amber-800'
                          : 'bg-red-50 text-red-700'
                    }`}
                  >
                    {inst.verification_status === 'approved' ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : inst.verification_status === 'pending' ? (
                      <Clock className="h-3.5 w-3.5" />
                    ) : inst.verification_status === 'suspended' ? (
                      <ShieldAlert className="h-3.5 w-3.5" />
                    ) : (
                      <XCircle className="h-3.5 w-3.5" />
                    )}
                    {inst.verification_status}
                  </span>
                </div>
              </div>

              {inst.description && (
                <p className="mt-3 text-sm text-slate-600">{inst.description}</p>
              )}

              {inst.review_notes && (
                <p className="mt-3 rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
                  <strong>Current review note:</strong> {inst.review_notes}
                </p>
              )}

              <div className="mt-5 space-y-3 border-t border-slate-100 pt-4">
                <label className="block text-xs font-semibold text-slate-700">
                  Review / Suspension Note
                  <textarea
                    rows={2}
                    maxLength={2000}
                    value={notes[inst.id] ?? ''}
                    onChange={(e) =>
                      setNotes((prev) => ({ ...prev, [inst.id]: e.target.value }))
                    }
                    placeholder="Optional approval note, or reason for rejection/suspension..."
                    className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 text-sm font-normal focus:border-edu-600 focus:outline-none"
                  />
                </label>

                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap gap-2.5">
                    {inst.verification_status !== 'approved' && (
                      <button
                        type="button"
                        disabled={busyId !== null || deleting}
                        onClick={() => void handleDecision(inst.id, 'approved')}
                        className="rounded-full bg-edu-600 px-5 py-2 text-xs font-semibold text-white hover:bg-edu-700 disabled:opacity-50"
                      >
                        {inst.verification_status === 'suspended'
                          ? 'Reactivate (Approve)'
                          : 'Approve'}
                      </button>
                    )}

                    {inst.verification_status === 'pending' && (
                      <button
                        type="button"
                        disabled={busyId !== null || deleting}
                        onClick={() => void handleDecision(inst.id, 'rejected')}
                        className="rounded-full border border-red-200 px-5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        Reject
                      </button>
                    )}

                    {inst.verification_status === 'approved' && (
                      <button
                        type="button"
                        disabled={busyId !== null || deleting}
                        onClick={() => void handleDecision(inst.id, 'suspended')}
                        className="rounded-full border border-red-200 px-5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        Suspend
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={busyId !== null || deleting}
                    onClick={() => setDeleteTarget([inst])}
                    className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-white px-4 py-2 text-xs font-semibold text-red-600 transition-colors hover:bg-red-600 hover:text-white disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </div>
              </div>
            </article>
            )
          })}
        </div>
      )}

      <ConfirmDeleteModal
        open={deleteTarget !== null}
        title={
          deleteTarget && deleteTarget.length > 1
            ? `Delete ${deleteTarget.length} Institutions?`
            : 'Delete Institution?'
        }
        description="This will permanently delete the selected institution(s) along with their posted opportunities and applications."
        items={
          deleteTarget?.map((i) => `${i.name} — ${i.official_email}`) ?? []
        }
        confirmLabel={
          deleteTarget && deleteTarget.length > 1
            ? `Delete ${deleteTarget.length} Institutions`
            : 'Delete Institution'
        }
        busy={deleting}
        onConfirm={() => void confirmDeleteInstitutions()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}
