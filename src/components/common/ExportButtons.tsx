import { FileDown, FileText } from 'lucide-react'
import {
  downloadPdfReport,
  downloadWordReport,
  type ExportSection,
} from '../../lib/utils/exportDetails'

interface ExportButtonsProps {
  filename: string
  title: string
  subtitle: string
  sections: () => ExportSection[]
  compact?: boolean
}

export function ExportButtons({
  filename,
  title,
  subtitle,
  sections,
  compact = false,
}: ExportButtonsProps) {
  const btnClass = compact
    ? 'inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50'
    : 'inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50'

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        onClick={() => downloadPdfReport(filename, title, subtitle, sections())}
        className={btnClass}
        title="Download PDF"
      >
        <FileDown className="h-3.5 w-3.5 text-red-600" />
        <span>{compact ? 'PDF' : 'Download PDF'}</span>
      </button>
      <button
        type="button"
        onClick={() => downloadWordReport(filename, title, subtitle, sections())}
        className={btnClass}
        title="Download Word (.doc)"
      >
        <FileText className="h-3.5 w-3.5 text-edu-600" />
        <span>{compact ? 'Word' : 'Download Word'}</span>
      </button>
    </div>
  )
}
