import { describe, expect, it } from 'vitest'
import { buildWhatsAppUrl } from './whatsapp'

describe('buildWhatsAppUrl', () => {
  it('formats international numbers with + and spaces', () => {
    expect(buildWhatsAppUrl('+91 98765 43210')).toBe('https://wa.me/919876543210')
  })

  it('strips leading 00 international prefix', () => {
    expect(buildWhatsAppUrl('0091-9876543210')).toBe('https://wa.me/919876543210')
  })

  it('returns null for empty or too-short values', () => {
    expect(buildWhatsAppUrl(null)).toBeNull()
    expect(buildWhatsAppUrl(undefined)).toBeNull()
    expect(buildWhatsAppUrl('')).toBeNull()
    expect(buildWhatsAppUrl('+91')).toBeNull()
  })
})
