import { useEffect, useState } from 'react'
import { Info, X } from 'lucide-react'

interface CircularModalButtonProps {
  buttonLabel: string
  title: string
  text?: string
  requireAck?: boolean
  acknowledged?: boolean
  onAcknowledge?: () => void
  ackLabel?: string
}

export function CircularModalButton({
  buttonLabel,
  title,
  text,
  requireAck = false,
  acknowledged = false,
  onAcknowledge,
  ackLabel = 'I have read and understood the circular and agree to abide by all the rules, regulations, and conditions of the programme.',
}: CircularModalButtonProps) {
  const content = text?.trim() ?? ''
  const [open, setOpen] = useState(false)
  const [checked, setChecked] = useState(acknowledged)

  useEffect(() => {
    setChecked(acknowledged)
  }, [acknowledged])

  useEffect(() => {
    if (requireAck && content && !acknowledged) {
      setOpen(true)
    }
  }, [requireAck, content, acknowledged])

  if (!content) return null

  function handleConfirm() {
    if (requireAck && !checked) return
    onAcknowledge?.()
    setOpen(false)
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-full border border-edu-200 bg-edu-50 px-3.5 py-1.5 text-xs font-semibold text-edu-700 transition-colors hover:bg-edu-100"
      >
        <Info className="h-3.5 w-3.5" />
        {buttonLabel}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <div className="w-full max-w-xl rounded-3xl bg-white p-5 shadow-2xl sm:p-6">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-edu-50 text-edu-600">
                  <Info className="h-4 w-4" />
                </span>
                <h2 className="font-display text-base font-bold text-slate-900 sm:text-lg">
                  {title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close circular"
                className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 max-h-[55vh] overflow-y-auto rounded-2xl border border-slate-100 bg-slate-50/70 p-4 whitespace-pre-line text-xs leading-relaxed text-slate-700 sm:text-sm">
              {content}
            </div>

            {requireAck && !acknowledged && (
              <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-2xl border border-edu-100 bg-edu-50/60 p-3.5 text-xs leading-relaxed text-slate-800">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => setChecked(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-edu-600 focus:ring-edu-600"
                />
                <span>{ackLabel} *</span>
              </label>
            )}

            <div className="mt-5 flex justify-end gap-2">
              {requireAck && !acknowledged ? (
                <button
                  type="button"
                  disabled={!checked}
                  onClick={handleConfirm}
                  className="rounded-full bg-edu-600 px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-edu-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Continue to Application
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-full bg-edu-600 px-5 py-2 text-xs font-semibold text-white hover:bg-edu-700"
                >
                  Close
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
