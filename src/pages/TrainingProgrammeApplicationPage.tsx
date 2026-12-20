import { cleanupProgrammeFiles, uploadProgrammeFiles } from '../services/documents/programmeDocuments'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CheckCircle2, Download, FileText, ShieldCheck, Upload } from 'lucide-react'
import { useAuth } from '../features/auth/AuthContext'
import { supabase } from '../lib/supabase/client'
import {
  DEFAULT_TRAINING_CONFIG,
  getTrainingProgrammes,
  loadProgrammeConfig,
  type ProgrammeConfigRecord,
  type TrainingFormConfig,
} from '../data/programmeFormsData'
import { downloadProgrammeFormPdf } from '../lib/utils/programmeFormPdf'
import { CircularModalButton } from '../components/common/CircularModalButton'
import { FieldError, fieldErrorClass } from '../components/common/FieldError'
import { PaymentUploadSection, type PaymentReceiptFile } from '../components/common/PaymentUploadSection'

const INTAKE_YEARS = [2026, 2027, 2028, 2029, 2030]

interface UploadedDocInfo {
  fileName: string
  fileSize: number
  mimeType?: string
  file?: File
  documentId?: string
}

export function TrainingProgrammeApplicationPage({
  programmeId: propProgrammeId,
}: {
  programmeId?: string
} = {}) {
  const { session, profile } = useAuth()
  const [searchParams] = useSearchParams()
  const targetId = propProgrammeId ?? searchParams.get('id') ?? ''
  const editId = searchParams.get('edit') ?? ''
  const [editRefNo, setEditRefNo] = useState('')
  const [editLocked, setEditLocked] = useState(false)
  const [cfgRecord, setCfgRecord] = useState<ProgrammeConfigRecord<TrainingFormConfig>>(
    DEFAULT_TRAINING_CONFIG,
  )
  const [intakeYear, setIntakeYear] = useState<number>(2027)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  function clearFieldError(key: string) {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  const programmes = getTrainingProgrammes(cfgRecord)
  const activeProgramme =
    programmes.find((p) => p.id === targetId) ?? programmes[0]

  useEffect(() => {
    void loadProgrammeConfig('training', DEFAULT_TRAINING_CONFIG).then((rec) => {
      setCfgRecord(rec)
      const list = getTrainingProgrammes(rec)
      const matched = list.find((p) => p.id === targetId) ?? list[0]
      setIntakeYear(matched.intakeYear)
    })
  }, [targetId])

  useEffect(() => {
    if (!editId || !supabase || !session?.user) return
    void supabase
      .from('training_programme_applications')
      .select('id,reference_number,intake_year,dhiu_programme,status,form_data')
      .eq('id', editId)
      .eq('applicant_id', session.user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (!data) return
        setEditRefNo(data.reference_number as string)
        if (['approved', 'selected'].includes(data.status as string)) {
          setEditLocked(true)
          setError('This application has already been approved by admin and cannot be edited.')
          return
        }
        const fd = (data.form_data ?? {}) as Record<string, unknown>
        const ps = (fd.personal ?? {}) as Record<string, string>
        const ct = (fd.contact ?? {}) as Record<string, string>
        const dh = (fd.dhiuData ?? {}) as Record<string, string>
        const pp = (fd.passport ?? {}) as Record<string, string>
        const dc = (fd.documents ?? {}) as Record<string, unknown>
        const dl = (fd.declaration ?? {}) as Record<string, unknown>
        const py = (fd.payment ?? {}) as Record<string, unknown>
        setAcceptedCircularIds((p) => ({ ...p, [activeProgramme.id]: true }))
        if (typeof fd.intakeYear === 'number') setIntakeYear(fd.intakeYear)
        if (ps.passportName) setPassportName(ps.passportName)
        if (ps.arabicName) setArabicName(ps.arabicName)
        if (ps.dob) setDob(ps.dob)
        if (ps.gender === 'Male' || ps.gender === 'Female') setGender(ps.gender)
        if (ps.maritalStatus === 'Married' || ps.maritalStatus === 'Single') setMaritalStatus(ps.maritalStatus)
        if (ps.nationality) setNationality(ps.nationality)
        if (ct.mobile) setMobile(ct.mobile)
        if (ct.whatsapp) setWhatsapp(ct.whatsapp)
        if (ct.email) setEmail(ct.email)
        if (ct.address) setAddress(ct.address)
        if (dh.dhiuProgramme === 'Hudawi' || dh.dhiuProgramme === 'Zahrawiyya') setDhiuProgramme(dh.dhiuProgramme)
        if (dh.completionYear) setCompletionYear(dh.completionYear)
        if (dh.batch) setBatch(dh.batch)
        if (dh.currentlyWorking === 'Yes' || dh.currentlyWorking === 'No') setCurrentlyWorking(dh.currentlyWorking)
        if (dh.workDetails) setWorkDetails(dh.workDetails)
        if (pp.hasValidPassport === 'Yes' || pp.hasValidPassport === 'No') setHasValidPassport(pp.hasValidPassport)
        if (pp.passportNumber) setPassportNumber(pp.passportNumber)
        if (pp.passportIssueDate) setPassportIssueDate(pp.passportIssueDate)
        if (pp.passportExpiryDate) setPassportExpiryDate(pp.passportExpiryDate)
        if (pp.passportRemainsValid === 'Yes' || pp.passportRemainsValid === 'No') setPassportRemainsValid(pp.passportRemainsValid)
        if (pp.readyBeforeOct31 === 'Yes' || pp.readyBeforeOct31 === 'No') setReadyBeforeOct31(pp.readyBeforeOct31)
        if (dc.photo) setPhotoDoc(dc.photo as UploadedDocInfo)
        if (dc.arabicCv) setArabicCvDoc(dc.arabicCv as UploadedDocInfo)
        if (dc.marklist) setMarklistDoc(dc.marklist as UploadedDocInfo)
        if (dc.customDocs) setCustomDocs(dc.customDocs as Record<string, UploadedDocInfo | null>)
        setAgreed(Boolean(dl.agreed))
        if (typeof dl.declarationName === 'string') setDeclarationName(dl.declarationName)
        if (typeof dl.declarationDate === 'string') setDeclarationDate(dl.declarationDate)
        if (typeof py.transactionRef === 'string') setTransactionRef(py.transactionRef)
        if (py.receipt) setPaymentReceipt(py.receipt as PaymentReceiptFile)
      })
  }, [editId, session?.user])

  const BATCH_OPTIONS = Array.from(
    { length: Math.max(1, activeProgramme.maxBatch || 30) },
    (_, i) => `Batch ${i + 1}`,
  )
  const intakeYearOptions = Array.from(
    new Set([activeProgramme.intakeYear, ...INTAKE_YEARS]),
  ).sort((a, b) => a - b)

  // Section 2: Personal Details
  const [passportName, setPassportName] = useState(profile?.full_name ?? '')
  const [arabicName, setArabicName] = useState('')
  const [dob, setDob] = useState('')
  const [gender, setGender] = useState<'Male' | 'Female' | ''>('')
  const [maritalStatus, setMaritalStatus] = useState<'Married' | 'Single' | ''>('')
  const [nationality, setNationality] = useState('India')

  // Section 3: Contact Information
  const [mobile, setMobile] = useState(profile?.phone ?? '+91 ')
  const [whatsapp, setWhatsapp] = useState('+91 ')
  const [email, setEmail] = useState(profile?.email ?? '')
  const [address, setAddress] = useState('')

  // Section 4: DHIU Data & Employment Status
  const [dhiuProgramme, setDhiuProgramme] = useState<'Hudawi' | 'Zahrawiyya'>('Hudawi')
  const [completionYear, setCompletionYear] = useState('')
  const [batch, setBatch] = useState('Batch 1')
  const [currentlyWorking, setCurrentlyWorking] = useState<'Yes' | 'No'>('No')
  const [workDetails, setWorkDetails] = useState('')

  // Section 5: Passport Details
  const [hasValidPassport, setHasValidPassport] = useState<'Yes' | 'No'>('Yes')
  const [passportNumber, setPassportNumber] = useState('')
  const [passportIssueDate, setPassportIssueDate] = useState('')
  const [passportExpiryDate, setPassportExpiryDate] = useState('')
  const [passportRemainsValid, setPassportRemainsValid] = useState<'Yes' | 'No'>('Yes')
  const [readyBeforeOct31, setReadyBeforeOct31] = useState<'Yes' | 'No'>('Yes')

  // Section 6: Documents
  const [photoDoc, setPhotoDoc] = useState<UploadedDocInfo | null>(null)
  const [arabicCvDoc, setArabicCvDoc] = useState<UploadedDocInfo | null>(null)
  const [marklistDoc, setMarklistDoc] = useState<UploadedDocInfo | null>(null)
  const [customDocs, setCustomDocs] = useState<Record<string, UploadedDocInfo | null>>({})
  const [transactionRef, setTransactionRef] = useState('')
  const [paymentReceipt, setPaymentReceipt] = useState<PaymentReceiptFile | null>(null)

  // Declaration
  const [agreed, setAgreed] = useState(false)
  const [declarationName, setDeclarationName] = useState('')
  const [declarationDate, setDeclarationDate] = useState(
    new Date().toISOString().slice(0, 10),
  )

  const [submitting, setSubmitting] = useState(false)
  const [acceptedCircularIds, setAcceptedCircularIds] = useState<Record<string, boolean>>({})
  const [error, setError] = useState('')
  const [submittedRef, setSubmittedRef] = useState<string | null>(null)

  function handleFileSelect(
    file: File | null,
    kind: 'photo' | 'arabic_cv' | 'marklist' | 'signature',
  ) {
    if (!file) return
    setError('')
    clearFieldError(kind)
    const maxBytes = kind === 'photo' || kind === 'signature' ? 5 * 1024 * 1024 : 9 * 1024 * 1024
    if (file.size > maxBytes) {
      setFieldErrors((p) => ({
        ...p,
        [kind]: `${file.name} exceeds the maximum size limit (${kind === 'photo' || kind === 'signature' ? '5 MB' : '9 MB'}).`,
      }))
      return
    }
    if (kind === 'arabic_cv' && file.type !== 'application/pdf') {
      setFieldErrors((p) => ({
        ...p,
        [kind]: 'CV in Arabic must be uploaded in PDF format.',
      }))
      return
    }
    const info: UploadedDocInfo = {
      fileName: file.name,
      fileSize: file.size,
      mimeType: file.type,
      file,
    }
    if (kind === 'photo') setPhotoDoc(info)
    else if (kind === 'arabic_cv') setArabicCvDoc(info)
    else setMarklistDoc(info)
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (editLocked) {
      setError('This application has already been approved by admin and cannot be edited.')
      return
    }
    setError('')
    const errors: Record<string, string> = {}

    if (!photoDoc) errors.photo = 'Photograph is required.'
    if (!arabicCvDoc) errors.arabic_cv = 'CV in Arabic (PDF) is required.'
    if (!marklistDoc) errors.marklist = 'Academic Marklist is required.'
    for (const d of activeProgramme.customDocuments ?? []) {
      if (d.required && !customDocs[d.id]) {
        errors[`customDoc_${d.id}`] = `Please upload ${d.label}.`
      }
    }
    const hasPayment = Boolean(activeProgramme.upiId?.trim() || activeProgramme.feeAmount?.trim())
    const requireReceipt = hasPayment && (activeProgramme.showPaymentUpload ?? true)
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
    const refNumber = editId && editRefNo
      ? editRefNo
      : `DHIU-M6-${intakeYear}-${crypto.randomUUID().slice(0, 4).toUpperCase()}`

    const formData = {
      intakeYear,
      personal: { passportName, arabicName, dob, gender, maritalStatus, nationality },
      contact: { mobile, whatsapp, email, address },
      dhiuData: {
        dhiuProgramme,
        completionYear,
        batch,
        currentlyWorking,
        workDetails: currentlyWorking === 'Yes' ? workDetails : '',
      },
      passport: {
        hasValidPassport,
        ...(hasValidPassport === 'Yes'
          ? { passportNumber, passportIssueDate, passportExpiryDate, passportRemainsValid }
          : { readyBeforeOct31 }),
      },
      documents: {
        photo: photoDoc,
        arabicCv: arabicCvDoc,
        marklist: marklistDoc,
        marklistLabel:
          dhiuProgramme === 'Hudawi' ? 'DHIU PG Marklist' : 'Zahrawiyya Degree Marklist',
        customDocs,
      },
      payment:
        activeProgramme.upiId?.trim() || activeProgramme.feeAmount?.trim()
          ? {
              feeAmount: activeProgramme.feeAmount ?? '',
              upiId: activeProgramme.upiId ?? '',
              transactionRef,
              receipt: paymentReceipt,
            }
          : null,
      declaration: { agreed, declarationName, declarationDate },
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
          .from('training_programme_applications')
          .update({
            intake_year: intakeYear,
            dhiu_programme: dhiuProgramme,
            applicant_name: passportName,
            applicant_email: email,
            form_data: uploadedFormData,
          })
          .eq('id', editId)
          .eq('applicant_id', session.user.id)
        if (updateError) throw updateError
      } else {
        const { error: submitError } = await supabase.from('training_programme_applications').insert({
          reference_number: refNumber,
          applicant_id: session?.user.id ?? null,
          intake_year: intakeYear,
          dhiu_programme: dhiuProgramme,
          applicant_name: passportName,
          applicant_email: email,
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

    setSubmittedRef(refNumber)
    setSubmitting(false)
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
          Your application for the One-Year Training Programme at Mohammed VI Institute, Morocco,
          has been submitted successfully. Please retain your application reference number. The
          Office of Guidance and Extension Activities (OGEA) will communicate any further
          instructions, verification requirements or selection updates through the contact details
          provided in your application.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() =>
              downloadProgrammeFormPdf(
                `training-${submittedRef}`,
                cfgRecord.config.title,
                submittedRef,
                [
                  {
                    heading: '1. Personal Details',
                    fields: [
                      { label: 'Intake Year', value: String(intakeYear) },
                      { label: 'Name as in Passport', value: passportName },
                      { label: 'Name in Arabic', value: arabicName },
                      { label: 'Date of Birth', value: dob },
                      { label: 'Gender / Marital Status', value: `${gender} / ${maritalStatus}` },
                      { label: 'Nationality', value: nationality },
                    ],
                  },
                  {
                    heading: '2. Contact & DHIU Data',
                    fields: [
                      { label: 'Mobile / WhatsApp', value: `${mobile} / ${whatsapp}` },
                      { label: 'Email', value: email },
                      { label: 'Full Address', value: address },
                      { label: 'DHIU Programme & Batch', value: `${dhiuProgramme} — ${batch}` },
                      { label: 'Completion Year', value: completionYear },
                      {
                        label: 'Currently Working',
                        value: currentlyWorking === 'Yes' ? `Yes — ${workDetails}` : 'No',
                      },
                    ],
                  },
                  {
                    heading: '3. Passport & Documents',
                    fields: [
                      { label: 'Valid Passport', value: hasValidPassport },
                      { label: 'Photograph', value: photoDoc?.fileName ?? '—' },
                      { label: 'Arabic CV', value: arabicCvDoc?.fileName ?? '—' },
                      { label: 'Marklist', value: marklistDoc?.fileName ?? '—' },
                      ...(activeProgramme.customDocuments ?? []).map((d) => ({
                        label: d.label,
                        value: customDocs[d.id]?.fileName ?? '—',
                      })),
                    ],
                  },
                ],
              )
            }
            className="inline-flex items-center gap-1.5 rounded-full bg-edu-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-edu-700"
          >
            <Download className="h-3.5 w-3.5" />
            Download Application PDF
          </button>
          <Link
            to="/hudawi/dora"
            className="rounded-full border border-slate-200 px-5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Back to Programmes
          </Link>
        </div>
      </div>
    )
  }

  if (!activeProgramme.isOpen) {
    return (
      <div className="mx-auto max-w-3xl rounded-3xl border border-amber-200 bg-amber-50 p-8 text-sm text-amber-900">
        <h1 className="font-display text-xl font-bold">{activeProgramme.title}</h1>
        <p className="mt-2">
          Applications for this programme are currently closed by OGEA.
        </p>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Header */}
      <div className="rounded-3xl bg-edu-700 p-6 text-white shadow-sm sm:p-8">
        <p className="text-xs font-bold uppercase tracking-wider text-edu-100">
          Darul Huda Islamic University · Common Application
        </p>
        <h1 className="mt-1 font-display text-2xl font-extrabold sm:text-3xl">
          {activeProgramme.title}
        </h1>
        <p className="mt-2 text-sm text-edu-100">
          {activeProgramme.instructions}
        </p>
      </div>

      {activeProgramme.circularText?.trim() && (
        <div className="flex flex-wrap items-center gap-3">
          <CircularModalButton
            buttonLabel="Programme Circular"
            title={`${activeProgramme.title} — Circular`}
            text={activeProgramme.circularText}
            requireAck
            acknowledged={Boolean(acceptedCircularIds[activeProgramme.id])}
            onAcknowledge={() =>
              setAcceptedCircularIds((prev) => ({ ...prev, [activeProgramme.id]: true }))
            }
            ackLabel="I have read and understood the Programme Circular and agree to abide by all the rules, regulations, and conditions of the programme."
          />
          {!acceptedCircularIds[activeProgramme.id] && (
            <span className="text-xs font-medium text-amber-700">
              Please read and accept the circular to continue.
            </span>
          )}
        </div>
      )}

      {/* Privacy Notice */}
      <div className="flex items-start gap-3 rounded-2xl border border-edu-100 bg-edu-50/60 p-4 text-xs text-slate-700">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-edu-600" />
        <p>
          <strong>Privacy Notice:</strong> Personal details, passport information, and uploaded
          documents are collected solely for administering the One-Year Training Programme at
          Mohammed VI Institute, Morocco, and are accessible only to authorised OGEA/DHIU personnel.
        </p>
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

      {activeProgramme.circularText?.trim() && !acceptedCircularIds[activeProgramme.id] ? (
        <div className="rounded-3xl border border-edu-100 bg-white p-6 text-center shadow-xs">
          <p className="text-sm font-semibold text-slate-800">
            Please read the Programme Circular and tick the acknowledgement box to continue.
          </p>
        </div>
      ) : (
      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Section 1: Programme Information */}
        <section className="space-y-4 rounded-3xl border border-slate-100 bg-white p-6 shadow-xs">
          <h2 className="font-display text-lg font-bold text-slate-900">
            1. Programme Information
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-slate-700">
              Intake Year *
              <select
                value={intakeYear}
                onChange={(e) => setIntakeYear(Number(e.target.value))}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-normal"
              >
                {intakeYearOptions.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="text-xs text-slate-500">
            Complete all mandatory fields carefully. Enter names exactly as shown in your passport
            and upload clear, readable copies of the requested documents.
          </p>
        </section>

        {/* Section 2: Personal Details */}
        <section className="space-y-4 rounded-3xl border border-slate-100 bg-white p-6 shadow-xs">
          <h2 className="font-display text-lg font-bold text-slate-900">2. Personal Details</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-slate-700">
              Name as in Passport *
              <input
                required
                value={passportName}
                onChange={(e) => setPassportName(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Name in Arabic (as in Passport) *
              <input
                required
                dir="rtl"
                value={arabicName}
                onChange={(e) => setArabicName(e.target.value)}
                placeholder="الاسم كما في جواز السفر"
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Date of Birth *
              <input
                type="date"
                required
                value={dob}
                onChange={(e) => setDob(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Gender *
              <select
                required
                value={gender}
                onChange={(e) => setGender(e.target.value as 'Male' | 'Female')}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-normal"
              >
                <option value="">Select gender</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
              </select>
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Marital Status *
              <select
                required
                value={maritalStatus}
                onChange={(e) => setMaritalStatus(e.target.value as 'Married' | 'Single')}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-normal"
              >
                <option value="">Select status</option>
                <option value="Single">Single</option>
                <option value="Married">Married</option>
              </select>
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Nationality *
              <input
                required
                value={nationality}
                onChange={(e) => setNationality(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal"
              />
            </label>
          </div>
        </section>

        {/* Section 3: Contact Information */}
        <section className="space-y-4 rounded-3xl border border-slate-100 bg-white p-6 shadow-xs">
          <h2 className="font-display text-lg font-bold text-slate-900">
            3. Contact Information
          </h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block text-xs font-semibold text-slate-700">
              Mobile Number (with country code) *
              <input
                type="tel"
                required
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="+91 9876543210"
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              WhatsApp Number (with country code) *
              <input
                type="tel"
                required
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="+91 9876543210"
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Email Address *
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal"
              />
            </label>
          </div>
          <label className="block text-xs font-semibold text-slate-700">
            Full Address (Father&apos;s Name, Place, Post Office, District &amp; PIN code) *
            <textarea
              required
              rows={3}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="S/O / D/O ..., House Name, Place, PO, District, PIN Code"
              className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 text-sm font-normal"
            />
          </label>
        </section>

        {/* Section 4: DHIU Data & Employment Status */}
        <section className="space-y-4 rounded-3xl border border-slate-100 bg-white p-6 shadow-xs">
          <h2 className="font-display text-lg font-bold text-slate-900">
            4. DHIU Data &amp; Employment Status
          </h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block text-xs font-semibold text-slate-700">
              DHIU Programme *
              <select
                value={dhiuProgramme}
                onChange={(e) => setDhiuProgramme(e.target.value as 'Hudawi' | 'Zahrawiyya')}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-normal"
              >
                <option value="Hudawi">Hudawi</option>
                <option value="Zahrawiyya">Zahrawiyya</option>
              </select>
            </label>

            <label className="block text-xs font-semibold text-slate-700">
              {dhiuProgramme === 'Hudawi'
                ? 'Year of Postgraduate Degree Completion (DHIU) *'
                : 'Year of Degree Completion (Zahrawiyya) *'}
              <input
                type="number"
                required
                min={1990}
                max={2035}
                value={completionYear}
                onChange={(e) => setCompletionYear(e.target.value)}
                placeholder="e.g. 2026"
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal"
              />
            </label>

            <label className="block text-xs font-semibold text-slate-700">
              {dhiuProgramme === 'Hudawi' ? 'DHIU Batch *' : 'Zahrawiyya Batch *'}
              <select
                value={batch}
                onChange={(e) => setBatch(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-normal"
              >
                {BATCH_OPTIONS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-slate-700">
              Are you currently working? *
              <select
                value={currentlyWorking}
                onChange={(e) => setCurrentlyWorking(e.target.value as 'Yes' | 'No')}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-normal"
              >
                <option value="No">No</option>
                <option value="Yes">Yes</option>
              </select>
            </label>

            {currentlyWorking === 'Yes' && (
              <label className="block text-xs font-semibold text-slate-700">
                Organisation and Designation *
                <input
                  required
                  value={workDetails}
                  onChange={(e) => setWorkDetails(e.target.value)}
                  placeholder="Organisation name & your designation"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal"
                />
              </label>
            )}
          </div>
        </section>

        {/* Section 5: Passport Details */}
        <section className="space-y-4 rounded-3xl border border-slate-100 bg-white p-6 shadow-xs">
          <h2 className="font-display text-lg font-bold text-slate-900">5. Passport Details</h2>
          <label className="block max-w-xs text-xs font-semibold text-slate-700">
            Do you currently have a valid passport? *
            <select
              value={hasValidPassport}
              onChange={(e) => setHasValidPassport(e.target.value as 'Yes' | 'No')}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-normal"
            >
              <option value="Yes">Yes</option>
              <option value="No">No</option>
            </select>
          </label>

          {hasValidPassport === 'Yes' ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-slate-700">
                Passport Number *
                <input
                  required
                  value={passportNumber}
                  onChange={(e) => setPassportNumber(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal"
                />
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                Date of Issue *
                <input
                  type="date"
                  required
                  value={passportIssueDate}
                  onChange={(e) => setPassportIssueDate(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal"
                />
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                Date of Expiry *
                <input
                  type="date"
                  required
                  value={passportExpiryDate}
                  onChange={(e) => setPassportExpiryDate(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal"
                />
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                Will it remain valid for the required period of the programme &amp; travel? *
                <select
                  value={passportRemainsValid}
                  onChange={(e) => setPassportRemainsValid(e.target.value as 'Yes' | 'No')}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-normal"
                >
                  <option value="Yes">Yes</option>
                  <option value="No">No</option>
                </select>
              </label>
            </div>
          ) : (
            <label className="block max-w-md text-xs font-semibold text-slate-700">
              Are you ready to obtain a new passport immediately before October 31, {intakeYear}? *
              <select
                value={readyBeforeOct31}
                onChange={(e) => setReadyBeforeOct31(e.target.value as 'Yes' | 'No')}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-normal"
              >
                <option value="Yes">Yes</option>
                <option value="No">No</option>
              </select>
            </label>
          )}
        </section>

        {/* Section 6: Documents to be Uploaded */}
        <section className="space-y-4 rounded-3xl border border-slate-100 bg-white p-6 shadow-xs">
          <h2 className="font-display text-lg font-bold text-slate-900">
            6. Documents to be Uploaded
          </h2>
          <div className="grid gap-4 sm:grid-cols-3">
            {/* Photograph */}
            <div className={fieldErrorClass(Boolean(fieldErrors.photo), 'rounded-2xl border border-slate-200 p-4')}>
              <p className="text-xs font-bold text-slate-900">1. Photograph *</p>
              <p className="mt-1 text-[11px] text-slate-500">JPG/PNG, max 5 MB.</p>
              <label className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-edu-50 px-3.5 py-1.5 text-xs font-semibold text-edu-700 hover:bg-edu-100">
                <Upload className="h-3.5 w-3.5" />
                {photoDoc ? 'Replace Photo' : 'Upload Photo'}
                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  className="hidden"
                  onChange={(e) => handleFileSelect(e.target.files?.[0] ?? null, 'photo')}
                />
              </label>
              {photoDoc && (
                <p className="mt-2 truncate text-[11px] font-medium text-emerald-700">
                  ✓ {photoDoc.fileName}
                </p>
              )}
              <FieldError message={fieldErrors.photo} />
            </div>

            {/* Arabic CV */}
            <div className={fieldErrorClass(Boolean(fieldErrors.arabic_cv), 'rounded-2xl border border-slate-200 p-4')}>
              <p className="text-xs font-bold text-slate-900">2. CV in Arabic *</p>
              <p className="mt-1 text-[11px] text-slate-500">PDF format only, max 9 MB.</p>
              <label className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-edu-50 px-3.5 py-1.5 text-xs font-semibold text-edu-700 hover:bg-edu-100">
                <FileText className="h-3.5 w-3.5" />
                {arabicCvDoc ? 'Replace PDF' : 'Upload Arabic CV'}
                <input
                  type="file"
                  accept="application/pdf"
                  className="hidden"
                  onChange={(e) => handleFileSelect(e.target.files?.[0] ?? null, 'arabic_cv')}
                />
              </label>
              {arabicCvDoc && (
                <p className="mt-2 truncate text-[11px] font-medium text-emerald-700">
                  ✓ {arabicCvDoc.fileName}
                </p>
              )}
              <FieldError message={fieldErrors.arabic_cv} />
            </div>

            {/* Academic Marklist */}
            <div className={fieldErrorClass(Boolean(fieldErrors.marklist), 'rounded-2xl border border-slate-200 p-4')}>
              <p className="text-xs font-bold text-slate-900">
                3. {dhiuProgramme === 'Hudawi' ? 'DHIU PG Marklist *' : 'Zahrawiyya Degree Marklist *'}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">PDF/Image, max 9 MB.</p>
              <label className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-edu-50 px-3.5 py-1.5 text-xs font-semibold text-edu-700 hover:bg-edu-100">
                <Upload className="h-3.5 w-3.5" />
                {marklistDoc ? 'Replace Marklist' : 'Upload Marklist'}
                <input
                  type="file"
                  accept="application/pdf,image/png,image/jpeg"
                  className="hidden"
                  onChange={(e) => handleFileSelect(e.target.files?.[0] ?? null, 'marklist')}
                />
              </label>
              {marklistDoc && (
                <p className="mt-2 truncate text-[11px] font-medium text-emerald-700">
                  ✓ {marklistDoc.fileName}
                </p>
              )}
              <FieldError message={fieldErrors.marklist} />
            </div>
            {(activeProgramme.customDocuments ?? []).map((docItem, idx) => {
              const val = customDocs[docItem.id] ?? null
              const customErrKey = `customDoc_${docItem.id}`
              return (
                <div key={docItem.id} className={fieldErrorClass(Boolean(fieldErrors[customErrKey]), 'rounded-2xl border border-slate-200 p-4')}>
                  <p className="text-xs font-bold text-slate-900">
                    {idx + 4}. {docItem.label} {docItem.required ? '*' : ''}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">{docItem.hint}</p>
                  <label className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-edu-50 px-3.5 py-1.5 text-xs font-semibold text-edu-700 hover:bg-edu-100">
                    <Upload className="h-3.5 w-3.5" />
                    {val ? 'Replace PDF' : 'Upload PDF'}
                    <input
                      type="file"
                      accept={docItem.pdfOnly ? 'application/pdf' : 'application/pdf,image/png,image/jpeg'}
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0] ?? null
                        if (!file) return
                        setError('')
                        clearFieldError(customErrKey)
                        if (file.size > 9 * 1024 * 1024) {
                          setFieldErrors((p) => ({ ...p, [customErrKey]: `${file.name} exceeds 9 MB limit.` }))
                          return
                        }
                        if (docItem.pdfOnly && file.type !== 'application/pdf') {
                          setFieldErrors((p) => ({ ...p, [customErrKey]: `${docItem.label} must be a PDF file.` }))
                          return
                        }
                        setCustomDocs((p) => ({
                          ...p,
                          [docItem.id]: {
                            fileName: file.name,
                            fileSize: file.size,
                            mimeType: file.type,
                            file,
                          },
                        }))
                      }}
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

        {/* Applicant Declaration */}
        <section className="space-y-4 rounded-3xl border border-slate-100 bg-white p-6 shadow-xs">
          <h2 className="font-display text-lg font-bold text-slate-900">
            Applicant Declaration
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
                I declare that the information provided in this application is true and complete to
                the best of my knowledge. I understand that the information and documents submitted
                may be verified by DHIU/OGEA and that submission of this application does not
                automatically guarantee selection for the One-Year Training Programme at Mohammed VI
                Institute, Morocco.
              </span>
            </label>
            <FieldError message={fieldErrors.agreed} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-slate-700">
              Applicant&apos;s Name *
              <input
                required
                value={declarationName}
                onChange={(e) => setDeclarationName(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Date *
              <input
                type="date"
                required
                value={declarationDate}
                onChange={(e) => setDeclarationDate(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal"
              />
            </label>
          </div>
        </section>

        <div>
          <PaymentUploadSection
            sectionTitle="Application Fee Payment"
            upiId={activeProgramme.upiId}
            feeAmount={activeProgramme.feeAmount}
            showUpload={activeProgramme.showPaymentUpload ?? true}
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
            {submitting ? 'Submitting Application…' : 'Submit Common Application'}
          </button>
        </div>
      </form>
      )}
    </div>
  )
}
