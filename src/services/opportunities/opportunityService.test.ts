import { describe, expect, it, vi } from 'vitest'

const { limit, order } = vi.hoisted(() => ({ limit: vi.fn(), order: vi.fn() }))
vi.mock('../../lib/supabase/client', () => ({
  supabase: { from: () => ({ select: () => ({ eq: () => ({ order }) }) }) },
}))
import { fetchApprovedInstitutions } from './opportunityService'

describe('institution preview queries', () => {
  it('requests only the preview rows and reuses them for a smaller preview', async () => {
    const rows = Array.from({ length: 6 }, (_, index) => ({
      id: String(index), name: `Institution ${index}`, institution_type: 'institute', description: null, address: null,
    }))
    limit.mockResolvedValue({ data: rows, error: null })
    order.mockReturnValue({ limit })
    expect(await fetchApprovedInstitutions(6)).toHaveLength(6)
    expect(limit).toHaveBeenCalledWith(6)
    expect(await fetchApprovedInstitutions(4)).toHaveLength(4)
    expect(order).toHaveBeenCalledTimes(1)
  })
})
