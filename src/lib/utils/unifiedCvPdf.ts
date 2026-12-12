import { jsPDF } from 'jspdf'
import type { UnifiedCvProfile } from '../../types/unifiedCv'

export function getUnifiedCvStorageKey(userId: string): string {
  return `dhiu_unified_cv_${userId}`
}

export function isUnifiedCvComplete(cv: UnifiedCvProfile | null): boolean {
  if (!cv) return false
  return Boolean(
    cv.personal.fullName.trim() &&
      cv.personal.address.trim() &&
      cv.personal.district.trim() &&
      cv.personal.state.trim() &&
      cv.ugCampus &&
      cv.pgDepartment,
  )
}

export function downloadUnifiedCvPdf(cv: UnifiedCvProfile) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const margin = 44
  const pageWidth = 595
  const maxWidth = pageWidth - margin * 2
  let y = 46

  const ensureSpace = (needed: number) => {
    if (y + needed > 795) {
      doc.addPage()
      y = 46
    }
  }

  const addSectionHeading = (title: string) => {
    ensureSpace(34)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11)
    doc.setTextColor(29, 78, 216)
    doc.text(title.toUpperCase(), margin, y)
    y += 5
    doc.setDrawColor(219, 234, 254)
    doc.line(margin, y, margin + maxWidth, y)
    y += 14
  }

  const addParagraph = (text: string, bold = false, width = maxWidth) => {
    if (!text.trim()) return
    doc.setFont('helvetica', bold ? 'bold' : 'normal')
    doc.setFontSize(10)
    doc.setTextColor(30, 41, 59)
    const lines = doc.splitTextToSize(text.trim(), width)
    ensureSpace(lines.length * 13 + 4)
    doc.text(lines, margin, y)
    y += lines.length * 13 + 3
  }

  // 1. Personal Details Header + Photo
  const photoSize = 72
  const hasPhoto = Boolean(cv.personal.photoDataUrl)
  const headerTextWidth = hasPhoto ? maxWidth - photoSize - 16 : maxWidth

  if (hasPhoto) {
    try {
      const format = cv.personal.photoDataUrl.includes('image/png') ? 'PNG' : 'JPEG'
      doc.addImage(
        cv.personal.photoDataUrl,
        format,
        margin + maxWidth - photoSize,
        y,
        photoSize,
        photoSize,
      )
    } catch {
      // Ignore invalid image data
    }
  }

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(18)
  doc.setTextColor(15, 23, 42)
  doc.text(cv.personal.fullName || 'Hudawi Graduate', margin, y + 16)
  y += 28

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.setTextColor(71, 85, 105)
  const addressLine = [cv.personal.address, cv.personal.district, cv.personal.state]
    .filter(Boolean)
    .join(', ')
  if (addressLine) {
    const addrLines = doc.splitTextToSize(addressLine, headerTextWidth)
    doc.text(addrLines, margin, y)
    y += addrLines.length * 13 + 4
  }

  y = Math.max(y + 8, hasPhoto ? 46 + photoSize + 14 : y + 8)

  // 2. Professional Summary
  if (cv.professionalSummary.trim()) {
    addSectionHeading('2. Professional Summary')
    addParagraph(cv.professionalSummary)
    y += 6
  }

  // 3. UG Campus
  if (cv.ugCampus) {
    addSectionHeading('3. UG Campus')
    addParagraph(cv.ugCampus, true)
    y += 6
  }

  // 4. PG Department of DHIU
  if (cv.pgDepartment) {
    addSectionHeading('4. PG Department of DHIU')
    addParagraph(cv.pgDepartment, true)
    y += 6
  }

  // 5. Education and Professional Courses
  const masters = cv.education.masters.filter((e) => e.courseName.trim() || e.institution.trim())
  const bachelors = cv.education.bachelors.filter((e) => e.courseName.trim() || e.institution.trim())
  const prof = cv.education.professional.filter((e) => e.courseName.trim() || e.institution.trim())

  if (masters.length > 0 || bachelors.length > 0 || prof.length > 0) {
    addSectionHeading('5. Education and Professional Courses')
    for (const [label, list] of [
      ["External Master's Degree", masters],
      ["External Bachelor's Degree", bachelors],
      ['Professional Courses', prof],
    ] as const) {
      if (list.length === 0) continue
      addParagraph(label, true)
      for (const item of list) {
        const statusPart = item.status?.trim() ? ` (${item.status.trim()})` : ''
        addParagraph(`• ${item.courseName} — ${item.institution}${statusPart}`)
      }
    }
    y += 6
  }

  // 6. Skills (comma-separated, max 12, no proficiency level shown in CV)
  if (cv.skills.length > 0) {
    addSectionHeading('6. Skills')
    addParagraph(cv.skills.slice(0, 12).map((s) => s.name).join(', '))
    y += 6
  }

  // 7. Experience and Achievements
  const validExp = cv.experiences.filter((e) => e.title.trim() || e.organisation.trim())
  if (validExp.length > 0) {
    addSectionHeading('7. Experience and Achievements')
    for (const exp of validExp) {
      const header = [exp.title, exp.organisation, exp.duration].filter(Boolean).join(' · ')
      addParagraph(header, true)
      if (exp.categories.length > 0) {
        addParagraph(`Categories: ${exp.categories.join(', ')}`)
      }
      if (exp.description.trim()) {
        addParagraph(exp.description)
      }
      if (exp.link?.trim()) {
        addParagraph(`Link: ${exp.link.trim()}`)
      }
      y += 4
    }
    y += 4
  }

  // 8. Language Proficiency
  if (cv.languages.length > 0) {
    addSectionHeading('8. Language Proficiency')
    for (const lang of cv.languages) {
      addParagraph(
        `${lang.language}: Reading (${lang.reading}), Writing (${lang.writing}), Speaking (${lang.speaking}), Listening (${lang.listening})`,
      )
    }
    y += 6
  }

  // 9. Preferred Job Positions
  const { selectedPositions, firstPreference, secondPreference, thirdPreference } =
    cv.jobPreferences
  if (selectedPositions.length > 0 || firstPreference) {
    addSectionHeading('9. Preferred Job Positions')
    if (firstPreference) {
      addParagraph(`First Preference (Highlighted): ${firstPreference}`, true)
    }
    if (secondPreference) {
      addParagraph(`Second Preference: ${secondPreference}`)
    }
    if (thirdPreference) {
      addParagraph(`Third Preference: ${thirdPreference}`)
    }
    const others = selectedPositions.filter(
      (p) => p !== firstPreference && p !== secondPreference && p !== thirdPreference,
    )
    if (others.length > 0) {
      addParagraph(`Other Selected Positions: ${others.join(', ')}`)
    }
  }

  const safeName = (cv.personal.fullName || 'hudawi-unified-cv')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
  doc.save(`${safeName}-unified-cv.pdf`)
}
