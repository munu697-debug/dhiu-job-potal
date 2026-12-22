import { MessageCircle } from 'lucide-react'
import { buildWhatsAppUrl } from '../../lib/utils/whatsapp'

/**
 * Renders a clickable WhatsApp number link that opens `https://wa.me/...` in a new tab.
 * Falls back to plain text if the number cannot be formatted into a WhatsApp URL.
 */
export function WhatsAppLink({
  number,
  className = '',
}: {
  number: string | null | undefined
  className?: string
}) {
  const trimmed = number?.trim()
  if (!trimmed) return null
  const href = buildWhatsAppUrl(trimmed)
  if (!href) {
    return <span className={className}>{trimmed}</span>
  }
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title="Chat on WhatsApp"
      className={`inline-flex items-center gap-1 font-medium text-emerald-700 hover:text-emerald-800 hover:underline ${className}`}
    >
      <MessageCircle className="h-3.5 w-3.5 shrink-0" />
      <span>{trimmed}</span>
    </a>
  )
}
