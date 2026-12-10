import { describe, expect, it } from 'vitest'
import { dashboardPath } from './types'

describe('Role dashboard routing', () => {
  it('maps each role to its isolated dashboard route', () => {
    expect(dashboardPath('hudawi')).toBe('/hudawi/dashboard')
    expect(dashboardPath('degree_student')).toBe('/student/dashboard')
    expect(dashboardPath('pg_student')).toBe('/pg/dashboard')
    expect(dashboardPath('institution')).toBe('/organisation/dashboard')
    expect(dashboardPath('admin')).toBe('/secure-admin/dashboard')
  })
})
