import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Download, Eye, FileText, RefreshCw, ShieldCheck, Trash2, Upload } from 'lucide-react'
import {
  listMyDocuments,
  openSignedDocument,
  removeUnusedDocument,
  uploadPrivateDocument,
  type DocumentType,
  type UserDocument,
} from '../services/documents/documentService'

interface DocumentsPageProps {
  title: string
  subtitle: string
  defaultType?: DocumentType
  cvOnly?: boolean
}

const DOC_TYPE_LABELS: Record<DocumentType, string> = {
  cv: 'CV / Resume',
  certificate: 'Certificate',
  transcript: 'Academic Transcript',
  identity_document: 'Identity Document',
  other: 'Supporting Document',
}

export function DocumentsPage({
  title,
  subtitle,
  defaultType = 'cv',
  cvOnly = false,
}: DocumentsPageProps) {
  const [docs, setDocs] = useState<UserDocument[]>([])
  const [docType, setDocType] = useState<DocumentType>(defaultType)
  const [file, setFile] = useState<File | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const reload = useCallback(async () => {
    setLoading(true)
    const list = await listMyDocuments()
    setDocs(list)
    setLoading(false)
  }, [])

  useEffect(() => {
    void Promise.resolve().then(reload)
  }, [reload])

  async function handleUpload(e: FormEvent) {
    e.preventDefault()
    if (!file) {
      setError('Select a PDF, DOC, DOCX, JPG, or PNG file first.')
      return
    }
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await uploadPrivateDocument(file, docType)
      setNotice('Document uploaded securely to private storage.')
      setFile(null)
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.')
    } finally {
      setBusy(false)
    }
  }

  async function handleDownload(id: string) {
    setError('')
    try {
      await openSignedDocument(id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open document.')
    }
  }

  async function handleDelete(id: string) {
    setError('')
    setNotice('')
    try {
      await removeUnusedDocument(id)
      setNotice('Unused document removed.')
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove document.')
    }
  }

  async function handleReplace(oldId: string, newFile: File | null) {
    if (!newFile) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await removeUnusedDocument(oldId)
    } catch {
      // If the previous CV is linked to an existing application, keep it and still upload the new version.
    }
    try {
      await uploadPrivateDocument(newFile, 'cv')
      setNotice('CV replaced and saved securely.')
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Re-upload failed.')
    } finally {
      setBusy(false)
    }
  }

  const displayedDocs = cvOnly ? docs.filter((d) => d.document_type === 'cv') : docs

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-edu-50 px-3 py-1 text-xs font-semibold text-edu-700">
          <ShieldCheck className="h-3.5 w-3.5" />
          Private Document Storage
        </span>
        <h1 className="mt-3 font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
          {title}
        </h1>
        <p className="mt-1 text-sm text-slate-600">{subtitle}</p>
      </div>

      {/* Upload Form */}
      <form
        onSubmit={handleUpload}
        className="space-y-4 rounded-3xl border border-slate-100 bg-white p-6 shadow-xs"
      >
        <div className={`grid gap-4 ${cvOnly ? '' : 'sm:grid-cols-2'}`}>
          {!cvOnly && (
            <label className="block text-xs font-semibold text-slate-700">
              Document Type
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value as DocumentType)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-normal text-slate-900 focus:border-edu-600 focus:outline-none"
              >
                <option value="cv">CV / Resume</option>
                <option value="certificate">Certificate</option>
                <option value="transcript">Academic Transcript</option>
                <option value="other">Supporting Document</option>
              </select>
            </label>
          )}

          <label className="block text-xs font-semibold text-slate-700">
            {cvOnly
              ? 'Select CV File (PDF, DOC, DOCX · Max 9 MB)'
              : 'Select File (PDF, DOC, DOCX, JPG, PNG · Max 9 MB)'}
            <input
              type="file"
              accept={cvOnly ? '.pdf,.doc,.docx' : '.pdf,.doc,.docx,.jpg,.jpeg,.png'}
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="mt-1.5 block w-full text-xs text-slate-600 file:mr-3 file:rounded-full file:border-0 file:bg-edu-50 file:px-4 file:py-2 file:text-xs file:font-semibold file:text-edu-700 hover:file:bg-edu-100"
            />
          </label>
        </div>

        {error && (
          <p role="alert" className="rounded-xl bg-red-50 p-3 text-xs font-medium text-red-800">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="rounded-xl bg-edu-50 p-3 text-xs font-medium text-edu-800">
            {notice}
          </p>
        )}

        <button
          type="submit"
          disabled={busy || !file}
          className="inline-flex items-center gap-2 rounded-full bg-edu-600 px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-edu-700 disabled:opacity-50"
        >
          <Upload className="h-3.5 w-3.5" />
          {busy ? 'Saving…' : cvOnly ? 'Save CV' : 'Upload Document'}
        </button>
      </form>

      {/* Saved Documents */}
      <div className="space-y-3">
        <h2 className="font-display text-lg font-bold text-slate-900">
          {cvOnly ? `Saved CVs (${displayedDocs.length})` : `Saved Documents (${displayedDocs.length})`}
        </h2>

        {loading ? (
          <div className="rounded-2xl border border-slate-100 bg-white p-6 text-sm text-slate-500">
            Loading documents…
          </div>
        ) : displayedDocs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            {cvOnly
              ? 'No CV uploaded yet. Upload and save your CV above to reuse across applications.'
              : 'No documents uploaded yet. Upload your CV or certificates above to reuse across applications.'}
          </div>
        ) : (
          displayedDocs.map((doc) => (
            <div
              key={doc.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-100 bg-white p-4 shadow-2xs"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-edu-50 text-edu-600">
                  <FileText className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    {doc.original_filename}
                  </p>
                  <p className="text-xs text-slate-500">
                    {DOC_TYPE_LABELS[doc.document_type]} ·{' '}
                    {(doc.file_size / 1024).toFixed(0)} KB · Uploaded{' '}
                    {new Date(doc.created_at).toLocaleDateString()}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleDownload(doc.id)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {cvOnly ? <Eye className="h-3.5 w-3.5 text-edu-600" /> : <Download className="h-3.5 w-3.5" />}
                  {cvOnly ? 'Preview / Download' : 'View / Download'}
                </button>
                {cvOnly && (
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-edu-200 bg-edu-50 px-3.5 py-1.5 text-xs font-semibold text-edu-700 hover:bg-edu-100">
                    <RefreshCw className="h-3.5 w-3.5" />
                    Replace / Re-upload
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx"
                      className="hidden"
                      onChange={(e) => void handleReplace(doc.id, e.target.files?.[0] ?? null)}
                    />
                  </label>
                )}
                <button
                  type="button"
                  onClick={() => void handleDelete(doc.id)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-red-200 px-3.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
