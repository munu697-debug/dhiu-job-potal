import { jsPDF } from 'jspdf'

export interface ExportField {
  label: string
  value: string
}

export interface ExportSection {
  heading: string
  fields: ExportField[]
  imageDataUrl?: string
}

function safeFilename(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'dhiu-report'
  )
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}

export function downloadPdfReport(
  filename: string,
  title: string,
  subtitle: string,
  sections: ExportSection[],
) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const margin = 44
  const maxWidth = 595 - margin * 2
  let y = 52

  const ensureSpace = (needed: number) => {
    if (y + needed > 790) {
      doc.addPage()
      y = 52
    }
  }

  doc.setFillColor(123, 47, 242)
  doc.rect(0, 0, 595, 76, 'F')
  doc.setFillColor(143, 81, 246)
  doc.circle(555, 16, 44, 'F')

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.setTextColor(227, 211, 255)
  doc.text('DHIU CAREER CONNECT', margin, 26)

  doc.setFontSize(16)
  doc.setTextColor(255, 255, 255)
  doc.text(title, margin, 46)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9.5)
  doc.setTextColor(243, 236, 255)
  doc.text(`${subtitle} · Generated ${new Date().toLocaleString()}`, margin, 62)
  y = 98

  for (const section of sections) {
    ensureSpace(48)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(10.5)
    doc.setTextColor(123, 47, 242)
    doc.text(section.heading.toUpperCase(), margin, y)
    const hw = doc.getTextWidth(section.heading.toUpperCase())
    doc.setDrawColor(227, 211, 255)
    doc.line(margin + hw + 8, y - 3, margin + maxWidth, y - 3)
    y += 16

    if (section.imageDataUrl) {
      try {
        ensureSpace(96)
        const fmt = section.imageDataUrl.includes('image/png') ? 'PNG' : 'JPEG'
        doc.addImage(section.imageDataUrl, fmt, margin, y, 72, 86)
        y += 94
      } catch {
        // ignore invalid image data
      }
    }

    for (const field of section.fields) {
      const valueText = field.value || '—'
      const lines = doc.splitTextToSize(`${field.label}: ${valueText}`, maxWidth)
      ensureSpace(lines.length * 14 + 4)
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(10)
      doc.setTextColor(30, 41, 59)
      doc.text(lines, margin, y)
      y += lines.length * 14 + 2
    }
    y += 10
  }

  doc.save(`${safeFilename(filename)}.pdf`)
}

export function downloadWordReport(
  filename: string,
  title: string,
  subtitle: string,
  sections: ExportSection[],
) {
  const sectionsHtml = sections
    .map(
      (section) => `
      <h2 style="color:#7b2ff2;font-size:12pt;text-transform:uppercase;letter-spacing:0.8px;margin:18px 0 8px 0;border-bottom:1px solid #e3d3ff;padding-bottom:4px;">
        ${escapeHtml(section.heading)}
      </h2>
      ${section.imageDataUrl ? `<p style="margin:6px 0 10px 0;"><img src="${section.imageDataUrl}" width="84" height="100" style="border:2px solid #e3d3ff;border-radius:8px;" /></p>` : ''}
      <table style="width:100%;border-collapse:collapse;font-size:10.5pt;margin-bottom:12px;">
        ${section.fields
          .map(
            (f) => `
          <tr>
            <td style="width:32%;padding:6px 8px;font-weight:bold;color:#5b1fc4;border:1px solid #e3d3ff;background:#f3ecff;">
              ${escapeHtml(f.label)}
            </td>
            <td style="padding:6px 8px;color:#1b1630;border:1px solid #e3d3ff;">
              ${escapeHtml(f.value || '—')}
            </td>
          </tr>`,
          )
          .join('')}
      </table>`,
    )
    .join('')

  const html = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office"
          xmlns:w="urn:schemas-microsoft-com:office:word"
          xmlns="http://www.w3.org/TR/REC-html40">
      <head><meta charset="utf-8" /><title>${escapeHtml(title)}</title></head>
      <body style="font-family:Calibri,Arial,sans-serif;color:#1b1630;margin:0;padding:0;">
        <div style="background:#7b2ff2;color:#ffffff;padding:20px 28px;">
          <p style="color:#e3d3ff;font-weight:bold;font-size:9.5pt;margin:0;letter-spacing:1px;">DHIU CAREER CONNECT</p>
          <h1 style="font-size:18pt;margin:4px 0;color:#ffffff;">${escapeHtml(title)}</h1>
          <p style="color:#f3ecff;font-size:9.5pt;margin:0;">
            ${escapeHtml(subtitle)} · Generated ${escapeHtml(new Date().toLocaleString())}
          </p>
        </div>
        <div style="padding:20px 28px;">
          ${sectionsHtml}
        </div>
      </body>
    </html>`

  const blob = new Blob(['\ufeff', html], { type: 'application/msword' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${safeFilename(filename)}.doc`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export type ExcelCellValue = string | number | boolean | null | undefined

export async function downloadExcelReport(
  filename: string,
  sheetName: string,
  rows: Record<string, ExcelCellValue>[],
) {
  const XLSX = await import('xlsx')
  const normalizedRows = rows.map((row) => {
    const out: Record<string, string | number | boolean> = {}
    for (const [key, val] of Object.entries(row)) {
      if (val === null || val === undefined || val === '') {
        out[key] = '—'
      } else {
        out[key] = val
      }
    }
    return out
  })

  const ws = XLSX.utils.json_to_sheet(normalizedRows)
  const keys = Object.keys(normalizedRows[0] ?? {})
  if (keys.length > 0) {
    ws['!cols'] = keys.map((key) => {
      const maxLen = Math.max(
        key.length,
        ...normalizedRows.map((r) => String(r[key] ?? '').length),
      )
      return { wch: Math.min(Math.max(maxLen + 2, 12), 48) }
    })
  }

  const wb = XLSX.utils.book_new()
  const safeSheet = sheetName.replace(/[\\/?*[\]:]/g, '').slice(0, 31) || 'Report'
  XLSX.utils.book_append_sheet(wb, ws, safeSheet)
  XLSX.writeFile(wb, `${safeFilename(filename)}.xlsx`)
}
