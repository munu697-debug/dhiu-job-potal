const STATUS_BADGE_CLASSES: Record<string, string> = {
  submitted: 'bg-edu-50 text-edu-700 ring-1 ring-edu-200/80',
  pending: 'bg-edu-50 text-edu-700 ring-1 ring-edu-200/80',
  under_review: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200/80',
  clarification_required: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200/80',
  waitlisted: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200/80',
  shortlisted: 'bg-sky-50 text-sky-700 ring-1 ring-sky-200/80',
  eligible_for_allocation: 'bg-sky-50 text-sky-700 ring-1 ring-sky-200/80',
  interview: 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200/80',
  approved: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80',
  accepted: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80',
  selected: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80',
  allocated: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80',
  documents_verified: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80',
  rejected: 'bg-red-50 text-red-700 ring-1 ring-red-200/80',
  not_selected: 'bg-red-50 text-red-700 ring-1 ring-red-200/80',
  withdrawn: 'bg-slate-100 text-slate-600 ring-1 ring-slate-200/80',
}

/** Returns Tailwind badge classes tailored to each application status. */
export function getApplicationStatusBadgeClass(status: string): string {
  return (
    STATUS_BADGE_CLASSES[status] ??
    'bg-slate-100 text-slate-700 ring-1 ring-slate-200/80'
  )
}
