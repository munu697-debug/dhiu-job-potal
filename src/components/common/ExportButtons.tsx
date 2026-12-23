import { FileDown, FileSpreadsheet, FileText } from 'lucide-react'
import {
  downloadExcelReport,
  downloadPdfReport,
  downloadWordReport,
  type ExcelCellValue,
  type ExportSection,
} from '../../lib/utils/exportDetails'
import {
  downloadUnifiedCvPdf,
  downloadUnifiedCvWord,
  type UnifiedCvMeta,
} from '../../lib/utils/unifiedCvPdf'
import type { UnifiedCvProfile } from '../../types/unifiedCv'

export interface CvExportPayload extends UnifiedCvMeta {
  cv: UnifiedCvProfile
}

interface ExportButtonsProps {
  filename: string
  title: string
  subtitle: string
  sections: () => ExportSection[]
  cvExport?: () => CvExportPayload | null
  excelRows?: () => Record<string, ExcelCellValue>[]
  excelSheetName?: string
  compact?: boolean
}

export function ExportButtons({
  filename,
  title,
  subtitle,
  sections,
  cvExport,
  excelRows,
  excelSheetName = 'Applicants',
  compact = false,
}: ExportButtonsProps) {
  const btnClass = compact
    ? 'inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50'
    : 'inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50'

  const handlePdf = () => {
    const payload = cvExport?.()
    if (payload) {
      downloadUnifiedCvPdf(payload.cv, {
        dhiuId: payload.dhiuId,
        graduationYear: payload.graduationYear,
        verified: payload.verified,
      })
      return
    }
    downloadPdfReport(filename, title, subtitle, sections())
  }

  const handleWord = () => {
    const payload = cvExport?.()
    if (payload) {
      downloadUnifiedCvWord(payload.cv, {
        dhiuId: payload.dhiuId,
        graduationYear: payload.graduationYear,
        verified: payload.verified,
      })
      return
    }
    downloadWordReport(filename, title, subtitle, sections())
  }

  const handleExcel = () => {
    if (!excelRows) return
    void downloadExcelReport(filename, excelSheetName, excelRows())
  }

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      {excelRows && (
        <button
          type="button"
          onClick={handleExcel}
          className={btnClass}
          title="Download Excel (.xlsx)"
        >
          <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
          <span>{compact ? 'Excel' : 'Download Excel'}</span>
        </button>
      )}
      <button
        type="button"
        onClick={handlePdf}
        className={btnClass}
        title="Download PDF"
      >
        <FileDown className="h-3.5 w-3.5 text-red-600" />
        <span>{compact ? 'PDF' : 'Download PDF'}</span>
      </button>
      <button
        type="button"
        onClick={handleWord}
        className={btnClass}
        title="Download Word (.doc)"
      >
        <FileText className="h-3.5 w-3.5 text-edu-600" />
        <span>{compact ? 'Word' : 'Download Word'}</span>
      </button>
    </div>
  )
}
