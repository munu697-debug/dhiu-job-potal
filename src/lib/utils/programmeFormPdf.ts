import { jsPDF } from 'jspdf'

export interface ProgrammePdfSection {
  heading: string
  fields: { label: string; value: string }[]
}

export function downloadProgrammeFormPdf(
  filename: string,
  title: string,
  referenceNumber: string,
  sections: ProgrammePdfSection[],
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
  doc.setFontSize(15)
  doc.setTextColor(29, 78, 216)
  doc.text('Darul Huda Islamic University (DHIU) · OGEA', margin, y)
  y += 20

  doc.setFontSize(13)
  doc.setTextColor(15, 23, 42)
  const titleLines = doc.splitTextToSize(title, maxWidth)
  doc.text(titleLines, margin, y)
  y += titleLines.length * 16 + 4

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.setTextColor(100, 116, 139)
  doc.text(
    `Reference: ${referenceNumber} · Generated ${new Date().toLocaleString()}`,
    margin,
    y,
  )
  y += 14

  doc.setDrawColor(226, 232, 240)
  doc.line(margin, y, margin + maxWidth, y)
  y += 18

  for (const section of sections) {
    ensureSpace(40)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11)
    doc.setTextColor(29, 78, 216)
    doc.text(section.heading, margin, y)
    y += 15

    for (const field of section.fields) {
      const val = field.value?.trim() || '—'
      const lines = doc.splitTextToSize(`${field.label}: ${val}`, maxWidth)
      ensureSpace(lines.length * 14 + 4)
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(10)
      doc.setTextColor(30, 41, 59)
      doc.text(lines, margin, y)
      y += lines.length * 14 + 2
    }
    y += 8
  }

  doc.save(`${filename.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`)
}
