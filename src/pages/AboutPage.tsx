import { Check, Minus } from 'lucide-react'

const OBJECTIVES = [
  'Provide verified employment opportunities for Hudawi graduates.',
  'Enable academic exchange programmes for Degree and PG students.',
  'Coordinate DORA programmes for Hudawis and PG scholars.',
  'Offer structured internship placements for PG students.',
  'Empower verified institutions to publish and manage opportunities.',
  'Maintain secure personal profiles, private CVs, and audit-logged workflows.',
]

const MATRIX_ROWS = [
  { track: 'Jobs', visitor: 'Browse', hudawi: true, degree: false, pg: false },
  { track: 'DORA Programme', visitor: 'Browse', hudawi: true, degree: false, pg: true },
  { track: 'Academic Exchange', visitor: 'Browse', hudawi: false, degree: true, pg: true },
  { track: 'Internships', visitor: 'Browse', hudawi: false, degree: false, pg: true },
]

export function AboutPage() {
  return (
    <div className="bg-white py-12 sm:py-16">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <span className="text-xs font-bold uppercase tracking-widest text-edu-600">
          Darul Huda Islamic University
        </span>
        <h1 className="mt-2 font-display text-3xl font-extrabold text-edu-900 sm:text-4xl">
          About DHIU Career Connect
        </h1>
        <p className="mt-4 text-base leading-relaxed text-slate-600">
          DHIU Career Connect is the centralised online platform connecting Darul Huda graduates (Hudawis), current Degree and Postgraduate students, affiliated educational institutions, mosques, SMF wings, and approved partner organisations.
        </p>

        {/* Objectives */}
        <div className="mt-10 rounded-3xl border border-slate-100 bg-slate-50/70 p-6 sm:p-8">
          <h2 className="font-display text-xl font-bold text-edu-900">
            Platform Objectives
          </h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {OBJECTIVES.map((obj) => (
              <li key={obj} className="flex items-start gap-2.5 text-sm text-slate-700">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-edu-600 text-white">
                  <Check className="h-3 w-3" />
                </span>
                <span>{obj}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Eligibility Matrix */}
        <div className="mt-12">
          <h2 className="font-display text-xl font-bold text-edu-900">
            Official Opportunity Eligibility Matrix
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            All published opportunities can be browsed publicly. Applications are restricted to verified, eligible user categories.
          </p>

          <div className="mt-5 overflow-hidden rounded-2xl border border-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="bg-edu-900 text-white">
                <tr>
                  <th className="px-4 py-3 font-semibold">Opportunity</th>
                  <th className="px-4 py-3 font-semibold">Visitor</th>
                  <th className="px-4 py-3 font-semibold">Hudawi</th>
                  <th className="px-4 py-3 font-semibold">Degree</th>
                  <th className="px-4 py-3 font-semibold">PG</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {MATRIX_ROWS.map((row) => (
                  <tr key={row.track}>
                    <td className="px-4 py-3.5 font-semibold text-edu-900">
                      {row.track}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">{row.visitor}</td>
                    <td className="px-4 py-3.5">
                      {row.hudawi ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-edu-50 px-2.5 py-0.5 text-xs font-semibold text-edu-700">
                          <Check className="h-3.5 w-3.5" /> Apply
                        </span>
                      ) : (
                        <Minus className="h-4 w-4 text-slate-300" />
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      {row.degree ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-edu-50 px-2.5 py-0.5 text-xs font-semibold text-edu-700">
                          <Check className="h-3.5 w-3.5" /> Apply
                        </span>
                      ) : (
                        <Minus className="h-4 w-4 text-slate-300" />
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      {row.pg ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-edu-50 px-2.5 py-0.5 text-xs font-semibold text-edu-700">
                          <Check className="h-3.5 w-3.5" /> Apply
                        </span>
                      ) : (
                        <Minus className="h-4 w-4 text-slate-300" />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}
