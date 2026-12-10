import { Link } from 'react-router-dom'
import { Briefcase, Calendar, MapPin } from 'lucide-react'
import type { Opportunity } from '../../types/opportunity'
import { OPPORTUNITY_TYPE_LABELS, ROLE_LABELS } from '../../lib/permissions/eligibility'

interface OpportunityCardProps {
  opportunity: Opportunity
  highlighted?: boolean
}

export function OpportunityCard({ opportunity, highlighted = false }: OpportunityCardProps) {
  return (
    <Link
      to={`/opportunities/${opportunity.slug}`}
      className={`group flex h-full flex-col justify-between rounded-2xl border p-5 transition-all duration-200 ${
        highlighted
          ? 'border-edu-600 bg-edu-600 text-white shadow-xl shadow-edu-600/20 hover:-translate-y-0.5'
          : 'border-slate-100 bg-white text-slate-900 shadow-sm hover:-translate-y-0.5 hover:border-edu-200 hover:shadow-md'
      }`}
    >
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${
                highlighted
                  ? 'bg-white/15 text-white'
                  : 'bg-edu-50 text-edu-700'
              }`}
            >
              {opportunity.institutionShortCode}
            </span>
            <div>
              <p
                className={`text-xs font-semibold ${
                  highlighted ? 'text-edu-100' : 'text-slate-700'
                }`}
              >
                {opportunity.institutionName}
              </p>
              <span
                className={`inline-block text-[11px] font-medium ${
                  highlighted ? 'text-edu-200' : 'text-edu-600'
                }`}
              >
                {OPPORTUNITY_TYPE_LABELS[opportunity.opportunityType]}
              </span>
            </div>
          </div>
        </div>

        <h3
          className={`mt-4 font-display text-base font-bold leading-snug ${
            highlighted ? 'text-white' : 'text-edu-900 group-hover:text-edu-600'
          }`}
        >
          {opportunity.title}
        </h3>

        <div
          className={`mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs ${
            highlighted ? 'text-edu-100/90' : 'text-slate-500'
          }`}
        >
          <span className="inline-flex items-center gap-1">
            <Briefcase className="h-3.5 w-3.5" />
            {opportunity.workMode}
          </span>
          <span className="inline-flex items-center gap-1">
            <MapPin className="h-3.5 w-3.5" />
            {opportunity.location}
          </span>
        </div>

        <div className="mt-3.5 flex flex-wrap gap-1.5">
          {opportunity.eligibleRoles.map((role) => (
            <span
              key={role}
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                highlighted
                  ? 'bg-edu-700/80 text-white'
                  : 'bg-edu-50 text-edu-700'
              }`}
            >
              {ROLE_LABELS[role]}
            </span>
          ))}
        </div>
      </div>

      <div
        className={`mt-5 flex items-center justify-between border-t pt-3.5 text-xs ${
          highlighted
            ? 'border-white/10 text-edu-200'
            : 'border-slate-100 text-slate-400'
        }`}
      >
        <span>{opportunity.postedLabel}</span>
        <span className="inline-flex items-center gap-1">
          <Calendar className="h-3.5 w-3.5" />
          Due {opportunity.deadline}
        </span>
      </div>
    </Link>
  )
}
