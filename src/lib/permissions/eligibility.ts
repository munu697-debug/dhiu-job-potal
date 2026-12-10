import type { ApplicantRole, OpportunityType } from '../../types/opportunity'

export const OPPORTUNITY_ELIGIBILITY_MATRIX: Record<OpportunityType, ApplicantRole[]> = {
  job: ['hudawi'],
  dora: ['hudawi', 'pg_student'],
  exchange: ['degree_student', 'pg_student'],
  internship: ['pg_student'],
}

export const OPPORTUNITY_TYPE_LABELS: Record<OpportunityType, string> = {
  job: 'Employment',
  dora: 'DORA Programme',
  exchange: 'Academic Exchange',
  internship: 'Internship',
}

export const ROLE_LABELS: Record<ApplicantRole, string> = {
  hudawi: 'Hudawi',
  degree_student: 'Degree Student',
  pg_student: 'PG Student',
}

export function isRoleEligible(role: ApplicantRole, type: OpportunityType): boolean {
  return OPPORTUNITY_ELIGIBILITY_MATRIX[type].includes(role)
}
