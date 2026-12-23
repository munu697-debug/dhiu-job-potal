import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Building2, KeyRound, Plus, Settings, ShieldCheck, SlidersHorizontal, X } from 'lucide-react'
import { supabase } from '../lib/supabase/client'
import {
  DASHBOARD_FEATURE_OPTIONS,
  DASHBOARD_USER_OPTIONS,
  DEFAULT_DASHBOARD_VISIBILITY,
  normalizeDashboardVisibility,
  saveDashboardVisibility,
  type DashboardFeatureKey,
  type DashboardUserKey,
  type DashboardVisibilityConfig,
} from '../lib/settings/dashboardVisibility'
import {
  DEFAULT_VERIFICATION_SETTINGS,
  normalizeVerificationSettings,
  saveVerificationSettings,
  type VerificationSettings,
} from '../lib/settings/verificationSettings'
import {
  DEFAULT_EXCHANGE_CONFIG,
  DEFAULT_IDSP_CONFIG,
  DEFAULT_INSTITUTION_CATEGORIES,
  IDSP_DEFAULT_SEMESTERS,
  IDSP_DEPARTMENTS,
  IDSP_INSTITUTIONS,
  loadProgrammeConfig,
  saveProgrammeConfig,
  type ExchangeFormConfig,
  type IdspFormConfig,
  type InstitutionCategoryOption,
  type ProgrammeConfigRecord,
} from '../data/programmeFormsData'
import type { InstitutionType } from '../types/opportunity'

export function AdminSettingsPage() {
  const [supportEmail, setSupportEmail] = useState('ogea@dhiu.in')
  const [applicationsOpen, setApplicationsOpen] = useState(true)
  const [maintenanceMode, setMaintenanceMode] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  // Admin Password state
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [pwBusy, setPwBusy] = useState(false)
  const [pwMessage, setPwMessage] = useState('')
  const [pwError, setPwError] = useState('')

  // Dashboard feature visibility per user group
  const [visibility, setVisibility] = useState<DashboardVisibilityConfig>(
    DEFAULT_DASHBOARD_VISIBILITY,
  )
  const [visBusy, setVisBusy] = useState(false)
  const [visMessage, setVisMessage] = useState('')
  const [visError, setVisError] = useState('')

  // Verification process toggles (Users & Institutions)
  const [verSettings, setVerSettings] = useState<VerificationSettings>(
    DEFAULT_VERIFICATION_SETTINGS,
  )
  const [verBusy, setVerBusy] = useState(false)
  const [verMessage, setVerMessage] = useState('')
  const [verError, setVerError] = useState('')

  // Institutes & Departments state (shared with IDSEP & Exchange applications)
  const [idspCfg, setIdspCfg] =
    useState<ProgrammeConfigRecord<IdspFormConfig>>(DEFAULT_IDSP_CONFIG)
  const [exchangeCfg, setExchangeCfg] =
    useState<ProgrammeConfigRecord<ExchangeFormConfig>>(DEFAULT_EXCHANGE_CONFIG)
  const [institutes, setInstitutes] = useState<string[]>(IDSP_INSTITUTIONS)
  const [institutionCategories, setInstitutionCategories] = useState<
    InstitutionCategoryOption[]
  >(DEFAULT_INSTITUTION_CATEGORIES)
  const [departments, setDepartments] = useState<string[]>(IDSP_DEPARTMENTS)
  const [campusDepartments, setCampusDepartments] = useState<Record<string, string[]>>({})
  const [selectedCampus, setSelectedCampus] = useState<string>(IDSP_INSTITUTIONS[0] ?? '')
  const [semesters, setSemesters] = useState<string[]>(IDSP_DEFAULT_SEMESTERS)
  const [newSemester, setNewSemester] = useState('')
  const [newInstitute, setNewInstitute] = useState('')
  const [newCategoryLabel, setNewCategoryLabel] = useState('')
  const [newCategoryBase, setNewCategoryBase] = useState<InstitutionType>('institute')
  const [newDepartment, setNewDepartment] = useState('')
  const [dirBusy, setDirBusy] = useState(false)
  const [dirMessage, setDirMessage] = useState('')
  const [dirError, setDirError] = useState('')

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
          } else if (row.key === 'dashboard_visibility') {
            setVisibility(normalizeDashboardVisibility(row.value))
          } else if (row.key === 'verification_settings') {
            setVerSettings(normalizeVerificationSettings(row.value))
          }
        }
        setLoading(false)
      })
    void Promise.all([
      loadProgrammeConfig('idsp', DEFAULT_IDSP_CONFIG),
      loadProgrammeConfig('exchange', DEFAULT_EXCHANGE_CONFIG),
    ]).then(([idspRec, exRec]) => {
      if (!active) return
      setIdspCfg(idspRec)
      setExchangeCfg(exRec)
      const mergedInst = Array.from(
        new Set([
          ...(idspRec.config.institutions ?? IDSP_INSTITUTIONS),
          ...(exRec.config.institutions ?? []),
        ]),
      )
      const mergedDept = Array.from(
        new Set([
          ...(idspRec.config.departments ?? IDSP_DEPARTMENTS),
          ...(exRec.config.departments ?? []),
        ]),
      )
      const savedCategories =
        idspRec.config.institutionCategories ??
        exRec.config.institutionCategories ??
        DEFAULT_INSTITUTION_CATEGORIES
      setInstitutes(mergedInst)
      setInstitutionCategories(
        savedCategories.length > 0 ? savedCategories : DEFAULT_INSTITUTION_CATEGORIES,
      )
      setDepartments(mergedDept)
      setCampusDepartments(idspRec.config.campusDepartments ?? {})
      setSelectedCampus((prev) => (prev && mergedInst.includes(prev) ? prev : mergedInst[0] ?? ''))
      setSemesters(
        idspRec.config.semesters && idspRec.config.semesters.length > 0
          ? idspRec.config.semesters
          : IDSP_DEFAULT_SEMESTERS,
      )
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

  async function handlePasswordChange(e: FormEvent) {
    e.preventDefault()
    if (!supabase) return
    setPwError('')
    setPwMessage('')
    if (newPassword.length < 8) {
      setPwError('Password must be at least 8 characters long.')
      return
    }
    if (newPassword !== confirmPassword) {
      setPwError('Passwords do not match.')
      return
    }
    setPwBusy(true)
    try {
      const { error: updateErr } = await supabase.auth.updateUser({
        password: newPassword,
      })
      if (updateErr) throw updateErr
      setNewPassword('')
      setConfirmPassword('')
      setPwMessage('Admin password updated successfully.')
    } catch (err) {
      setPwError(err instanceof Error ? err.message : 'Failed to update password.')
    } finally {
      setPwBusy(false)
    }
  }

  async function handleSaveVisibility() {
    setVisBusy(true)
    setVisError('')
    setVisMessage('')
    try {
      await saveDashboardVisibility(visibility)
      setVisMessage('Dashboard visibility updated for PG, UG, Hudawi, and Zahrawiyya.')
    } catch (err) {
      setVisError(err instanceof Error ? err.message : 'Failed to update dashboard visibility.')
    } finally {
      setVisBusy(false)
    }
  }

  function toggleUserFeature(userKey: DashboardUserKey, featureKey: DashboardFeatureKey) {
    setVisibility((prev) => ({
      ...prev,
      [userKey]: {
        ...prev[userKey],
        [featureKey]: !prev[userKey][featureKey],
      },
    }))
  }

  async function handleSaveVerificationSettings() {
    setVerBusy(true)
    setVerError('')
    setVerMessage('')
    try {
      await saveVerificationSettings(verSettings)
      setVerMessage('Verification settings updated for Users and Institutions.')
    } catch (err) {
      setVerError(err instanceof Error ? err.message : 'Failed to update verification settings.')
    } finally {
      setVerBusy(false)
    }
  }

  function addInstitute() {
    const val = newInstitute.trim()
    if (!val) return
    if (!institutes.some((i) => i.toLowerCase() === val.toLowerCase())) {
      setInstitutes((prev) => [...prev, val])
    }
    setNewInstitute('')
  }

  function addInstitutionCategory() {
    const label = newCategoryLabel.trim()
    if (!label) return
    if (
      !institutionCategories.some(
        (c) => c.label.toLowerCase() === label.toLowerCase(),
      )
    ) {
      const id = `${newCategoryBase}_${label
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '')}`
      setInstitutionCategories((prev) => [
        ...prev,
        { id, label, dbType: newCategoryBase },
      ])
    }
    setNewCategoryLabel('')
  }

  function addDepartment() {
    const val = newDepartment.trim()
    if (!val) return
    if (!departments.some((d) => d.toLowerCase() === val.toLowerCase())) {
      setDepartments((prev) => [...prev, val])
    }
    setNewDepartment('')
  }

  function toggleCampusDepartment(campus: string, dept: string) {
    if (!campus) return
    setCampusDepartments((prev) => {
      const current = prev[campus] ?? []
      const exists = current.includes(dept)
      const next = exists ? current.filter((d) => d !== dept) : [...current, dept]
      return { ...prev, [campus]: next }
    })
  }

  function addSemester() {
    const val = newSemester.trim()
    if (!val) return
    if (!semesters.some((s) => s.toLowerCase() === val.toLowerCase())) {
      setSemesters((prev) => [...prev, val])
    }
    setNewSemester('')
  }

  async function saveInstitutesAndDepartments() {
    setDirBusy(true)
    setDirError('')
    setDirMessage('')
    const nextIdsp: ProgrammeConfigRecord<IdspFormConfig> = {
      ...idspCfg,
      config: {
        ...idspCfg.config,
        institutions: institutes,
        institutionCategories,
        departments,
        campusDepartments,
        semesters,
      },
    }
    const nextExchange: ProgrammeConfigRecord<ExchangeFormConfig> = {
      ...exchangeCfg,
      config: {
        ...exchangeCfg.config,
        institutions: institutes,
        institutionCategories,
        departments,
      },
    }
    const [err1, err2] = await Promise.all([
      saveProgrammeConfig('idsp', nextIdsp),
      saveProgrammeConfig('exchange', nextExchange),
    ])
    setIdspCfg(nextIdsp)
    setExchangeCfg(nextExchange)
    if (err1 || err2) {
      setDirError(err1 ?? err2 ?? 'Failed to save institutes and departments.')
    } else {
      setDirMessage(
        'Institutes and departments saved. They are now active in IDSEP, Academic Exchange, and Verification forms.',
      )
    }
    setDirBusy(false)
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

      {/* User Dashboard Visibility (PG, UG, Hudawi, Zahrawiyya) */}
      <section className="space-y-5 rounded-3xl border border-slate-100 bg-white p-6 shadow-xs sm:p-8">
        <div>
          <div className="flex items-center gap-2 font-display text-base font-bold text-slate-900">
            <SlidersHorizontal className="h-5 w-5 text-edu-600" />
            User Dashboard Visibility
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Turn Jobs, IDSEP, Academic Exchange, and Training Programme ON or OFF for each user dashboard.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {DASHBOARD_USER_OPTIONS.map((userOpt) => {
            const userVis = visibility[userOpt.key]
            return (
              <div
                key={userOpt.key}
                className="space-y-3 rounded-2xl border border-slate-200/80 bg-slate-50/40 p-4"
              >
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    {userOpt.label}
                  </h3>
                  <p className="text-[11px] text-slate-500">{userOpt.description}</p>
                </div>

                <div className="space-y-2">
                  {DASHBOARD_FEATURE_OPTIONS.map((feat) => {
                    const enabled = userVis[feat.key]
                    return (
                      <div
                        key={feat.key}
                        className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5"
                      >
                        <span className="text-xs font-semibold text-slate-800">
                          {feat.label}
                        </span>
                        <div className="inline-flex rounded-full border border-slate-200 bg-slate-100 p-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              if (!enabled) toggleUserFeature(userOpt.key, feat.key)
                            }}
                            aria-pressed={enabled}
                            className={`rounded-full px-3 py-1 text-[11px] font-bold transition-colors ${
                              enabled
                                ? 'bg-emerald-600 text-white shadow-2xs'
                                : 'text-slate-500 hover:text-slate-800'
                            }`}
                          >
                            ON
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (enabled) toggleUserFeature(userOpt.key, feat.key)
                            }}
                            aria-pressed={!enabled}
                            className={`rounded-full px-3 py-1 text-[11px] font-bold transition-colors ${
                              !enabled
                                ? 'bg-slate-700 text-white shadow-2xs'
                                : 'text-slate-500 hover:text-slate-800'
                            }`}
                          >
                            OFF
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>

        {visError && (
          <p role="alert" className="rounded-xl bg-red-50 p-3 text-xs font-medium text-red-800">
            {visError}
          </p>
        )}
        {visMessage && (
          <p role="status" className="rounded-xl bg-edu-50 p-3 text-xs font-medium text-edu-800">
            {visMessage}
          </p>
        )}

        <button
          type="button"
          disabled={visBusy}
          onClick={() => void handleSaveVisibility()}
          className="rounded-full bg-edu-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-edu-700 disabled:opacity-50"
        >
          {visBusy ? 'Saving…' : 'Save Visibility Settings'}
        </button>
      </section>

      {/* Verification Process Toggles (Users & Institutions) */}
      <section className="space-y-5 rounded-3xl border border-slate-100 bg-white p-6 shadow-xs sm:p-8">
        <div>
          <div className="flex items-center gap-2 font-display text-base font-bold text-slate-900">
            <ShieldCheck className="h-5 w-5 text-edu-600" />
            Verification Process (Users &amp; Institutions)
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Turn verification ON or OFF. When OFF, users or institutions can fill in their details and use all enabled dashboard features immediately without waiting for admin verification.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {(
            [
              {
                key: 'userVerificationRequired',
                title: 'User Verification Required',
                desc: 'Applies to PG, UG, Hudawi, and Zahrawiyya accounts.',
              },
              {
                key: 'institutionVerificationRequired',
                title: 'Institution Verification Required',
                desc: 'Applies to institution / organization accounts.',
              },
            ] as const
          ).map((item) => {
            const enabled = verSettings[item.key]
            return (
              <div
                key={item.key}
                className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/40 p-4"
              >
                <div>
                  <p className="font-display text-sm font-bold text-slate-900">{item.title}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">{item.desc}</p>
                </div>
                <div className="inline-flex shrink-0 rounded-full border border-slate-200 bg-slate-100 p-0.5">
                  <button
                    type="button"
                    onClick={() =>
                      setVerSettings((prev) => ({ ...prev, [item.key]: true }))
                    }
                    aria-pressed={enabled}
                    className={`rounded-full px-3 py-1 text-[11px] font-bold transition-colors ${
                      enabled
                        ? 'bg-emerald-600 text-white shadow-2xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    ON
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setVerSettings((prev) => ({ ...prev, [item.key]: false }))
                    }
                    aria-pressed={!enabled}
                    className={`rounded-full px-3 py-1 text-[11px] font-bold transition-colors ${
                      !enabled
                        ? 'bg-slate-700 text-white shadow-2xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    OFF
                  </button>
                </div>
              </div>
            )
          })}
        </div>

        {verError && (
          <p role="alert" className="rounded-xl bg-red-50 p-3 text-xs font-medium text-red-800">
            {verError}
          </p>
        )}
        {verMessage && (
          <p role="status" className="rounded-xl bg-edu-50 p-3 text-xs font-medium text-edu-800">
            {verMessage}
          </p>
        )}

        <button
          type="button"
          disabled={verBusy}
          onClick={() => void handleSaveVerificationSettings()}
          className="rounded-full bg-edu-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-edu-700 disabled:opacity-50"
        >
          {verBusy ? 'Saving…' : 'Save Verification Settings'}
        </button>
      </section>

      {/* Change Admin Password */}
      <form
        onSubmit={handlePasswordChange}
        className="space-y-4 rounded-3xl border border-slate-100 bg-white p-6 shadow-xs sm:p-8"
      >
        <div className="flex items-center gap-2 font-display text-base font-bold text-slate-900">
          <KeyRound className="h-5 w-5 text-edu-600" />
          Change Admin Password
        </div>
        <p className="text-xs text-slate-500">
          Update the sign-in password for your DHIU Administrator account.
        </p>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-xs font-semibold text-slate-700">
            New Password
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal focus:border-edu-600 focus:outline-none"
            />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Confirm New Password
            <input
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password"
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal focus:border-edu-600 focus:outline-none"
            />
          </label>
        </div>

        {pwError && (
          <p role="alert" className="rounded-xl bg-red-50 p-3 text-xs font-medium text-red-800">
            {pwError}
          </p>
        )}
        {pwMessage && (
          <p role="status" className="rounded-xl bg-edu-50 p-3 text-xs font-medium text-edu-800">
            {pwMessage}
          </p>
        )}

        <button
          type="submit"
          disabled={pwBusy}
          className="rounded-full bg-edu-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-edu-700 disabled:opacity-50"
        >
          {pwBusy ? 'Updating…' : 'Update Password'}
        </button>
      </form>

      {/* Institutes & Departments for Applications */}
      <div className="space-y-5 rounded-3xl border border-slate-100 bg-white p-6 shadow-xs sm:p-8">
        <div>
          <div className="flex items-center gap-2 font-display text-base font-bold text-slate-900">
            <Building2 className="h-5 w-5 text-edu-600" />
            Institutes &amp; Departments (Applications)
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Add or remove institutes/UG colleges and departments. Changes apply directly to IDSEP, Academic Exchange, and Verification forms.
          </p>
        </div>

        {/* Add Institute */}
        <div className="space-y-2.5">
          <p className="text-xs font-semibold text-slate-800">
            UG Colleges / Institutes ({institutes.length})
          </p>
          <div className="flex gap-2">
            <input
              type="text"
              value={newInstitute}
              onChange={(e) => setNewInstitute(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  addInstitute()
                }
              }}
              placeholder="Add new UG college, institute, or campus..."
              className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-edu-600 focus:outline-none"
            />
            <button
              type="button"
              onClick={addInstitute}
              className="inline-flex items-center gap-1 rounded-full bg-edu-50 px-4 py-2 text-xs font-semibold text-edu-700 hover:bg-edu-100"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </div>
          <div className="flex max-h-44 flex-wrap gap-1.5 overflow-y-auto rounded-2xl border border-slate-100 bg-slate-50/70 p-3">
            {institutes.map((inst) => (
              <span
                key={inst}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs text-slate-700"
              >
                {inst}
                <button
                  type="button"
                  onClick={() =>
                    setInstitutes((prev) => prev.filter((item) => item !== inst))
                  }
                  aria-label={`Remove ${inst}`}
                  className="text-slate-400 hover:text-red-600"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        </div>

        {/* Add Institution Category */}
        <div className="space-y-2.5">
          <p className="text-xs font-semibold text-slate-800">
            Institution Categories ({institutionCategories.length})
          </p>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={newCategoryLabel}
              onChange={(e) => setNewCategoryLabel(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  addInstitutionCategory()
                }
              }}
              placeholder="Add new category (e.g. Arabic College, Research Centre)..."
              className="min-w-52 flex-1 rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-edu-600 focus:outline-none"
            />
            <select
              value={newCategoryBase}
              onChange={(e) => setNewCategoryBase(e.target.value as InstitutionType)}
              aria-label="Base institution type"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-edu-600 focus:outline-none"
            >
              <option value="institute">Educational Institute</option>
              <option value="mosque">Mosque</option>
              <option value="smf">SMF</option>
              <option value="other">Other Organisation</option>
            </select>
            <button
              type="button"
              onClick={addInstitutionCategory}
              className="inline-flex items-center gap-1 rounded-full bg-edu-50 px-4 py-2 text-xs font-semibold text-edu-700 hover:bg-edu-100"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-100 bg-slate-50/70 p-3">
            {institutionCategories.map((cat) => (
              <span
                key={cat.id}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs text-slate-700"
              >
                {cat.label}
                {institutionCategories.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      setInstitutionCategories((prev) =>
                        prev.filter((item) => item.id !== cat.id),
                      )
                    }
                    aria-label={`Remove ${cat.label}`}
                    className="text-slate-400 hover:text-red-600"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </span>
            ))}
          </div>
        </div>

        {/* Add Department */}
        <div className="space-y-2.5">
          <p className="text-xs font-semibold text-slate-800">
            Departments ({departments.length})
          </p>
          <div className="flex gap-2">
            <input
              type="text"
              value={newDepartment}
              onChange={(e) => setNewDepartment(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  addDepartment()
                }
              }}
              placeholder="Add new department..."
              className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-edu-600 focus:outline-none"
            />
            <button
              type="button"
              onClick={addDepartment}
              className="inline-flex items-center gap-1 rounded-full bg-edu-50 px-4 py-2 text-xs font-semibold text-edu-700 hover:bg-edu-100"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </div>
          <div className="flex max-h-44 flex-wrap gap-1.5 overflow-y-auto rounded-2xl border border-slate-100 bg-slate-50/70 p-3">
            {departments.map((dept) => (
              <span
                key={dept}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs text-slate-700"
              >
                {dept}
                <button
                  type="button"
                  onClick={() =>
                    setDepartments((prev) => prev.filter((item) => item !== dept))
                  }
                  aria-label={`Remove ${dept}`}
                  className="text-slate-400 hover:text-red-600"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        </div>

        {/* Connect Departments to UG Campus (IDSEP) */}
        <div className="space-y-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-slate-800">
                Connect Departments to UG Campus (IDSEP)
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Select a UG college/campus and choose which departments are available there. Campuses with none selected fall back to all departments.
              </p>
            </div>
            {selectedCampus && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setCampusDepartments((prev) => ({
                      ...prev,
                      [selectedCampus]: [...departments],
                    }))
                  }
                  className="rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-edu-700 border border-slate-200 hover:bg-edu-50"
                >
                  Select all
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setCampusDepartments((prev) => ({
                      ...prev,
                      [selectedCampus]: [],
                    }))
                  }
                  className="rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-slate-600 border border-slate-200 hover:bg-slate-100"
                >
                  Clear
                </button>
              </div>
            )}
          </div>

          <select
            value={selectedCampus}
            onChange={(e) => setSelectedCampus(e.target.value)}
            aria-label="Select UG campus to connect departments"
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-800 focus:border-edu-600 focus:outline-none"
          >
            {institutes.map((inst) => {
              const count = (campusDepartments[inst] ?? []).length
              return (
                <option key={inst} value={inst}>
                  {inst} {count > 0 ? `(${count} selected)` : '(all departments)'}
                </option>
              )
            })}
          </select>

          {selectedCampus && (
            <div className="flex flex-wrap gap-2">
              {departments.map((dept) => {
                const active = (campusDepartments[selectedCampus] ?? []).includes(dept)
                return (
                  <button
                    key={dept}
                    type="button"
                    onClick={() => toggleCampusDepartment(selectedCampus, dept)}
                    aria-pressed={active}
                    className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'border-edu-600 bg-edu-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-edu-300 hover:bg-edu-50'
                    }`}
                  >
                    {dept}
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* IDSEP Current Semester Options */}
        <div className="space-y-2.5">
          <p className="text-xs font-semibold text-slate-800">
            IDSEP Current Semester Options ({semesters.length})
          </p>
          <div className="flex gap-2">
            <input
              type="text"
              value={newSemester}
              onChange={(e) => setNewSemester(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  addSemester()
                }
              }}
              placeholder="Add semester (e.g. 1st Semester, 3rd Semester)..."
              className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-edu-600 focus:outline-none"
            />
            <button
              type="button"
              onClick={addSemester}
              className="inline-flex items-center gap-1 rounded-full bg-edu-50 px-4 py-2 text-xs font-semibold text-edu-700 hover:bg-edu-100"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-100 bg-slate-50/70 p-3">
            {semesters.map((sem) => (
              <span
                key={sem}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs text-slate-700"
              >
                {sem}
                {semesters.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      setSemesters((prev) => prev.filter((item) => item !== sem))
                    }
                    aria-label={`Remove ${sem}`}
                    className="text-slate-400 hover:text-red-600"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </span>
            ))}
          </div>
        </div>

        {dirError && (
          <p role="alert" className="rounded-xl bg-red-50 p-3 text-xs font-medium text-red-800">
            {dirError}
          </p>
        )}
        {dirMessage && (
          <p role="status" className="rounded-xl bg-edu-50 p-3 text-xs font-medium text-edu-800">
            {dirMessage}
          </p>
        )}

        <button
          type="button"
          disabled={dirBusy}
          onClick={() => void saveInstitutesAndDepartments()}
          className="rounded-full bg-edu-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-edu-700 disabled:opacity-50"
        >
          {dirBusy ? 'Saving…' : 'Save Institutes & Departments'}
        </button>
      </div>
    </div>
  )
}
