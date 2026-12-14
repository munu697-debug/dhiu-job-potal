import type { UnifiedCvProfile } from '../../types/unifiedCv'
import type { UnifiedCvMeta } from '../../lib/utils/unifiedCvPdf'

interface UnifiedCvPreviewProps {
  cv: UnifiedCvProfile
  meta?: UnifiedCvMeta
}

function summarizeLevel(lang: UnifiedCvProfile['languages'][number]): string {
  const levels = [lang.reading, lang.writing, lang.speaking, lang.listening]
  if (levels.every((l) => l === levels[0])) return levels[0]
  return `${lang.speaking} (S) · ${lang.reading} (R)`
}

export function UnifiedCvPreview({ cv, meta }: UnifiedCvPreviewProps) {
  const externalQuals = [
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

  const validExp = cv.experiences.filter((e) => e.title.trim() || e.organisation.trim())
  const prefs = [
    { rank: '1st', value: cv.jobPreferences.firstPreference },
    { rank: '2nd', value: cv.jobPreferences.secondPreference },
    { rank: '3rd', value: cv.jobPreferences.thirdPreference },
  ].filter((p) => p.value)

  return (
    <div className="overflow-x-auto rounded-2xl bg-[#efeaf8] p-3 sm:p-5">
      <div
        className="relative mx-auto grid w-full max-w-[210mm] grid-cols-1 overflow-hidden bg-white text-[#1b1630] shadow-[0_10px_40px_rgba(91,31,196,0.18)] md:grid-cols-[68mm_1fr]"
        style={{ fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}
      >
        {/* Header */}
        <header className="relative flex flex-col gap-5 overflow-hidden rounded-br-[18mm] bg-gradient-to-br from-[#7b2ff2] to-[#5b1fc4] p-6 text-white sm:flex-row sm:items-center md:col-span-2 md:px-10 md:py-8">
          <div className="pointer-events-none absolute -top-12 -right-10 h-40 w-40 rounded-full bg-white/10" />
          <div className="grid h-[38mm] w-[32mm] shrink-0 place-items-center overflow-hidden rounded-[6mm] border-[3px] border-white/60 bg-white text-center text-[9px] font-semibold text-[#7b2ff2]">
            {cv.personal.photoDataUrl ? (
              <img
                src={cv.personal.photoDataUrl}
                alt={cv.personal.fullName || 'Candidate'}
                className="h-full w-full object-cover"
              />
            ) : (
              <span>
                Passport photo
                <br />
                (Islamic attire)
              </span>
            )}
          </div>
          <div className="relative z-10 min-w-0">
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-[26px] leading-tight">
              {cv.personal.fullName || 'Hudawi Graduate'}
            </h1>
            {cv.jobPreferences.firstPreference && (
              <div className="mt-1 text-xs font-medium text-white/90">
                {cv.jobPreferences.firstPreference}
              </div>
            )}
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {cv.pgDepartment && (
                <span className="rounded-full border border-white/30 bg-white/15 px-2.5 py-1 text-[9.5px] font-semibold">
                  PG · {cv.pgDepartment.replace(/^Dept\. of\s+/i, '')}
                </span>
              )}
              {cv.ugCampus && (
                <span className="rounded-full border border-white/30 bg-white/15 px-2.5 py-1 text-[9.5px] font-semibold">
                  UG · {cv.ugCampus}
                </span>
              )}
              {meta?.graduationYear && (
                <span className="rounded-full border border-white/30 bg-white/15 px-2.5 py-1 text-[9.5px] font-semibold">
                  Hudawi · Class of {meta.graduationYear}
                </span>
              )}
            </div>
          </div>
        </header>

        {/* Left Sidebar */}
        <aside className="bg-[#f3ecff] px-6 py-7">
          <section className="mb-6">
            <h2 className="mb-2 flex items-center gap-2 text-[10px] font-extrabold tracking-[1.4px] uppercase text-[#7b2ff2] after:h-px after:flex-1 after:bg-[#e3d3ff]">
              Details
            </h2>
            {cv.personal.address && (
              <>
                <div className="mt-2 text-[8.5px] font-bold tracking-wider uppercase text-[#6b6585]">
                  Address
                </div>
                <div className="text-[10.5px] font-semibold break-words">
                  {cv.personal.address}
                </div>
              </>
            )}
            {cv.personal.district && (
              <>
                <div className="mt-2 text-[8.5px] font-bold tracking-wider uppercase text-[#6b6585]">
                  District
                </div>
                <div className="text-[10.5px] font-semibold">{cv.personal.district}</div>
              </>
            )}
            {cv.personal.state && (
              <>
                <div className="mt-2 text-[8.5px] font-bold tracking-wider uppercase text-[#6b6585]">
                  State
                </div>
                <div className="text-[10.5px] font-semibold">{cv.personal.state}</div>
              </>
            )}
            {meta?.dhiuId && (
              <>
                <div className="mt-2 text-[8.5px] font-bold tracking-wider uppercase text-[#6b6585]">
                  DHIU ID
                </div>
                <div className="text-[10.5px] font-semibold">{meta.dhiuId}</div>
              </>
            )}
            {meta?.verified && (
              <div className="mt-3 inline-flex items-center gap-1 rounded-full bg-[#7b2ff2] px-2.5 py-1 text-[8.5px] font-bold text-white">
                ✓ Verified by DHIU
              </div>
            )}
          </section>

          {cv.skills.length > 0 && (
            <section className="mb-6">
              <h2 className="mb-2 flex items-center gap-2 text-[10px] font-extrabold tracking-[1.4px] uppercase text-[#7b2ff2] after:h-px after:flex-1 after:bg-[#e3d3ff]">
                Skills
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {cv.skills.slice(0, 12).map((s) => (
                  <span
                    key={s.name}
                    className="rounded-[5px] border border-[#e3d3ff] bg-white px-2 py-0.5 text-[9px] font-semibold text-[#5b1fc4]"
                  >
                    {s.name}
                  </span>
                ))}
              </div>
            </section>
          )}

          {cv.languages.length > 0 && (
            <section>
              <h2 className="mb-2 flex items-center gap-2 text-[10px] font-extrabold tracking-[1.4px] uppercase text-[#7b2ff2] after:h-px after:flex-1 after:bg-[#e3d3ff]">
                Languages
              </h2>
              <div className="space-y-1.5">
                {cv.languages.map((l) => (
                  <div
                    key={l.language}
                    className="flex items-center justify-between text-[10px] font-semibold"
                  >
                    <span>{l.language}</span>
                    <span className="rounded-full bg-white px-2 py-0.5 text-[8.5px] font-bold text-[#7b2ff2]">
                      {summarizeLevel(l)}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </aside>

        {/* Main Column */}
        <main className="px-7 py-7">
          {cv.professionalSummary.trim() && (
            <section className="mb-6">
              <h2 className="mb-2 flex items-center gap-2 text-[10px] font-extrabold tracking-[1.4px] uppercase text-[#7b2ff2] after:h-px after:flex-1 after:bg-[#e3d3ff]">
                Professional Summary
              </h2>
              <p className="text-[10.5px] leading-[1.65] text-[#3a3452]">
                {cv.professionalSummary}
              </p>
            </section>
          )}

          {(cv.pgDepartment || cv.ugCampus || externalQuals.length > 0) && (
            <section className="mb-6">
              <h2 className="mb-2 flex items-center gap-2 text-[10px] font-extrabold tracking-[1.4px] uppercase text-[#7b2ff2] after:h-px after:flex-1 after:bg-[#e3d3ff]">
                Education
              </h2>
              <div className="space-y-2.5">
                {cv.pgDepartment && (
                  <div className="relative pl-3 before:absolute before:top-1.5 before:left-0 before:h-1.5 before:w-1.5 before:rounded-full before:bg-[#7b2ff2]">
                    <b className="block text-[11px] font-bold">PG · {cv.pgDepartment}</b>
                    <small className="text-[9px] font-medium text-[#6b6585]">
                      Darul Huda Islamic University (DHIU)
                      {meta?.graduationYear ? ` · Graduated ${meta.graduationYear}` : ''}
                    </small>
                  </div>
                )}
                {cv.ugCampus && (
                  <div className="relative pl-3 before:absolute before:top-1.5 before:left-0 before:h-1.5 before:w-1.5 before:rounded-full before:bg-[#7b2ff2]">
                    <b className="block text-[11px] font-bold">UG · Hudawi Programme</b>
                    <small className="text-[9px] font-medium text-[#6b6585]">{cv.ugCampus}</small>
                  </div>
                )}
                {externalQuals.map((ext) => (
                  <div
                    key={ext.id}
                    className="relative pl-3 before:absolute before:top-1.5 before:left-0 before:h-1.5 before:w-1.5 before:rounded-full before:bg-[#7b2ff2]"
                  >
                    <b className="block text-[11px] font-bold">
                      {ext.group} · {ext.courseName}
                    </b>
                    <small className="text-[9px] font-medium text-[#6b6585]">
                      {ext.institution}
                      {ext.status?.trim() ? ` · ${ext.status.trim()}` : ''}
                    </small>
                  </div>
                ))}
              </div>
            </section>
          )}

          {validExp.length > 0 && (
            <section className="mb-6">
              <h2 className="mb-2 flex items-center gap-2 text-[10px] font-extrabold tracking-[1.4px] uppercase text-[#7b2ff2] after:h-px after:flex-1 after:bg-[#e3d3ff]">
                Experience &amp; Achievements
              </h2>
              <div className="space-y-2.5">
                {validExp.map((exp) => (
                  <div
                    key={exp.id}
                    className="relative pl-3 before:absolute before:top-1.5 before:left-0 before:h-1.5 before:w-1.5 before:rounded-full before:bg-[#7b2ff2]"
                  >
                    <b className="block text-[11px] font-bold">{exp.title || 'Experience'}</b>
                    {(exp.organisation || exp.duration) && (
                      <small className="text-[9px] font-medium text-[#6b6585]">
                        {[exp.organisation, exp.duration].filter(Boolean).join(' · ')}
                      </small>
                    )}
                    {exp.description.trim() && (
                      <p className="mt-0.5 text-[10px] leading-relaxed text-[#1b1630]">
                        {exp.description}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {prefs.length > 0 && (
            <section className="mb-6">
              <h2 className="mb-2 flex items-center gap-2 text-[10px] font-extrabold tracking-[1.4px] uppercase text-[#7b2ff2] after:h-px after:flex-1 after:bg-[#e3d3ff]">
                Preferred Positions
              </h2>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {prefs.map((p) => (
                  <div key={p.rank} className="rounded-lg border border-[#e3d3ff] px-2.5 py-2">
                    <em className="block text-[8px] font-extrabold tracking-wider uppercase not-italic text-[#7b2ff2]">
                      {p.rank}
                    </em>
                    <b className="text-[10px] font-bold">{p.value}</b>
                  </div>
                ))}
              </div>
            </section>
          )}

          {(cv.jobPreferences.preferredInstitutions.length > 0 ||
            cv.jobPreferences.commitmentYears) && (
            <section>
              <h2 className="mb-2 flex items-center gap-2 text-[10px] font-extrabold tracking-[1.4px] uppercase text-[#7b2ff2] after:h-px after:flex-1 after:bg-[#e3d3ff]">
                Preferred Institutions &amp; Commitment
              </h2>
              {cv.jobPreferences.preferredInstitutions.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {cv.jobPreferences.preferredInstitutions.map((inst) => (
                    <span
                      key={inst}
                      className="rounded-[5px] border border-[#e3d3ff] bg-white px-2 py-0.5 text-[9px] font-semibold text-[#5b1fc4]"
                    >
                      {inst}
                    </span>
                  ))}
                </div>
              )}
              {cv.jobPreferences.commitmentYears && (
                <p className="mt-2 text-[10px]">
                  <b>Commitment:</b> {cv.jobPreferences.commitmentYears}
                </p>
              )}
            </section>
          )}
        </main>

        {/* Footer */}
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#ece6f7] px-7 py-3 text-[8.5px] text-[#6b6585] md:col-span-2 md:px-10">
          <span>DHIU · Unified CV Profile for Hudawi Graduates</span>
          <span>Generated via DHIU Career Connect</span>
        </footer>
      </div>
    </div>
  )
}
