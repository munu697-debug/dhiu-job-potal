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

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(17)
  doc.setTextColor(29, 78, 216)
  doc.text('DHIU Career Connect', margin, y)
  y += 22

  doc.setFontSize(14)
  doc.setTextColor(15, 23, 42)
  doc.text(title, margin, y)
  y += 18

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.setTextColor(100, 116, 139)
  doc.text(`${subtitle} · Generated ${new Date().toLocaleString()}`, margin, y)
  y += 16

  doc.setDrawColor(226, 232, 240)
  doc.line(margin, y, margin + maxWidth, y)
  y += 20

  for (const section of sections) {
    ensureSpace(48)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11)
    doc.setTextColor(29, 78, 216)
    doc.text(section.heading, margin, y)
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
      <h2 style="color:#1d4ed8;font-size:14pt;margin:18px 0 8px 0;border-bottom:1px solid #e2e8f0;padding-bottom:4px;">
        ${escapeHtml(section.heading)}
      </h2>
      ${section.imageDataUrl ? `<p style="margin:6px 0 10px 0;"><img src="${section.imageDataUrl}" width="84" height="100" style="border:1px solid #cbd5e1;" /></p>` : ''}
      <table style="width:100%;border-collapse:collapse;font-size:10.5pt;margin-bottom:12px;">
        ${section.fields
          .map(
            (f) => `
          <tr>
            <td style="width:32%;padding:6px 8px;font-weight:bold;color:#334155;border:1px solid #e2e8f0;background:#f8fafc;">
              ${escapeHtml(f.label)}
            </td>
            <td style="padding:6px 8px;color:#0f172a;border:1px solid #e2e8f0;">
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
      <body style="font-family:Calibri,Arial,sans-serif;color:#0f172a;margin:32px;">
        <p style="color:#1d4ed8;font-weight:bold;font-size:11pt;margin:0;">DHIU Career Connect</p>
        <h1 style="font-size:18pt;margin:4px 0;">${escapeHtml(title)}</h1>
        <p style="color:#64748b;font-size:9.5pt;margin:0 0 18px 0;">
          ${escapeHtml(subtitle)} · Generated ${escapeHtml(new Date().toLocaleString())}
        </p>
        ${sectionsHtml}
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
