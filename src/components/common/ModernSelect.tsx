import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, Search, X } from 'lucide-react'

export interface ModernSelectOption {
  value: string
  label: string
  disabled?: boolean
}

interface ModernSelectProps {
  value?: string
  defaultValue?: string
  onChange?: (nextValue: string) => void
  options: Array<string | ModernSelectOption>
  name?: string
  id?: string
  required?: boolean
  disabled?: boolean
  placeholder?: string
  searchable?: boolean
  searchPlaceholder?: string
  className?: string
  buttonClassName?: string
  'aria-label'?: string
}

function normalizeOptions(options: Array<string | ModernSelectOption>): ModernSelectOption[] {
  return options.map((opt) =>
    typeof opt === 'string' ? { value: opt, label: opt } : opt,
  )
}

export function ModernSelect({
  value,
  defaultValue = '',
  onChange,
  options,
  name,
  id,
  required = false,
  disabled = false,
  placeholder = 'Select an option',
  searchable,
  searchPlaceholder = 'Search...',
  className = '',
  buttonClassName = '',
  'aria-label': ariaLabel,
}: ModernSelectProps) {
  const isControlled = value !== undefined
  const [internalValue, setInternalValue] = useState(defaultValue)
  const currentValue = isControlled ? value : internalValue

  useEffect(() => {
    if (!isControlled) {
      setInternalValue(defaultValue)
    }
  }, [defaultValue, isControlled])

  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [highlightedIndex, setHighlightedIndex] = useState(-1)

  const rootRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const normalized = useMemo(() => normalizeOptions(options), [options])
  const showSearch = searchable ?? normalized.length > 8

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return normalized
    return normalized.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) || opt.value.toLowerCase().includes(q),
    )
  }, [normalized, query])

  const selectedOption = useMemo(
    () => normalized.find((opt) => opt.value === currentValue),
    [normalized, currentValue],
  )

  useEffect(() => {
    if (!open) {
      setQuery('')
      setHighlightedIndex(-1)
      return
    }
    const idx = filtered.findIndex((opt) => opt.value === currentValue && !opt.disabled)
    setHighlightedIndex(idx >= 0 ? idx : 0)
    if (showSearch) {
      requestAnimationFrame(() => searchInputRef.current?.focus())
    }
  }, [open, showSearch]) // eslint-disable-line react-hooks/exhaustive-deps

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

  function selectValue(next: string) {
    if (!isControlled) {
      setInternalValue(next)
    }
    onChange?.(next)
    setOpen(false)
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (disabled) return
    if (e.key === 'Escape') {
      e.preventDefault()
      setOpen(false)
      return
    }
    if (!open) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
        e.preventDefault()
        setOpen(true)
      }
      return
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setHighlightedIndex((prev) => {
        if (filtered.length === 0) return -1
        for (let step = 1; step <= filtered.length; step++) {
          const next = (prev + step) % filtered.length
          if (!filtered[next].disabled) return next
        }
        return prev
      })
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHighlightedIndex((prev) => {
        if (filtered.length === 0) return -1
        for (let step = 1; step <= filtered.length; step++) {
          const next = (prev - step + filtered.length) % filtered.length
          if (!filtered[next].disabled) return next
        }
        return prev
      })
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const opt = filtered[highlightedIndex]
      if (opt && !opt.disabled) {
        selectValue(opt.value)
      }
    }
  }

  useEffect(() => {
    if (!open || highlightedIndex < 0 || !listRef.current) return
    const item = listRef.current.children[highlightedIndex] as HTMLElement | undefined
    item?.scrollIntoView({ block: 'nearest' })
  }, [highlightedIndex, open])

  return (
    <div ref={rootRef} className={`relative ${className}`} onKeyDown={handleKeyDown}>
      {name && (
        <input
          type="text"
          name={name}
          value={currentValue}
          required={required}
          disabled={disabled}
          onChange={() => {}}
          tabIndex={-1}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
        />
      )}

      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => {
          if (!disabled) setOpen((prev) => !prev)
        }}
        className={`flex w-full items-center justify-between gap-2 rounded-xl border bg-white px-3.5 py-2.5 text-left text-sm font-normal transition ${
          disabled
            ? 'cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400'
            : open
              ? 'cursor-pointer border-edu-600 ring-2 ring-edu-500/20'
              : 'cursor-pointer border-slate-200 hover:border-edu-300'
        } ${buttonClassName}`}
      >
        <span
          className={`truncate ${
            selectedOption ? 'font-medium text-slate-900' : 'text-slate-400'
          }`}
        >
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 ${
            open ? 'rotate-180 text-edu-600' : ''
          }`}
        />
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-50 mt-1.5 overflow-hidden rounded-2xl border border-edu-100 bg-white p-1.5 shadow-2xl ring-1 ring-slate-900/5">
          {showSearch && (
            <div className="relative mb-1.5 px-1 pt-0.5">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setHighlightedIndex(0)
                }}
                placeholder={searchPlaceholder}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-1.5 pl-8 pr-7 text-xs font-normal text-slate-900 placeholder:text-slate-400 focus:border-edu-500 focus:bg-white focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                  aria-label="Clear search"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          )}

          <div
            ref={listRef}
            role="listbox"
            className="max-h-60 overflow-y-auto overscroll-contain pr-0.5"
          >
            {filtered.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-slate-400">
                No matching options
              </div>
            ) : (
              filtered.map((opt, idx) => {
                const isSelected = opt.value === currentValue
                const isHighlighted = idx === highlightedIndex
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    disabled={opt.disabled}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onClick={() => {
                      if (!opt.disabled) selectValue(opt.value)
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm transition ${
                      opt.disabled
                        ? 'cursor-not-allowed text-slate-300'
                        : isSelected
                          ? 'bg-edu-50 font-semibold text-edu-700'
                          : isHighlighted
                            ? 'bg-slate-100/80 text-slate-900'
                            : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {isSelected && (
                      <Check className="h-4 w-4 shrink-0 text-edu-600" />
                    )}
                  </button>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}
