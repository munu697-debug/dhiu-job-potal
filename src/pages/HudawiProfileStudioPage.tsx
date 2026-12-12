import { useMemo, useState } from 'react'
import { Download, Eye, FileText, Plus, Save, Trash2, Upload, X } from 'lucide-react'
import { useAuth } from '../features/auth/AuthContext'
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
  getUnifiedCvStorageKey,
} from '../lib/utils/unifiedCvPdf'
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

export function HudawiProfileStudioPage() {
  const { session, profile } = useAuth()
  const userId = session?.user.id ?? 'guest'
  const storageKey = getUnifiedCvStorageKey(userId)

  const [tab, setTab] = useState<'builder' | 'documents'>('builder')
  const [showPreview, setShowPreview] = useState(false)
  const [savedNotice, setSavedNotice] = useState('')
  const [campusSearch, setCampusSearch] = useState('')
  const [deptSearch, setDeptSearch] = useState('')
  const [customLanguage, setCustomLanguage] = useState('')

  const [cv, setCv] = useState<UnifiedCvProfile>(() => {
    try {
      const raw = localStorage.getItem(storageKey)
      if (raw) return JSON.parse(raw) as UnifiedCvProfile
    } catch {
      // ignore storage errors
    }
    return EMPTY_CV(profile?.full_name ?? '')
  })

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

  function saveProfile() {
    const updated = { ...cv, updatedAt: new Date().toISOString() }
    setCv(updated)
    localStorage.setItem(storageKey, JSON.stringify(updated))
    setSavedNotice('Unified CV Profile saved.')
    window.setTimeout(() => setSavedNotice(''), 3000)
  }

  function handlePhotoUpload(file: File | null) {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCv((prev) => ({
          ...prev,
          personal: { ...prev.personal, photoDataUrl: reader.result as string },
        }))
      }
    }
    reader.readAsDataURL(file)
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
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
            Profile Studio
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            DHIU – Unified CV Profile for Hudawi Graduates · Complete all sections to generate your standardised A4 CV.
          </p>
        </div>
      </div>

      {savedNotice && (
        <p role="status" className="rounded-2xl bg-emerald-50 p-3 text-xs font-semibold text-emerald-800">
          {savedNotice}
        </p>
      )}

      {/* Mode Tabs */}
      <div className="flex gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setTab('builder')}
          className={`rounded-full px-4 py-2 text-xs font-semibold ${
            tab === 'builder'
              ? 'bg-edu-600 text-white'
              : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}
        >
          Unified CV Builder
        </button>
        <button
          type="button"
          onClick={() => setTab('documents')}
          className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold ${
            tab === 'documents'
              ? 'bg-edu-600 text-white'
              : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}
        >
          <FileText className="h-3.5 w-3.5" />
          Uploaded Documents
        </button>
      </div>

      {tab === 'documents' ? (
        <DocumentsPage
          title="Uploaded Documents"
          subtitle="Upload and manage your private CV and supporting certificates."
          defaultType="cv"
        />
      ) : (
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
                  onChange={(e) =>
                    setCv((p) => ({
                      ...p,
                      personal: { ...p.personal, fullName: e.target.value },
                    }))
                  }
                  placeholder="Your full name"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal focus:border-edu-600 focus:outline-none"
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
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-edu-50 px-4 py-2 text-xs font-semibold text-edu-700 hover:bg-edu-100">
                    <Upload className="h-3.5 w-3.5" />
                    Upload Photo
                    <input
                      type="file"
                      accept="image/png,image/jpeg"
                      className="hidden"
                      onChange={(e) => handlePhotoUpload(e.target.files?.[0] ?? null)}
                    />
                  </label>
                </div>
              </div>
            </div>

            <label className="block text-xs font-semibold text-slate-700">
              Full Address *
              <textarea
                rows={2}
                required
                value={cv.personal.address}
                onChange={(e) =>
                  setCv((p) => ({
                    ...p,
                    personal: { ...p.personal, address: e.target.value },
                  }))
                }
                placeholder="House name, Post office, Pin code..."
                className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 text-sm font-normal focus:border-edu-600 focus:outline-none"
              />
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-slate-700">
                District *
                <input
                  required
                  value={cv.personal.district}
                  onChange={(e) =>
                    setCv((p) => ({
                      ...p,
                      personal: { ...p.personal, district: e.target.value },
                    }))
                  }
                  placeholder="e.g. Malappuram"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal focus:border-edu-600 focus:outline-none"
                />
              </label>

              <label className="block text-xs font-semibold text-slate-700">
                State *
                <select
                  value={cv.personal.state}
                  onChange={(e) =>
                    setCv((p) => ({
                      ...p,
                      personal: { ...p.personal, state: e.target.value },
                    }))
                  }
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-normal focus:border-edu-600 focus:outline-none"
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
            <div className="space-y-2">
              <h2 className="font-display text-base font-bold text-slate-900">
                3. UG Campus *
              </h2>
              <input
                type="search"
                value={campusSearch}
                onChange={(e) => setCampusSearch(e.target.value)}
                placeholder="Search UG campus..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-edu-600 focus:outline-none"
              />
              <select
                value={cv.ugCampus}
                onChange={(e) => setCv((p) => ({ ...p, ugCampus: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm focus:border-edu-600 focus:outline-none"
              >
                <option value="">Select UG Campus</option>
                {filteredCampuses.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <h2 className="font-display text-base font-bold text-slate-900">
                4. PG Department of DHIU *
              </h2>
              <input
                type="search"
                value={deptSearch}
                onChange={(e) => setDeptSearch(e.target.value)}
                placeholder="Search PG department..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-edu-600 focus:outline-none"
              />
              <select
                value={cv.pgDepartment}
                onChange={(e) =>
                  setCv((p) => ({ ...p, pgDepartment: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm focus:border-edu-600 focus:outline-none"
              >
                <option value="">Select PG Department</option>
                {filteredDepts.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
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
                      onChange={(e) =>
                        setCv((p) => ({
                          ...p,
                          jobPreferences: {
                            ...p.jobPreferences,
                            [field]: e.target.value,
                          },
                        }))
                      }
                      className="mt-1 w-full rounded-xl border border-edu-200 bg-white px-3 py-2 text-xs font-normal"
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
                saveProfile()
                downloadUnifiedCvPdf(cv)
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-edu-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-edu-700"
            >
              <Download className="h-3.5 w-3.5" />
              Download A4 PDF
            </button>
          </div>
        </div>
      )}

      {/* A4 Preview Modal */}
      {showPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl sm:p-10">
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

            <div className="mt-6 space-y-5 text-sm text-slate-800">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="font-display text-2xl font-extrabold text-slate-900">
                    {cv.personal.fullName || 'Hudawi Graduate'}
                  </h3>
                  <p className="mt-1 text-xs text-slate-600">
                    {[cv.personal.address, cv.personal.district, cv.personal.state]
                      .filter(Boolean)
                      .join(', ')}
                  </p>
                </div>
                {cv.personal.photoDataUrl && (
                  <img
                    src={cv.personal.photoDataUrl}
                    alt="Candidate"
                    className="h-20 w-20 rounded-xl border border-slate-200 object-cover"
                  />
                )}
              </div>

              {cv.professionalSummary && (
                <div>
                  <h4 className="text-xs font-bold uppercase text-edu-600">
                    2. Professional Summary
                  </h4>
                  <p className="mt-1 text-xs leading-relaxed">{cv.professionalSummary}</p>
                </div>
              )}

              {cv.ugCampus && (
                <div>
                  <h4 className="text-xs font-bold uppercase text-edu-600">3. UG Campus</h4>
                  <p className="mt-1 text-xs font-semibold">{cv.ugCampus}</p>
                </div>
              )}

              {cv.pgDepartment && (
                <div>
                  <h4 className="text-xs font-bold uppercase text-edu-600">
                    4. PG Department of DHIU
                  </h4>
                  <p className="mt-1 text-xs font-semibold">{cv.pgDepartment}</p>
                </div>
              )}

              {cv.skills.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold uppercase text-edu-600">6. Skills</h4>
                  <p className="mt-1 text-xs">
                    {cv.skills.slice(0, 12).map((s) => s.name).join(', ')}
                  </p>
                </div>
              )}

              {cv.languages.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold uppercase text-edu-600">
                    8. Language Proficiency
                  </h4>
                  <ul className="mt-1 space-y-1 text-xs">
                    {cv.languages.map((l) => (
                      <li key={l.language}>
                        <strong>{l.language}:</strong> Reading ({l.reading}), Writing ({l.writing}), Speaking ({l.speaking}), Listening ({l.listening})
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {cv.jobPreferences.firstPreference && (
                <div>
                  <h4 className="text-xs font-bold uppercase text-edu-600">
                    9. Preferred Job Positions
                  </h4>
                  <p className="mt-1 text-xs font-bold text-edu-800">
                    First Preference: {cv.jobPreferences.firstPreference}
                  </p>
                </div>
              )}
            </div>

            <div className="mt-8 flex justify-end gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setShowPreview(false)}
                className="rounded-full border border-slate-200 px-5 py-2 text-xs font-semibold text-slate-700"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => downloadUnifiedCvPdf(cv)}
                className="inline-flex items-center gap-1.5 rounded-full bg-edu-600 px-5 py-2 text-xs font-semibold text-white"
              >
                <Download className="h-3.5 w-3.5" />
                Download A4 PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
