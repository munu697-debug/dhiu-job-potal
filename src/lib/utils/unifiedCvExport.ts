import type { UnifiedCvProfile } from '../../types/unifiedCv'
import type { ExportSection } from './exportDetails'

export function unifiedCvToExportSections(cv: UnifiedCvProfile | null | undefined): ExportSection[] {
  if (!cv) return []
  const sections: ExportSection[] = []

  const personalFields = [
    cv.personal?.fullName ? { label: 'Portfolio Full Name', value: cv.personal.fullName } : null,
    cv.personal?.address ? { label: 'Address', value: cv.personal.address } : null,
    cv.personal?.district ? { label: 'District', value: cv.personal.district } : null,
    cv.personal?.state ? { label: 'State', value: cv.personal.state } : null,
    cv.ugCampus ? { label: 'UG Campus', value: cv.ugCampus } : null,
    cv.pgDepartment ? { label: 'PG Department of DHIU', value: cv.pgDepartment } : null,
  ].filter((f): f is { label: string; value: string } => Boolean(f))

  if (personalFields.length > 0 || cv.professionalSummary || cv.personal?.photoDataUrl) {
    sections.push({
      heading: 'Hudawi Portfolio — Academic & Personal Profile',
      imageDataUrl: cv.personal?.photoDataUrl || undefined,
      fields: [
        ...personalFields,
        ...(cv.professionalSummary
          ? [{ label: 'Professional Summary', value: cv.professionalSummary }]
          : []),
      ],
    })
  }

  const eduEntries = [
    ...(cv.education?.masters ?? []).map((e) => ({
      label: "External Master's Degree",
      value: `${e.courseName}${e.institution ? ` — ${e.institution}` : ''}${e.status ? ` (${e.status})` : ''}`,
    })),
    ...(cv.education?.bachelors ?? []).map((e) => ({
      label: "External Bachelor's Degree",
      value: `${e.courseName}${e.institution ? ` — ${e.institution}` : ''}${e.status ? ` (${e.status})` : ''}`,
    })),
    ...(cv.education?.professional ?? []).map((e) => ({
      label: 'Professional Course',
      value: `${e.courseName}${e.institution ? ` — ${e.institution}` : ''}${e.status ? ` (${e.status})` : ''}`,
    })),
  ].filter((f) => f.value.trim().length > 0)

  if (eduEntries.length > 0) {
    sections.push({
      heading: 'Education & Professional Courses',
      fields: eduEntries,
    })
  }

  if (cv.skills?.length > 0) {
    sections.push({
      heading: 'Skills & Languages',
      fields: [
        { label: 'Skills', value: cv.skills.map((s) => s.name).join(', ') },
        ...(cv.languages?.length > 0
          ? [
              {
                label: 'Languages',
                value: cv.languages
                  .map(
                    (l) =>
                      `${l.language} (R: ${l.reading}, W: ${l.writing}, S: ${l.speaking}, L: ${l.listening})`,
                  )
                  .join('; '),
              },
            ]
          : []),
      ],
    })
  } else if (cv.languages?.length > 0) {
    sections.push({
      heading: 'Language Proficiency',
      fields: [
        {
          label: 'Languages',
          value: cv.languages
            .map(
              (l) =>
                `${l.language} (R: ${l.reading}, W: ${l.writing}, S: ${l.speaking}, L: ${l.listening})`,
            )
            .join('; '),
        },
      ],
    })
  }

  if (cv.experiences?.length > 0) {
    sections.push({
      heading: 'Experience & Achievements',
      fields: cv.experiences.map((exp, i) => ({
        label: `${i + 1}. ${exp.title || 'Experience'}`,
        value: [exp.organisation, exp.duration, exp.description, exp.link]
          .filter(Boolean)
          .join(' · '),
      })),
    })
  }

  if (cv.jobPreferences?.selectedPositions?.length > 0) {
    sections.push({
      heading: 'Preferred Job Positions & Commitment',
      fields: [
        { label: 'Selected Positions', value: cv.jobPreferences.selectedPositions.join(', ') },
        ...(cv.jobPreferences.firstPreference
          ? [{ label: '1st Preference', value: cv.jobPreferences.firstPreference }]
          : []),
        ...(cv.jobPreferences.secondPreference
          ? [{ label: '2nd Preference', value: cv.jobPreferences.secondPreference }]
          : []),
        ...(cv.jobPreferences.thirdPreference
          ? [{ label: '3rd Preference', value: cv.jobPreferences.thirdPreference }]
          : []),
        ...(cv.jobPreferences.preferredInstitutions?.length > 0
          ? [
              {
                label: 'Preferred Institutions',
                value: cv.jobPreferences.preferredInstitutions.join(', '),
              },
            ]
          : []),
        ...(cv.jobPreferences.commitmentYears
          ? [{ label: 'Commitment', value: cv.jobPreferences.commitmentYears }]
          : []),
      ],
    })
  }

  return sections
}
