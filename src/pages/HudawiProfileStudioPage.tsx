import { useEffect, useMemo, useState } from 'react'
import { Download, Eye, FileText, Info, Plus, Save, ShieldCheck, Trash2, Upload, X } from 'lucide-react'
import { useAuth } from '../features/auth/AuthContext'
import { supabase } from '../lib/supabase/client'
import {
  COMMITMENT_YEARS,
  EXPERIENCE_CATEGORIES,
  INDIAN_STATES,
  JOB_POSITION_CATEGORIES,
  LANGUAGES_LIST,
  PG_DEPARTMENTS,
  PREFERRED_INSTITUTIONS,
  SKILL_CATEGORIES,
  UG_CAMPUSES,
} from '../data/unifiedCvOptions'
import type {
  LanguageLevel,
  SkillProficiency,
  UnifiedCvProfile,
} from '../types/unifiedCv'
import {
  downloadUnifiedCvPdf,
  downloadUnifiedCvWord,
  getUnifiedCvStorageKey,
} from '../lib/utils/unifiedCvPdf'
import { UnifiedCvPreview } from '../components/cv/UnifiedCvPreview'
import { DocumentsPage } from './DocumentsPage'

const EMPTY_CV = (fullName: string): UnifiedCvProfile => ({
  personal: {
    fullName,
    photoDataUrl: '',
    address: '',
    district: '',
    state: 'Kerala',
  },
  professionalSummary: '',
  ugCampus: '',
  pgDepartment: '',
  education: {
    masters: [],
    bachelors: [],
    professional: [],
  },
  skills: [],
  experiences: [],
  languages: [],
  jobPreferences: {
    selectedPositions: [],
    firstPreference: '',
    secondPreference: '',
    thirdPreference: '',
    preferredInstitutions: [],
    commitmentYears: '1–2 Years',
  },
})

export function HudawiProfileStudioPage({
  embedded = false,
}: {
  embedded?: boolean
}) {
  const { session, profile, role } = useAuth()
  const userId = session?.user.id ?? 'guest'
  const isPgStudent = role === 'pg_student'
  const storageKey = getUnifiedCvStorageKey(userId)

  const [showPreview, setShowPreview] = useState(false)
  const [showFormatPopup, setShowFormatPopup] = useState(false)
  const [savedNotice, setSavedNotice] = useState('')
  const [saveError, setSaveError] = useState('')
  const [photoError, setPhotoError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [campusSearch, setCampusSearch] = useState('')
  const [campusOpen, setCampusOpen] = useState(false)
  const [deptSearch, setDeptSearch] = useState('')
  const [deptOpen, setDeptOpen] = useState(false)
  const [customLanguage, setCustomLanguage] = useState('')

  // Embedded DHIU Verification state (Section 4)
  const [dhiuId, setDhiuId] = useState('')
  const [gradYear, setGradYear] = useState('')
  const [verificationStatus, setVerificationStatus] = useState<string>('unverified')
  const [verifying, setVerifying] = useState(false)
  const [verifyMessage, setVerifyMessage] = useState('')
  const [verifyError, setVerifyError] = useState('')

  const [cv, setCv] = useState<UnifiedCvProfile>(() => {
    try {
      const raw = localStorage.getItem(storageKey)
      if (raw) return JSON.parse(raw) as UnifiedCvProfile
    } catch {
      // ignore storage errors
    }
    return EMPTY_CV(profile?.full_name ?? '')
  })

  useEffect(() => {
    if (!supabase || !session?.user.id) return
    let active = true
    const table = isPgStudent ? 'student_profiles' : 'hudawi_profiles'
    const cols = isPgStudent
      ? 'dhiu_id,academic_year,verification_status,unified_cv'
      : 'dhiu_id,graduation_year,verification_status,unified_cv'
    void supabase
      .from(table)
      .select(cols)
      .eq('user_id', session.user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (!active || !data) return
        const row = data as unknown as {
          dhiu_id?: string | null
          graduation_year?: number | null
          academic_year?: string | null
          verification_status?: string | null
          unified_cv?: UnifiedCvProfile | null
        }
        setDhiuId(row.dhiu_id ?? '')
        setGradYear(
          isPgStudent
            ? (row.academic_year ?? '')
            : row.graduation_year
              ? String(row.graduation_year)
              : '',
        )
        setVerificationStatus(row.verification_status ?? 'unverified')
        if (row.unified_cv) {
          setCv(row.unified_cv)
        }
      })
    return () => {
      active = false
    }
  }, [session?.user.id, isPgStudent])

  const filteredCampuses = useMemo(
    () =>
      UG_CAMPUSES.filter((c) =>
        c.toLowerCase().includes(campusSearch.trim().toLowerCase()),
      ),
    [campusSearch],
  )

  const filteredDepts = useMemo(
    () =>
      PG_DEPARTMENTS.filter((d) =>
        d.toLowerCase().includes(deptSearch.trim().toLowerCase()),
      ),
    [deptSearch],
  )

  const wordCount = useMemo(
    () =>
      cv.professionalSummary
        .trim()
        .split(/\s+/)
        .filter(Boolean).length,
    [cv.professionalSummary],
  )

  function clearFieldError(field: string) {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev
      const next = { ...prev }
      delete next[field]
      return next
    })
  }

  function validateRequiredFields(): Record<string, string> {
    const errors: Record<string, string> = {}
    if (!cv.personal.fullName.trim()) {
      errors.fullName = 'Full Name is required.'
    }
    if (!cv.personal.photoDataUrl) {
      errors.photoDataUrl = 'Profile Photograph is required.'
    }
    if (!cv.personal.address.trim()) {
      errors.address = 'Full Address is required.'
    }
    if (!cv.personal.district.trim()) {
      errors.district = 'District is required.'
    }
    if (!cv.personal.state.trim()) {
      errors.state = 'State is required.'
    }
    if (!cv.ugCampus.trim()) {
      errors.ugCampus = 'UG Campus is required.'
    }
    if (!cv.pgDepartment.trim()) {
      errors.pgDepartment = 'PG Department of DHIU is required.'
    }
    if (
      cv.jobPreferences.selectedPositions.length > 0 &&
      !cv.jobPreferences.firstPreference.trim()
    ) {
      errors.firstPreference = 'First Preference is required.'
    }
    if (!cv.jobPreferences.commitmentYears.trim()) {
      errors.commitmentYears = 'Years of Commitment is required.'
    }
    return errors
  }

  function saveProfile(): boolean {
    const errors = validateRequiredFields()
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      setSavedNotice('')
      return false
    }
    setFieldErrors({})
    setSaveError('')
    const updated = { ...cv, updatedAt: new Date().toISOString() }
    setCv(updated)
    localStorage.setItem(storageKey, JSON.stringify(updated))
    if (supabase && session?.user.id) {
      void supabase
        .rpc('save_hudawi_unified_cv', {
          p_unified_cv: updated,
        })
        .then(({ error: rpcError }) => {
          if (rpcError) {
            setSavedNotice('')
            setSaveError(`Saved locally, but failed to sync to database: ${rpcError.message}`)
          }
        })
    }
    setSavedNotice('Unified CV Profile saved.')
    window.setTimeout(() => setSavedNotice(''), 3000)
    return true
  }

  function handlePhotoUpload(file: File | null) {
    if (!file) return
    setPhotoError('')
    if (file.size > 6 * 1024 * 1024) {
      setPhotoError('Profile photograph must be 6 MB or smaller.')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCv((prev) => ({
          ...prev,
          personal: { ...prev.personal, photoDataUrl: reader.result as string },
        }))
        clearFieldError('photoDataUrl')
      }
    }
    reader.readAsDataURL(file)
  }

  async function handleSubmitVerification() {
    if (!supabase || !session?.user.id) return
    setVerifyError('')
    setVerifyMessage('')
    if (!cv.pgDepartment) {
      setVerifyError('Please select your PG Department above first.')
      return
    }
    if (dhiuId.trim().length < 2) {
      setVerifyError('Enter your Exam Reg No.')
      return
    }
    const yearNum = Number(gradYear)
    if (!isPgStudent && (!yearNum || yearNum < 1950 || yearNum > 2100)) {
      setVerifyError('Enter a valid graduation year.')
      return
    }
    setVerifying(true)
    const { error: rpcError } = await supabase.rpc('submit_dhiu_verification', {
      p_dhiu_id: dhiuId.trim(),
      p_programme: cv.pgDepartment,
      p_graduation_year: isPgStudent ? null : yearNum,
      p_department: isPgStudent ? cv.pgDepartment : null,
      p_academic_year: isPgStudent ? (gradYear.trim() || String(new Date().getFullYear())) : null,
    })
    if (rpcError) {
      setVerifyError(rpcError.message)
    } else {
      setVerificationStatus('pending')
      setVerifyMessage('Verification submitted for admin review.')
      void supabase.rpc('save_hudawi_unified_cv', {
        p_unified_cv: cv,
      })
    }
    setVerifying(false)
  }

  function toggleSkill(name: string, category: string) {
    setCv((prev) => {
      const exists = prev.skills.some((s) => s.name === name)
      if (exists) {
        return { ...prev, skills: prev.skills.filter((s) => s.name !== name) }
      }
      if (prev.skills.length >= 12) return prev
      return {
        ...prev,
        skills: [...prev.skills, { name, category, level: 'Intermediate' }],
      }
    })
  }

  function setSkillLevel(name: string, level: SkillProficiency) {
    setCv((prev) => ({
      ...prev,
      skills: prev.skills.map((s) => (s.name === name ? { ...s, level } : s)),
    }))
  }

  function toggleLanguage(language: string) {
    setCv((prev) => {
      const exists = prev.languages.some((l) => l.language === language)
      if (exists) {
        return {
          ...prev,
          languages: prev.languages.filter((l) => l.language !== language),
        }
      }
      return {
        ...prev,
        languages: [
          ...prev.languages,
          {
            language,
            reading: 'Intermediate',
            writing: 'Intermediate',
            speaking: 'Intermediate',
            listening: 'Intermediate',
          },
        ],
      }
    })
  }

  function toggleJobPosition(pos: string) {
    setCv((prev) => {
      const exists = prev.jobPreferences.selectedPositions.includes(pos)
      const nextSelected = exists
        ? prev.jobPreferences.selectedPositions.filter((p) => p !== pos)
        : [...prev.jobPreferences.selectedPositions, pos]
      return {
        ...prev,
        jobPreferences: { ...prev.jobPreferences, selectedPositions: nextSelected },
      }
    })
  }

  return (
    <div className={embedded ? 'space-y-6' : 'mx-auto max-w-5xl space-y-6'}>
      {/* Header */}
      {!embedded && (
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
              Profile Studio
            </h1>
          </div>
        </div>
      )}

      {/* Top Guidelines Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
        {embedded ? (
          <h2 className="font-display text-lg font-bold text-slate-900 sm:text-xl">
            Profile Studio &amp; CV
          </h2>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={() => setShowFormatPopup(true)}
          className="inline-flex items-center gap-1.5 rounded-full border border-edu-200 bg-edu-50 px-3.5 py-1.5 text-xs font-semibold text-edu-700 hover:bg-edu-100"
        >
          <Info className="h-3.5 w-3.5" />
          CV Format Guidelines
        </button>
      </div>

      <div className="space-y-6">
          {/* 1. Personal Details */}
          <section className="space-y-4 rounded-3xl border border-slate-100 bg-white p-6 shadow-xs">
            <h2 className="font-display text-lg font-bold text-slate-900">
              1. Personal Details
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-slate-700">
                Full Name *
                <input
                  required
                  value={cv.personal.fullName}
                  onChange={(e) => {
                    clearFieldError('fullName')
                    setCv((p) => ({
                      ...p,
                      personal: { ...p.personal, fullName: e.target.value },
                    }))
                  }}
                  placeholder="Your full name"
                  className={`mt-1.5 w-full rounded-xl border px-3.5 py-2.5 text-sm font-normal focus:border-edu-600 focus:outline-none ${
                    fieldErrors.fullName ? 'border-red-400 bg-red-50/30' : 'border-slate-200'
                  }`}
                />
              </label>

              <div>
                <span className="block text-xs font-semibold text-slate-700">
                  Profile Photograph (Passport Size with Islamic Attire) *
                </span>
                <div className="mt-1.5 flex items-center gap-3">
                  {cv.personal.photoDataUrl && (
                    <img
                      src={cv.personal.photoDataUrl}
                      alt="Profile preview"
                      className="h-12 w-12 rounded-xl border border-slate-200 object-cover"
                    />
                  )}
                  <label
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold ${
                      fieldErrors.photoDataUrl
                        ? 'border border-red-400 bg-red-50 text-red-700 hover:bg-red-100'
                        : 'bg-edu-50 text-edu-700 hover:bg-edu-100'
                    }`}
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Upload Photo (Max 6 MB)
                    <input
                      type="file"
                      accept="image/png,image/jpeg"
                      className="hidden"
                      onChange={(e) => handlePhotoUpload(e.target.files?.[0] ?? null)}
                    />
                  </label>
                </div>
                {(photoError || fieldErrors.photoDataUrl) && (
                  <p role="alert" className="mt-1.5 text-xs font-medium text-red-600">
                    {photoError || fieldErrors.photoDataUrl}
                  </p>
                )}
              </div>
            </div>

            <label className="block text-xs font-semibold text-slate-700">
              Full Address *
              <textarea
                rows={2}
                required
                value={cv.personal.address}
                onChange={(e) => {
                  clearFieldError('address')
                  setCv((p) => ({
                    ...p,
                    personal: { ...p.personal, address: e.target.value },
                  }))
                }}
                placeholder="House name, Post office, Pin code..."
                className={`mt-1.5 w-full rounded-xl border p-3 text-sm font-normal focus:border-edu-600 focus:outline-none ${
                  fieldErrors.address ? 'border-red-400 bg-red-50/30' : 'border-slate-200'
                }`}
              />
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-slate-700">
                District *
                <input
                  required
                  value={cv.personal.district}
                  onChange={(e) => {
                    clearFieldError('district')
                    setCv((p) => ({
                      ...p,
                      personal: { ...p.personal, district: e.target.value },
                    }))
                  }}
                  placeholder="e.g. Malappuram"
                  className={`mt-1.5 w-full rounded-xl border px-3.5 py-2.5 text-sm font-normal focus:border-edu-600 focus:outline-none ${
                    fieldErrors.district ? 'border-red-400 bg-red-50/30' : 'border-slate-200'
                  }`}
                />
              </label>

              <label className="block text-xs font-semibold text-slate-700">
                State *
                <select
                  value={cv.personal.state}
                  onChange={(e) => {
                    clearFieldError('state')
                    setCv((p) => ({
                      ...p,
                      personal: { ...p.personal, state: e.target.value },
                    }))
                  }}
                  className={`mt-1.5 w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm font-normal focus:border-edu-600 focus:outline-none ${
                    fieldErrors.state ? 'border-red-400 bg-red-50/30' : 'border-slate-200'
                  }`}
                >
                  {INDIAN_STATES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </section>

          {/* 2. Professional Summary */}
          <section className="space-y-3 rounded-3xl border border-slate-100 bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900">
                2. Professional Summary
              </h2>
              <span
                className={`text-xs font-semibold ${
                  wordCount > 150 ? 'text-red-600' : 'text-slate-500'
                }`}
              >
                {wordCount} / 150 words
              </span>
            </div>
            <textarea
              rows={3}
              value={cv.professionalSummary}
              onChange={(e) =>
                setCv((p) => ({ ...p, professionalSummary: e.target.value }))
              }
              placeholder="Write a concise professional summary (recommended 50–80 words, less than 150 words)..."
              className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-edu-600 focus:outline-none"
            />
          </section>

          {/* 3. UG Campus & 4. PG Department */}
          <section className="grid gap-6 rounded-3xl border border-slate-100 bg-white p-6 shadow-xs sm:grid-cols-2">
            <div className="relative space-y-2">
              <h2 className="font-display text-base font-bold text-slate-900">
                3. UG Campus *
              </h2>
              <div className="relative">
                <input
                  type="search"
                  value={campusSearch || cv.ugCampus}
                  onFocus={() => setCampusOpen(true)}
                  onChange={(e) => {
                    setCampusSearch(e.target.value)
                    setCampusOpen(true)
                    if (!e.target.value) setCv((p) => ({ ...p, ugCampus: '' }))
                  }}
                  placeholder="Search or select UG campus..."
                  className={`w-full rounded-xl border px-3 py-2.5 text-sm focus:border-edu-600 focus:outline-none ${
                    fieldErrors.ugCampus ? 'border-red-400 bg-red-50/30' : 'border-slate-200'
                  }`}
                />
                {campusOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-10"
                      onClick={() => setCampusOpen(false)}
                    />
                    <ul className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-2xl border border-slate-200 bg-white py-1 shadow-lg">
                      {filteredCampuses.length === 0 ? (
                        <li className="px-3.5 py-2 text-xs text-slate-500">
                          No matching UG campus found.
                        </li>
                      ) : (
                        filteredCampuses.map((c) => (
                          <li key={c}>
                            <button
                              type="button"
                              onClick={() => {
                                clearFieldError('ugCampus')
                                setCv((p) => ({ ...p, ugCampus: c }))
                                setCampusSearch('')
                                setCampusOpen(false)
                              }}
                              className={`w-full px-3.5 py-2 text-left text-xs hover:bg-edu-50 ${
                                cv.ugCampus === c
                                  ? 'bg-edu-50 font-bold text-edu-700'
                                  : 'text-slate-700'
                              }`}
                            >
                              {c}
                            </button>
                          </li>
                        ))
                      )}
                    </ul>
                  </>
                )}
              </div>
            </div>

            <div className="relative space-y-2">
              <h2 className="font-display text-base font-bold text-slate-900">
                4. PG Department of DHIU *
              </h2>
              <div className="relative">
                <input
                  type="search"
                  value={deptSearch || cv.pgDepartment}
                  onFocus={() => setDeptOpen(true)}
                  onChange={(e) => {
                    setDeptSearch(e.target.value)
                    setDeptOpen(true)
                    if (!e.target.value) setCv((p) => ({ ...p, pgDepartment: '' }))
                  }}
                  placeholder="Search or select PG department..."
                  className={`w-full rounded-xl border px-3 py-2.5 text-sm focus:border-edu-600 focus:outline-none ${
                    fieldErrors.pgDepartment ? 'border-red-400 bg-red-50/30' : 'border-slate-200'
                  }`}
                />
                {deptOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-10"
                      onClick={() => setDeptOpen(false)}
                    />
                    <ul className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-2xl border border-slate-200 bg-white py-1 shadow-lg">
                      {filteredDepts.length === 0 ? (
                        <li className="px-3.5 py-2 text-xs text-slate-500">
                          No matching PG department found.
                        </li>
                      ) : (
                        filteredDepts.map((d) => (
                          <li key={d}>
                            <button
                              type="button"
                              onClick={() => {
                                clearFieldError('pgDepartment')
                                setCv((p) => ({ ...p, pgDepartment: d }))
                                setDeptSearch('')
                                setDeptOpen(false)
                              }}
                              className={`w-full px-3.5 py-2 text-left text-xs hover:bg-edu-50 ${
                                cv.pgDepartment === d
                                  ? 'bg-edu-50 font-bold text-edu-700'
                                  : 'text-slate-700'
                              }`}
                            >
                              {d}
                            </button>
                          </li>
                        ))
                      )}
                    </ul>
                  </>
                )}
              </div>
            </div>

            {/* Embedded DHIU Verification (full width) */}
            {!embedded && (
              <div className="space-y-3 rounded-2xl border border-edu-100 bg-edu-50/50 p-4 sm:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-edu-600" />
                    <span className="text-xs font-bold text-slate-900">
                      DHIU Verification (Uses selected PG Department)
                    </span>
                  </div>
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold capitalize text-edu-700 ring-1 ring-edu-200">
                    Status: {verificationStatus}
                  </span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Exam Reg No *
                    <input
                      value={dhiuId}
                      onChange={(e) => setDhiuId(e.target.value)}
                      placeholder="Enter your Exam Reg No"
                      className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-normal focus:border-edu-600 focus:outline-none"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-slate-700">
                    Graduation Year *
                    <input
                      type="number"
                      min={1950}
                      max={2100}
                      value={gradYear}
                      onChange={(e) => setGradYear(e.target.value)}
                      placeholder="e.g. 2026"
                      className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-normal focus:border-edu-600 focus:outline-none"
                    />
                  </label>
                </div>
                {verifyError && (
                  <p role="alert" className="text-xs font-medium text-red-700">
                    {verifyError}
                  </p>
                )}
                {verifyMessage && (
                  <p role="status" className="text-xs font-medium text-emerald-700">
                    {verifyMessage}
                  </p>
                )}
                <button
                  type="button"
                  disabled={verifying || verificationStatus === 'approved'}
                  onClick={() => void handleSubmitVerification()}
                  className="rounded-full bg-edu-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-edu-700 disabled:opacity-50"
                >
                  {verificationStatus === 'approved'
                    ? 'Verified by DHIU'
                    : verifying
                      ? 'Submitting…'
                      : 'Submit Verification'}
                </button>
              </div>
            )}
          </section>

          {/* 5. Education & Professional Courses */}
          <section className="space-y-5 rounded-3xl border border-slate-100 bg-white p-6 shadow-xs">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                5. Education and Professional Courses (Optional)
              </h2>
              <p className="text-xs text-slate-500">
                Enter qualifications completed or pursued outside DHIU. Blank entries are hidden in the CV.
              </p>
            </div>

            {(
              [
                ['masters', "A. External Master's Degree (If Any)"],
                ['bachelors', "B. External Bachelor's Degree (If Any)"],
                ['professional', 'C. Professional Courses (If Any)'],
              ] as const
            ).map(([key, label]) => (
              <div key={key} className="space-y-2 rounded-2xl bg-slate-50/70 p-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-slate-800">{label}</h3>
                  <button
                    type="button"
                    onClick={() =>
                      setCv((p) => ({
                        ...p,
                        education: {
                          ...p.education,
                          [key]: [
                            ...p.education[key],
                            {
                              id: crypto.randomUUID(),
                              courseName: '',
                              institution: '',
                              status: '',
                            },
                          ],
                        },
                      }))
                    }
                    className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-semibold text-edu-600 shadow-2xs hover:bg-edu-50"
                  >
                    <Plus className="h-3 w-3" /> Add Another
                  </button>
                </div>

                {cv.education[key].map((item, idx) => (
                  <div key={item.id} className="grid gap-2 sm:grid-cols-12">
                    <input
                      placeholder="Course / Degree Name"
                      value={item.courseName}
                      onChange={(e) =>
                        setCv((p) => ({
                          ...p,
                          education: {
                            ...p.education,
                            [key]: p.education[key].map((q, i) =>
                              i === idx ? { ...q, courseName: e.target.value } : q,
                            ),
                          },
                        }))
                      }
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:col-span-5"
                    />
                    <input
                      placeholder="Institution / University"
                      value={item.institution}
                      onChange={(e) =>
                        setCv((p) => ({
                          ...p,
                          education: {
                            ...p.education,
                            [key]: p.education[key].map((q, i) =>
                              i === idx ? { ...q, institution: e.target.value } : q,
                            ),
                          },
                        }))
                      }
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:col-span-4"
                    />
                    <input
                      placeholder="Status (optional)"
                      value={item.status ?? ''}
                      onChange={(e) =>
                        setCv((p) => ({
                          ...p,
                          education: {
                            ...p.education,
                            [key]: p.education[key].map((q, i) =>
                              i === idx ? { ...q, status: e.target.value } : q,
                            ),
                          },
                        }))
                      }
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:col-span-2"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setCv((p) => ({
                          ...p,
                          education: {
                            ...p.education,
                            [key]: p.education[key].filter((_, i) => i !== idx),
                          },
                        }))
                      }
                      className="flex items-center justify-center rounded-xl border border-red-200 bg-white text-red-600 hover:bg-red-50 sm:col-span-1"
                      aria-label="Remove entry"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            ))}
          </section>

          {/* 6. Skills (Max 12) */}
          <section className="space-y-4 rounded-3xl border border-slate-100 bg-white p-6 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  6. Skills (Maximum 12)
                </h2>
                <p className="text-xs text-slate-500">
                  Selected: {cv.skills.length} / 12 · Skills appear comma-separated in your Unified CV.
                </p>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              {SKILL_CATEGORIES.map((cat) => (
                <div key={cat.category} className="rounded-2xl border border-slate-100 p-4">
                  <h3 className="text-xs font-bold text-slate-800">{cat.category}</h3>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {cat.skills.map((skill) => {
                      const active = cv.skills.some((s) => s.name === skill)
                      const disabled = !active && cv.skills.length >= 12
                      return (
                        <button
                          key={skill}
                          type="button"
                          disabled={disabled}
                          onClick={() => toggleSkill(skill, cat.category)}
                          className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                            active
                              ? 'bg-edu-600 text-white'
                              : 'bg-slate-100 text-slate-700 hover:bg-edu-50 disabled:opacity-40'
                          }`}
                        >
                          {skill}
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>

            {cv.skills.length > 0 && (
              <div className="flex flex-wrap gap-2 rounded-2xl bg-edu-50/70 p-3">
                {cv.skills.map((s) => (
                  <div
                    key={s.name}
                    className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs shadow-2xs"
                  >
                    <span className="font-semibold text-edu-900">{s.name}</span>
                    <select
                      value={s.level}
                      onChange={(e) =>
                        setSkillLevel(s.name, e.target.value as SkillProficiency)
                      }
                      className="bg-transparent text-[11px] font-medium text-edu-600 focus:outline-none"
                    >
                      <option value="Beginner">Beginner</option>
                      <option value="Intermediate">Intermediate</option>
                      <option value="Advanced">Advanced</option>
                      <option value="Expert">Expert</option>
                    </select>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 7. Experience and Achievements */}
          <section className="space-y-4 rounded-3xl border border-slate-100 bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  7. Experience and Achievements (Optional)
                </h2>
                <p className="text-xs text-slate-500">
                  Add teaching, religious, leadership, internship, or research achievements.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setCv((p) => ({
                    ...p,
                    experiences: [
                      ...p.experiences,
                      {
                        id: crypto.randomUUID(),
                        categories: [],
                        title: '',
                        organisation: '',
                        description: '',
                        duration: '',
                        link: '',
                      },
                    ],
                  }))
                }
                className="inline-flex items-center gap-1 rounded-full bg-edu-50 px-3.5 py-1.5 text-xs font-semibold text-edu-700 hover:bg-edu-100"
              >
                <Plus className="h-3.5 w-3.5" /> Add Another
              </button>
            </div>

            {cv.experiences.map((exp, idx) => (
              <div key={exp.id} className="space-y-3 rounded-2xl border border-slate-200 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-edu-700">
                    Entry #{idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setCv((p) => ({
                        ...p,
                        experiences: p.experiences.filter((_, i) => i !== idx),
                      }))
                    }
                    className="text-xs font-semibold text-red-600 hover:underline"
                  >
                    Remove
                  </button>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <input
                    placeholder="Title / Position"
                    value={exp.title}
                    onChange={(e) =>
                      setCv((p) => ({
                        ...p,
                        experiences: p.experiences.map((item, i) =>
                          i === idx ? { ...item, title: e.target.value } : item,
                        ),
                      }))
                    }
                    className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                  <input
                    placeholder="Institution / Organisation"
                    value={exp.organisation}
                    onChange={(e) =>
                      setCv((p) => ({
                        ...p,
                        experiences: p.experiences.map((item, i) =>
                          i === idx ? { ...item, organisation: e.target.value } : item,
                        ),
                      }))
                    }
                    className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                  <input
                    placeholder="Year / Duration"
                    value={exp.duration}
                    onChange={(e) =>
                      setCv((p) => ({
                        ...p,
                        experiences: p.experiences.map((item, i) =>
                          i === idx ? { ...item, duration: e.target.value } : item,
                        ),
                      }))
                    }
                    className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>

                <textarea
                  rows={2}
                  placeholder="Description of responsibilities or achievement..."
                  value={exp.description}
                  onChange={(e) =>
                    setCv((p) => ({
                      ...p,
                      experiences: p.experiences.map((item, i) =>
                        i === idx ? { ...item, description: e.target.value } : item,
                      ),
                    }))
                  }
                  className="w-full rounded-xl border border-slate-200 p-2.5 text-xs"
                />

                <input
                  placeholder="Supporting Link (optional)"
                  value={exp.link ?? ''}
                  onChange={(e) =>
                    setCv((p) => ({
                      ...p,
                      experiences: p.experiences.map((item, i) =>
                        i === idx ? { ...item, link: e.target.value } : item,
                      ),
                    }))
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />

                <div className="space-y-2 pt-1">
                  {EXPERIENCE_CATEGORIES.map((grp) => (
                    <div key={grp.group} className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-slate-500">
                        {grp.group}:
                      </span>
                      {grp.items.map((catItem) => {
                        const checked = exp.categories.includes(catItem)
                        return (
                          <button
                            key={catItem}
                            type="button"
                            onClick={() =>
                              setCv((p) => ({
                                ...p,
                                experiences: p.experiences.map((item, i) =>
                                  i === idx
                                    ? {
                                        ...item,
                                        categories: checked
                                          ? item.categories.filter((c) => c !== catItem)
                                          : [...item.categories, catItem],
                                      }
                                    : item,
                                ),
                              }))
                            }
                            className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                              checked
                                ? 'bg-edu-600 text-white'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {catItem}
                          </button>
                        )
                      })}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </section>

          {/* 8. Language Proficiency */}
          <section className="space-y-4 rounded-3xl border border-slate-100 bg-white p-6 shadow-xs">
            <h2 className="font-display text-lg font-bold text-slate-900">
              8. Language Proficiency
            </h2>

            <div className="flex flex-wrap gap-2">
              {LANGUAGES_LIST.map((lang) => {
                const active = cv.languages.some((l) => l.language === lang)
                return (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => toggleLanguage(lang)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                      active
                        ? 'bg-edu-600 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-edu-50'
                    }`}
                  >
                    {lang}
                  </button>
                )
              })}
            </div>

            <div className="flex gap-2">
              <input
                value={customLanguage}
                onChange={(e) => setCustomLanguage(e.target.value)}
                placeholder="Add another language..."
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  const trimmed = customLanguage.trim()
                  if (trimmed && !cv.languages.some((l) => l.language === trimmed)) {
                    toggleLanguage(trimmed)
                    setCustomLanguage('')
                  }
                }}
                className="rounded-full bg-edu-50 px-3.5 py-1.5 text-xs font-semibold text-edu-700"
              >
                Add Language
              </button>
            </div>

            {cv.languages.map((lang, idx) => (
              <div key={lang.language} className="rounded-2xl border border-slate-100 p-4">
                <h3 className="text-xs font-bold text-edu-900">{lang.language}</h3>
                <div className="mt-2 grid gap-3 sm:grid-cols-4">
                  {(['reading', 'writing', 'speaking', 'listening'] as const).map((area) => (
                    <label key={area} className="block text-[11px] font-semibold capitalize text-slate-600">
                      {area}
                      <select
                        value={lang[area]}
                        onChange={(e) =>
                          setCv((p) => ({
                            ...p,
                            languages: p.languages.map((item, i) =>
                              i === idx
                                ? { ...item, [area]: e.target.value as LanguageLevel }
                                : item,
                            ),
                          }))
                        }
                        className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-normal"
                      >
                        <option value="Beginner">Beginner</option>
                        <option value="Intermediate">Intermediate</option>
                        <option value="Advanced">Advanced</option>
                        <option value="Native">Native</option>
                      </select>
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </section>

          {/* 9. Preferred Job Positions, Institutions & Commitment */}
          <section className="space-y-5 rounded-3xl border border-slate-100 bg-white p-6 shadow-xs">
            <h2 className="font-display text-lg font-bold text-slate-900">
              9. Preferred Job Positions &amp; Commitment
            </h2>

            <div className="grid gap-4 md:grid-cols-2">
              {JOB_POSITION_CATEGORIES.map((cat) => (
                <div key={cat.category} className="rounded-2xl border border-slate-100 p-4">
                  <h3 className="text-xs font-bold text-slate-800">{cat.category}</h3>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {cat.positions.map((pos) => {
                      const active = cv.jobPreferences.selectedPositions.includes(pos)
                      return (
                        <button
                          key={pos}
                          type="button"
                          onClick={() => toggleJobPosition(pos)}
                          className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                            active
                              ? 'bg-edu-600 text-white'
                              : 'bg-slate-100 text-slate-700 hover:bg-edu-50'
                          }`}
                        >
                          {pos}
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>

            {cv.jobPreferences.selectedPositions.length > 0 && (
              <div className="grid gap-3 rounded-2xl bg-edu-50/70 p-4 sm:grid-cols-3">
                {(
                  [
                    ['firstPreference', 'First Preference *'],
                    ['secondPreference', 'Second Preference'],
                    ['thirdPreference', 'Third Preference'],
                  ] as const
                ).map(([field, label]) => (
                  <label key={field} className="block text-xs font-semibold text-edu-900">
                    {label}
                    <select
                      value={cv.jobPreferences[field]}
                      onChange={(e) => {
                        if (field === 'firstPreference') clearFieldError('firstPreference')
                        setCv((p) => ({
                          ...p,
                          jobPreferences: {
                            ...p.jobPreferences,
                            [field]: e.target.value,
                          },
                        }))
                      }}
                      className={`mt-1 w-full rounded-xl border bg-white px-3 py-2 text-xs font-normal ${
                        field === 'firstPreference' && fieldErrors.firstPreference
                          ? 'border-red-400 bg-red-50/30'
                          : 'border-edu-200'
                      }`}
                    >
                      <option value="">Select position</option>
                      {cv.jobPreferences.selectedPositions.map((pos) => (
                        <option key={pos} value={pos}>
                          {pos}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <span className="block text-xs font-semibold text-slate-700">
                  Preferred Job Institutions &amp; Locations
                </span>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {PREFERRED_INSTITUTIONS.map((inst) => {
                    const active = cv.jobPreferences.preferredInstitutions.includes(inst)
                    return (
                      <button
                        key={inst}
                        type="button"
                        onClick={() =>
                          setCv((p) => ({
                            ...p,
                            jobPreferences: {
                              ...p.jobPreferences,
                              preferredInstitutions: active
                                ? p.jobPreferences.preferredInstitutions.filter((i) => i !== inst)
                                : [...p.jobPreferences.preferredInstitutions, inst],
                            },
                          }))
                        }
                        className={`rounded-full px-3 py-1 text-xs font-medium ${
                          active
                            ? 'bg-edu-600 text-white'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {inst}
                      </button>
                    )
                  })}
                </div>
              </div>

              <label className="block text-xs font-semibold text-slate-700">
                Years of Commitment *
                <select
                  value={cv.jobPreferences.commitmentYears}
                  onChange={(e) =>
                    setCv((p) => ({
                      ...p,
                      jobPreferences: {
                        ...p.jobPreferences,
                        commitmentYears: e.target.value,
                      },
                    }))
                  }
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-normal"
                >
                  {COMMITMENT_YEARS.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </section>

          <div className="flex flex-wrap items-center justify-end gap-2 rounded-3xl border border-slate-100 bg-white p-5 shadow-xs">
            <button
              type="button"
              onClick={saveProfile}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Save className="h-3.5 w-3.5 text-edu-600" />
              Save Profile
            </button>
            <button
              type="button"
              onClick={() => setShowPreview(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-edu-200 bg-edu-50 px-4 py-2 text-xs font-semibold text-edu-700 hover:bg-edu-100"
            >
              <Eye className="h-3.5 w-3.5" />
              Preview CV
            </button>
            <button
              type="button"
              onClick={() => {
                if (!saveProfile()) return
                downloadUnifiedCvPdf(cv, {
                  dhiuId,
                  graduationYear: gradYear,
                  verified: verificationStatus === 'verified',
                })
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-edu-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-edu-700"
            >
              <Download className="h-3.5 w-3.5" />
              Download A4 PDF
            </button>
            <button
              type="button"
              onClick={() => {
                if (!saveProfile()) return
                downloadUnifiedCvWord(cv, {
                  dhiuId,
                  graduationYear: gradYear,
                  verified: verificationStatus === 'verified',
                })
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-edu-200 bg-white px-4 py-2 text-xs font-semibold text-edu-700 shadow-2xs hover:bg-edu-50"
            >
              <FileText className="h-3.5 w-3.5" />
              Download Word
            </button>
          </div>

          {Object.keys(fieldErrors).length > 0 && (
            <div
              role="alert"
              className="rounded-2xl border border-red-200 bg-red-50 p-4 text-xs text-red-800 shadow-2xs"
            >
              <p className="font-semibold">
                Please complete all required fields (*) before saving:
              </p>
              <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
                {Object.values(fieldErrors).map((err) => (
                  <li key={err}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          {saveError && (
            <p
              role="alert"
              className="rounded-2xl border border-red-200 bg-red-50 p-3.5 text-center text-xs font-semibold text-red-800 shadow-2xs"
            >
              {saveError}
            </p>
          )}

          {savedNotice && (
            <p
              role="status"
              className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-center text-xs font-semibold text-emerald-800 shadow-2xs"
            >
              {savedNotice}
            </p>
          )}
        </div>

      <DocumentsPage
        title="Uploaded CV"
        subtitle="Upload, preview, save, or replace your private CV (PDF, DOC, DOCX · Max 9 MB)."
        defaultType="cv"
        cvOnly
        headerAction={
          <button
            type="button"
            onClick={() => setShowFormatPopup(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-edu-200 bg-edu-50 px-3.5 py-1.5 text-xs font-semibold text-edu-700 hover:bg-edu-100"
          >
            <Info className="h-3.5 w-3.5" />
            CV Format Guidelines
          </button>
        }
      />

      {/* A4 Preview Modal */}
      {showPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-3xl bg-white p-4 shadow-2xl sm:p-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Unified CV Preview (A4)
              </h2>
              <button
                type="button"
                onClick={() => setShowPreview(false)}
                className="rounded-full p-2 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4">
              <UnifiedCvPreview
                cv={cv}
                meta={{
                  dhiuId,
                  graduationYear: gradYear,
                  verified: verificationStatus === 'verified',
                }}
              />
            </div>

            <div className="mt-6 flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setShowPreview(false)}
                className="rounded-full border border-slate-200 px-5 py-2 text-xs font-semibold text-slate-700"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadUnifiedCvWord(cv, {
                    dhiuId,
                    graduationYear: gradYear,
                    verified: verificationStatus === 'verified',
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-full border border-edu-200 bg-white px-5 py-2 text-xs font-semibold text-edu-700 hover:bg-edu-50"
              >
                <FileText className="h-3.5 w-3.5" />
                Download Word
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadUnifiedCvPdf(cv, {
                    dhiuId,
                    graduationYear: gradYear,
                    verified: verificationStatus === 'verified',
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-full bg-edu-600 px-5 py-2 text-xs font-semibold text-white hover:bg-edu-700"
              >
                <Download className="h-3.5 w-3.5" />
                Download A4 PDF
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CV Format Guidelines Popup */}
      {showFormatPopup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Standardised A4 CV Format Guidelines
              </h2>
              <button
                type="button"
                onClick={() => setShowFormatPopup(false)}
                className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-xs leading-relaxed text-slate-700">
              <li>Generate a professional, standardised A4 PDF.</li>
              <li>Display the student&apos;s photograph and personal details prominently at the top.</li>
              <li>Use the official UG campus and PG department names.</li>
              <li>Display a maximum of 12 selected skills with proficiency levels.</li>
              <li>Present experience and achievements in a structured, readable format.</li>
              <li>Show language proficiency for each selected language.</li>
              <li>Display preferred job positions according to the student&apos;s ranking.</li>
              <li>Automatically hide empty fields and subsections.</li>
              <li>Use a clean, professional layout suitable for sharing with educational institutions, employers and other organisations.</li>
              <li>Aim for a maximum of two pages, without reducing readability.</li>
            </ul>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowFormatPopup(false)}
                className="rounded-full bg-edu-600 px-5 py-2 text-xs font-semibold text-white hover:bg-edu-700"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
