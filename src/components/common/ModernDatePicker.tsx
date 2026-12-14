import { useEffect, useMemo, useRef, useState } from 'react'
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react'

interface ModernDatePickerProps {
  value: string
  onChange: (nextValue: string) => void
  name?: string
  required?: boolean
  placeholder?: string
  showPresets?: boolean
  className?: string
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']

function parseIsoDate(iso: string): Date | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

function toIsoDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function formatDisplayDate(iso: string): string {
  const dt = parseIsoDate(iso)
  if (!dt) return ''
  return dt.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

export function ModernDatePicker({
  value,
  onChange,
  name,
  required = false,
  placeholder = 'Select date',
  showPresets = false,
  className = '',
}: ModernDatePickerProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)

  const initialView = useMemo(() => parseIsoDate(value) ?? new Date(), [value])
  const [viewYear, setViewYear] = useState(() => initialView.getFullYear())
  const [viewMonth, setViewMonth] = useState(() => initialView.getMonth())

  useEffect(() => {
    if (!open) return
    const handleOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [open])

  const todayIso = toIsoDate(new Date())

  const calendarDays = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1)
    const startOffset = firstDay.getDay()
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()
    const prevMonthDays = new Date(viewYear, viewMonth, 0).getDate()

    const cells: { iso: string; day: number; inMonth: boolean }[] = []

    for (let i = startOffset - 1; i >= 0; i--) {
      const d = prevMonthDays - i
      const dt = new Date(viewYear, viewMonth - 1, d)
      cells.push({ iso: toIsoDate(dt), day: d, inMonth: false })
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const dt = new Date(viewYear, viewMonth, d)
      cells.push({ iso: toIsoDate(dt), day: d, inMonth: true })
    }

    const totalUsed = startOffset + daysInMonth
    const targetCells = totalUsed > 35 ? 42 : 35
    const remaining = targetCells - cells.length
    for (let d = 1; d <= remaining; d++) {
      const dt = new Date(viewYear, viewMonth + 1, d)
      cells.push({ iso: toIsoDate(dt), day: d, inMonth: false })
    }

    return cells
  }, [viewYear, viewMonth])

  const years = useMemo(() => {
    const current = new Date().getFullYear()
    const list: number[] = []
    for (let y = current - 60; y <= current + 10; y++) {
      list.push(y)
    }
    return list
  }, [])

  function prevMonth() {
    if (viewMonth === 0) {
      setViewMonth(11)
      setViewYear((y) => y - 1)
    } else {
      setViewMonth((m) => m - 1)
    }
  }

  function nextMonth() {
    if (viewMonth === 11) {
      setViewMonth(0)
      setViewYear((y) => y + 1)
    } else {
      setViewMonth((m) => m + 1)
    }
  }

  function selectDate(iso: string) {
    onChange(iso)
    setOpen(false)
  }

  function applyOffsetDays(days: number) {
    const dt = new Date()
    dt.setDate(dt.getDate() + days)
    const iso = toIsoDate(dt)
    setViewYear(dt.getFullYear())
    setViewMonth(dt.getMonth())
    selectDate(iso)
  }

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      {name && <input type="hidden" name={name} value={value} required={required} />}

      <div
        role="button"
        tabIndex={0}
        onClick={() => {
          if (!open) {
            const target = parseIsoDate(value) ?? new Date()
            setViewYear(target.getFullYear())
            setViewMonth(target.getMonth())
          }
          setOpen((prev) => !prev)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            setOpen((prev) => !prev)
          }
        }}
        className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border bg-white px-3.5 py-2.5 text-sm transition ${
          open
            ? 'border-edu-500 ring-2 ring-edu-500/20'
            : 'border-slate-200 hover:border-edu-300'
        }`}
      >
        <span className="flex items-center gap-2.5 truncate">
          <Calendar className="h-4 w-4 shrink-0 text-edu-600" />
          {value ? (
            <span className="font-semibold text-slate-900">
              {formatDisplayDate(value)}
            </span>
          ) : (
            <span className="text-slate-400">{placeholder}</span>
          )}
        </span>

        {value && !required && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onChange('')
            }}
            className="rounded-full p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            title="Clear date"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {open && (
        <div className="absolute left-0 z-50 mt-1.5 w-64 rounded-2xl border border-edu-100 bg-white p-2.5 shadow-2xl ring-1 ring-slate-900/5 sm:w-72">
          {/* Header */}
          <div className="mb-2 flex items-center justify-between gap-1 rounded-xl bg-gradient-to-r from-edu-50 to-indigo-50/70 px-2 py-1.5">
            <button
              type="button"
              onClick={prevMonth}
              className="rounded-lg p-1 text-edu-700 hover:bg-white hover:shadow-2xs"
              title="Previous month"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>

            <div className="flex items-center gap-1">
              <select
                value={viewMonth}
                onChange={(e) => setViewMonth(Number(e.target.value))}
                className="cursor-pointer rounded-lg bg-white/90 px-1.5 py-0.5 text-[11px] font-bold text-slate-800 shadow-2xs focus:outline-none"
              >
                {MONTHS.map((m, idx) => (
                  <option key={m} value={idx}>
                    {m}
                  </option>
                ))}
              </select>
              <select
                value={viewYear}
                onChange={(e) => setViewYear(Number(e.target.value))}
                className="cursor-pointer rounded-lg bg-white/90 px-1.5 py-0.5 text-[11px] font-bold text-slate-800 shadow-2xs focus:outline-none"
              >
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={nextMonth}
              className="rounded-lg p-1 text-edu-700 hover:bg-white hover:shadow-2xs"
              title="Next month"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Weekdays */}
          <div className="mb-0.5 grid grid-cols-7 text-center">
            {WEEKDAYS.map((wd) => (
              <span
                key={wd}
                className="py-0.5 text-[10px] font-bold tracking-wider uppercase text-slate-400"
              >
                {wd}
              </span>
            ))}
          </div>

          {/* Days grid */}
          <div className="grid grid-cols-7 gap-0.5">
            {calendarDays.map((cell) => {
              const isSelected = cell.iso === value
              const isToday = cell.iso === todayIso
              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => selectDate(cell.iso)}
                  className={`flex h-7 w-full items-center justify-center rounded-lg text-[11px] transition ${
                    isSelected
                      ? 'bg-edu-600 font-bold text-white shadow-sm shadow-edu-600/30'
                      : isToday
                        ? 'bg-edu-50 font-bold text-edu-700 ring-1 ring-edu-300'
                        : cell.inMonth
                          ? 'font-medium text-slate-800 hover:bg-edu-50 hover:text-edu-700'
                          : 'text-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {cell.day}
                </button>
              )
            })}
          </div>

          {/* Presets & Footer */}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-1 border-t border-slate-100 pt-2">
            {showPresets ? (
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => applyOffsetDays(7)}
                  className="rounded-full bg-edu-50 px-2 py-0.5 text-[10px] font-bold text-edu-700 hover:bg-edu-100"
                >
                  +7d
                </button>
                <button
                  type="button"
                  onClick={() => applyOffsetDays(14)}
                  className="rounded-full bg-edu-50 px-2 py-0.5 text-[10px] font-bold text-edu-700 hover:bg-edu-100"
                >
                  +14d
                </button>
                <button
                  type="button"
                  onClick={() => applyOffsetDays(30)}
                  className="rounded-full bg-edu-50 px-2 py-0.5 text-[10px] font-bold text-edu-700 hover:bg-edu-100"
                >
                  +30d
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => applyOffsetDays(0)}
                className="rounded-full bg-edu-50 px-2 py-0.5 text-[10px] font-bold text-edu-700 hover:bg-edu-100"
              >
                Today
              </button>
            )}

            {!required && value && (
              <button
                type="button"
                onClick={() => {
                  onChange('')
                  setOpen(false)
                }}
                className="rounded-full px-2 py-0.5 text-[10px] font-semibold text-slate-500 hover:bg-slate-100"
              >
                Clear
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
