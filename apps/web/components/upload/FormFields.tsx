import type { ReactNode } from "react"
import { MAX_DESCRIPTION_LENGTH, MAX_TITLE_LENGTH } from "@/lib/normalization/shared"

export const CONTROL = "w-full min-w-0 rounded-lg border border-line-strong bg-surface text-ink outline-none placeholder:text-ink-muted hover:border-ink-muted focus-within:border-accent focus-within:ring-2 focus-within:ring-focus-ring aria-invalid:border-danger has-[input[aria-invalid=true]]:border-danger motion-safe:transition-colors"

export function Field({
  id, label, optional, error, children,
}: {
  id: string
  label: string
  optional?: boolean
  error?: string
  children: ReactNode
}) {
  return (
    <div className="min-w-0 space-y-1.5">
      <label htmlFor={id} className="block text-base font-semibold">
        {label}{optional && <span className="font-normal text-ink-secondary"> (optional)</span>}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-base text-danger-text">
          {error}
        </p>
      )}
    </div>
  )
}

export function TitleField({
  id, value, onChange, fallback, error,
}: {
  id: string
  value: string
  onChange: (value: string) => void
  fallback?: string
  error?: string
}) {
  return (
    <Field id={id} label="Title" optional={!!fallback} error={error}>
      <input
        id={id}
        required={!fallback}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
        maxLength={MAX_TITLE_LENGTH}
        placeholder={fallback ?? "Morning run"}
        value={value}
        onChange={event => onChange(event.target.value)}
        className={`${CONTROL} h-11 px-3 text-lg`}
      />
    </Field>
  )
}

export function DescriptionField({ id }: { id: string }) {
  return (
    <Field id={id} label="Description" optional>
      <textarea
        id={id}
        name="description"
        rows={2}
        maxLength={MAX_DESCRIPTION_LENGTH}
        placeholder="How did it go?"
        className={`${CONTROL} block resize-y px-3 py-2 text-lg`}
      />
    </Field>
  )
}

/** Focus the actual input, even when its visible border wraps several controls. */
export function highlightField(input: HTMLInputElement) {
  input.focus({ preventScroll: true })
  const border = input.closest<HTMLElement>("[data-field-border]") ?? input
  border.scrollIntoView({ block: "center", behavior: "instant" })
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    border.animate([
      { boxShadow: "0 0 0 0 var(--color-danger-soft)" },
      { boxShadow: "0 0 0 5px var(--color-danger-soft), 0 0 0 2px var(--color-danger)", offset: 0.4 },
      { boxShadow: "0 0 0 0 var(--color-danger-soft)" },
    ], { duration: 500, easing: "ease-out" })
  }
}
