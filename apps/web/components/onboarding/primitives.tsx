"use client"

import type { ReactNode } from "react"
import { ICONS, type IconName } from "./icons"

/** Focus ring for every control. Mobile draws its own; a browser needs an explicit one. */
const FOCUS =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--color-accent)]"
const RADIO_FOCUS =
  "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent"

// Keep the controls reachable when a short viewport or zoom needs scrolling.
export function SlideShell({
  children,
  onBack,
  onNext,
  nextLabel = "Next",
  disabled = false,
  loading = false,
}: {
  children: ReactNode
  onBack?: () => void
  onNext: () => void
  nextLabel?: string
  disabled?: boolean
  loading?: boolean
}) {
  const Back = ICONS["arrow-back"]
  const Next = ICONS["arrow-forward"]

  return (
    <>
      <div className="ob-scroll -mx-2 flex min-h-0 flex-1 flex-col overflow-y-auto px-2 py-3">
        <div inert={loading} className="ob-slide-in my-auto">{children}</div>
      </div>
      <div className="flex shrink-0 gap-3 pt-3 sm:pt-5">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            disabled={loading}
            className={`flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-line-strong bg-surface px-5 font-semibold text-ink hover:bg-surface-muted disabled:cursor-not-allowed motion-safe:transition-colors sm:px-7 ${FOCUS}`}
          >
            <Back size={17} aria-hidden />
            Back
          </button>
        )}
        <button
          type="button"
          onClick={onNext}
          disabled={disabled || loading}
          aria-busy={loading}
          className={`flex h-12 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-accent font-semibold text-on-accent enabled:hover:bg-accent-hover disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-ink-muted motion-safe:transition-colors ${FOCUS}`}
        >
          {nextLabel}
          {loading ? <Spinner /> : <Next size={17} aria-hidden />}
        </button>
      </div>
    </>
  )
}

export function SlideHeading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-5 flex items-center justify-between gap-3 sm:mb-6">
      <h1 className="text-[26px] leading-tight font-bold tracking-tight text-balance text-ink sm:text-3xl">
        {title}
      </h1>
      {children}
    </div>
  )
}

function Spinner() {
  return (
    <svg
      className="motion-safe:animate-spin"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden
    >
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" opacity="0.25" />
      <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}

/** The one saturated surface allowed on a slide. */
export function PrimaryButton({
  label,
  onPress,
  disabled = false,
  loading = false,
  icon,
}: {
  label: string
  onPress: () => void
  disabled?: boolean
  loading?: boolean
  icon?: IconName
}) {
  const blocked = disabled && !loading
  const Icon = icon ? ICONS[icon] : null

  return (
    <button
      type="button"
      onClick={onPress}
      disabled={disabled || loading}
      aria-label={label}
      aria-busy={loading || undefined}
      className={`flex h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl text-[16px] font-semibold transition active:opacity-80 disabled:cursor-not-allowed ${FOCUS} ${
        blocked ? "bg-surface-muted text-ink-muted" : "bg-accent text-on-accent"
      }`}
    >
      {loading ? (
        <Spinner />
      ) : (
        <>
          <span>{label}</span>
          {Icon ? <Icon size={18} strokeWidth={2} aria-hidden /> : null}
        </>
      )}
    </button>
  )
}

function RadioDot({ selected }: { selected: boolean }) {
  return (
    <span
      aria-hidden
      className={`grid size-5 shrink-0 place-items-center rounded-full border-2 motion-safe:transition-colors ${
        selected ? "border-accent" : "border-line-strong"
      }`}
    >
      <span className={`size-2.5 rounded-full bg-accent motion-safe:transition-transform motion-safe:duration-200 ${selected ? "scale-100" : "scale-0"}`} />
    </span>
  )
}

export function ChoiceCard({
  name,
  icon,
  title,
  subtitle,
  selected,
  onPress,
}: {
  name: string
  icon: IconName
  title: string
  subtitle: string
  selected: boolean
  onPress: () => void
}) {
  const Icon = ICONS[icon]

  return (
    <label
      className={`flex cursor-pointer items-center gap-3 rounded-2xl border-2 p-3 text-start motion-safe:transition-colors motion-safe:duration-200 sm:gap-4 sm:p-4 ${RADIO_FOCUS} ${
        selected ? "border-accent bg-accent-soft" : "border-line bg-surface hover:border-line-strong"
      }`}
    >
      <input type="radio" name={name} checked={selected} aria-label={title} onChange={onPress} className="sr-only" />
      <Icon size={22} className={`shrink-0 motion-safe:transition-colors ${selected ? "text-accent-text" : "text-ink-muted"}`} aria-hidden />
      <span className="flex-1">
        <span className="block text-base font-semibold text-ink">{title}</span>
        <span className="mt-0.5 block text-sm text-ink-secondary">{subtitle}</span>
      </span>
      <RadioDot selected={selected} />
    </label>
  )
}

export function Banner({
  tone,
  icon,
  children,
}: {
  tone: "info" | "danger"
  icon: IconName
  children: ReactNode
}) {
  const isDanger = tone === "danger"
  const Icon = ICONS[icon]

  return (
    <div
      className={`mb-4 flex items-start gap-2.5 rounded-xl px-3.5 py-3 ${
        isDanger ? "bg-danger-soft" : "bg-accent-soft"
      }`}
    >
      <Icon
        size={16}
        strokeWidth={2}
        className={`mt-0.5 shrink-0 ${isDanger ? "text-danger" : "text-accent"}`}
        aria-hidden
      />
      <div
        className={`flex-1 text-[13px] leading-5 ${
          isDanger ? "text-danger" : "text-ink-secondary"
        }`}
      >
        {children}
      </div>
    </div>
  )
}
