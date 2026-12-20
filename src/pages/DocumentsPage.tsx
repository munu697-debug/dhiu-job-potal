import { useCallback, useEffect, useRef, useState, type DragEvent, type FormEvent, type ReactNode } from 'react'
import { Download, Eye, FileText, RefreshCw, Trash2, Upload, UploadCloud, X } from 'lucide-react'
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
  subtitle?: string
  defaultType?: DocumentType
  cvOnly?: boolean
  headerAction?: ReactNode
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
  defaultType = 'cv',
  cvOnly = false,
  headerAction,
}: DocumentsPageProps) {
  const [docs, setDocs] = useState<UserDocument[]>([])
  const [docType, setDocType] = useState<DocumentType>(defaultType)
  const [file, setFile] = useState<File | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const reload = useCallback(async () => {
    setLoading(true)
    const list = await listMyDocuments()
    setDocs(list)
    setLoading(false)
  }, [])

  useEffect(() => {
    void Promise.resolve().then(reload)
  }, [reload])

  function clearSelectedFile() {
    setFile(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  function handleDrop(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault()
    setDragging(false)
    const dropped = e.dataTransfer.files?.[0] ?? null
    if (dropped) {
      setFile(dropped)
      setError('')
    }
  }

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
      setNotice(cvOnly ? 'CV saved successfully.' : 'Document uploaded securely to private storage.')
      clearSelectedFile()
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
          {title}
        </h1>
        {headerAction}
      </div>

      {/* Upload Form */}
      <form
        onSubmit={handleUpload}
        className="space-y-4 rounded-3xl border border-slate-100 bg-white p-6 shadow-xs transition-all"
      >
        {!cvOnly && (
          <label className="block text-xs font-semibold text-slate-700">
            Document Type
            <select
              value={docType}
              onChange={(e) => setDocType(e.target.value as DocumentType)}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-normal text-slate-900 transition-colors focus:border-edu-600 focus:outline-none"
            >
              <option value="cv">CV / Resume</option>
              <option value="certificate">Certificate</option>
              <option value="transcript">Academic Transcript</option>
              <option value="other">Supporting Document</option>
            </select>
          </label>
        )}

        <label
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-8 text-center transition-all duration-200 ${
            dragging
              ? 'border-edu-500 bg-edu-50/70 scale-[1.01]'
              : 'border-slate-200 bg-slate-50/60 hover:border-edu-300 hover:bg-edu-50/30'
          }`}
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-edu-50 text-edu-600 shadow-2xs">
            <UploadCloud className="h-6 w-6" />
          </span>
          <span className="mt-3 text-sm font-semibold text-slate-800">
            {cvOnly ? 'Drag & drop your CV here, or click to browse' : 'Drag & drop your file here, or click to browse'}
          </span>
          <span className="mt-1 text-xs text-slate-500">
            {cvOnly ? 'PDF, DOC, DOCX · Max 9 MB' : 'PDF, DOC, DOCX, JPG, PNG · Max 9 MB'}
          </span>
          <input
            ref={fileInputRef}
            type="file"
            accept={cvOnly ? '.pdf,.doc,.docx' : '.pdf,.doc,.docx,.jpg,.jpeg,.png'}
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null)
              setError('')
            }}
            className="hidden"
          />
        </label>

        {file && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-edu-100 bg-edu-50/50 px-4 py-3 transition-all">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-edu-600 shadow-2xs">
                <FileText className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-slate-900">{file.name}</p>
                <p className="text-[11px] text-slate-500">{(file.size / 1024).toFixed(0)} KB</p>
              </div>
            </div>
            <button
              type="button"
              onClick={clearSelectedFile}
              aria-label="Remove selected file"
              className="rounded-full p-1.5 text-slate-400 transition-colors hover:bg-white hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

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
          className="inline-flex items-center gap-2 rounded-full bg-edu-600 px-6 py-2.5 text-xs font-semibold text-white shadow-sm transition-all hover:bg-edu-700 active:scale-[0.98] disabled:opacity-50"
        >
          <Upload className="h-3.5 w-3.5" />
          {busy ? 'Saving…' : cvOnly ? 'Save CV' : 'Upload Document'}
        </button>
      </form>

      {/* Saved Documents */}
      {(!cvOnly || loading || displayedDocs.length > 0) && (
        <div className="space-y-3">
          {!cvOnly && (
            <h2 className="font-display text-lg font-bold text-slate-900">
              Saved Documents ({displayedDocs.length})
            </h2>
          )}

          {loading ? (
            <div className="rounded-2xl border border-slate-100 bg-white p-6 text-sm text-slate-500">
              Loading…
            </div>
          ) : displayedDocs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              No documents uploaded yet. Upload your CV or certificates above to reuse across applications.
            </div>
          ) : (
            displayedDocs.map((doc) => (
              <div
                key={doc.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-100 bg-white p-4 shadow-2xs transition-all hover:border-edu-100 hover:shadow-xs"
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
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                  >
                    {cvOnly ? <Eye className="h-3.5 w-3.5 text-edu-600" /> : <Download className="h-3.5 w-3.5" />}
                    {cvOnly ? 'Preview / Download' : 'View / Download'}
                  </button>
                  {cvOnly && (
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-edu-200 bg-edu-50 px-3.5 py-1.5 text-xs font-semibold text-edu-700 transition-colors hover:bg-edu-100">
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
                    className="inline-flex items-center gap-1.5 rounded-full border border-red-200 px-3.5 py-1.5 text-xs font-semibold text-red-700 transition-colors hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  )
}
