import type { LucideIcon } from 'lucide-react'
import { MoreHorizontal } from 'lucide-react'

interface StatRingCardProps {
  title: string
  value: number
  total: number
  subtitle: string
  icon: LucideIcon
  highlighted?: boolean
}

export function StatRingCard({
  title,
  value,
  total,
  subtitle,
  icon: Icon,
  highlighted = false,
}: StatRingCardProps) {
  const pct = total > 0 ? Math.min(100, Math.max(0, Math.round((value / total) * 100))) : 0
  const radius = 22
  const circumference = 2 * Math.PI * radius
  const dashOffset = circumference - (pct / 100) * circumference

  return (
    <div
      className={`rounded-3xl p-5 transition-shadow ${
        highlighted
          ? 'bg-edu-600 text-white shadow-lg shadow-edu-600/20'
          : 'bg-white text-slate-900 shadow-xs'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={`text-xs font-semibold ${
            highlighted ? 'text-white/90' : 'text-slate-600'
          }`}
        >
          {title}
        </span>
        <MoreHorizontal
          className={`h-4 w-4 shrink-0 ${
            highlighted ? 'text-white/75' : 'text-slate-400'
          }`}
        />
      </div>

      <div className="mt-4 flex items-center gap-4">
        <div className="relative flex h-14 w-14 shrink-0 items-center justify-center">
          <svg className="h-14 w-14 -rotate-90" viewBox="0 0 56 56" aria-hidden="true">
            <circle
              cx="28"
              cy="28"
              r={radius}
              fill="none"
              stroke={highlighted ? 'rgba(255, 255, 255, 0.22)' : '#f1edfe'}
              strokeWidth="4.5"
            />
            <circle
              cx="28"
              cy="28"
              r={radius}
              fill="none"
              stroke={highlighted ? '#ffffff' : '#7A2FEA'}
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
            />
          </svg>
          <span
            className={`absolute flex h-9 w-9 items-center justify-center rounded-full ${
              highlighted ? 'bg-white/15 text-white' : 'bg-slate-50 text-slate-600'
            }`}
          >
            <Icon className="h-4 w-4" />
          </span>
        </div>

        <div className="min-w-0">
          <p className="font-display text-2xl font-extrabold leading-none tracking-tight">
            {value}
          </p>
          <p
            className={`mt-1 text-[11px] font-medium ${
              highlighted ? 'text-white/75' : 'text-slate-400'
            }`}
          >
            {subtitle}
          </p>
        </div>
      </div>
    </div>
  )
}
