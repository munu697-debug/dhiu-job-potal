import { describe, expect, it, vi } from 'vitest'

const { query } = vi.hoisted(() => ({ query: vi.fn() }))
vi.mock('../lib/supabase/client', () => ({
  supabase: { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: query }) }) }) },
}))

import { DEFAULT_EXCHANGE_CONFIG, loadProgrammeConfig } from './programmeFormsData'

describe('programme configuration loading', () => {
  it('shares concurrent requests while preserving the configuration', async () => {
    let resolve!: (value: unknown) => void
    query.mockReturnValueOnce(new Promise((done) => { resolve = done }))
    const first = loadProgrammeConfig('exchange', DEFAULT_EXCHANGE_CONFIG)
    const second = loadProgrammeConfig('exchange', DEFAULT_EXCHANGE_CONFIG)
    expect(query).toHaveBeenCalledTimes(1)
    resolve({ data: { is_open: false, config: { intakeTerm: '2028' } }, error: null })
    expect((await first).is_open).toBe(false)
    expect((await second).config.intakeTerm).toBe('2028')
  })
})
