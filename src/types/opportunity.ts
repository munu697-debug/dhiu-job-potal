export type UserRole =
  | 'hudawi'
  | 'degree_student'
  | 'pg_student'
  | 'institution'
  | 'admin'

export type ApplicantRole = 'hudawi' | 'degree_student' | 'pg_student'

export type OpportunityType = 'job' | 'dora' | 'exchange' | 'internship'

export type InstitutionType = 'institute' | 'mosque' | 'smf' | 'other'

export type OpportunityStatus =
  | 'draft'
  | 'pending_review'
  | 'published'
  | 'rejected'
  | 'closed'
  | 'expired'

export interface Institution {
  id: string
  name: string
  shortCode: string
  institutionType: InstitutionType
  description: string
  location: string
}

export interface Opportunity {
  id: string
  slug: string
  institutionId: string | null
  institutionName: string
  institutionShortCode: string
  institutionType: InstitutionType
  opportunityType: OpportunityType
  category: string
  title: string
  summary: string
  description: string
  location: string
  workMode: 'On-site' | 'Hybrid' | 'Residential'
  compensationOrStipend: string
  eligibleRoles: ApplicantRole[]
  requirements: string[]
  deadline: string
  postedLabel: string
  status?: OpportunityStatus
}
