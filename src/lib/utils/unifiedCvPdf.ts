import { jsPDF } from 'jspdf'
import type { UnifiedCvProfile } from '../../types/unifiedCv'

export interface UnifiedCvMeta {
  dhiuId?: string | null
  graduationYear?: string | null
  verified?: boolean
}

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

function safeFileSlug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'dhiu-unified-cv'
  )
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function summarizeLanguageLevel(lang: UnifiedCvProfile['languages'][number]): string {
  const levels = [lang.reading, lang.writing, lang.speaking, lang.listening]
  if (levels.every((l) => l === levels[0])) return levels[0]
  return `${lang.speaking} (S) · ${lang.reading} (R)`
}

function getExternalQualifications(cv: UnifiedCvProfile) {
  return [
    ...cv.education.masters
      .filter((e) => e.courseName.trim() || e.institution.trim())
      .map((e) => ({ ...e, group: "External Master's" })),
    ...cv.education.bachelors
      .filter((e) => e.courseName.trim() || e.institution.trim())
      .map((e) => ({ ...e, group: "External Bachelor's" })),
    ...cv.education.professional
      .filter((e) => e.courseName.trim() || e.institution.trim())
      .map((e) => ({ ...e, group: 'Professional Course' })),
  ]
}

export function downloadUnifiedCvPdf(cv: UnifiedCvProfile, meta?: UnifiedCvMeta) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const pageW = 210
  const pageH = 297
  const sideW = 68
  const footerY = 286

  const drawFooter = () => {
    doc.setDrawColor(236, 230, 247) // #ece6f7
    doc.setLineWidth(0.3)
    doc.line(12, footerY - 3, pageW - 12, footerY - 3)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(107, 101, 133) // #6b6585
    doc.text('DHIU · Unified CV Profile for Hudawi Graduates', 12, footerY + 2)
    doc.text('Generated via DHIU Career Connect', pageW - 12, footerY + 2, { align: 'right' })
  }

  // --- Header Banner ---
  const chips: string[] = []
  if (cv.pgDepartment) {
    chips.push(`PG · ${cv.pgDepartment.replace(/^Dept\. of\s+/i, '')}`)
  }
  if (cv.ugCampus) {
    chips.push(`UG · ${cv.ugCampus}`)
  }
  if (meta?.graduationYear) {
    chips.push(`Hudawi · Class of ${meta.graduationYear}`)
  }

  const textX = 52
  const textMaxW = pageW - textX - 12

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(21)
  const nameLines = doc.splitTextToSize(cv.personal.fullName || 'Hudawi Graduate', textMaxW)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10.5)
  const roleText = cv.jobPreferences.firstPreference || ''
  const roleLines = roleText ? doc.splitTextToSize(roleText, textMaxW) : []

  // Pre-calculate chip rows
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8)
  const chipRows: { label: string; w: number }[][] = []
  let currentRow: { label: string; w: number }[] = []
  let rowW = 0
  for (const chip of chips) {
    const w = Math.min(doc.getTextWidth(chip) + 7, textMaxW)
    if (currentRow.length > 0 && rowW + w + 2 > textMaxW) {
      chipRows.push(currentRow)
      currentRow = [{ label: chip, w }]
      rowW = w
    } else {
      currentRow.push({ label: chip, w })
      rowW += w + 2
    }
  }
  if (currentRow.length > 0) chipRows.push(currentRow)

  const headerContentH =
    12 +
    nameLines.length * 8 +
    (roleLines.length > 0 ? roleLines.length * 5 + 2 : 0) +
    chipRows.length * 7.5 +
    10
  const headerH = Math.max(58, headerContentH)

  // Draw sidebar background first (below header down to footer)
  doc.setFillColor(243, 236, 255) // #f3ecff
  doc.rect(0, headerH - 18, sideW, footerY - 3 - (headerH - 18), 'F')

  // Header violet background + rounded bottom-right corner
  doc.setFillColor(123, 47, 242) // #7b2ff2
  doc.rect(0, 0, pageW, headerH - 16, 'F')
  doc.setFillColor(91, 31, 196) // #5b1fc4
  doc.roundedRect(0, headerH - 32, pageW, 32, 16, 16, 'F')
  // Square off top-left and bottom-left of header
  doc.setFillColor(123, 47, 242)
  doc.rect(0, 0, 24, headerH, 'F')
  doc.setFillColor(91, 31, 196)
  doc.rect(0, headerH - 16, 24, 16, 'F')
  // Decorative circle top-right
  doc.setFillColor(141, 76, 245)
  doc.circle(pageW - 12, 8, 22, 'F')

  // Photo box (32mm x 38mm)
  const photoX = 12
  const photoY = 10
  const photoW = 32
  const photoH = 38
  doc.setFillColor(255, 255, 255)
  doc.setDrawColor(210, 185, 252)
  doc.setLineWidth(1)
  doc.roundedRect(photoX, photoY, photoW, photoH, 4, 4, 'FD')

  if (cv.personal.photoDataUrl) {
    try {
      const format = cv.personal.photoDataUrl.includes('image/png') ? 'PNG' : 'JPEG'
      doc.addImage(cv.personal.photoDataUrl, format, photoX + 0.8, photoY + 0.8, photoW - 1.6, photoH - 1.6)
    } catch {
      // Ignore invalid image data
    }
  } else {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7.5)
    doc.setTextColor(123, 47, 242)
    doc.text('Passport photo\n(Islamic attire)', photoX + photoW / 2, photoY + photoH / 2 - 2, {
      align: 'center',
    })
  }

  // Header name, role, chips
  let hy = 17
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(21)
  doc.setTextColor(255, 255, 255)
  doc.text(nameLines, textX, hy)
  hy += nameLines.length * 8

  if (roleLines.length > 0) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(10.5)
    doc.setTextColor(243, 236, 255)
    doc.text(roleLines, textX, hy)
    hy += roleLines.length * 5 + 2
  }

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7.8)
  for (const row of chipRows) {
    let cx = textX
    for (const item of row) {
      doc.setFillColor(143, 81, 246)
      doc.setDrawColor(179, 136, 250)
      doc.setLineWidth(0.3)
      doc.roundedRect(cx, hy - 3.8, item.w, 5.8, 2.9, 2.9, 'FD')
      doc.setTextColor(255, 255, 255)
      const clipped = doc.splitTextToSize(item.label, item.w - 4)[0] ?? item.label
      doc.text(clipped, cx + 3.5, hy)
      cx += item.w + 2
    }
    hy += 7.2
  }

  // --- Left Sidebar ---
  let sy = headerH + 8
  const sideX = 9
  const sideMaxW = sideW - 16

  const addSideHeading = (title: string) => {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8.5)
    doc.setTextColor(123, 47, 242)
    doc.text(title.toUpperCase(), sideX, sy)
    const tw = doc.getTextWidth(title.toUpperCase())
    doc.setDrawColor(227, 211, 255)
    doc.setLineWidth(0.35)
    doc.line(sideX + tw + 2.5, sy - 1, sideX + sideMaxW, sy - 1)
    sy += 5.5
  }

  addSideHeading('Details')
  const detailItems: [string, string][] = [
    ['Address', cv.personal.address],
    ['District', cv.personal.district],
    ['State', cv.personal.state],
    ...(meta?.dhiuId ? ([['DHIU ID', meta.dhiuId]] as [string, string][]) : []),
  ]
  for (const [k, v] of detailItems) {
    if (!v?.trim()) continue
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7.2)
    doc.setTextColor(107, 101, 133)
    doc.text(k.toUpperCase(), sideX, sy)
    sy += 3.6
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9)
    doc.setTextColor(27, 22, 48)
    const lines = doc.splitTextToSize(v.trim(), sideMaxW)
    doc.text(lines, sideX, sy)
    sy += lines.length * 4 + 2.5
  }

  if (meta?.verified) {
    doc.setFillColor(123, 47, 242)
    doc.roundedRect(sideX, sy, 34, 5.5, 2.75, 2.75, 'F')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7.5)
    doc.setTextColor(255, 255, 255)
    doc.text('✓ Verified by DHIU', sideX + 3, sy + 3.8)
    sy += 9
  } else {
    sy += 2
  }

  // Skills
  if (cv.skills.length > 0) {
    addSideHeading('Skills')
    let tx = sideX
    for (const skill of cv.skills.slice(0, 12)) {
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(7.6)
      const label = skill.name
      const tagW = Math.min(doc.getTextWidth(label) + 5.5, sideMaxW)
      if (tx > sideX && tx + tagW > sideX + sideMaxW) {
        tx = sideX
        sy += 6.2
      }
      doc.setFillColor(255, 255, 255)
      doc.setDrawColor(227, 211, 255)
      doc.setLineWidth(0.3)
      doc.roundedRect(tx, sy - 3.6, tagW, 5.2, 1.5, 1.5, 'FD')
      doc.setTextColor(91, 31, 196)
      const clipped = doc.splitTextToSize(label, tagW - 3)[0] ?? label
      doc.text(clipped, tx + 2.6, sy)
      tx += tagW + 1.8
    }
    sy += 9
  }

  // Languages
  if (cv.languages.length > 0) {
    addSideHeading('Languages')
    for (const lang of cv.languages) {
      const level = summarizeLanguageLevel(lang)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(8.8)
      doc.setTextColor(27, 22, 48)
      doc.text(lang.language, sideX, sy)

      doc.setFont('helvetica', 'bold')
      doc.setFontSize(7.4)
      const lw = doc.getTextWidth(level) + 5
      doc.setFillColor(255, 255, 255)
      doc.roundedRect(sideX + sideMaxW - lw, sy - 3.4, lw, 4.8, 2.4, 2.4, 'F')
      doc.setTextColor(123, 47, 242)
      doc.text(level, sideX + sideMaxW - lw / 2, sy, { align: 'center' })
      sy += 6.2
    }
  }

  // --- Right Main Column ---
  const mainX = sideW + 9
  const mainW = pageW - mainX - 11
  let my = headerH + 8

  const ensureMainSpace = (needed: number) => {
    if (my + needed > footerY - 6) {
      drawFooter()
      doc.addPage()
      doc.setFillColor(243, 236, 255)
      doc.rect(0, 0, sideW, footerY - 3, 'F')
      my = 16
    }
  }

  const addMainHeading = (title: string) => {
    ensureMainSpace(12)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8.8)
    doc.setTextColor(123, 47, 242)
    doc.text(title.toUpperCase(), mainX, my)
    const tw = doc.getTextWidth(title.toUpperCase())
    doc.setDrawColor(227, 211, 255)
    doc.setLineWidth(0.35)
    doc.line(mainX + tw + 3, my - 1, mainX + mainW, my - 1)
    my += 5.8
  }

  // 2. Professional Summary
  if (cv.professionalSummary.trim()) {
    addMainHeading('Professional Summary')
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9.3)
    doc.setTextColor(58, 52, 82)
    const lines = doc.splitTextToSize(cv.professionalSummary.trim(), mainW)
    ensureMainSpace(lines.length * 4.4 + 4)
    doc.text(lines, mainX, my)
    my += lines.length * 4.4 + 5.5
  }

  // 3 & 4 & 5. Education
  const externalQuals = getExternalQualifications(cv)
  if (cv.pgDepartment || cv.ugCampus || externalQuals.length > 0) {
    addMainHeading('Education')
    const eduItems: { title: string; sub: string }[] = []
    if (cv.pgDepartment) {
      eduItems.push({
        title: `PG · ${cv.pgDepartment}`,
        sub: `Darul Huda Islamic University (DHIU)${meta?.graduationYear ? ` · Graduated ${meta.graduationYear}` : ''}`,
      })
    }
    if (cv.ugCampus) {
      eduItems.push({
        title: 'UG · Hudawi Programme',
        sub: cv.ugCampus,
      })
    }
    for (const ext of externalQuals) {
      const statusPart = ext.status?.trim() ? ` · ${ext.status.trim()}` : ''
      eduItems.push({
        title: `${ext.group} · ${ext.courseName}`,
        sub: `${ext.institution}${statusPart}`,
      })
    }

    for (const item of eduItems) {
      const tLines = doc.splitTextToSize(item.title, mainW - 6)
      const sLines = doc.splitTextToSize(item.sub, mainW - 6)
      ensureMainSpace(tLines.length * 4.2 + sLines.length * 3.8 + 4)
      doc.setFillColor(123, 47, 242)
      doc.circle(mainX + 1.5, my - 1.1, 1, 'F')
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(9.5)
      doc.setTextColor(27, 22, 48)
      doc.text(tLines, mainX + 5, my)
      my += tLines.length * 4.2
      if (item.sub.trim()) {
        doc.setFont('helvetica', 'normal')
        doc.setFontSize(8.2)
        doc.setTextColor(107, 101, 133)
        doc.text(sLines, mainX + 5, my)
        my += sLines.length * 3.8
      }
      my += 2.8
    }
    my += 3
  }

  // 7. Experience & Achievements
  const validExp = cv.experiences.filter((e) => e.title.trim() || e.organisation.trim())
  if (validExp.length > 0) {
    addMainHeading('Experience & Achievements')
    for (const exp of validExp) {
      const sub = [exp.organisation, exp.duration].filter(Boolean).join(' · ')
      const tLines = doc.splitTextToSize(exp.title || 'Experience', mainW - 6)
      const sLines = sub ? doc.splitTextToSize(sub, mainW - 6) : []
      const dLines = exp.description.trim()
        ? doc.splitTextToSize(exp.description.trim(), mainW - 6)
        : []
      ensureMainSpace(
        tLines.length * 4.2 + sLines.length * 3.8 + dLines.length * 4 + 5,
      )
      doc.setFillColor(123, 47, 242)
      doc.circle(mainX + 1.5, my - 1.1, 1, 'F')
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(9.5)
      doc.setTextColor(27, 22, 48)
      doc.text(tLines, mainX + 5, my)
      my += tLines.length * 4.2
      if (sLines.length > 0) {
        doc.setFont('helvetica', 'normal')
        doc.setFontSize(8.2)
        doc.setTextColor(107, 101, 133)
        doc.text(sLines, mainX + 5, my)
        my += sLines.length * 3.8
      }
      if (dLines.length > 0) {
        doc.setFont('helvetica', 'normal')
        doc.setFontSize(8.8)
        doc.setTextColor(27, 22, 48)
        doc.text(dLines, mainX + 5, my + 0.5)
        my += dLines.length * 4 + 0.5
      }
      my += 3
    }
    my += 3
  }

  // 9. Preferred Positions
  const prefs = [
    { rank: '1ST', value: cv.jobPreferences.firstPreference },
    { rank: '2ND', value: cv.jobPreferences.secondPreference },
    { rank: '3RD', value: cv.jobPreferences.thirdPreference },
  ].filter((p) => p.value)

  if (prefs.length > 0) {
    addMainHeading('Preferred Positions')
    const gap = 3
    const cardW = (mainW - gap * 2) / 3
    const cardH = 15
    ensureMainSpace(cardH + 6)
    prefs.forEach((p, idx) => {
      const cx = mainX + idx * (cardW + gap)
      doc.setDrawColor(227, 211, 255)
      doc.setFillColor(255, 255, 255)
      doc.setLineWidth(0.35)
      doc.roundedRect(cx, my - 2, cardW, cardH, 2.5, 2.5, 'FD')
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(7)
      doc.setTextColor(123, 47, 242)
      doc.text(p.rank, cx + 3, my + 2.2)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(8.4)
      doc.setTextColor(27, 22, 48)
      const valLines = doc.splitTextToSize(p.value, cardW - 6).slice(0, 2)
      doc.text(valLines, cx + 3, my + 6.5)
    })
    my += cardH + 6
  }

  // Preferred Institutions & Commitment
  if (
    cv.jobPreferences.preferredInstitutions.length > 0 ||
    cv.jobPreferences.commitmentYears
  ) {
    addMainHeading('Preferred Institutions & Commitment')
    if (cv.jobPreferences.preferredInstitutions.length > 0) {
      let ix = mainX
      for (const inst of cv.jobPreferences.preferredInstitutions) {
        doc.setFont('helvetica', 'bold')
        doc.setFontSize(7.6)
        const tagW = Math.min(doc.getTextWidth(inst) + 6, mainW)
        if (ix > mainX && ix + tagW > mainX + mainW) {
          ix = mainX
          my += 6.2
          ensureMainSpace(8)
        }
        doc.setFillColor(255, 255, 255)
        doc.setDrawColor(227, 211, 255)
        doc.setLineWidth(0.3)
        doc.roundedRect(ix, my - 3.6, tagW, 5.2, 1.5, 1.5, 'FD')
        doc.setTextColor(91, 31, 196)
        const clipped = doc.splitTextToSize(inst, tagW - 3)[0] ?? inst
        doc.text(clipped, ix + 2.8, my)
        ix += tagW + 2
      }
      my += 7
    }
    if (cv.jobPreferences.commitmentYears) {
      ensureMainSpace(8)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(8.8)
      doc.setTextColor(27, 22, 48)
      doc.text('Commitment: ', mainX, my)
      const cw = doc.getTextWidth('Commitment: ')
      doc.setFont('helvetica', 'normal')
      doc.text(cv.jobPreferences.commitmentYears, mainX + cw, my)
    }
  }

  drawFooter()
  void pageH
  doc.save(`${safeFileSlug(cv.personal.fullName || 'hudawi-cv')}-unified-cv.pdf`)
}

export function buildUnifiedCvWordHtml(cv: UnifiedCvProfile, meta?: UnifiedCvMeta): string {
  const fullName = escapeHtml(cv.personal.fullName || 'Hudawi Graduate')
  const firstPref = escapeHtml(cv.jobPreferences.firstPreference || '')
  const pgDept = cv.pgDepartment ? escapeHtml(cv.pgDepartment) : ''
  const ugCampus = cv.ugCampus ? escapeHtml(cv.ugCampus) : ''
  const gradYear = meta?.graduationYear ? escapeHtml(meta.graduationYear) : ''

  const chipsHtml = [
    pgDept ? `PG · ${escapeHtml(cv.pgDepartment.replace(/^Dept\. of\s+/i, ''))}` : '',
    ugCampus ? `UG · ${ugCampus}` : '',
    gradYear ? `Hudawi · Class of ${gradYear}` : '',
  ]
    .filter(Boolean)
    .map(
      (c) =>
        `<span style="display:inline-block;background:#8f51f6;border:1px solid #b388fa;color:#ffffff;border-radius:12px;padding:3px 10px;font-size:8.5pt;font-weight:bold;margin:3px 4px 0 0;">${c}</span>`,
    )
    .join('')

  const photoHtml = cv.personal.photoDataUrl
    ? `<img src="${cv.personal.photoDataUrl}" width="96" height="114" style="border-radius:10px;border:2px solid #e3d3ff;object-fit:cover;" />`
    : `<div style="width:96px;height:114px;background:#ffffff;border-radius:10px;border:2px solid #e3d3ff;color:#7b2ff2;font-size:8pt;font-weight:bold;text-align:center;padding-top:40px;">Passport photo<br/>(Islamic attire)</div>`

  const detailsRows = [
    ['Address', cv.personal.address],
    ['District', cv.personal.district],
    ['State', cv.personal.state],
    ...(meta?.dhiuId ? [['DHIU ID', meta.dhiuId]] : []),
  ]
    .filter(([, v]) => Boolean(v?.trim()))
    .map(
      ([k, v]) => `
      <div style="font-size:7.5pt;font-weight:bold;color:#6b6585;text-transform:uppercase;margin-top:8px;">${escapeHtml(k)}</div>
      <div style="font-size:9.5pt;font-weight:bold;color:#1b1630;margin-top:1px;">${escapeHtml(v)}</div>`,
    )
    .join('')

  const verifiedBadge = meta?.verified
    ? `<div style="margin-top:10px;"><span style="display:inline-block;background:#7b2ff2;color:#ffffff;font-size:8pt;font-weight:bold;padding:3px 10px;border-radius:12px;">&#10003; Verified by DHIU</span></div>`
    : ''

  const skillsHtml =
    cv.skills.length > 0
      ? `<div style="margin-top:18px;">
          <div style="font-size:9pt;font-weight:bold;letter-spacing:1px;text-transform:uppercase;color:#7b2ff2;border-bottom:1px solid #e3d3ff;padding-bottom:3px;margin-bottom:8px;">Skills</div>
          <div>${cv.skills
            .slice(0, 12)
            .map(
              (s) =>
                `<span style="display:inline-block;background:#ffffff;border:1px solid #e3d3ff;color:#5b1fc4;border-radius:5px;padding:2px 7px;font-size:8.5pt;font-weight:bold;margin:0 4px 4px 0;">${escapeHtml(s.name)}</span>`,
            )
            .join('')}</div>
        </div>`
      : ''

  const languagesHtml =
    cv.languages.length > 0
      ? `<div style="margin-top:18px;">
          <div style="font-size:9pt;font-weight:bold;letter-spacing:1px;text-transform:uppercase;color:#7b2ff2;border-bottom:1px solid #e3d3ff;padding-bottom:3px;margin-bottom:8px;">Languages</div>
          <table style="width:100%;border-collapse:collapse;">
            ${cv.languages
              .map(
                (l) => `
              <tr>
                <td style="padding:3px 0;font-size:9pt;font-weight:bold;color:#1b1630;">${escapeHtml(l.language)}</td>
                <td style="padding:3px 0;text-align:right;"><span style="background:#ffffff;color:#7b2ff2;font-size:8pt;font-weight:bold;padding:1px 8px;border-radius:10px;">${escapeHtml(summarizeLanguageLevel(l))}</span></td>
              </tr>`,
              )
              .join('')}
          </table>
        </div>`
      : ''

  const summaryHtml = cv.professionalSummary.trim()
    ? `<div style="margin-bottom:16px;">
        <div style="font-size:9pt;font-weight:bold;letter-spacing:1px;text-transform:uppercase;color:#7b2ff2;border-bottom:1px solid #e3d3ff;padding-bottom:3px;margin-bottom:8px;">Professional Summary</div>
        <p style="font-size:9.5pt;line-height:1.55;color:#3a3452;margin:0;">${escapeHtml(cv.professionalSummary.trim())}</p>
      </div>`
    : ''

  const externalQuals = getExternalQualifications(cv)
  const eduItemsHtml = [
    pgDept
      ? `<div style="margin-bottom:8px;"><b style="font-size:9.5pt;color:#1b1630;">&#8226; PG · ${pgDept}</b><br/><span style="font-size:8.5pt;color:#6b6585;">Darul Huda Islamic University (DHIU)${gradYear ? ` · Graduated ${gradYear}` : ''}</span></div>`
      : '',
    ugCampus
      ? `<div style="margin-bottom:8px;"><b style="font-size:9.5pt;color:#1b1630;">&#8226; UG · Hudawi Programme</b><br/><span style="font-size:8.5pt;color:#6b6585;">${ugCampus}</span></div>`
      : '',
    ...externalQuals.map((ext) => {
      const statusPart = ext.status?.trim() ? ` · ${escapeHtml(ext.status.trim())}` : ''
      return `<div style="margin-bottom:8px;"><b style="font-size:9.5pt;color:#1b1630;">&#8226; ${escapeHtml(ext.group)} · ${escapeHtml(ext.courseName)}</b><br/><span style="font-size:8.5pt;color:#6b6585;">${escapeHtml(ext.institution)}${statusPart}</span></div>`
    }),
  ]
    .filter(Boolean)
    .join('')

  const educationHtml = eduItemsHtml
    ? `<div style="margin-bottom:16px;">
        <div style="font-size:9pt;font-weight:bold;letter-spacing:1px;text-transform:uppercase;color:#7b2ff2;border-bottom:1px solid #e3d3ff;padding-bottom:3px;margin-bottom:8px;">Education</div>
        ${eduItemsHtml}
      </div>`
    : ''

  const validExp = cv.experiences.filter((e) => e.title.trim() || e.organisation.trim())
  const expHtml =
    validExp.length > 0
      ? `<div style="margin-bottom:16px;">
          <div style="font-size:9pt;font-weight:bold;letter-spacing:1px;text-transform:uppercase;color:#7b2ff2;border-bottom:1px solid #e3d3ff;padding-bottom:3px;margin-bottom:8px;">Experience &amp; Achievements</div>
          ${validExp
            .map((exp) => {
              const sub = [exp.organisation, exp.duration].filter(Boolean).join(' · ')
              return `<div style="margin-bottom:9px;">
                <b style="font-size:9.5pt;color:#1b1630;">&#8226; ${escapeHtml(exp.title || 'Experience')}</b>
                ${sub ? `<br/><span style="font-size:8.5pt;color:#6b6585;">${escapeHtml(sub)}</span>` : ''}
                ${exp.description.trim() ? `<p style="font-size:9pt;color:#1b1630;margin:3px 0 0 10px;">${escapeHtml(exp.description.trim())}</p>` : ''}
              </div>`
            })
            .join('')}
        </div>`
      : ''

  const prefs = [
    { rank: '1st', value: cv.jobPreferences.firstPreference },
    { rank: '2nd', value: cv.jobPreferences.secondPreference },
    { rank: '3rd', value: cv.jobPreferences.thirdPreference },
  ].filter((p) => p.value)

  const prefsHtml =
    prefs.length > 0
      ? `<div style="margin-bottom:16px;">
          <div style="font-size:9pt;font-weight:bold;letter-spacing:1px;text-transform:uppercase;color:#7b2ff2;border-bottom:1px solid #e3d3ff;padding-bottom:3px;margin-bottom:8px;">Preferred Positions</div>
          <table style="width:100%;border-collapse:separate;border-spacing:6px 0;">
            <tr>
              ${prefs
                .map(
                  (p) =>
                    `<td style="width:33%;border:1px solid #e3d3ff;border-radius:8px;padding:7px 9px;vertical-align:top;">
                      <div style="font-size:7.5pt;font-weight:bold;color:#7b2ff2;text-transform:uppercase;">${p.rank}</div>
                      <div style="font-size:9pt;font-weight:bold;color:#1b1630;margin-top:2px;">${escapeHtml(p.value)}</div>
                    </td>`,
                )
                .join('')}
            </tr>
          </table>
        </div>`
      : ''

  const instHtml =
    cv.jobPreferences.preferredInstitutions.length > 0 || cv.jobPreferences.commitmentYears
      ? `<div style="margin-bottom:12px;">
          <div style="font-size:9pt;font-weight:bold;letter-spacing:1px;text-transform:uppercase;color:#7b2ff2;border-bottom:1px solid #e3d3ff;padding-bottom:3px;margin-bottom:8px;">Preferred Institutions &amp; Commitment</div>
          <div>${cv.jobPreferences.preferredInstitutions
            .map(
              (inst) =>
                `<span style="display:inline-block;background:#ffffff;border:1px solid #e3d3ff;color:#5b1fc4;border-radius:5px;padding:2px 7px;font-size:8.5pt;font-weight:bold;margin:0 4px 4px 0;">${escapeHtml(inst)}</span>`,
            )
            .join('')}</div>
          ${
            cv.jobPreferences.commitmentYears
              ? `<p style="font-size:9pt;color:#1b1630;margin-top:7px;"><b>Commitment:</b> ${escapeHtml(cv.jobPreferences.commitmentYears)}</p>`
              : ''
          }
        </div>`
      : ''

  return `
  <html xmlns:o="urn:schemas-microsoft-com:office:office"
        xmlns:w="urn:schemas-microsoft-com:office:word"
        xmlns="http://www.w3.org/TR/REC-html40">
    <head>
      <meta charset="utf-8" />
      <title>${fullName} — DHIU Unified CV</title>
    </head>
    <body style="font-family:Calibri,Arial,sans-serif;color:#1b1630;margin:0;padding:0;background:#ffffff;">
      <table style="width:100%;border-collapse:collapse;">
        <tr>
          <td colspan="2" style="background:#7b2ff2;color:#ffffff;padding:22px 24px;">
            <table style="width:100%;border-collapse:collapse;">
              <tr>
                <td style="width:110px;vertical-align:middle;">${photoHtml}</td>
                <td style="padding-left:14px;vertical-align:middle;">
                  <h1 style="margin:0;font-size:21pt;font-weight:bold;color:#ffffff;">${fullName}</h1>
                  ${firstPref ? `<div style="margin-top:4px;font-size:10.5pt;color:#f3ecff;">${firstPref}</div>` : ''}
                  <div style="margin-top:8px;">${chipsHtml}</div>
                </td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td style="width:33%;background:#f3ecff;padding:20px 16px;vertical-align:top;">
            <div style="font-size:9pt;font-weight:bold;letter-spacing:1px;text-transform:uppercase;color:#7b2ff2;border-bottom:1px solid #e3d3ff;padding-bottom:3px;margin-bottom:6px;">Details</div>
            ${detailsRows}
            ${verifiedBadge}
            ${skillsHtml}
            ${languagesHtml}
          </td>
          <td style="width:67%;background:#ffffff;padding:20px 22px;vertical-align:top;">
            ${summaryHtml}
            ${educationHtml}
            ${expHtml}
            ${prefsHtml}
            ${instHtml}
          </td>
        </tr>
        <tr>
          <td colspan="2" style="border-top:1px solid #ece6f7;padding:10px 24px;font-size:8pt;color:#6b6585;">
            <table style="width:100%;border-collapse:collapse;">
              <tr>
                <td>DHIU · Unified CV Profile for Hudawi Graduates</td>
                <td style="text-align:right;">Generated via DHIU Career Connect</td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </body>
  </html>`
}

export function downloadUnifiedCvWord(cv: UnifiedCvProfile, meta?: UnifiedCvMeta) {
  const html = buildUnifiedCvWordHtml(cv, meta)
  const blob = new Blob(['\ufeff', html], { type: 'application/msword' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${safeFileSlug(cv.personal.fullName || 'hudawi-cv')}-unified-cv.doc`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
