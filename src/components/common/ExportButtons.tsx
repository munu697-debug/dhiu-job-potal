import { useEffect, useRef, useState } from 'react'
import { FileDown, FileSpreadsheet, FileText, MoreVertical } from 'lucide-react'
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

function sectionsToExcelRows(sections: ExportSection[]): Record<string, ExcelCellValue>[] {
  const rows: Record<string, ExcelCellValue>[] = []
  for (const section of sections) {
    for (const field of section.fields) {
      rows.push({
        Section: section.heading,
        Field: field.label,
        Value: field.value || '—',
      })
    }
  }
  return rows.length > 0 ? rows : [{ Section: 'Report', Field: 'Details', Value: 'No data' }]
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
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    function handlePointerDown(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    return () => document.removeEventListener('mousedown', handlePointerDown)
  }, [open])

  const handlePdf = () => {
    setOpen(false)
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
    setOpen(false)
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
    setOpen(false)
    const rows = excelRows ? excelRows() : sectionsToExcelRows(sections())
    void downloadExcelReport(filename, excelSheetName, rows)
  }

  return (
    <div ref={containerRef} className="relative inline-flex items-center">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Export options"
        aria-expanded={open}
        title="Export options (PDF, Word, Excel)"
        className={`inline-flex items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-2xs transition-colors hover:bg-slate-50 hover:text-slate-900 ${
          compact ? 'h-8 w-8' : 'h-9 w-9'
        }`}
      >
        <MoreVertical className="h-4 w-4" />
      </button>

      {open && (
        <div className="absolute right-0 top-10 z-30 w-48 space-y-1 rounded-2xl border border-slate-100 bg-white p-1.5 shadow-lg">
          <button
            type="button"
            onClick={handlePdf}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <FileDown className="h-3.5 w-3.5 shrink-0 text-red-600" />
            <span>Download PDF</span>
          </button>
          <button
            type="button"
            onClick={handleWord}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <FileText className="h-3.5 w-3.5 shrink-0 text-edu-600" />
            <span>Download Word</span>
          </button>
          <button
            type="button"
            onClick={handleExcel}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
            <span>Download Excel</span>
          </button>
        </div>
      )}
    </div>
  )
}
