import { cleanupProgrammeFiles, uploadProgrammeFiles } from '../services/documents/programmeDocuments'
import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CheckCircle2, Download, ExternalLink, ShieldCheck, Upload } from 'lucide-react'
import { useAuth } from '../features/auth/AuthContext'
import { supabase } from '../lib/supabase/client'
import {
  DEFAULT_IDSP_CONFIG,
  IDSP_DEFAULT_SEMESTERS,
  IDSP_DEPARTMENTS,
  IDSP_INSTITUTIONS,
  loadProgrammeConfig,
  type IdspFormConfig,
  type ProgrammeConfigRecord,
} from '../data/programmeFormsData'
import { downloadProgrammeFormPdf } from '../lib/utils/programmeFormPdf'
import { buildProgrammeSections } from '../lib/utils/programmeApplicationSections'
import { CircularModalButton } from '../components/common/CircularModalButton'
import { FieldError, fieldErrorClass } from '../components/common/FieldError'
import { PaymentUploadSection, type PaymentReceiptFile } from '../components/common/PaymentUploadSection'

interface UploadedMeta {
  fileName: string
  fileSize: number
  file?: File
  documentId?: string
}

export function IdspApplicationPage({ previewMode = false }: { previewMode?: boolean } = {}) {
  const { session, profile } = useAuth()
  const [searchParams] = useSearchParams()
  const editId = searchParams.get('edit') ?? ''
  const [editRefNo, setEditRefNo] = useState('')
  const [editLocked, setEditLocked] = useState(false)
  const [cfgRecord, setCfgRecord] = useState<ProgrammeConfigRecord<IdspFormConfig>>(
    DEFAULT_IDSP_CONFIG,
  )
  const [loadingCfg, setLoadingCfg] = useState(true)
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5 | 6>(1) // 6 = Review screen
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  function clearFieldError(key: string) {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  // Section 1
  const [circularAgreed, setCircularAgreed] = useState(false)

  // Section 2
  const [fullName, setFullName] = useState(profile?.full_name ?? '')
  const [admissionNo, setAdmissionNo] = useState('')
  const [examRegNo, setExamRegNo] = useState('')
  const [contactNo, setContactNo] = useState(profile?.phone ?? '+91 ')
  const [personalEmail, setPersonalEmail] = useState(profile?.email ?? '')

  // Section 3
  const [homeInstitution, setHomeInstitution] = useState('')
  const [department, setDepartment] = useState('')
  const [currentSemester, setCurrentSemester] = useState('2nd Semester')
  const [percentage, setPercentage] = useState('')
  const [prevYearMarklist, setPrevYearMarklist] = useState<UploadedMeta | null>(null)
  const [prevSemMarklist, setPrevSemMarklist] = useState<UploadedMeta | null>(null)
  const [achievements, setAchievements] = useState('')

  // Section 4
  const [pref1, setPref1] = useState('')
  const [pref2, setPref2] = useState('')
  const [pref3, setPref3] = useState('')
  const [preferredDept, setPreferredDept] = useState('')
  const [motivationMode, setMotivationMode] = useState<'text' | 'pdf'>('text')
  const [motivationText, setMotivationText] = useState('')
  const [motivationPdf, setMotivationPdf] = useState<UploadedMeta | null>(null)
  const [allocationFlexibility, setAllocationFlexibility] = useState<'Yes' | 'No' | ''>('')

  // Section 5
  const [nocFile, setNocFile] = useState<UploadedMeta | null>(null)
  const [lastSemMarklist, setLastSemMarklist] = useState<UploadedMeta | null>(null)
  const [sopFile, setSopFile] = useState<UploadedMeta | null>(null)
  const [customDocs, setCustomDocs] = useState<Record<string, UploadedMeta | null>>({})
  const [transactionRef, setTransactionRef] = useState('')
  const [paymentReceipt, setPaymentReceipt] = useState<PaymentReceiptFile | null>(null)
  const [selfDeclared, setSelfDeclared] = useState(false)

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [submittedRef, setSubmittedRef] = useState<string | null>(null)
  const [existingApp, setExistingApp] = useState<{
    id: string
    reference_number: string
    intake_label: string
    status: string
    allocated_institution: string | null
    allocated_department: string | null
    internal_notes: string | null
    created_at: string
    form_data: unknown
  } | null>(null)
  const [checkingExisting, setCheckingExisting] = useState(Boolean(!editId && !previewMode))

  useEffect(() => {
    void loadProgrammeConfig('idsp', DEFAULT_IDSP_CONFIG).then((rec) => {
      setCfgRecord(rec)
      const sems =
        rec.config.semesters && rec.config.semesters.length > 0
          ? rec.config.semesters
          : IDSP_DEFAULT_SEMESTERS
      setCurrentSemester((prev) => (sems.includes(prev) ? prev : (sems[0] ?? '2nd Semester')))
      setLoadingCfg(false)
    })
  }, [])

  useEffect(() => {
    if (previewMode || editId || !supabase || !session?.user) {
      setCheckingExisting(false)
      return
    }
    let active = true
    void supabase
      .from('programme_applications')
      .select(
        'id,reference_number,intake_label,status,allocated_institution,allocated_department,internal_notes,created_at,form_data',
      )
      .eq('programme_type', 'idsp')
      .eq('applicant_id', session.user.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        if (!active) return
        if (data) {
          setExistingApp(data as typeof existingApp)
        }
        setCheckingExisting(false)
      })
    return () => {
      active = false
    }
  }, [editId, previewMode, session?.user])

  useEffect(() => {
    if (!editId || !supabase || !session?.user) return
    void supabase
      .from('programme_applications')
      .select('id,reference_number,status,form_data')
      .eq('id', editId)
      .eq('applicant_id', session.user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (!data) return
        setEditRefNo(data.reference_number as string)
        if (['approved', 'selected', 'allocated'].includes(data.status as string)) {
          setEditLocked(true)
          setError('This application has already been approved by admin and cannot be edited.')
          return
        }
        const fd = (data.form_data ?? {}) as Record<string, unknown>
        const st = (fd.student ?? {}) as Record<string, string>
        const ac = (fd.academic ?? {}) as Record<string, unknown>
        const pr = (fd.preferences ?? {}) as Record<string, unknown>
        const dc = (fd.documents ?? {}) as Record<string, unknown>
        const py = (fd.payment ?? {}) as Record<string, unknown>
        setCircularAgreed(Boolean(fd.circularAgreed ?? true))
        if (st.fullName) setFullName(st.fullName)
        if (st.admissionNo) setAdmissionNo(st.admissionNo)
        if (st.examRegNo) setExamRegNo(st.examRegNo)
        if (st.contactNo) setContactNo(st.contactNo)
        if (st.personalEmail) setPersonalEmail(st.personalEmail)
        if (typeof ac.homeInstitution === 'string') setHomeInstitution(ac.homeInstitution)
        if (typeof ac.department === 'string') setDepartment(ac.department)
        if (typeof ac.currentSemester === 'string') setCurrentSemester(ac.currentSemester)
        if (typeof ac.percentage === 'string') setPercentage(ac.percentage)
        if (typeof ac.achievements === 'string') setAchievements(ac.achievements)
        if (ac.prevYearMarklist) setPrevYearMarklist(ac.prevYearMarklist as UploadedMeta)
        if (ac.prevSemMarklist) setPrevSemMarklist(ac.prevSemMarklist as UploadedMeta)
        if (typeof pr.pref1 === 'string') setPref1(pr.pref1)
        if (typeof pr.pref2 === 'string') setPref2(pr.pref2)
        if (typeof pr.pref3 === 'string') setPref3(pr.pref3)
        if (typeof pr.preferredDept === 'string') setPreferredDept(pr.preferredDept)
        if (pr.motivationMode === 'pdf' || pr.motivationMode === 'text') setMotivationMode(pr.motivationMode)
        if (typeof pr.motivationText === 'string') setMotivationText(pr.motivationText)
        if (pr.motivationPdf) setMotivationPdf(pr.motivationPdf as UploadedMeta)
        if (pr.allocationFlexibility === 'Yes' || pr.allocationFlexibility === 'No') {
          setAllocationFlexibility(pr.allocationFlexibility)
        }
        if (dc.nocFile) setNocFile(dc.nocFile as UploadedMeta)
        if (dc.lastSemMarklist) setLastSemMarklist(dc.lastSemMarklist as UploadedMeta)
        if (dc.sopFile) setSopFile(dc.sopFile as UploadedMeta)
        if (dc.customDocs) setCustomDocs(dc.customDocs as Record<string, UploadedMeta | null>)
        if (typeof py.transactionRef === 'string') setTransactionRef(py.transactionRef)
        if (py.receipt) setPaymentReceipt(py.receipt as PaymentReceiptFile)
        setSelfDeclared(Boolean(fd.selfDeclared))
      })
  }, [editId, session?.user])

  const availableInstitutions =
    cfgRecord.config.institutions && cfgRecord.config.institutions.length > 0
      ? cfgRecord.config.institutions
      : IDSP_INSTITUTIONS
  const availableDepartments =
    cfgRecord.config.departments && cfgRecord.config.departments.length > 0
      ? cfgRecord.config.departments
      : IDSP_DEPARTMENTS
  const availableSemesters =
    cfgRecord.config.semesters && cfgRecord.config.semesters.length > 0
      ? cfgRecord.config.semesters
      : IDSP_DEFAULT_SEMESTERS
  const mappedCampusDepts = homeInstitution
    ? cfgRecord.config.campusDepartments?.[homeInstitution]
    : undefined
  const homeCampusDepartments =
    mappedCampusDepts && mappedCampusDepts.length > 0 ? mappedCampusDepts : availableDepartments

  const motivationWords = useMemo(
    () => motivationText.trim().split(/\s+/).filter(Boolean).length,
    [motivationText],
  )

  function pickFile(
    file: File | null,
    setter: (v: UploadedMeta | null) => void,
    pdfOnly = false,
    fieldKey?: string,
  ) {
    if (!file) return
    setError('')
    if (fieldKey) clearFieldError(fieldKey)
    if (file.size > 9 * 1024 * 1024) {
      const msg = `${file.name} exceeds 9 MB limit.`
      if (fieldKey) setFieldErrors((p) => ({ ...p, [fieldKey]: msg }))
      else setError(msg)
      return
    }
    if (pdfOnly && file.type !== 'application/pdf') {
      const msg = `${file.name} must be a PDF file.`
      if (fieldKey) setFieldErrors((p) => ({ ...p, [fieldKey]: msg }))
      else setError(msg)
      return
    }
    setter({ fileName: file.name, fileSize: file.size, file })
  }

  function validateStep(targetStep: number): boolean {
    setError('')
    const errors: Record<string, string> = {}

    if (step === 1 && targetStep > 1 && !circularAgreed) {
      errors.circularAgreed = 'Please acknowledge the IDSEP Circular before continuing.'
    }
    if (step === 2 && targetStep > 2) {
      if (!fullName.trim()) errors.fullName = 'Full name is required.'
      if (!admissionNo.trim()) errors.admissionNo = 'Student admission number is required.'
      if (!examRegNo.trim()) errors.examRegNo = 'Exam register number is required.'
      if (!contactNo.trim()) errors.contactNo = 'Contact number is required.'
      if (!personalEmail.trim()) errors.personalEmail = 'Personal email address is required.'
    }
    if (step === 3 && targetStep > 3) {
      const pct = Number(percentage)
      if (!homeInstitution) errors.homeInstitution = 'Please select your home institution.'
      if (!department) errors.department = 'Please select your department.'
      if (!percentage.trim() || Number.isNaN(pct) || pct < 0 || pct > 100) {
        errors.percentage = 'Enter a valid percentage between 0 and 100.'
      }
      if (!achievements.trim()) {
        errors.achievements = 'Please list your academic / co-curricular achievements.'
      }
      if (cfgRecord.config.requirePrevYearMarklist && !prevYearMarklist) {
        errors.prevYearMarklist = 'Previous Year Mark List upload is required.'
      }
      if (cfgRecord.config.requirePrevSemMarklist && !prevSemMarklist) {
        errors.prevSemMarklist = 'Previous Semester Mark List upload is required.'
      }
    }
    if (step === 4 && targetStep > 4) {
      if (!pref1) errors.pref1 = 'Select your 1st host institution preference.'
      if (!pref2) errors.pref2 = 'Select your 2nd host institution preference.'
      else if (pref2 === pref1) errors.pref2 = '2nd preference must be different from 1st.'
      if (!pref3) errors.pref3 = 'Select your 3rd host institution preference.'
      else if (pref3 === pref1 || pref3 === pref2) {
        errors.pref3 = '3rd preference must be different from 1st and 2nd.'
      }
      if (!preferredDept) errors.preferredDept = 'Select your preferred department.'
      if (motivationMode === 'text' && (motivationWords < 50 || motivationWords > 100)) {
        errors.motivation = 'Typed academic motivation must be between 50 and 100 words.'
      }
      if (motivationMode === 'pdf' && !motivationPdf) {
        errors.motivation = 'Please upload your Academic Motivation PDF.'
      }
      if (!allocationFlexibility) errors.allocationFlexibility = 'Please select Yes or No.'
    }
    if (step === 5 && targetStep > 5) {
      if (cfgRecord.config.requireNoc && !nocFile) {
        errors.nocFile = 'No Objection Certificate (NOC) PDF upload is required.'
      }
      if (cfgRecord.config.requireLastSemMarklist && !lastSemMarklist) {
        errors.lastSemMarklist = 'Last Semester Marklist upload is required.'
      }
      for (const d of cfgRecord.config.customDocuments ?? []) {
        if (d.required && !customDocs[d.id]) {
          errors[`customDoc_${d.id}`] = `Please upload ${d.label}.`
        }
      }
      const hasPayment = Boolean(cfgRecord.config.upiId?.trim() || cfgRecord.config.feeAmount?.trim())
      const requireReceipt = hasPayment && (cfgRecord.config.showPaymentUpload ?? true)
      if (requireReceipt && !paymentReceipt) {
        errors.paymentReceipt = 'Please upload your payment receipt / screenshot.'
      }
      if (!sopFile) errors.sopFile = 'Statement of Purpose (SOP) PDF is required.'
      if (!selfDeclared) errors.selfDeclared = 'Please confirm the self-declaration.'
    }

    setFieldErrors(errors)
    return Object.keys(errors).length === 0
  }

  function goToStep(next: 1 | 2 | 3 | 4 | 5 | 6) {
    if (!previewMode && next > step && !validateStep(next)) return
    setStep(next)
  }

  function exportIdspPdf(refNo: string) {
    downloadProgrammeFormPdf(`idsp-${refNo}`, 'Intra-Departmental Student Exchange Programme (IDSEP)', refNo, [
      {
        heading: 'Section 1 & 2 — Student Details',
        fields: [
          { label: 'Application Cycle', value: cfgRecord.config.cycle },
          { label: 'Full Name', value: fullName },
          { label: 'Student Admission Number', value: admissionNo },
          { label: 'Exam Register Number', value: examRegNo },
          { label: 'Contact Number', value: contactNo },
          { label: 'Personal Email', value: personalEmail },
        ],
      },
      {
        heading: 'Section 3 — Home Institution & Academic Details',
        fields: [
          { label: 'Home Institution', value: homeInstitution },
          { label: 'Department', value: department },
          { label: 'Current Semester', value: currentSemester },
          { label: 'Previous Year Percentage', value: `${percentage}%` },
          { label: 'Previous Year Mark List', value: prevYearMarklist?.fileName ?? '—' },
          { label: 'Previous Semester Mark List', value: prevSemMarklist?.fileName ?? '—' },
          { label: 'Academic / Co-curricular Achievements', value: achievements },
        ],
      },
      {
        heading: 'Section 4 — Exchange Preferences',
        fields: [
          { label: '1st Host Preference', value: pref1 },
          { label: '2nd Host Preference', value: pref2 },
          { label: '3rd Host Preference', value: pref3 },
          { label: 'Preferred Department', value: preferredDept },
          {
            label: 'Academic Motivation',
            value:
              motivationMode === 'text'
                ? motivationText
                : `PDF: ${motivationPdf?.fileName ?? '—'}`,
          },
          { label: 'Allocation Flexibility', value: allocationFlexibility },
        ],
      },
      {
        heading: 'Section 5 — Documents & Declaration',
        fields: [
          { label: 'No Objection Certificate (NOC)', value: nocFile?.fileName ?? '—' },
          { label: 'Last Semester Marklist', value: lastSemMarklist?.fileName ?? '—' },
          { label: 'Statement of Purpose (SOP)', value: sopFile?.fileName ?? '—' },
          ...(cfgRecord.config.upiId?.trim() || cfgRecord.config.feeAmount?.trim()
            ? [
                { label: 'Form Price / Fee', value: cfgRecord.config.feeAmount || '—' },
                { label: 'Payment Receipt', value: paymentReceipt?.fileName ?? '—' },
              ]
            : []),
          ...(cfgRecord.config.customDocuments ?? []).map((d) => ({
            label: d.label,
            value: customDocs[d.id]?.fileName ?? '—',
          })),
          { label: 'Self Declaration', value: selfDeclared ? 'Confirmed' : 'No' },
        ],
      },
    ])
  }

  async function handleFinalSubmit() {
    if (editLocked) {
      setError('This application has already been approved by admin and cannot be edited.')
      return
    }
    setError('')
    setSubmitting(true)
    const refNo = editId && editRefNo
      ? editRefNo
      : `DHIU-IDSP-${new Date().getFullYear()}-${Math.random()
          .toString(36)
          .substring(2, 6)
          .toUpperCase()}`

    const formData = {
      cycle: cfgRecord.config.cycle,
      circularAgreed,
      student: { fullName, admissionNo, examRegNo, contactNo, personalEmail },
      academic: {
        homeInstitution,
        department,
        currentSemester,
        percentage,
        prevYearMarklist,
        prevSemMarklist,
        achievements,
      },
      preferences: {
        pref1,
        pref2,
        pref3,
        preferredDept,
        motivationMode,
        motivationText: motivationMode === 'text' ? motivationText : '',
        motivationPdf: motivationMode === 'pdf' ? motivationPdf : null,
        allocationFlexibility,
      },
      documents: { nocFile, lastSemMarklist, sopFile, customDocs },
      payment:
        cfgRecord.config.upiId?.trim() || cfgRecord.config.feeAmount?.trim()
          ? {
              feeAmount: cfgRecord.config.feeAmount ?? '',
              upiId: cfgRecord.config.upiId ?? '',
              transactionRef,
              receipt: paymentReceipt,
            }
          : null,
      selfDeclared,
    }

    if (!supabase) {
      setError('The application service is unavailable. Please try again later.')
      setSubmitting(false)
      return
    }
    if (!session?.user) {
      setError('Please sign in before submitting your application and documents.')
      setSubmitting(false)
      return
    }
    const uploadedIds: string[] = []
    try {
      const uploadedFormData = await uploadProgrammeFiles(formData, uploadedIds)
      if (editId) {
        const { error: updateError } = await supabase
          .from('programme_applications')
          .update({
            applicant_name: fullName,
            applicant_email: personalEmail,
            form_data: uploadedFormData,
          })
          .eq('id', editId)
          .eq('applicant_id', session.user.id)
        if (updateError) throw updateError
      } else {
        const { error: submitError } = await supabase.from('programme_applications').insert({
          programme_type: 'idsp',
          reference_number: refNo,
          applicant_id: session?.user.id ?? null,
          applicant_name: fullName,
          applicant_email: personalEmail,
          intake_label: cfgRecord.config.cycle,
          form_data: uploadedFormData,
          status: 'submitted',
        })
        if (submitError) throw submitError
      }
    } catch (err) {
      await cleanupProgrammeFiles(uploadedIds)
      setError(err instanceof Error ? `Could not submit your application: ${err.message}` : 'Could not submit your application. Please try again.')
      setSubmitting(false)
      return
    }

    setSubmittedRef(refNo)
    setSubmitting(false)
  }

  if (loadingCfg || checkingExisting) {
    return (
      <div className="mx-auto max-w-4xl rounded-3xl border border-slate-100 bg-white p-8 text-sm text-slate-500">
        Loading IDSEP application…
      </div>
    )
  }

  if (existingApp) {
    const canEdit = !['approved', 'selected', 'allocated', 'rejected'].includes(existingApp.status)
    return (
      <div className="mx-auto max-w-3xl space-y-6 rounded-3xl border border-slate-200/80 bg-white p-8 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-7 w-7 shrink-0 text-edu-600" />
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-edu-600">
                IDSEP Application Submitted
              </p>
              <h1 className="mt-1 font-display text-2xl font-extrabold text-slate-900">
                Reference: {existingApp.reference_number}
              </h1>
              <p className="mt-1 text-xs text-slate-500">
                {existingApp.intake_label} · Submitted{' '}
                {new Date(existingApp.created_at).toLocaleDateString()}
              </p>
            </div>
          </div>
          <span className="rounded-full bg-edu-50 px-3.5 py-1 text-xs font-bold capitalize text-edu-700 ring-1 ring-edu-200/80">
            {existingApp.status.replaceAll('_', ' ')}
          </span>
        </div>

        {(existingApp.allocated_institution || existingApp.allocated_department) && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
              Allocated Host Institution &amp; Department
            </p>
            <p className="mt-1 font-semibold">
              {existingApp.allocated_institution ?? '—'}
              {existingApp.allocated_department ? ` · ${existingApp.allocated_department}` : ''}
            </p>
          </div>
        )}

        {existingApp.internal_notes && (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700">
            <p className="font-bold text-slate-900">Decision Note</p>
            <p className="mt-1">{existingApp.internal_notes}</p>
          </div>
        )}

        <div className="flex flex-wrap gap-3 pt-2">
          <button
            type="button"
            onClick={() =>
              downloadProgrammeFormPdf(
                `idsp-${existingApp.reference_number}`,
                'Intra-Departmental Student Exchange Programme (IDSEP)',
                existingApp.reference_number,
                buildProgrammeSections('idsp', existingApp.form_data, {
                  status: existingApp.status,
                  allocatedInstitution: existingApp.allocated_institution,
                  allocatedDepartment: existingApp.allocated_department,
                  internalNotes: existingApp.internal_notes,
                }),
              )
            }
            className="inline-flex items-center gap-1.5 rounded-full bg-edu-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-edu-700"
          >
            <Download className="h-3.5 w-3.5" />
            Download Application PDF
          </button>
          {canEdit && (
            <Link
              to={`/student/idsp?edit=${existingApp.id}`}
              className="rounded-full border border-edu-200 bg-edu-50 px-5 py-2.5 text-xs font-semibold text-edu-700 hover:bg-edu-100"
            >
              Edit Application
            </Link>
          )}
          <Link
            to="/student/applications"
            className="rounded-full border border-slate-200 px-5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            View My Applications
          </Link>
        </div>
      </div>
    )
  }

  if (!cfgRecord.is_open) {
    return (
      <div className="mx-auto max-w-3xl rounded-3xl border border-amber-200 bg-amber-50 p-8 text-sm text-amber-900">
        <h1 className="font-display text-xl font-bold">IDSEP Applications Closed</h1>
        <p className="mt-2">{cfgRecord.config.closedMessage}</p>
      </div>
    )
  }

  if (submittedRef) {
    return (
      <div className="mx-auto max-w-3xl rounded-3xl border border-emerald-200 bg-white p-8 shadow-sm">
        <div className="flex items-center gap-3 text-emerald-700">
          <CheckCircle2 className="h-8 w-8 shrink-0" />
          <div>
            <p className="text-xs font-bold uppercase tracking-wider">Application Submitted</p>
            <h1 className="font-display text-2xl font-extrabold text-slate-900">
              Reference: {submittedRef}
            </h1>
          </div>
        </div>
        <p className="mt-4 text-sm leading-relaxed text-slate-700">
          Your application for the Intra-Departmental Student Exchange Programme (IDSEP) has been
          submitted successfully. Please retain your application reference number for future
          communication. The Office of Guidance and Extension Activities (OGEA), Office of Academic
          Affairs, will communicate any clarification requests, allocation details or further
          instructions through the contact information provided in your application.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => exportIdspPdf(submittedRef)}
            className="inline-flex items-center gap-1.5 rounded-full bg-edu-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-edu-700"
          >
            <Download className="h-3.5 w-3.5" />
            Download Application PDF
          </button>
          <Link
            to="/student/applications"
            className="rounded-full border border-slate-200 px-5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            View My Applications
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="rounded-3xl bg-edu-700 p-6 text-white shadow-sm sm:p-8">
        <p className="text-xs font-bold uppercase tracking-wider text-edu-100">
          Darul Huda Islamic University · OGEA ({cfgRecord.config.cycle})
        </p>
        <h1 className="mt-1 font-display text-2xl font-extrabold sm:text-3xl">
          Intra-Departmental Student Exchange Programme (IDSEP)
        </h1>
        <p className="mt-2 text-xs text-edu-100">
          {cfgRecord.config.openingDate && `Opens: ${cfgRecord.config.openingDate} · `}
          {cfgRecord.config.closingDate && `Closes: ${cfgRecord.config.closingDate}`}
        </p>
      </div>

      {/* Progress Bar */}
      {/* Modern Stepper */}
      <div className="rounded-2xl border border-slate-100 bg-white p-3 shadow-2xs sm:p-4">
        <div className="grid grid-cols-6 gap-1.5 sm:gap-2">
          {[
            { n: 1 as const, label: 'Guidelines' },
            { n: 2 as const, label: 'Student' },
            { n: 3 as const, label: 'Academic' },
            { n: 4 as const, label: 'Preferences' },
            { n: 5 as const, label: 'Documents' },
            { n: 6 as const, label: 'Review' },
          ].map(({ n, label }) => {
            const active = step === n
            const done = step > n
            return (
              <button
                key={n}
                type="button"
                onClick={() => goToStep(n)}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl px-1.5 py-2 text-center transition-all sm:flex-row sm:gap-2 sm:px-3 ${
                  active
                    ? 'bg-edu-600 text-white shadow-xs'
                    : done
                      ? 'bg-edu-50 text-edu-700 hover:bg-edu-100'
                      : 'bg-slate-50 text-slate-500 hover:bg-slate-100'
                }`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                    active
                      ? 'bg-white/20 text-white'
                      : done
                        ? 'bg-edu-600 text-white'
                        : 'bg-slate-200/80 text-slate-600'
                  }`}
                >
                  {done ? '✓' : n}
                </span>
                <span className="truncate text-[10px] font-semibold sm:text-xs">{label}</span>
              </button>
            )
          })}
        </div>
        <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-edu-600 transition-all duration-300"
            style={{ width: `${(step / 6) * 100}%` }}
          />
        </div>
      </div>

      {!session?.user && (
        <p className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">
          Please <Link className="font-semibold underline" to="/login">sign in</Link> before filling this form so your documents can be uploaded securely.
        </p>
      )}

      {error && (
        <p role="alert" className="rounded-2xl bg-red-50 p-4 text-sm font-medium text-red-800">
          {error}
        </p>
      )}

      {/* Section 1 */}
      {step === 1 && (
        <section className="space-y-4 rounded-3xl border border-slate-100 bg-white p-6 shadow-xs">
          <h2 className="font-display text-lg font-bold text-slate-900">
            Section 1 – Programme Understanding and Acknowledgement
          </h2>
          <div className="flex flex-wrap gap-3">
            <CircularModalButton
              buttonLabel="IDSEP Circular"
              title="IDSEP Circular"
              text={cfgRecord.config.circularText}
              requireAck
              acknowledged={circularAgreed}
              onAcknowledge={() => setCircularAgreed(true)}
              ackLabel="I have read and understood the IDSEP Circular and agree to abide by all the rules, regulations, and conditions of the programme."
            />
            {!cfgRecord.config.circularText?.trim() && cfgRecord.config.circularUrl && (
              <a
                href={cfgRecord.config.circularUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-edu-200 bg-edu-50 px-4 py-2 text-xs font-semibold text-edu-700"
              >
                IDSEP Circular <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
            {cfgRecord.config.departmentListUrl && (
              <a
                href={cfgRecord.config.departmentListUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-edu-200 bg-edu-50 px-4 py-2 text-xs font-semibold text-edu-700"
              >
                DH UG Department List <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
          <PaymentUploadSection
            sectionTitle="Application Fee Payment"
            upiId={cfgRecord.config.upiId}
            feeAmount={cfgRecord.config.feeAmount}
            showUpload={cfgRecord.config.showPaymentUpload ?? true}
            transactionRef={transactionRef}
            onTransactionRefChange={setTransactionRef}
            receipt={paymentReceipt}
            onReceiptSelect={(file) =>
              pickFile(file, (meta) => setPaymentReceipt(meta), false)
            }
          />

          <div>
            <label className="flex items-start gap-2.5 text-xs leading-relaxed text-slate-700">
              <input
                type="checkbox"
                checked={circularAgreed}
                onChange={(e) => {
                  setCircularAgreed(e.target.checked)
                  clearFieldError('circularAgreed')
                }}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-edu-600"
              />
              <span>
                I have read and understood the IDSEP Circular and agree to abide by all the rules,
                regulations, and conditions of the programme. *
              </span>
            </label>
            <FieldError message={fieldErrors.circularAgreed} />
          </div>
        </section>
      )}

      {/* Section 2 */}
      {step === 2 && (
        <section className="space-y-4 rounded-3xl border border-slate-100 bg-white p-6 shadow-xs">
          <h2 className="font-display text-lg font-bold text-slate-900">
            Section 2 – Student Details
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-slate-700">
              Full Name of the Student *
              <input
                required
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value)
                  clearFieldError('fullName')
                }}
                className={fieldErrorClass(Boolean(fieldErrors.fullName), 'mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal')}
              />
              <FieldError message={fieldErrors.fullName} />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Student Admission Number *
              <input
                required
                value={admissionNo}
                onChange={(e) => {
                  setAdmissionNo(e.target.value)
                  clearFieldError('admissionNo')
                }}
                className={fieldErrorClass(Boolean(fieldErrors.admissionNo), 'mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal')}
              />
              <FieldError message={fieldErrors.admissionNo} />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Exam Register Number *
              <input
                required
                value={examRegNo}
                onChange={(e) => {
                  setExamRegNo(e.target.value)
                  clearFieldError('examRegNo')
                }}
                className={fieldErrorClass(Boolean(fieldErrors.examRegNo), 'mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal')}
              />
              <FieldError message={fieldErrors.examRegNo} />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Contact Number *
              <input
                required
                type="tel"
                value={contactNo}
                onChange={(e) => {
                  setContactNo(e.target.value)
                  clearFieldError('contactNo')
                }}
                className={fieldErrorClass(Boolean(fieldErrors.contactNo), 'mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal')}
              />
              <FieldError message={fieldErrors.contactNo} />
            </label>
            <label className="block text-xs font-semibold text-slate-700 sm:col-span-2">
              Personal Email Address *
              <input
                required
                type="email"
                value={personalEmail}
                onChange={(e) => {
                  setPersonalEmail(e.target.value)
                  clearFieldError('personalEmail')
                }}
                className={fieldErrorClass(Boolean(fieldErrors.personalEmail), 'mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal')}
              />
              <FieldError message={fieldErrors.personalEmail} />
            </label>
          </div>
        </section>
      )}

      {/* Section 3 */}
      {step === 3 && (
        <section className="space-y-4 rounded-3xl border border-slate-100 bg-white p-6 shadow-xs">
          <h2 className="font-display text-lg font-bold text-slate-900">
            Section 3 – Home Institution and Academic Details
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-slate-700">
              Home Institution *
              <select
                value={homeInstitution}
                onChange={(e) => {
                  const nextInst = e.target.value
                  setHomeInstitution(nextInst)
                  clearFieldError('homeInstitution')
                  const nextMapped = cfgRecord.config.campusDepartments?.[nextInst]
                  const nextDepts =
                    nextMapped && nextMapped.length > 0 ? nextMapped : availableDepartments
                  if (department && !nextDepts.includes(department)) {
                    setDepartment('')
                  }
                }}
                className={fieldErrorClass(Boolean(fieldErrors.homeInstitution), 'mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-normal')}
              >
                <option value="">Select Home Institution</option>
                {availableInstitutions.map((inst) => (
                  <option key={inst} value={inst}>
                    {inst}
                  </option>
                ))}
              </select>
              <FieldError message={fieldErrors.homeInstitution} />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Department *
              <select
                value={department}
                onChange={(e) => {
                  setDepartment(e.target.value)
                  clearFieldError('department')
                }}
                className={fieldErrorClass(Boolean(fieldErrors.department), 'mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-normal')}
              >
                <option value="">Select Department</option>
                {homeCampusDepartments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <FieldError message={fieldErrors.department} />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Current Semester *
              <select
                value={currentSemester}
                onChange={(e) => setCurrentSemester(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-normal"
              >
                {availableSemesters.map((sem) => (
                  <option key={sem} value={sem}>
                    {sem}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Percentage (Previous Year, 0–100) *
              <input
                type="number"
                step="0.01"
                min={0}
                max={100}
                value={percentage}
                onChange={(e) => {
                  setPercentage(e.target.value)
                  clearFieldError('percentage')
                }}
                className={fieldErrorClass(Boolean(fieldErrors.percentage), 'mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal')}
              />
              <FieldError message={fieldErrors.percentage} />
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className={fieldErrorClass(Boolean(fieldErrors.prevYearMarklist), 'rounded-2xl border border-slate-200 p-4')}>
              <p className="text-xs font-bold text-slate-900">
                Upload Your Previous Year Mark List {cfgRecord.config.requirePrevYearMarklist ? '*' : ''}
              </p>
              <label className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-edu-50 px-3.5 py-1.5 text-xs font-semibold text-edu-700">
                <Upload className="h-3.5 w-3.5" />
                {prevYearMarklist ? 'Replace' : 'Upload'}
                <input
                  type="file"
                  accept=".pdf,image/png,image/jpeg"
                  className="hidden"
                  onChange={(e) => pickFile(e.target.files?.[0] ?? null, setPrevYearMarklist, false, 'prevYearMarklist')}
                />
              </label>
              {prevYearMarklist && (
                <p className="mt-1.5 truncate text-[11px] font-medium text-emerald-700">
                  ✓ {prevYearMarklist.fileName}
                </p>
              )}
              <FieldError message={fieldErrors.prevYearMarklist} />
            </div>
            <div className={fieldErrorClass(Boolean(fieldErrors.prevSemMarklist), 'rounded-2xl border border-slate-200 p-4')}>
              <p className="text-xs font-bold text-slate-900">
                Upload Your Previous Semester Mark List {cfgRecord.config.requirePrevSemMarklist ? '*' : ''}
              </p>
              <label className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-edu-50 px-3.5 py-1.5 text-xs font-semibold text-edu-700">
                <Upload className="h-3.5 w-3.5" />
                {prevSemMarklist ? 'Replace' : 'Upload'}
                <input
                  type="file"
                  accept=".pdf,image/png,image/jpeg"
                  className="hidden"
                  onChange={(e) => pickFile(e.target.files?.[0] ?? null, setPrevSemMarklist, false, 'prevSemMarklist')}
                />
              </label>
              {prevSemMarklist && (
                <p className="mt-1.5 truncate text-[11px] font-medium text-emerald-700">
                  ✓ {prevSemMarklist.fileName}
                </p>
              )}
              <FieldError message={fieldErrors.prevSemMarklist} />
            </div>
          </div>

          <label className="block text-xs font-semibold text-slate-700">
            List down Academic / Co-curricular Achievements *
            <textarea
              rows={3}
              value={achievements}
              onChange={(e) => {
                setAchievements(e.target.value)
                clearFieldError('achievements')
              }}
              className={fieldErrorClass(Boolean(fieldErrors.achievements), 'mt-1.5 w-full rounded-xl border border-slate-200 p-3 text-sm font-normal')}
            />
            <FieldError message={fieldErrors.achievements} />
          </label>
        </section>
      )}

      {/* Section 4 */}
      {step === 4 && (
        <section className="space-y-4 rounded-3xl border border-slate-100 bg-white p-6 shadow-xs">
          <h2 className="font-display text-lg font-bold text-slate-900">
            Section 4 – Exchange Preferences
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {(
              [
                ['Preferred Host Institution – 1st Preference *', 'pref1', pref1, setPref1, [pref2, pref3]],
                ['Preferred Host Institution – 2nd Preference *', 'pref2', pref2, setPref2, [pref1, pref3]],
                ['Preferred Host Institution – 3rd Preference *', 'pref3', pref3, setPref3, [pref1, pref2]],
              ] as const
            ).map(([label, errKey, val, setter, others]) => (
              <label key={label} className="block text-xs font-semibold text-slate-700">
                {label}
                <select
                  value={val}
                  onChange={(e) => {
                    setter(e.target.value)
                    clearFieldError(errKey)
                  }}
                  className={fieldErrorClass(Boolean(fieldErrors[errKey]), 'mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-normal')}
                >
                  <option value="">Select Institution</option>
                  {availableInstitutions.map((inst) => (
                    <option key={inst} value={inst} disabled={others.includes(inst)}>
                      {inst}
                    </option>
                  ))}
                </select>
                <FieldError message={fieldErrors[errKey]} />
              </label>
            ))}

            <label className="block text-xs font-semibold text-slate-700">
              Preferred Department for Exchange Programme *
              <select
                value={preferredDept}
                onChange={(e) => {
                  setPreferredDept(e.target.value)
                  clearFieldError('preferredDept')
                }}
                className={fieldErrorClass(Boolean(fieldErrors.preferredDept), 'mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-normal')}
              >
                <option value="">Select Department</option>
                {availableDepartments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <FieldError message={fieldErrors.preferredDept} />
            </label>
          </div>

          <div className={fieldErrorClass(Boolean(fieldErrors.motivation), 'space-y-2 rounded-2xl border border-transparent bg-slate-50 p-4')}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800">
                Academic Motivation (50–100 words) *
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMotivationMode('text')
                    clearFieldError('motivation')
                  }}
                  className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
                    motivationMode === 'text' ? 'bg-edu-600 text-white' : 'bg-white text-slate-600'
                  }`}
                >
                  Type Response
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMotivationMode('pdf')
                    clearFieldError('motivation')
                  }}
                  className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
                    motivationMode === 'pdf' ? 'bg-edu-600 text-white' : 'bg-white text-slate-600'
                  }`}
                >
                  Upload PDF
                </button>
              </div>
            </div>
            {motivationMode === 'text' ? (
              <div>
                <textarea
                  rows={3}
                  value={motivationText}
                  onChange={(e) => {
                    setMotivationText(e.target.value)
                    clearFieldError('motivation')
                  }}
                  placeholder="Briefly state your academic motivation for participating in IDSEP (50–100 words)..."
                  className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm"
                />
                <p
                  className={`mt-1 text-[11px] font-semibold ${
                    motivationWords < 50 || motivationWords > 100
                      ? 'text-amber-700'
                      : 'text-emerald-700'
                  }`}
                >
                  Word count: {motivationWords} / 50–100 words
                </p>
              </div>
            ) : (
              <div>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-edu-50 px-4 py-2 text-xs font-semibold text-edu-700">
                  <Upload className="h-3.5 w-3.5" />
                  {motivationPdf ? 'Replace Motivation PDF' : 'Upload Motivation PDF (Max 9 MB)'}
                  <input
                    type="file"
                    accept="application/pdf"
                    className="hidden"
                    onChange={(e) => pickFile(e.target.files?.[0] ?? null, setMotivationPdf, true, 'motivation')}
                  />
                </label>
                {motivationPdf && (
                  <p className="mt-1.5 text-[11px] font-medium text-emerald-700">
                    ✓ {motivationPdf.fileName}
                  </p>
                )}
              </div>
            )}
            <FieldError message={fieldErrors.motivation} />
          </div>

          <label className="block text-xs font-semibold text-slate-700">
            Are you willing to accept an allocation to another participating institution, other than
            the one you applied to, if required by OGEA? *
            <select
              value={allocationFlexibility}
              onChange={(e) => {
                setAllocationFlexibility(e.target.value as 'Yes' | 'No')
                clearFieldError('allocationFlexibility')
              }}
              className={fieldErrorClass(Boolean(fieldErrors.allocationFlexibility), 'mt-1.5 max-w-xs w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-normal')}
            >
              <option value="">Select Yes / No</option>
              <option value="Yes">Yes</option>
              <option value="No">No</option>
            </select>
            <FieldError message={fieldErrors.allocationFlexibility} />
          </label>
        </section>
      )}

      {/* Section 5 */}
      {step === 5 && (
        <section className="space-y-4 rounded-3xl border border-slate-100 bg-white p-6 shadow-xs">
          <h2 className="font-display text-lg font-bold text-slate-900">
            Section 5 – NOC and Self-Declaration
          </h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className={fieldErrorClass(Boolean(fieldErrors.nocFile), 'rounded-2xl border border-slate-200 p-4')}>
              <p className="text-xs font-bold text-slate-900">
                No Objection Certificate (PDF) {cfgRecord.config.requireNoc ? '*' : ''}
              </p>
              <label className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-edu-50 px-3.5 py-1.5 text-xs font-semibold text-edu-700">
                <Upload className="h-3.5 w-3.5" />
                {nocFile ? 'Replace' : 'Upload'}
                <input
                  type="file"
                  accept="application/pdf"
                  className="hidden"
                  onChange={(e) => pickFile(e.target.files?.[0] ?? null, setNocFile, true, 'nocFile')}
                />
              </label>
              {nocFile && <p className="mt-1.5 truncate text-[11px] text-emerald-700">✓ {nocFile.fileName}</p>}
              <FieldError message={fieldErrors.nocFile} />
            </div>
            <div className={fieldErrorClass(Boolean(fieldErrors.lastSemMarklist), 'rounded-2xl border border-slate-200 p-4')}>
              <p className="text-xs font-bold text-slate-900">
                Last Semester Marklist {cfgRecord.config.requireLastSemMarklist ? '*' : ''}
              </p>
              <label className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-edu-50 px-3.5 py-1.5 text-xs font-semibold text-edu-700">
                <Upload className="h-3.5 w-3.5" />
                {lastSemMarklist ? 'Replace' : 'Upload'}
                <input
                  type="file"
                  accept=".pdf,image/png,image/jpeg"
                  className="hidden"
                  onChange={(e) => pickFile(e.target.files?.[0] ?? null, setLastSemMarklist, false, 'lastSemMarklist')}
                />
              </label>
              {lastSemMarklist && <p className="mt-1.5 truncate text-[11px] text-emerald-700">✓ {lastSemMarklist.fileName}</p>}
              <FieldError message={fieldErrors.lastSemMarklist} />
            </div>
            <div className={fieldErrorClass(Boolean(fieldErrors.sopFile), 'rounded-2xl border border-slate-200 p-4')}>
              <p className="text-xs font-bold text-slate-900">Statement of Purpose (PDF) *</p>
              <label className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-edu-50 px-3.5 py-1.5 text-xs font-semibold text-edu-700">
                <Upload className="h-3.5 w-3.5" />
                {sopFile ? 'Replace' : 'Upload'}
                <input
                  type="file"
                  accept="application/pdf"
                  className="hidden"
                  onChange={(e) => pickFile(e.target.files?.[0] ?? null, setSopFile, true, 'sopFile')}
                />
              </label>
              {sopFile && <p className="mt-1.5 truncate text-[11px] text-emerald-700">✓ {sopFile.fileName}</p>}
              <FieldError message={fieldErrors.sopFile} />
            </div>
            {(cfgRecord.config.customDocuments ?? []).map((docItem) => {
              const val = customDocs[docItem.id] ?? null
              const customErrKey = `customDoc_${docItem.id}`
              return (
                <div key={docItem.id} className={fieldErrorClass(Boolean(fieldErrors[customErrKey]), 'rounded-2xl border border-slate-200 p-4')}>
                  <p className="text-xs font-bold text-slate-900">
                    {docItem.label} {docItem.required ? '*' : ''}
                  </p>
                  <label className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-edu-50 px-3.5 py-1.5 text-xs font-semibold text-edu-700">
                    <Upload className="h-3.5 w-3.5" />
                    {val ? 'Replace' : 'Upload'}
                    <input
                      type="file"
                      accept={docItem.pdfOnly ? 'application/pdf' : '.pdf,image/png,image/jpeg'}
                      className="hidden"
                      onChange={(e) =>
                        pickFile(
                          e.target.files?.[0] ?? null,
                          (meta) => setCustomDocs((p) => ({ ...p, [docItem.id]: meta })),
                          Boolean(docItem.pdfOnly),
                          customErrKey,
                        )
                      }
                    />
                  </label>
                  {val && (
                    <p className="mt-1.5 truncate text-[11px] text-emerald-700">
                      ✓ {val.fileName}
                    </p>
                  )}
                  <FieldError message={fieldErrors[customErrKey]} />
                </div>
              )
            })}
          </div>

          <div>
            <label className="flex items-start gap-2.5 text-xs leading-relaxed text-slate-700">
              <input
                type="checkbox"
                checked={selfDeclared}
                onChange={(e) => {
                  setSelfDeclared(e.target.checked)
                  clearFieldError('selfDeclared')
                }}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-edu-600"
              />
              <span>
                I confirm that the information provided in this application is true and correct. I
                have read and understood the IDSEP Circular and agree to abide by all the rules,
                regulations, and conditions of the programme. *
              </span>
            </label>
            <FieldError message={fieldErrors.selfDeclared} />
          </div>

          <div>
            <PaymentUploadSection
              sectionTitle="Application Fee Payment"
              upiId={cfgRecord.config.upiId}
              feeAmount={cfgRecord.config.feeAmount}
              showUpload={cfgRecord.config.showPaymentUpload ?? true}
              transactionRef={transactionRef}
              onTransactionRefChange={setTransactionRef}
              receipt={paymentReceipt}
              onReceiptSelect={(file) =>
                pickFile(file, (meta) => setPaymentReceipt(meta), false, 'paymentReceipt')
              }
            />
            <FieldError message={fieldErrors.paymentReceipt} />
          </div>
        </section>
      )}

      {/* Review Screen */}
      {step === 6 && (
        <section className="space-y-4 rounded-3xl border border-edu-100 bg-white p-6 shadow-xs">
          <div className="flex items-center gap-2 text-edu-700">
            <ShieldCheck className="h-5 w-5" />
            <h2 className="font-display text-lg font-bold text-slate-900">
              Review Your IDSEP Application
            </h2>
          </div>
          <div className="grid gap-3 rounded-2xl bg-slate-50 p-4 text-xs sm:grid-cols-2">
            <p><strong>Name:</strong> {fullName}</p>
            <p><strong>Admission / Reg No:</strong> {admissionNo} / {examRegNo}</p>
            <p><strong>Home Institution:</strong> {homeInstitution}</p>
            <p><strong>Department &amp; Sem:</strong> {department} ({currentSemester})</p>
            <p><strong>1st Host Preference:</strong> {pref1}</p>
            <p><strong>2nd Host Preference:</strong> {pref2}</p>
            <p><strong>3rd Host Preference:</strong> {pref3}</p>
            <p><strong>Preferred Dept:</strong> {preferredDept}</p>
            <p><strong>SOP PDF:</strong> {sopFile?.fileName ?? '—'}</p>
            <p><strong>Allocation Flexibility:</strong> {allocationFlexibility}</p>
            {(cfgRecord.config.upiId?.trim() || cfgRecord.config.feeAmount?.trim()) && (
              <>
                <p><strong>Form Price:</strong> {cfgRecord.config.feeAmount || '—'}</p>
                <p><strong>Payment Receipt:</strong> {paymentReceipt?.fileName ?? '—'}</p>
              </>
            )}
          </div>
        </section>
      )}

      {/* Wizard Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {step > 1 ? (
          <button
            type="button"
            onClick={() => setStep((step - 1) as 1 | 2 | 3 | 4 | 5)}
            className="rounded-full border border-slate-200 bg-white px-5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            ← Previous Section
          </button>
        ) : (
          <span />
        )}

        {step < 6 ? (
          <button
            type="button"
            onClick={() => goToStep((step + 1) as 2 | 3 | 4 | 5 | 6)}
            className="rounded-full bg-edu-600 px-6 py-2.5 text-xs font-semibold text-white hover:bg-edu-700"
          >
            {step === 5 ? 'Review Application →' : 'Next Section →'}
          </button>
        ) : (
          <button
            type="button"
            disabled={submitting || previewMode}
            onClick={() => void handleFinalSubmit()}
            className="rounded-full bg-emerald-600 px-6 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {previewMode
              ? 'Preview Mode (Submit Disabled)'
              : submitting
                ? 'Submitting…'
                : 'Confirm & Submit IDSEP Application'}
          </button>
        )}
      </div>
    </div>
  )
}
