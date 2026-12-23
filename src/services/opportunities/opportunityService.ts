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
  institution_id: string | null
  organization_name?: string | null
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
  const instName =
    row.institutions?.name ??
    (row.organization_name?.trim() || 'Direct / External Listing')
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
    institutionType: row.institutions?.institution_type ?? 'other',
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

const CACHE_TTL_MS = 60_000

const opportunitiesCache = new Map<string, { data: Opportunity[]; ts: number }>()
const opportunitiesInFlight = new Map<string, Promise<Opportunity[]>>()

const institutionsCache = new Map<string, { data: Institution[]; ts: number }>()
const institutionsInFlight = new Map<string, Promise<Institution[]>>()

function institutionCacheEntry(limit?: number) {
  const exact = institutionsCache.get(limit ? String(limit) : 'all')
  if (exact || !limit) return exact
  const all = institutionsCache.get('all')
  if (all) return all
  return Array.from(institutionsCache.entries())
    .filter(([key]) => key !== 'all' && Number(key) >= limit)
    .sort(([a], [b]) => Number(a) - Number(b))[0]?.[1]
}

function oppCacheKey(options?: { type?: OpportunityType; limit?: number }): string {
  return `${options?.type ?? 'all'}:${options?.limit ?? 'all'}`
}

export function getCachedPublishedOpportunities(options?: {
  type?: OpportunityType
  limit?: number
}): Opportunity[] | null {
  const entry = opportunitiesCache.get(oppCacheKey(options))
  return entry ? entry.data : null
}

export function getCachedApprovedInstitutions(limit?: number): Institution[] | null {
  const entry = institutionCacheEntry(limit)
  if (!entry) return null
  return limit ? entry.data.slice(0, limit) : entry.data
}

export async function fetchPublishedOpportunities(options?: {
  type?: OpportunityType
  limit?: number
}): Promise<Opportunity[]> {
  if (!supabase) return []
  const key = oppCacheKey(options)
  const cached = opportunitiesCache.get(key)
  const isFresh = cached && Date.now() - cached.ts < CACHE_TTL_MS

  if (isFresh) return cached.data

  const existing = opportunitiesInFlight.get(key)
  if (existing) return existing

  const request = (async () => {
    let query = supabase
      .from('opportunities')
      .select(
        'id,slug,institution_id,organization_name,opportunity_type,category,title,description,location,work_mode,compensation,eligible_roles,requirements,deadline,published_at,created_at,institutions(name,institution_type)',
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
    opportunitiesInFlight.delete(key)
    if (error || !data) return cached?.data ?? []
    const mapped = (data as unknown as RawOpportunityRow[]).map(mapOpportunity)
    opportunitiesCache.set(key, { data: mapped, ts: Date.now() })
    return mapped
  })()

  opportunitiesInFlight.set(key, request)
  return request
}

export async function fetchPublishedOpportunityBySlug(
  slug: string,
): Promise<Opportunity | null> {
  if (!supabase) return null
  const { data, error } = await supabase
    .from('opportunities')
    .select(
      'id,slug,institution_id,organization_name,opportunity_type,category,title,description,location,work_mode,compensation,eligible_roles,requirements,deadline,published_at,created_at,institutions(name,institution_type)',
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
  const key = limit ? String(limit) : 'all'
  const cached = institutionCacheEntry(limit)
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) return limit ? cached.data.slice(0, limit) : cached.data

  let request = institutionsInFlight.get(key)
  if (!request) {
    request = (async () => {
      let query = supabase
        .from('institutions')
        .select('id,name,institution_type,description,address')
        .eq('verification_status', 'approved')
        .order('name', { ascending: true })
      if (limit) query = query.limit(limit)
      const { data, error } = await query

      if (error || !data) return cached ? (limit ? cached.data.slice(0, limit) : cached.data) : []

      const mapped = data.map((row) => ({
        id: row.id,
        name: row.name,
        shortCode: shortCodeFromName(row.name),
        institutionType: row.institution_type as InstitutionType,
        description:
          row.description ?? 'Verified DHIU Career Connect partner institution.',
        location: row.address ?? 'Kerala, India',
      }))
      institutionsCache.set(key, { data: mapped, ts: Date.now() })
      return mapped
    })()
    institutionsInFlight.set(key, request)
    const clear = () => { if (institutionsInFlight.get(key) === request) institutionsInFlight.delete(key) }
    void request.then(clear, clear)
  }
  return request
}
