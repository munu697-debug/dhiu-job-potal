import { cleanupProgrammeFiles, uploadProgrammeFiles } from '../services/documents/programmeDocuments'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CheckCircle2, Download, Upload } from 'lucide-react'
import { useAuth } from '../features/auth/AuthContext'
import { supabase } from '../lib/supabase/client'
import {
  DEFAULT_EXCHANGE_CONFIG,
  loadProgrammeConfig,
  type ExchangeFormConfig,
  type ProgrammeConfigRecord,
} from '../data/programmeFormsData'
import { downloadProgrammeFormPdf } from '../lib/utils/programmeFormPdf'
import { CircularModalButton } from '../components/common/CircularModalButton'
import { FieldError, fieldErrorClass } from '../components/common/FieldError'
import { PaymentUploadSection, type PaymentReceiptFile } from '../components/common/PaymentUploadSection'

interface UploadedMeta {
  fileName: string
  fileSize: number
  file?: File
  documentId?: string
}

export function ExchangeApplicationPage() {
  const { session, profile, role } = useAuth()
  const [searchParams] = useSearchParams()
  const initialUniversity = searchParams.get('university') ?? ''
  const editId = searchParams.get('edit') ?? ''
  const [editRefNo, setEditRefNo] = useState('')
  const [editLocked, setEditLocked] = useState(false)
  const [cfgRecord, setCfgRecord] = useState<ProgrammeConfigRecord<ExchangeFormConfig>>(
    DEFAULT_EXCHANGE_CONFIG,
  )
  const [loadingCfg, setLoadingCfg] = useState(true)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  function clearFieldError(key: string) {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  // 1. Exchange Programme Selection
  const [selectedUniversity, setSelectedUniversity] = useState('')
  const [intakeTerm, setIntakeTerm] = useState(DEFAULT_EXCHANGE_CONFIG.config.intakeTerm)

  // 2. Student and Academic Details
  const [fullName, setFullName] = useState(profile?.full_name ?? '')
  const [academicLevel, setAcademicLevel] = useState<'UG' | 'PG'>(
    role === 'pg_student' ? 'PG' : 'UG',
  )
  const [institution, setInstitution] = useState('')
  const [programmeDept, setProgrammeDept] = useState('')
  const [semester, setSemester] = useState('Semester 2')
  const [examRegNo, setExamRegNo] = useState('')
  const [pgEnrolmentNo, setPgEnrolmentNo] = useState('')
  const [lastPercentage, setLastPercentage] = useState('')
  const [whatsapp, setWhatsapp] = useState(profile?.phone ?? '+91 ')
  const [guideName, setGuideName] = useState('')
  const [guideContact, setGuideContact] = useState('+91 ')

  // 3. Passport & Travel Readiness
  const [hasPassport, setHasPassport] = useState<'Yes' | 'No'>('Yes')
  const [passportNo, setPassportNo] = useState('')
  const [issueDate, setIssueDate] = useState('')
  const [expiryDate, setExpiryDate] = useState('')
  const [issuePlace, setIssuePlace] = useState('')
  const [passportStatus, setPassportStatus] = useState('Not applied')
  const [expectedPassportDate, setExpectedPassportDate] = useState('')
  const [willingToTravel, setWillingToTravel] = useState<'Yes' | 'No'>('Yes')
  const [travelExplanation, setTravelExplanation] = useState('')

  // 4. Required Document Uploads
  const [photo, setPhoto] = useState<UploadedMeta | null>(null)
  const [noc, setNoc] = useState<UploadedMeta | null>(null)
  const [recLetter, setRecLetter] = useState<UploadedMeta | null>(null)
  const [marklist, setMarklist] = useState<UploadedMeta | null>(null)
  const [sop, setSop] = useState<UploadedMeta | null>(null)
  const [customDocs, setCustomDocs] = useState<Record<string, UploadedMeta | null>>({})
  const [transactionRef, setTransactionRef] = useState('')
  const [paymentReceipt, setPaymentReceipt] = useState<PaymentReceiptFile | null>(null)

  // 5. Additional Questions
  const [motivation, setMotivation] = useState('')
  const [prevExchange, setPrevExchange] = useState<'Yes' | 'No'>('No')
  const [prevExchangeDetails, setPrevExchangeDetails] = useState('')
  const [hasCommitments, setHasCommitments] = useState<'Yes' | 'No'>('No')
  const [commitmentsDetails, setCommitmentsDetails] = useState('')
  const [complyConditions, setComplyConditions] = useState<'Yes' | 'No'>('Yes')
  const [customAnswers, setCustomAnswers] = useState<Record<string, string>>({})

  // 6. Emergency Contact
  const [emergencyName, setEmergencyName] = useState('')
  const [emergencyRelation, setEmergencyRelation] = useState('')
  const [emergencyContact, setEmergencyContact] = useState('+91 ')

  // 7. Declaration
  const [agreed, setAgreed] = useState(false)
  const [declName, setDeclName] = useState('')
  const [declDate, setDeclDate] = useState(new Date().toISOString().slice(0, 10))

  const [submitting, setSubmitting] = useState(false)
  const [circularAccepted, setCircularAccepted] = useState(false)
  const [error, setError] = useState('')
  const [submittedRef, setSubmittedRef] = useState<string | null>(null)

  useEffect(() => {
    void loadProgrammeConfig('exchange', DEFAULT_EXCHANGE_CONFIG).then((rec) => {
      setCfgRecord(rec)
      setIntakeTerm(rec.config.intakeTerm)
      if (initialUniversity && rec.config.universities.includes(initialUniversity)) {
        setSelectedUniversity(initialUniversity)
      } else if (rec.config.universities.length > 0) {
        setSelectedUniversity(rec.config.universities[0])
      }
      setLoadingCfg(false)
    })
  }, [initialUniversity])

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
        const pp = (fd.passport ?? {}) as Record<string, string>
        const dc = (fd.documents ?? {}) as Record<string, unknown>
        const qu = (fd.questions ?? {}) as Record<string, unknown>
        const em = (fd.emergency ?? {}) as Record<string, string>
        const dl = (fd.declaration ?? {}) as Record<string, unknown>
        const py = (fd.payment ?? {}) as Record<string, unknown>
        setCircularAccepted(true)
        if (typeof fd.selectedUniversity === 'string') setSelectedUniversity(fd.selectedUniversity)
        if (typeof fd.intakeTerm === 'string') setIntakeTerm(fd.intakeTerm)
        if (st.fullName) setFullName(st.fullName)
        if (st.academicLevel === 'UG' || st.academicLevel === 'PG') setAcademicLevel(st.academicLevel)
        if (st.institution) setInstitution(st.institution)
        if (st.programmeDept) setProgrammeDept(st.programmeDept)
        if (st.semester) setSemester(st.semester)
        if (st.examRegNo) setExamRegNo(st.examRegNo)
        if (st.pgEnrolmentNo) setPgEnrolmentNo(st.pgEnrolmentNo)
        if (st.lastPercentage) setLastPercentage(st.lastPercentage)
        if (st.whatsapp) setWhatsapp(st.whatsapp)
        if (st.guideName) setGuideName(st.guideName)
        if (st.guideContact) setGuideContact(st.guideContact)
        if (pp.hasPassport === 'Yes' || pp.hasPassport === 'No') setHasPassport(pp.hasPassport)
        if (pp.passportNo) setPassportNo(pp.passportNo)
        if (pp.issueDate) setIssueDate(pp.issueDate)
        if (pp.expiryDate) setExpiryDate(pp.expiryDate)
        if (pp.issuePlace) setIssuePlace(pp.issuePlace)
        if (pp.passportStatus === 'Applied' || pp.passportStatus === 'Not yet applied') setPassportStatus(pp.passportStatus)
        if (pp.expectedPassportDate) setExpectedPassportDate(pp.expectedPassportDate)
        if (pp.willingToTravel === 'Yes' || pp.willingToTravel === 'No') setWillingToTravel(pp.willingToTravel)
        if (pp.travelExplanation) setTravelExplanation(pp.travelExplanation)
        if (dc.photo) setPhoto(dc.photo as UploadedMeta)
        if (dc.noc) setNoc(dc.noc as UploadedMeta)
        if (dc.recLetter) setRecLetter(dc.recLetter as UploadedMeta)
        if (dc.marklist) setMarklist(dc.marklist as UploadedMeta)
        if (dc.sop) setSop(dc.sop as UploadedMeta)
        if (dc.customDocs) setCustomDocs(dc.customDocs as Record<string, UploadedMeta | null>)
        if (typeof qu.motivation === 'string') setMotivation(qu.motivation)
        if (qu.prevExchange === 'Yes' || qu.prevExchange === 'No') setPrevExchange(qu.prevExchange)
        if (typeof qu.prevExchangeDetails === 'string') setPrevExchangeDetails(qu.prevExchangeDetails)
        if (qu.hasCommitments === 'Yes' || qu.hasCommitments === 'No') setHasCommitments(qu.hasCommitments)
        if (typeof qu.commitmentsDetails === 'string') setCommitmentsDetails(qu.commitmentsDetails)
        if (qu.complyConditions === 'Yes' || qu.complyConditions === 'No') setComplyConditions(qu.complyConditions)
        if (qu.customAnswers) setCustomAnswers(qu.customAnswers as Record<string, string>)
        if (em.emergencyName) setEmergencyName(em.emergencyName)
        if (em.emergencyRelation) setEmergencyRelation(em.emergencyRelation)
        if (em.emergencyContact) setEmergencyContact(em.emergencyContact)
        setAgreed(Boolean(dl.agreed))
        if (typeof dl.declName === 'string') setDeclName(dl.declName)
        if (typeof dl.declDate === 'string') setDeclDate(dl.declDate)
        if (typeof py.transactionRef === 'string') setTransactionRef(py.transactionRef)
        if (py.receipt) setPaymentReceipt(py.receipt as PaymentReceiptFile)
      })
  }, [editId, session?.user])

  function pickFile(
    file: File | null,
    setter: (v: UploadedMeta | null) => void,
    maxMb = 9,
    fieldKey?: string,
  ) {
    if (!file) return
    setError('')
    if (fieldKey) clearFieldError(fieldKey)
    if (file.size > maxMb * 1024 * 1024) {
      const msg = `${file.name} exceeds ${maxMb} MB limit.`
      if (fieldKey) setFieldErrors((p) => ({ ...p, [fieldKey]: msg }))
      else setError(msg)
      return
    }
    setter({ fileName: file.name, fileSize: file.size, file })
  }

  function exportSubmittedPdf(refNo: string) {
    downloadProgrammeFormPdf(`exchange-${refNo}`, 'Student Exchange Programme Application', refNo, [
      {
        heading: '1. Exchange Programme Selection',
        fields: [
          { label: 'Host University', value: selectedUniversity },
          { label: 'Intake / Academic Term', value: intakeTerm },
        ],
      },
      {
        heading: '2. Student & Academic Details',
        fields: [
          { label: 'Full Name', value: fullName },
          { label: 'Academic Level', value: academicLevel },
          { label: 'Institution', value: institution },
          { label: 'Programme / Department', value: programmeDept },
          { label: 'Current Semester', value: semester },
          { label: 'Exam Register Number', value: examRegNo },
          ...(academicLevel === 'PG'
            ? [{ label: 'PG Enrolment Number', value: pgEnrolmentNo }]
            : []),
          { label: 'Last Semester Percentage / CGPA', value: lastPercentage },
          { label: 'WhatsApp Number', value: whatsapp },
          { label: 'Academic Guide', value: `${guideName} (${guideContact})` },
        ],
      },
      {
        heading: '3. Passport & Travel Readiness',
        fields: [
          { label: 'Valid Passport', value: hasPassport },
          ...(hasPassport === 'Yes'
            ? [
                { label: 'Passport Number', value: passportNo },
                { label: 'Issue / Expiry', value: `${issueDate} to ${expiryDate}` },
                { label: 'Place / Country of Issue', value: issuePlace },
              ]
            : [
                { label: 'Passport Status', value: passportStatus },
                { label: 'Expected Availability', value: expectedPassportDate },
              ]),
          { label: 'Willing & Able to Travel', value: willingToTravel },
          ...(willingToTravel === 'No'
            ? [{ label: 'Explanation', value: travelExplanation }]
            : []),
        ],
      },
      {
        heading: '4. Uploaded Documents',
        fields: [
          { label: 'Student Photograph', value: photo?.fileName ?? '—' },
          { label: 'No Objection Certificate (NOC)', value: noc?.fileName ?? '—' },
          { label: 'Recommendation Letter', value: recLetter?.fileName ?? '—' },
          { label: 'Last Semester Marklist', value: marklist?.fileName ?? '—' },
          { label: 'Statement of Purpose (SOP)', value: sop?.fileName ?? '—' },
          ...(cfgRecord.config.customDocuments ?? []).map((d) => ({
            label: d.label,
            value: customDocs[d.id]?.fileName ?? '—',
          })),
        ],
      },
      {
        heading: '5. Additional Application Questions',
        fields: [
          { label: 'Motivation', value: motivation },
          {
            label: 'Previous Exchange',
            value: prevExchange === 'Yes' ? `Yes — ${prevExchangeDetails}` : 'No',
          },
          {
            label: 'Academic Commitments',
            value: hasCommitments === 'Yes' ? `Yes — ${commitmentsDetails}` : 'No',
          },
          { label: 'Comply with Host/DHIU Conditions', value: complyConditions },
          ...cfgRecord.config.customQuestions.map((q) => ({
            label: q.prompt,
            value: customAnswers[q.id] ?? '—',
          })),
        ],
      },
      {
        heading: '6. Emergency Contact',
        fields: [
          { label: 'Name', value: emergencyName },
          { label: 'Relationship', value: emergencyRelation },
          { label: 'Contact Number', value: emergencyContact },
        ],
      },
    ])
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (editLocked) {
      setError('This application has already been approved by admin and cannot be edited.')
      return
    }
    setError('')
    const errors: Record<string, string> = {}
    if (!photo) errors.photo = 'Student Photograph is required.'
    if (!noc) errors.noc = 'No Objection Certificate (NOC) is required.'
    if (!recLetter) errors.recLetter = 'Recommendation Letter is required.'
    if (!marklist) errors.marklist = 'Last Semester Marklist is required.'
    if (!sop) errors.sop = 'Statement of Purpose (SOP) is required.'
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
    if (!agreed) {
      errors.agreed = 'Please read and agree to the Applicant Declaration.'
    }
    setFieldErrors(errors)
    if (Object.keys(errors).length > 0) {
      return
    }
    setSubmitting(true)
    const refNo = editId && editRefNo
      ? editRefNo
      : `DHIU-EX-${new Date().getFullYear()}-${Math.random()
          .toString(36)
          .substring(2, 6)
          .toUpperCase()}`

    const formData = {
      selectedUniversity,
      intakeTerm,
      student: {
        fullName,
        academicLevel,
        institution,
        programmeDept,
        semester,
        examRegNo,
        pgEnrolmentNo: academicLevel === 'PG' ? pgEnrolmentNo : null,
        lastPercentage,
        whatsapp,
        guideName,
        guideContact,
      },
      passport: {
        hasPassport,
        passportNo,
        issueDate,
        expiryDate,
        issuePlace,
        passportStatus,
        expectedPassportDate,
        willingToTravel,
        travelExplanation,
      },
      documents: { photo, noc, recLetter, marklist, sop, customDocs },
      payment:
        cfgRecord.config.upiId?.trim() || cfgRecord.config.feeAmount?.trim()
          ? {
              feeAmount: cfgRecord.config.feeAmount ?? '',
              upiId: cfgRecord.config.upiId ?? '',
              transactionRef,
              receipt: paymentReceipt,
            }
          : null,
      questions: {
        motivation,
        prevExchange,
        prevExchangeDetails,
        hasCommitments,
        commitmentsDetails,
        complyConditions,
        customAnswers,
      },
      emergency: { emergencyName, emergencyRelation, emergencyContact },
      declaration: { agreed, declName, declDate },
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
            applicant_email: profile?.email ?? session?.user.email ?? '',
            intake_label: `${selectedUniversity} (${intakeTerm})`,
            form_data: uploadedFormData,
          })
          .eq('id', editId)
          .eq('applicant_id', session.user.id)
        if (updateError) throw updateError
      } else {
        const { error: submitError } = await supabase.from('programme_applications').insert({
          programme_type: 'exchange',
          reference_number: refNo,
          applicant_id: session?.user.id ?? null,
          applicant_name: fullName,
          applicant_email: profile?.email ?? session?.user.email ?? '',
          intake_label: `${selectedUniversity} (${intakeTerm})`,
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

  if (loadingCfg) {
    return (
      <div className="mx-auto max-w-4xl rounded-3xl border border-slate-100 bg-white p-8 text-sm text-slate-500">
        Loading Exchange Programme form…
      </div>
    )
  }

  if (!cfgRecord.is_open) {
    return (
      <div className="mx-auto max-w-3xl rounded-3xl border border-amber-200 bg-amber-50 p-8 text-sm text-amber-900">
        <h1 className="font-display text-xl font-bold">
          Academic Exchange Applications Closed
        </h1>
        <p className="mt-2">
          Applications for the Student Exchange Programme are currently closed by OGEA.
        </p>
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
          Your Student Exchange Programme application for <strong>{selectedUniversity}</strong> has
          been submitted successfully. Please retain your reference number and download a PDF copy
          for your records.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => exportSubmittedPdf(submittedRef)}
            className="inline-flex items-center gap-1.5 rounded-full bg-edu-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-edu-700"
          >
            <Download className="h-3.5 w-3.5" />
            Download Application PDF
          </button>
          <Link
            to={role === 'pg_student' ? '/pg/applications' : '/student/applications'}
            className="rounded-full border border-slate-200 px-5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            View My Applications
          </Link>
        </div>
      </div>
    )
  }

  const semOptions =
    academicLevel === 'UG'
      ? ['Semester 2', 'Semester 3', 'Semester 4', 'Semester 5']
      : ['Semester 2', 'Semester 3']

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="rounded-3xl bg-edu-700 p-6 text-white shadow-sm sm:p-8">
        <p className="text-xs font-bold uppercase tracking-wider text-edu-100">
          Darul Huda Islamic University · OGEA
        </p>
        <h1 className="mt-1 font-display text-2xl font-extrabold sm:text-3xl">
          Student Exchange Programme Application
        </h1>
        <p className="mt-2 text-sm text-edu-100">
          {cfgRecord.config.eligibilityNote} · Duration: {cfgRecord.config.duration}
          {cfgRecord.config.deadline ? ` · Deadline: ${cfgRecord.config.deadline}` : ''}
        </p>
      </div>

      {cfgRecord.config.circularText?.trim() && (
        <div className="flex flex-wrap items-center gap-3">
          <CircularModalButton
            buttonLabel="Academic Exchange Circular"
            title="Academic Exchange Circular"
            text={cfgRecord.config.circularText}
            requireAck
            acknowledged={circularAccepted}
            onAcknowledge={() => setCircularAccepted(true)}
            ackLabel="I have read and understood the Academic Exchange Circular and agree to abide by all the rules, regulations, and conditions of the programme."
          />
          {!circularAccepted && (
            <span className="text-xs font-medium text-amber-700">
              Please read and accept the circular to continue.
            </span>
          )}
        </div>
      )}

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

      {cfgRecord.config.circularText?.trim() && !circularAccepted ? (
        <div className="rounded-3xl border border-edu-100 bg-white p-6 text-center shadow-xs">
          <p className="text-sm font-semibold text-slate-800">
            Please read the Academic Exchange Circular and tick the acknowledgement box to continue.
          </p>
        </div>
      ) : (
      <form onSubmit={handleSubmit} className="space-y-6">
        {/* 1. Exchange Programme Selection */}
        <section className="space-y-4 rounded-3xl border border-slate-100 bg-white p-6 shadow-xs">
          <h2 className="font-display text-lg font-bold text-slate-900">
            1. Exchange Programme Selection
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-slate-700">
              Host University *
              <select
                required
                value={selectedUniversity}
                onChange={(e) => setSelectedUniversity(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-normal"
              >
                {cfgRecord.config.universities.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Application Intake / Academic Term *
              <input
                required
                value={intakeTerm}
                onChange={(e) => setIntakeTerm(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal"
              />
            </label>
          </div>
          {cfgRecord.config.benefitsNote && (
            <p className="text-xs text-slate-500">{cfgRecord.config.benefitsNote}</p>
          )}
        </section>

        {/* 2. Student and Academic Details */}
        <section className="space-y-4 rounded-3xl border border-slate-100 bg-white p-6 shadow-xs">
          <h2 className="font-display text-lg font-bold text-slate-900">
            2. Student and Academic Details
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-slate-700">
              Full Name (as in academic records &amp; passport) *
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Academic Level *
              <select
                value={academicLevel}
                onChange={(e) => {
                  const lvl = e.target.value as 'UG' | 'PG'
                  setAcademicLevel(lvl)
                  setSemester('Semester 2')
                }}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-normal"
              >
                <option value="UG">Undergraduate (UG)</option>
                <option value="PG">Postgraduate (PG)</option>
              </select>
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Current Institution *
              <select
                required
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-normal"
              >
                <option value="">Select Current Institution</option>
                {cfgRecord.config.institutions.map((inst) => (
                  <option key={inst} value={inst}>
                    {inst}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Academic Programme / Department *
              <select
                required
                value={programmeDept}
                onChange={(e) => setProgrammeDept(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-normal"
              >
                <option value="">Select Programme / Department</option>
                {cfgRecord.config.departments.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Current Semester *
              <select
                value={semester}
                onChange={(e) => setSemester(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-normal"
              >
                {semOptions.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Examination Register Number *
              <input
                required
                value={examRegNo}
                onChange={(e) => setExamRegNo(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal"
              />
            </label>
            {academicLevel === 'PG' && (
              <label className="block text-xs font-semibold text-slate-700">
                PG Enrolment Number *
                <input
                  required
                  value={pgEnrolmentNo}
                  onChange={(e) => setPgEnrolmentNo(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal"
                />
              </label>
            )}
            <label className="block text-xs font-semibold text-slate-700">
              Last Semester Percentage / CGPA *
              <input
                required
                value={lastPercentage}
                onChange={(e) => setLastPercentage(e.target.value)}
                placeholder="e.g. 84% or 8.5 CGPA (10-point)"
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Personal Contact Number (WhatsApp) *
              <input
                required
                type="tel"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Academic Guide Name *
              <input
                required
                value={guideName}
                onChange={(e) => setGuideName(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Academic Guide Contact Number *
              <input
                required
                type="tel"
                value={guideContact}
                onChange={(e) => setGuideContact(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal"
              />
            </label>
          </div>
        </section>

        {/* 3. Passport & Travel Readiness */}
        <section className="space-y-4 rounded-3xl border border-slate-100 bg-white p-6 shadow-xs">
          <h2 className="font-display text-lg font-bold text-slate-900">
            3. Passport and Travel Readiness
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-slate-700">
              Do you possess a valid passport? *
              <select
                value={hasPassport}
                onChange={(e) => setHasPassport(e.target.value as 'Yes' | 'No')}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-normal"
              >
                <option value="Yes">Yes</option>
                <option value="No">No</option>
              </select>
            </label>

            {hasPassport === 'Yes' ? (
              <>
                <label className="block text-xs font-semibold text-slate-700">
                  Passport Number *
                  <input
                    required
                    value={passportNo}
                    onChange={(e) => setPassportNo(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Date of Issue *
                  <input
                    type="date"
                    required
                    value={issueDate}
                    onChange={(e) => setIssueDate(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Date of Expiry *
                  <input
                    type="date"
                    required
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Place / Country of Issue *
                  <input
                    required
                    value={issuePlace}
                    onChange={(e) => setIssuePlace(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal"
                  />
                </label>
              </>
            ) : (
              <>
                <label className="block text-xs font-semibold text-slate-700">
                  Current Passport Status *
                  <select
                    value={passportStatus}
                    onChange={(e) => setPassportStatus(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-normal"
                  >
                    <option value="Not applied">Not applied</option>
                    <option value="Applied; awaiting issue">Applied; awaiting issue</option>
                    <option value="Appointment booked">Appointment booked</option>
                    <option value="Other">Other</option>
                  </select>
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Expected Date of Passport Availability
                  <input
                    type="date"
                    value={expectedPassportDate}
                    onChange={(e) => setExpectedPassportDate(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal"
                  />
                </label>
              </>
            )}

            <label className="block text-xs font-semibold text-slate-700">
              Willing and able to travel for the full exchange period? *
              <select
                value={willingToTravel}
                onChange={(e) => setWillingToTravel(e.target.value as 'Yes' | 'No')}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-normal"
              >
                <option value="Yes">Yes</option>
                <option value="No">No</option>
              </select>
            </label>

            {willingToTravel === 'No' && (
              <label className="block text-xs font-semibold text-slate-700">
                Please explain *
                <input
                  required
                  value={travelExplanation}
                  onChange={(e) => setTravelExplanation(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal"
                />
              </label>
            )}
          </div>
        </section>

        {/* 4. Required Document Uploads */}
        <section className="space-y-4 rounded-3xl border border-slate-100 bg-white p-6 shadow-xs">
          <h2 className="font-display text-lg font-bold text-slate-900">
            4. Required Document Uploads
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {(
              [
                ['photo', '1. Student Photograph *', 'JPG/PNG, max 6 MB', photo, setPhoto, 'image/png,image/jpeg', 6],
                ['noc', '2. No Objection Certificate (NOC) *', 'Signed by Principal/AA (PDF)', noc, setNoc, '.pdf,image/*', 9],
                ['recLetter', '3. Recommendation Letter *', 'Signed by Academic Guide (PDF)', recLetter, setRecLetter, '.pdf,image/*', 9],
                ['marklist', '4. Last Semester Marklist *', 'Official result sheet', marklist, setMarklist, '.pdf,image/*', 9],
                ['sop', '5. Statement of Purpose (SOP) *', 'Academic interests & goals (PDF)', sop, setSop, '.pdf,.doc,.docx', 9],
              ] as const
            ).map(([errKey, label, hint, val, setter, accept, maxMb]) => (
              <div key={label} className={fieldErrorClass(Boolean(fieldErrors[errKey]), 'rounded-2xl border border-slate-200 p-4')}>
                <p className="text-xs font-bold text-slate-900">{label}</p>
                <p className="mt-1 text-[11px] text-slate-500">{hint}</p>
                <label className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-edu-50 px-3.5 py-1.5 text-xs font-semibold text-edu-700 hover:bg-edu-100">
                  <Upload className="h-3.5 w-3.5" />
                  {val ? 'Replace' : 'Upload'}
                  <input
                    type="file"
                    accept={accept}
                    className="hidden"
                    onChange={(e) => pickFile(e.target.files?.[0] ?? null, setter, maxMb, errKey)}
                  />
                </label>
                {val && (
                  <p className="mt-2 truncate text-[11px] font-medium text-emerald-700">
                    ✓ {val.fileName}
                  </p>
                )}
                <FieldError message={fieldErrors[errKey]} />
              </div>
            ))}
            {(cfgRecord.config.customDocuments ?? []).map((docItem, idx) => {
              const val = customDocs[docItem.id] ?? null
              const customErrKey = `customDoc_${docItem.id}`
              return (
                <div key={docItem.id} className={fieldErrorClass(Boolean(fieldErrors[customErrKey]), 'rounded-2xl border border-slate-200 p-4')}>
                  <p className="text-xs font-bold text-slate-900">
                    {idx + 6}. {docItem.label} {docItem.required ? '*' : ''}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">{docItem.hint}</p>
                  <label className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-edu-50 px-3.5 py-1.5 text-xs font-semibold text-edu-700 hover:bg-edu-100">
                    <Upload className="h-3.5 w-3.5" />
                    {val ? 'Replace' : 'Upload'}
                    <input
                      type="file"
                      accept=".pdf,image/*"
                      className="hidden"
                      onChange={(e) =>
                        pickFile(
                          e.target.files?.[0] ?? null,
                          (meta) => setCustomDocs((p) => ({ ...p, [docItem.id]: meta })),
                          9,
                          customErrKey,
                        )
                      }
                    />
                  </label>
                  {val && (
                    <p className="mt-2 truncate text-[11px] font-medium text-emerald-700">
                      ✓ {val.fileName}
                    </p>
                  )}
                  <FieldError message={fieldErrors[customErrKey]} />
                </div>
              )
            })}
          </div>
        </section>

        {/* 5. Additional Application Questions */}
        <section className="space-y-4 rounded-3xl border border-slate-100 bg-white p-6 shadow-xs">
          <h2 className="font-display text-lg font-bold text-slate-900">
            5. Additional Application Questions
          </h2>
          <label className="block text-xs font-semibold text-slate-700">
            Why are you applying for this particular exchange programme? *
            <textarea
              required
              rows={3}
              value={motivation}
              onChange={(e) => setMotivation(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 text-sm font-normal"
            />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-slate-700">
              Previously participated in an exchange programme? *
              <select
                value={prevExchange}
                onChange={(e) => setPrevExchange(e.target.value as 'Yes' | 'No')}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-normal"
              >
                <option value="No">No</option>
                <option value="Yes">Yes</option>
              </select>
            </label>
            {prevExchange === 'Yes' && (
              <label className="block text-xs font-semibold text-slate-700">
                Programme, Host Institution, Country &amp; Year *
                <input
                  required
                  value={prevExchangeDetails}
                  onChange={(e) => setPrevExchangeDetails(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal"
                />
              </label>
            )}
            <label className="block text-xs font-semibold text-slate-700">
              Any academic/exam commitments during exchange period? *
              <select
                value={hasCommitments}
                onChange={(e) => setHasCommitments(e.target.value as 'Yes' | 'No')}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-normal"
              >
                <option value="No">No</option>
                <option value="Yes">Yes</option>
              </select>
            </label>
            {hasCommitments === 'Yes' && (
              <label className="block text-xs font-semibold text-slate-700">
                Details &amp; whether discussed with your institution *
                <input
                  required
                  value={commitmentsDetails}
                  onChange={(e) => setCommitmentsDetails(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal"
                />
              </label>
            )}
          </div>
          <label className="block max-w-md text-xs font-semibold text-slate-700">
            Prepared to comply with host university &amp; DHIU/OGEA requirements? *
            <select
              value={complyConditions}
              onChange={(e) => setComplyConditions(e.target.value as 'Yes' | 'No')}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-normal"
            >
              <option value="Yes">Yes</option>
              <option value="No">No</option>
            </select>
          </label>

          {cfgRecord.config.customQuestions.map((q) => (
            <label key={q.id} className="block text-xs font-semibold text-slate-700">
              {q.prompt} {q.required ? '*' : ''}
              <input
                required={q.required}
                value={customAnswers[q.id] ?? ''}
                onChange={(e) =>
                  setCustomAnswers((p) => ({ ...p, [q.id]: e.target.value }))
                }
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal"
              />
            </label>
          ))}
        </section>

        {/* 6. Emergency Contact */}
        <section className="space-y-4 rounded-3xl border border-slate-100 bg-white p-6 shadow-xs">
          <h2 className="font-display text-lg font-bold text-slate-900">6. Emergency Contact</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block text-xs font-semibold text-slate-700">
              Parent / Guardian / Emergency Contact *
              <input
                required
                value={emergencyName}
                onChange={(e) => setEmergencyName(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Relationship *
              <input
                required
                value={emergencyRelation}
                onChange={(e) => setEmergencyRelation(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Contact Number (with country code) *
              <input
                required
                type="tel"
                value={emergencyContact}
                onChange={(e) => setEmergencyContact(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal"
              />
            </label>
          </div>
        </section>

        {/* 7. Applicant Declaration */}
        <section className="space-y-4 rounded-3xl border border-slate-100 bg-white p-6 shadow-xs">
          <h2 className="font-display text-lg font-bold text-slate-900">
            7. Applicant Declaration
          </h2>
          <div>
            <label className="flex items-start gap-2.5 text-xs leading-relaxed text-slate-700">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(e) => {
                  setAgreed(e.target.checked)
                  clearFieldError('agreed')
                }}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-edu-600"
              />
              <span>
                I hereby declare that the information provided in this application and the documents
                uploaded are true and accurate to the best of my knowledge. I agree to comply with
                the rules, academic requirements, deadlines and conditions of DHIU/OGEA and the host
                university.
              </span>
            </label>
            <FieldError message={fieldErrors.agreed} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-slate-700">
              Applicant&apos;s Full Name *
              <input
                required
                value={declName}
                onChange={(e) => setDeclName(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Date *
              <input
                type="date"
                required
                value={declDate}
                onChange={(e) => setDeclDate(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal"
              />
            </label>
          </div>
        </section>

        <div>
          <PaymentUploadSection
            sectionTitle="Application Fee Payment"
            upiId={cfgRecord.config.upiId}
            feeAmount={cfgRecord.config.feeAmount}
            showUpload={cfgRecord.config.showPaymentUpload ?? true}
            transactionRef={transactionRef}
            onTransactionRefChange={setTransactionRef}
            receipt={paymentReceipt}
            onReceiptSelect={(file) => {
              if (!file) return
              clearFieldError('paymentReceipt')
              if (file.size > 9 * 1024 * 1024) {
                setFieldErrors((p) => ({ ...p, paymentReceipt: `${file.name} exceeds 9 MB limit.` }))
                return
              }
              setPaymentReceipt({ fileName: file.name, fileSize: file.size, file })
            }}
          />
          <FieldError message={fieldErrors.paymentReceipt} />
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={submitting}
            className="rounded-full bg-edu-600 px-6 py-3 text-xs font-semibold text-white shadow-sm hover:bg-edu-700 disabled:opacity-50"
          >
            {submitting ? 'Submitting Application…' : 'Submit Exchange Application'}
          </button>
        </div>
      </form>
      )}
    </div>
  )
}
