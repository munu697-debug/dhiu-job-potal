import { useState } from 'react'
import { Download, FileDown, X } from 'lucide-react'
import { openSignedDocument } from '../../services/documents/documentService'
import { downloadProgrammeFormPdf } from '../../lib/utils/programmeFormPdf'
import {
  buildProgrammeSections,
  extractProgrammeDocumentLinks,
  getProgrammeDisplayTitle,
} from '../../lib/utils/programmeApplicationSections'

export interface ProgrammeModalData {
  programmeType: 'exchange' | 'idsp' | 'training'
  referenceNumber: string
  applicantName: string
  applicantEmail?: string
  intakeLabel: string
  status: string
  allocatedInstitution?: string | null
  allocatedDepartment?: string | null
  internalNotes?: string | null
  createdAt: string
  formData: unknown
}

export function ProgrammeApplicationModal({
  data,
  onClose,
}: {
  data: ProgrammeModalData | null
  onClose: () => void
}) {
  const [docError, setDocError] = useState('')
  if (!data) return null

  const title = getProgrammeDisplayTitle(data.programmeType)
  const sections = buildProgrammeSections(data.programmeType, data.formData, {
    status: data.status,
    allocatedInstitution: data.allocatedInstitution,
    allocatedDepartment: data.allocatedDepartment,
    internalNotes: data.internalNotes,
  })
  const files = extractProgrammeDocumentLinks(data.formData)

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Application Preview"
    >
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <span className="rounded-full bg-edu-50 px-2.5 py-0.5 text-[11px] font-bold uppercase text-edu-700">
              {data.programmeType} · {data.referenceNumber}
            </span>
            <h2 className="mt-2 font-display text-xl font-bold text-slate-900">{title}</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {data.applicantName}
              {data.applicantEmail ? ` · ${data.applicantEmail}` : ''} · {data.intakeLabel} ·{' '}
              {new Date(data.createdAt).toLocaleDateString()}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                downloadProgrammeFormPdf(
                  `${data.programmeType}-${data.referenceNumber}`,
                  title,
                  data.referenceNumber,
                  sections,
                )
              }
              className="inline-flex items-center gap-1.5 rounded-full bg-edu-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-edu-700"
            >
              <FileDown className="h-3.5 w-3.5" />
              Download PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="rounded-full border border-slate-200 p-2 text-slate-500 hover:bg-slate-50"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="mt-5 space-y-5">
          {sections.map((section) => (
            <div key={section.heading} className="rounded-2xl border border-slate-100 bg-slate-50/50 p-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-edu-700">
                {section.heading}
              </h3>
              <dl className="mt-3 grid gap-3 sm:grid-cols-2">
                {section.fields.map((f) => (
                  <div key={f.label}>
                    <dt className="text-[11px] font-semibold text-slate-500">{f.label}</dt>
                    <dd className="mt-0.5 whitespace-pre-wrap break-words text-xs font-medium text-slate-900">
                      {f.value || '—'}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}

          {files.length > 0 && (
            <div className="rounded-2xl border border-slate-100 p-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Attached Documents
              </h3>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {files.map((file) => (
                  <button
                    key={file.id}
                    type="button"
                    onClick={() => {
                      setDocError('')
                      void openSignedDocument(file.id).catch((err: unknown) =>
                        setDocError(err instanceof Error ? err.message : 'Could not open document.'),
                      )
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-edu-700 hover:bg-edu-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {file.name}
                  </button>
                ))}
              </div>
              {docError && (
                <p role="alert" className="mt-2 text-xs text-red-600">
                  {docError}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
