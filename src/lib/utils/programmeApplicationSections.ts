import type { ProgrammePdfSection } from './programmeFormPdf'

type AnyRecord = Record<string, unknown>

function str(val: unknown): string {
  if (val === null || val === undefined || val === '') return '—'
  if (typeof val === 'boolean') return val ? 'Yes' : 'No'
  if (typeof val === 'string' || typeof val === 'number') return String(val)
  if (typeof val === 'object') {
    const obj = val as AnyRecord
    if (typeof obj.fileName === 'string') return obj.fileName
  }
  return JSON.stringify(val)
}

function asObj(val: unknown): AnyRecord {
  return val && typeof val === 'object' && !Array.isArray(val) ? (val as AnyRecord) : {}
}

export function getProgrammeDisplayTitle(programmeType: 'exchange' | 'idsp' | 'training'): string {
  if (programmeType === 'idsp') return 'Intra-Departmental Student Exchange Programme (IDSEP)'
  if (programmeType === 'exchange') return 'Student Exchange Programme'
  return 'One-Year Training Programme (Morocco)'
}

export function buildProgrammeSections(
  programmeType: 'exchange' | 'idsp' | 'training',
  formData: unknown,
  extra?: {
    allocatedInstitution?: string | null
    allocatedDepartment?: string | null
    status?: string
    internalNotes?: string | null
  },
): ProgrammePdfSection[] {
  const data = asObj(formData)
  const sections: ProgrammePdfSection[] = []

  if (programmeType === 'idsp') {
    const student = asObj(data.student)
    const academic = asObj(data.academic)
    const pref = asObj(data.preferences)
    const docs = asObj(data.documents)
    const payment = asObj(data.payment)

    sections.push({
      heading: 'Section 1 – Student Details',
      fields: [
        { label: 'Full Name', value: str(student.fullName) },
        { label: 'Admission No', value: str(student.admissionNo) },
        { label: 'Exam Register No', value: str(student.examRegNo) },
        { label: 'Contact Number', value: str(student.contactNo) },
        { label: 'Personal Email', value: str(student.personalEmail) },
      ],
    })
    sections.push({
      heading: 'Section 2 – Home Institution & Academic Details',
      fields: [
        { label: 'Home Institution', value: str(academic.homeInstitution) },
        { label: 'Department', value: str(academic.department) },
        { label: 'Current Semester', value: str(academic.currentSemester) },
        { label: 'Percentage (Previous Year)', value: str(academic.percentage) },
        { label: 'Achievements', value: str(academic.achievements) },
      ],
    })
    sections.push({
      heading: 'Section 3 – Exchange Preferences & Motivation',
      fields: [
        { label: '1st Host Preference', value: str(pref.pref1) },
        { label: '2nd Host Preference', value: str(pref.pref2) },
        { label: '3rd Host Preference', value: str(pref.pref3) },
        { label: 'Preferred Department', value: str(pref.preferredDept) },
        { label: 'Allocation Flexibility', value: str(pref.allocationFlexibility) },
        {
          label: 'Academic Motivation',
          value: pref.motivationMode === 'pdf' ? str(pref.motivationPdf) : str(pref.motivationText),
        },
      ],
    })
    sections.push({
      heading: 'Section 4 – Uploaded Documents',
      fields: [
        { label: 'Previous Year Mark List', value: str(docs.prevYearMarklist) },
        { label: 'Previous Semester Mark List', value: str(docs.prevSemMarklist) },
        { label: 'No Objection Certificate (NOC)', value: str(docs.nocFile) },
        { label: 'Last Semester Marklist', value: str(docs.lastSemMarklist) },
        { label: 'Statement of Purpose (SOP)', value: str(docs.sopFile) },
      ],
    })
    if (Object.keys(payment).length > 0) {
      sections.push({
        heading: 'Section 5 – Fee Payment',
        fields: [
          { label: 'Fee Amount', value: str(payment.feeAmount) },
          { label: 'Transaction Reference', value: str(payment.transactionRef) },
          { label: 'Payment Receipt', value: str(payment.receipt) },
        ],
      })
    }
  } else if (programmeType === 'exchange') {
    const student = asObj(data.student)
    const passport = asObj(data.passport)
    const docs = asObj(data.documents)
    const q = asObj(data.questions)
    const emergency = asObj(data.emergency)
    const payment = asObj(data.payment)

    sections.push({
      heading: '1. Exchange Programme Selection',
      fields: [
        { label: 'Host University', value: str(data.selectedUniversity) },
        { label: 'Intake / Academic Term', value: str(data.intakeTerm) },
      ],
    })
    sections.push({
      heading: '2. Student & Academic Details',
      fields: [
        { label: 'Full Name', value: str(student.fullName) },
        { label: 'Academic Level', value: str(student.academicLevel) },
        { label: 'Institution', value: str(student.institution) },
        { label: 'Programme / Department', value: str(student.programmeDept) },
        { label: 'Current Semester', value: str(student.semester) },
        { label: 'Exam Register No', value: str(student.examRegNo) },
        ...(student.pgEnrolmentNo
          ? [{ label: 'PG Enrolment No', value: str(student.pgEnrolmentNo) }]
          : []),
        { label: 'Last Percentage / CGPA', value: str(student.lastPercentage) },
        { label: 'WhatsApp Number', value: str(student.whatsapp) },
        {
          label: 'Academic Guide',
          value: `${str(student.guideName)} (${str(student.guideContact)})`,
        },
      ],
    })
    sections.push({
      heading: '3. Passport & Travel Readiness',
      fields: [
        { label: 'Valid Passport', value: str(passport.hasPassport) },
        ...(passport.hasPassport === 'Yes'
          ? [
              { label: 'Passport No', value: str(passport.passportNo) },
              { label: 'Issue / Expiry', value: `${str(passport.issueDate)} to ${str(passport.expiryDate)}` },
              { label: 'Place of Issue', value: str(passport.issuePlace) },
            ]
          : [
              { label: 'Passport Status', value: str(passport.passportStatus) },
              { label: 'Expected Availability', value: str(passport.expectedPassportDate) },
            ]),
        { label: 'Willing & Able to Travel', value: str(passport.willingToTravel) },
      ],
    })
    sections.push({
      heading: '4. Uploaded Documents',
      fields: [
        { label: 'Student Photograph', value: str(docs.photo) },
        { label: 'No Objection Certificate (NOC)', value: str(docs.noc) },
        { label: 'Recommendation Letter', value: str(docs.recLetter) },
        { label: 'Last Semester Marklist', value: str(docs.marklist) },
        { label: 'Statement of Purpose (SOP)', value: str(docs.sop) },
      ],
    })
    sections.push({
      heading: '5. Additional Questions & Emergency Contact',
      fields: [
        { label: 'Motivation', value: str(q.motivation) },
        { label: 'Previous Exchange', value: str(q.prevExchange) },
        { label: 'Academic Commitments', value: str(q.hasCommitments) },
        { label: 'Comply with Conditions', value: str(q.complyConditions) },
        { label: 'Emergency Contact', value: `${str(emergency.emergencyName)} (${str(emergency.emergencyRelation)}) · ${str(emergency.emergencyContact)}` },
      ],
    })
    if (Object.keys(payment).length > 0) {
      sections.push({
        heading: '6. Fee Payment',
        fields: [
          { label: 'Fee Amount', value: str(payment.feeAmount) },
          { label: 'Transaction Reference', value: str(payment.transactionRef) },
          { label: 'Payment Receipt', value: str(payment.receipt) },
        ],
      })
    }
  } else {
    const personal = asObj(data.personal)
    const contact = asObj(data.contact)
    const dhiu = asObj(data.dhiuData)
    const passport = asObj(data.passport)
    const docs = asObj(data.documents)
    const payment = asObj(data.payment)

    sections.push({
      heading: '1. Personal & Contact Details',
      fields: [
        { label: 'Intake Year', value: str(data.intakeYear) },
        { label: 'Name (as in Passport)', value: str(personal.passportName) },
        { label: 'Arabic Name', value: str(personal.arabicName) },
        { label: 'Date of Birth', value: str(personal.dob) },
        { label: 'Gender', value: str(personal.gender) },
        { label: 'Marital Status', value: str(personal.maritalStatus) },
        { label: 'Nationality', value: str(personal.nationality) },
        { label: 'Mobile', value: str(contact.mobile) },
        { label: 'WhatsApp', value: str(contact.whatsapp) },
        { label: 'Email', value: str(contact.email) },
        { label: 'Address', value: str(contact.address) },
      ],
    })
    sections.push({
      heading: '2. DHIU Academic & Passport Details',
      fields: [
        { label: 'DHIU Programme', value: str(dhiu.dhiuProgramme) },
        { label: 'Completion Year', value: str(dhiu.completionYear) },
        { label: 'Batch', value: str(dhiu.batch) },
        { label: 'Currently Working', value: str(dhiu.currentlyWorking) },
        ...(dhiu.currentlyWorking === 'Yes'
          ? [{ label: 'Work Details', value: str(dhiu.workDetails) }]
          : []),
        { label: 'Valid Passport', value: str(passport.hasValidPassport) },
        ...(passport.hasValidPassport === 'Yes'
          ? [
              { label: 'Passport Number', value: str(passport.passportNumber) },
              { label: 'Issue / Expiry', value: `${str(passport.passportIssueDate)} to ${str(passport.passportExpiryDate)}` },
            ]
          : [{ label: 'Ready Before Oct 31', value: str(passport.readyBeforeOct31) }]),
      ],
    })
    sections.push({
      heading: '3. Uploaded Documents',
      fields: [
        { label: 'Photograph', value: str(docs.photo) },
        { label: 'Arabic CV', value: str(docs.arabicCv) },
        { label: str(docs.marklistLabel) !== '—' ? str(docs.marklistLabel) : 'Academic Marklist', value: str(docs.marklist) },
      ],
    })
    if (Object.keys(payment).length > 0) {
      sections.push({
        heading: '4. Fee Payment',
        fields: [
          { label: 'Fee Amount', value: str(payment.feeAmount) },
          { label: 'Transaction Reference', value: str(payment.transactionRef) },
          { label: 'Payment Receipt', value: str(payment.receipt) },
        ],
      })
    }
  }

  if (extra?.status || extra?.allocatedInstitution || extra?.internalNotes) {
    sections.push({
      heading: 'Admin Review & Allocation',
      fields: [
        ...(extra.status ? [{ label: 'Status', value: extra.status.replaceAll('_', ' ') }] : []),
        ...(extra.allocatedInstitution
          ? [
              {
                label: 'Approved / Allocated College',
                value: extra.allocatedDepartment
                  ? `${extra.allocatedInstitution} (${extra.allocatedDepartment})`
                  : extra.allocatedInstitution,
              },
            ]
          : []),
        ...(extra.internalNotes ? [{ label: 'Decision Reason / Note', value: extra.internalNotes }] : []),
      ],
    })
  }

  return sections
}

export function extractProgrammeDocumentLinks(
  formData: unknown,
): { id: string; name: string }[] {
  const files: { id: string; name: string }[] = []
  function collect(value: unknown) {
    if (!value || typeof value !== 'object') return
    if (Array.isArray(value)) {
      value.forEach(collect)
      return
    }
    const record = value as Record<string, unknown>
    if (typeof record.fileName === 'string' && typeof record.documentId === 'string') {
      files.push({ id: record.documentId, name: record.fileName })
      return
    }
    Object.values(record).forEach(collect)
  }
  collect(formData)
  return files
}
