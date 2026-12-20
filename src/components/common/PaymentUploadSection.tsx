import { useState } from 'react'
import { Check, Copy, CreditCard, Upload } from 'lucide-react'

export interface PaymentReceiptFile {
  fileName: string
  fileSize: number
  file?: File
  documentId?: string
}

interface PaymentUploadSectionProps {
  sectionTitle?: string
  upiId?: string
  feeAmount?: string
  showUpload?: boolean
  transactionRef: string
  onTransactionRefChange: (value: string) => void
  receipt: PaymentReceiptFile | null
  onReceiptSelect: (file: File | null) => void
}

export function PaymentUploadSection({
  sectionTitle = 'Application Fee Payment',
  upiId,
  feeAmount,
  showUpload = true,
  transactionRef,
  onTransactionRefChange,
  receipt,
  onReceiptSelect,
}: PaymentUploadSectionProps) {
  const [copied, setCopied] = useState(false)
  const cleanUpi = upiId?.trim() ?? ''
  const cleanFee = feeAmount?.trim() ?? ''
  if (!cleanUpi && !cleanFee) return null

  const displayFee = cleanFee
    ? /^\d+(\.\d+)?$/.test(cleanFee)
      ? `₹${cleanFee}`
      : cleanFee
    : 'As applicable'

  async function copyUpi() {
    if (!cleanUpi) return
    try {
      await navigator.clipboard.writeText(cleanUpi)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      // Ignore clipboard failures on restricted browsers
    }
  }

  return (
    <section className="space-y-4 rounded-3xl border border-slate-100 bg-white p-6 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-edu-50 text-edu-600">
            <CreditCard className="h-4 w-4" />
          </span>
          <h2 className="font-display text-lg font-bold text-slate-900">
            {sectionTitle}
          </h2>
        </div>
        {cleanFee && (
          <span className="rounded-full bg-edu-50 px-3.5 py-1 text-xs font-bold text-edu-700">
            Form Fee: {displayFee}
          </span>
        )}
      </div>

      <div className="grid gap-3 rounded-2xl border border-edu-100 bg-edu-50/50 p-4 sm:grid-cols-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Form Price
          </p>
          <p className="mt-0.5 font-display text-lg font-extrabold text-slate-900">
            {displayFee}
          </p>
        </div>

        {cleanUpi && (
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              UPI Number / ID
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <code className="rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-slate-900 ring-1 ring-slate-200">
                {cleanUpi}
              </code>
              <button
                type="button"
                onClick={() => void copyUpi()}
                className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-edu-700 ring-1 ring-edu-200 hover:bg-edu-50"
              >
                {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>
        )}
      </div>

      {showUpload && (
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-xs font-semibold text-slate-700">
            UPI Transaction / UTR Reference No. (optional)
            <input
              value={transactionRef}
              onChange={(e) => onTransactionRefChange(e.target.value)}
              placeholder="e.g. 412345678901"
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal focus:border-edu-600 focus:outline-none"
            />
          </label>

          <div className="rounded-2xl border border-slate-200 p-4">
            <p className="text-xs font-bold text-slate-800">
              Upload Payment Receipt / Screenshot *
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-edu-50 px-3.5 py-1.5 text-xs font-semibold text-edu-700 hover:bg-edu-100">
                <Upload className="h-3.5 w-3.5" />
                {receipt ? 'Replace Receipt' : 'Upload Receipt'}
                <input
                  type="file"
                  accept=".pdf,image/*"
                  className="hidden"
                  onChange={(e) => onReceiptSelect(e.target.files?.[0] ?? null)}
                />
              </label>
              {receipt && (
                <span className="truncate text-xs text-slate-600">{receipt.fileName}</span>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
