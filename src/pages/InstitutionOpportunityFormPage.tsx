import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ShieldCheck } from 'lucide-react'
import { supabase } from '../lib/supabase/client'
import {
  OPPORTUNITY_ELIGIBILITY_MATRIX,
  ROLE_LABELS,
} from '../lib/permissions/eligibility'
import type { OpportunityStatus, OpportunityType } from '../types/opportunity'

export function InstitutionOpportunityFormPage() {
  const { id } = useParams<{ id?: string }>()
  const isEditing = Boolean(id)
  const navigate = useNavigate()

  const [loading, setLoading] = useState(isEditing)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [opportunityType, setOpportunityType] = useState<OpportunityType>('job')
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState('Islamic Education')
  const [location, setLocation] = useState('')
  const [workMode, setWorkMode] = useState<'On-site' | 'Hybrid' | 'Residential'>('On-site')
  const [compensation, setCompensation] = useState('')
  const [deadline, setDeadline] = useState('')
  const [description, setDescription] = useState('')
  const [requirementsText, setRequirementsText] = useState('')
  const [existingStatus, setExistingStatus] = useState<OpportunityStatus>('draft')

  useEffect(() => {
    if (!isEditing || !id || !supabase) return
    let active = true
    void supabase
      .from('opportunities')
      .select(
        'opportunity_type,category,title,description,location,work_mode,compensation,requirements,deadline,status',
      )
      .eq('id', id)
      .single()
      .then(({ data, error: fetchError }) => {
        if (!active) return
        if (fetchError || !data) {
          setError(fetchError?.message ?? 'Opportunity not found.')
          setLoading(false)
          return
        }
        setOpportunityType(data.opportunity_type as OpportunityType)
        setCategory(data.category)
        setTitle(data.title)
        setDescription(data.description)
        setLocation(data.location)
        setWorkMode(data.work_mode as 'On-site' | 'Hybrid' | 'Residential')
        setCompensation(data.compensation ?? '')
        setDeadline(data.deadline ? data.deadline.slice(0, 10) : '')
        setRequirementsText((data.requirements ?? []).join('\n'))
        setExistingStatus(data.status as OpportunityStatus)
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [id, isEditing])

  async function save(submitForReview: boolean) {
    if (!supabase) return
    setBusy(true)
    setError('')

    const requirements = requirementsText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)

    const { error: rpcError } = await supabase.rpc('save_institution_opportunity', {
      p_opportunity_id: id ?? null,
      p_opportunity_type: opportunityType,
      p_category: category,
      p_title: title,
      p_description: description,
      p_location: location,
      p_work_mode: workMode,
      p_compensation: compensation || null,
      p_requirements: requirements,
      p_deadline: deadline ? new Date(`${deadline}T23:59:59Z`).toISOString() : null,
      p_submit_for_review: submitForReview,
    })

    if (rpcError) {
      setError(rpcError.message)
      setBusy(false)
      return
    }
    navigate('/organisation/opportunities', { replace: true })
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    void save(existingStatus === 'published' ? false : true)
  }

  const eligibleRoles = OPPORTUNITY_ELIGIBILITY_MATRIX[opportunityType]

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link
          to="/organisation/opportunities"
          className="text-xs font-semibold text-edu-600 hover:underline"
        >
          ← Back to Opportunities
        </Link>
        <h1 className="mt-3 font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
          {isEditing ? 'Edit Opportunity' : 'Create Opportunity'}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          New opportunities require DHIU administrator approval before becoming publicly visible.
        </p>
      </div>

      {loading ? (
        <div className="rounded-3xl border border-slate-100 bg-white p-8 text-sm text-slate-500">
          Loading opportunity…
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-3xl border border-slate-100 bg-white p-6 shadow-xs sm:p-8"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-slate-700">
              Opportunity Type
              <select
                value={opportunityType}
                onChange={(e) => setOpportunityType(e.target.value as OpportunityType)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-normal text-slate-900 focus:border-edu-600 focus:outline-none"
              >
                <option value="job">Job (Employment)</option>
                <option value="dora">DORA Programme</option>
                <option value="exchange">Academic Exchange</option>
                <option value="internship">PG Internship</option>
              </select>
            </label>

            <label className="block text-xs font-semibold text-slate-700">
              Category
              <input
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                required
                placeholder="e.g. Islamic Education, Research"
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal text-slate-900 focus:border-edu-600 focus:outline-none"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-edu-50 px-4 py-3 text-xs text-edu-900">
            <ShieldCheck className="h-4 w-4 text-edu-600" />
            <span className="font-semibold">Enforced Eligible Roles:</span>
            {eligibleRoles.map((role) => (
              <span
                key={role}
                className="rounded-full bg-white px-2.5 py-0.5 font-semibold text-edu-700"
              >
                {ROLE_LABELS[role]}
              </span>
            ))}
          </div>

          <label className="block text-xs font-semibold text-slate-700">
            Title
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              minLength={3}
              maxLength={200}
              placeholder="e.g. Lecturer in Islamic Jurisprudence"
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal text-slate-900 focus:border-edu-600 focus:outline-none"
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block text-xs font-semibold text-slate-700">
              Location
              <input
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                required
                placeholder="Chemmad, Malappuram"
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal text-slate-900 focus:border-edu-600 focus:outline-none"
              />
            </label>

            <label className="block text-xs font-semibold text-slate-700">
              Work Mode
              <select
                value={workMode}
                onChange={(e) =>
                  setWorkMode(e.target.value as 'On-site' | 'Hybrid' | 'Residential')
                }
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-normal text-slate-900 focus:border-edu-600 focus:outline-none"
              >
                <option value="On-site">On-site</option>
                <option value="Hybrid">Hybrid</option>
                <option value="Residential">Residential</option>
              </select>
            </label>

            <label className="block text-xs font-semibold text-slate-700">
              Deadline
              <input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal text-slate-900 focus:border-edu-600 focus:outline-none"
              />
            </label>
          </div>

          <label className="block text-xs font-semibold text-slate-700">
            Compensation / Stipend (optional)
            <input
              value={compensation}
              onChange={(e) => setCompensation(e.target.value)}
              placeholder="e.g. Monthly Research Stipend / Competitive Scale"
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal text-slate-900 focus:border-edu-600 focus:outline-none"
            />
          </label>

          <label className="block text-xs font-semibold text-slate-700">
            Description
            <textarea
              rows={5}
              required
              minLength={10}
              maxLength={8000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the role, responsibilities, and academic/institutional context..."
              className="mt-1.5 w-full rounded-xl border border-slate-200 p-3.5 text-sm font-normal text-slate-900 focus:border-edu-600 focus:outline-none"
            />
          </label>

          <label className="block text-xs font-semibold text-slate-700">
            Requirements (one per line)
            <textarea
              rows={3}
              value={requirementsText}
              onChange={(e) => setRequirementsText(e.target.value)}
              placeholder={'Verified Hudawi graduate\nFluency in Arabic and English'}
              className="mt-1.5 w-full rounded-xl border border-slate-200 p-3.5 text-sm font-normal text-slate-900 focus:border-edu-600 focus:outline-none"
            />
          </label>

          {error && (
            <p role="alert" className="rounded-xl bg-red-50 p-3 text-xs font-medium text-red-800">
              {error}
            </p>
          )}

          <div className="flex flex-wrap gap-3 pt-2">
            {existingStatus !== 'published' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void save(false)}
                className="rounded-full border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Save as Draft
              </button>
            )}

            <button
              type="submit"
              disabled={busy}
              className="rounded-full bg-edu-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-edu-700 disabled:opacity-50"
            >
              {busy
                ? 'Saving…'
                : existingStatus === 'published'
                  ? 'Save Published Changes'
                  : 'Submit for Review'}
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
