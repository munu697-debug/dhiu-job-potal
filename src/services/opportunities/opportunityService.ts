import { supabase } from '../../lib/supabase/client'
import type {
  ApplicantRole,
  Institution,
  InstitutionType,
  Opportunity,
  OpportunityType,
} from '../../types/opportunity'

interface RawOpportunityRow {
  id: string
  slug: string
  institution_id: string
  opportunity_type: OpportunityType
  category: string
  title: string
  description: string
  location: string
  work_mode: 'On-site' | 'Hybrid' | 'Residential'
  compensation: string | null
  eligible_roles: ApplicantRole[]
  requirements: string[] | null
  deadline: string | null
  published_at: string | null
  created_at: string
  institutions: {
    name: string
    institution_type: InstitutionType
  } | null
}

function shortCodeFromName(name: string): string {
  return (
    name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join('') || 'DH'
  )
}

function mapOpportunity(row: RawOpportunityRow): Opportunity {
  const instName = row.institutions?.name ?? 'DHIU Partner Institution'
  const cleanDesc = row.description.trim()
  const summary =
    cleanDesc.length > 140 ? `${cleanDesc.slice(0, 137)}...` : cleanDesc
  const dateSource = row.published_at ?? row.created_at
  return {
    id: row.id,
    slug: row.slug,
    institutionId: row.institution_id,
    institutionName: instName,
    institutionShortCode: shortCodeFromName(instName),
    institutionType: row.institutions?.institution_type ?? 'institute',
    opportunityType: row.opportunity_type,
    category: row.category,
    title: row.title,
    summary,
    description: row.description,
    location: row.location,
    workMode: row.work_mode,
    compensationOrStipend: row.compensation ?? 'As per institution norms',
    eligibleRoles: row.eligible_roles ?? [],
    requirements: row.requirements ?? [],
    deadline: row.deadline ? row.deadline.slice(0, 10) : 'Open',
    postedLabel: new Date(dateSource).toLocaleDateString(),
  }
}

export async function fetchPublishedOpportunities(options?: {
  type?: OpportunityType
  limit?: number
}): Promise<Opportunity[]> {
  if (!supabase) return []
  let query = supabase
    .from('opportunities')
    .select(
      'id,slug,institution_id,opportunity_type,category,title,description,location,work_mode,compensation,eligible_roles,requirements,deadline,published_at,created_at,institutions(name,institution_type)',
    )
    .eq('status', 'published')
    .order('published_at', { ascending: false, nullsFirst: false })

  if (options?.type) {
    query = query.eq('opportunity_type', options.type)
  }
  if (options?.limit) {
    query = query.limit(options.limit)
  }

  const { data, error } = await query
  if (error || !data) return []
  return (data as unknown as RawOpportunityRow[]).map(mapOpportunity)
}

export async function fetchPublishedOpportunityBySlug(
  slug: string,
): Promise<Opportunity | null> {
  if (!supabase) return null
  const { data, error } = await supabase
    .from('opportunities')
    .select(
      'id,slug,institution_id,opportunity_type,category,title,description,location,work_mode,compensation,eligible_roles,requirements,deadline,published_at,created_at,institutions(name,institution_type)',
    )
    .eq('slug', slug)
    .eq('status', 'published')
    .maybeSingle()

  if (error || !data) return null
  return mapOpportunity(data as unknown as RawOpportunityRow)
}

export async function fetchApprovedInstitutions(
  limit?: number,
): Promise<Institution[]> {
  if (!supabase) return []
  let query = supabase
    .from('institutions')
    .select('id,name,institution_type,description,address')
    .eq('verification_status', 'approved')
    .order('name', { ascending: true })

  if (limit) {
    query = query.limit(limit)
  }

  const { data, error } = await query
  if (error || !data) return []

  return data.map((row) => ({
    id: row.id,
    name: row.name,
    shortCode: shortCodeFromName(row.name),
    institutionType: row.institution_type as InstitutionType,
    description:
      row.description ?? 'Verified DHIU Career Connect partner institution.',
    location: row.address ?? 'Kerala, India',
  }))
}
