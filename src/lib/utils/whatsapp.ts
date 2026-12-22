/**
 * Builds a WhatsApp (`https://wa.me/...`) URL from a phone or WhatsApp number string.
 * Strips non-digit characters and any leading `00` international prefix.
 */
export function buildWhatsAppUrl(phone: string | null | undefined): string | null {
  if (!phone) return null
  let digits = phone.replace(/\D/g, '')
  if (digits.startsWith('00')) {
    digits = digits.slice(2)
  }
  if (digits.length < 7) return null
  return `https://wa.me/${digits}`
}
