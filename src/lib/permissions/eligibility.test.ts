import { describe, expect, it } from 'vitest'
import { isRoleEligible, OPPORTUNITY_ELIGIBILITY_MATRIX } from './eligibility'

describe('Official Section 4 Opportunity Eligibility Matrix', () => {
  it('allows only Hudawis to apply for jobs', () => {
    expect(isRoleEligible('hudawi', 'job')).toBe(true)
    expect(isRoleEligible('degree_student', 'job')).toBe(false)
    expect(isRoleEligible('pg_student', 'job')).toBe(false)
  })

  it('allows Hudawis and PG students to apply for DORA', () => {
    expect(isRoleEligible('hudawi', 'dora')).toBe(true)
    expect(isRoleEligible('pg_student', 'dora')).toBe(true)
    expect(isRoleEligible('degree_student', 'dora')).toBe(false)
  })

  it('allows Degree (IDSEP) and PG students to apply for Academic Exchange', () => {
    expect(isRoleEligible('degree_student', 'exchange')).toBe(true)
    expect(isRoleEligible('pg_student', 'exchange')).toBe(true)
    expect(isRoleEligible('hudawi', 'exchange')).toBe(false)
  })

  it('allows only PG students to apply for Internships', () => {
    expect(isRoleEligible('pg_student', 'internship')).toBe(true)
    expect(isRoleEligible('hudawi', 'internship')).toBe(false)
    expect(isRoleEligible('degree_student', 'internship')).toBe(false)
  })

  it('defines exact matrix keys for all four opportunity types', () => {
    expect(Object.keys(OPPORTUNITY_ELIGIBILITY_MATRIX).sort()).toEqual([
      'dora',
      'exchange',
      'internship',
      'job',
    ])
  })
})
