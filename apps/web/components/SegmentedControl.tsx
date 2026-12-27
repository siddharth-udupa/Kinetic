"use client"

import { useId, type ReactNode } from "react"

type Props<T extends string> = {
  label: string
  name?: string
  disabled?: boolean
  options: readonly { label: string; value: T; preview?: ReactNode }[]
  value: T
  onChange: (value: T) => void
}

/** One native radio group with a single sliding background for the checked option. */
export default function SegmentedControl<T extends string>({ label, name, disabled, options, value, onChange }: Props<T>) {
  const id = useId()
  const selectedIndex = options.findIndex((option) => option.value === value)

  return (
    <fieldset disabled={disabled} className="min-w-0 rounded-xl border border-line-strong bg-surface p-1 motion-safe:transition-colors">
      <legend className="sr-only">{label}</legend>
      <div className="relative flex">
        {selectedIndex >= 0 && (
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 left-0 rounded-lg bg-ink motion-safe:transition-[transform,background-color] motion-safe:duration-200 motion-safe:ease-out"
            style={{ width: `${100 / options.length}%`, transform: `translateX(${selectedIndex * 100}%)` }}
          />
        )}
        {options.map((option) => (
          <label
            key={option.value}
            className={`relative flex min-h-10 min-w-0 flex-1 cursor-pointer flex-col items-center justify-center rounded-lg px-1 text-center text-sm font-semibold has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-accent motion-safe:transition-colors motion-safe:duration-200 ${
              option.value === value ? "text-page" : "text-ink-secondary hover:text-ink"
            }`}
          >
            <input
              type="radio"
              name={name ?? id}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.preview && (
              <span aria-hidden className="mb-2 block w-full px-1 pt-2">
                {option.preview}
              </span>
            )}
            <span className={option.preview ? "pb-2" : ""}>{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
