"use client"

import { useId, type ReactNode } from "react"
import { COLORS, getColors } from "@repo/shared"
import type { OnboardingPrefs, PrefValue } from "@repo/units"
import { ICONS, type IconName } from "./icons"

export type { IconName }

const ChevronForward = ICONS["chevron-forward"]

/** Focus ring for every control. Mobile draws its own; a browser needs an explicit one. */
const FOCUS =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--color-accent)]"
const RADIO_FOCUS =
  "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent"

// The frame every slide shares: a scrolling body and a pinned footer. Centring
// uses `my-auto` on the column, because a centred flex child is clipped off the
// top once it outgrows the box, which happens on the shortest viewports.
export function SlideShell({
  children,
  footer,
  center = false,
}: {
  children: ReactNode
  footer?: ReactNode
  center?: boolean
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        className={[
          "ob-scroll flex min-h-0 flex-1 flex-col overflow-y-auto px-6 pt-2",
          footer ? "pb-4" : "pb-7",
        ].join(" ")}
      >
        <div className={`mx-auto w-full max-w-xl ${center ? "my-auto" : ""}`}>{children}</div>
      </div>

      {footer ? (
        <div className="shrink-0 px-6 pt-1 pb-1">
          <div className="mx-auto w-full max-w-xl">{footer}</div>
        </div>
      ) : null}
    </div>
  )
}

/** Icon plate, heading and subheading. */
export function SlideHeading({
  icon,
  eyebrow,
  title,
  subtitle,
}: {
  icon?: IconName
  eyebrow?: string
  title: string
  subtitle?: string
}) {
  return (
    <div className="mb-7">
      {icon ? (
        <div className="mb-5">
          <IconBadge icon={icon} />
        </div>
      ) : null}

      {eyebrow ? (
        <p className="mb-2.5 text-xs font-semibold tracking-widest text-accent-text uppercase">
          {eyebrow}
        </p>
      ) : null}

      <h2 className="text-[28px] leading-9 font-bold text-balance text-ink">{title}</h2>

      {subtitle ? (
        <p className="mt-3 text-[15px] leading-6 text-pretty text-ink-secondary">{subtitle}</p>
      ) : null}
    </div>
  )
}

export function IconBadge({ icon, size = 48 }: { icon: IconName; size?: number }) {
  const Icon = ICONS[icon]

  return (
    <div
      className="flex items-center justify-center rounded-2xl bg-accent-soft text-accent"
      style={{ width: size, height: size }}
    >
      <Icon size={Math.round(size * 0.46)} strokeWidth={2} aria-hidden />
    </div>
  )
}

function Spinner() {
  return (
    <svg
      className="animate-spin"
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

export function GhostButton({
  label,
  onPress,
  icon,
}: {
  label: string
  onPress: () => void
  icon?: IconName
}) {
  const Icon = icon ? ICONS[icon] : null

  return (
    <button
      type="button"
      onClick={onPress}
      aria-label={label}
      className={`flex h-14 flex-1 cursor-pointer items-center justify-center gap-2 rounded-2xl border border-line bg-surface text-[15px] font-semibold transition active:opacity-70 ${FOCUS}`}
    >
      <span className="text-ink-secondary">{label}</span>
      {Icon ? <Icon size={17} strokeWidth={2} className="text-ink-muted" aria-hidden /> : null}
    </button>
  )
}

/** Low-emphasis inline action for "…or just accept the default" moments. */
export function TextAction({
  label,
  onPress,
  icon = "chevron-forward",
}: {
  label: string
  onPress: () => void
  icon?: IconName
}) {
  const Icon = ICONS[icon]

  return (
    <button
      type="button"
      onClick={onPress}
      aria-label={label}
      className={`flex cursor-pointer items-center gap-1 py-2 text-start text-accent-text active:opacity-60 ${FOCUS}`}
    >
      <span className="text-sm font-semibold">{label}</span>
      <Icon size={14} strokeWidth={2} aria-hidden />
    </button>
  )
}

/** Selected state is a border, a tint and a filled dot — never a solid fill. */
export function RadioDot({ selected }: { selected: boolean }) {
  return (
    <span
      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
        selected ? "border-accent" : "border-line-strong"
      }`}
    >
      {selected ? <span className="h-2.5 w-2.5 rounded-full bg-accent" /> : null}
    </span>
  )
}

export function ChoiceCard({
  name,
  icon,
  title,
  subtitle,
  chips,
  selected,
  onPress,
}: {
  name: string
  icon: IconName
  title: string
  subtitle: string
  chips?: string[]
  selected: boolean
  onPress: () => void
}) {
  const Icon = ICONS[icon]

  return (
    <label
      className={`mb-3 block w-full cursor-pointer rounded-2xl border-2 p-5 text-start transition active:opacity-80 ${RADIO_FOCUS} ${
        selected
          ? "border-accent bg-accent-soft"
          : "border-line bg-surface hover:bg-surface-hover"
      }`}
    >
      <input type="radio" name={name} checked={selected} aria-label={title} onChange={onPress} className="sr-only" />
      <span className="flex items-start justify-between">
        <span
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
            selected ? "bg-accent text-on-accent" : "bg-surface-muted text-ink-secondary"
          }`}
        >
          <Icon size={20} strokeWidth={2} aria-hidden />
        </span>
        <RadioDot selected={selected} />
      </span>

      <span className="mt-4 block text-[17px] font-semibold text-ink">{title}</span>
      <span className="mt-1 block text-[14px] leading-5 text-ink-secondary">{subtitle}</span>

      {chips ? (
        <span className="mt-3.5 flex flex-wrap gap-2">
          {chips.map((chip) => (
            <Chip key={chip} label={chip} />
          ))}
        </span>
      ) : null}
    </label>
  )
}

/** Segmented control: the chosen option is lifted onto a raised pill. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { label: string; value: T }[]
  value: T
  onChange: (value: T) => void
}) {
  const name = useId()

  return (
    <div role="radiogroup" className="flex gap-1 rounded-xl bg-surface-muted p-1">
      {options.map((option) => {
        const selected = option.value === value

        return (
          <label
            key={option.value}
            className={`flex h-10 flex-1 cursor-pointer items-center justify-center rounded-lg border px-1 transition active:opacity-70 ${RADIO_FOCUS} ${
              selected
                ? "border-raised-border bg-raised text-accent-text"
                : "text-ink-secondary hover:bg-track-hover"
            }`}
          >
            <input
              type="radio"
              name={name}
              checked={selected}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            <span className="truncate text-[13px] font-semibold">{option.label}</span>
          </label>
        )
      })}
    </div>
  )
}

/** A labelled segmented control. */
export function SettingRow<K extends keyof OnboardingPrefs>({
  label,
  icon,
  options,
  value,
  onChange,
}: {
  label: string
  icon: IconName
  options: { label: string; value: PrefValue<K> }[]
  value: PrefValue<K>
  onChange: (value: PrefValue<K>) => void
}) {
  const Icon = ICONS[icon]

  return (
    <div className="mb-4">
      <div className="mb-2.5 flex items-center gap-2">
        <Icon size={15} strokeWidth={2} className="text-ink-muted" aria-hidden />
        <span className="text-[13px] font-semibold text-ink-secondary">{label}</span>
      </div>
      <Segmented options={options} value={value} onChange={onChange} />
    </div>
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

export function Chip({ label }: { label: string }) {
  return (
    <span className="rounded-md bg-surface-muted px-2.5 py-1 text-xs font-semibold text-ink-secondary">
      {label}
    </span>
  )
}

export function ReviewRow({
  label,
  value,
  onPress,
  isLast = false,
}: {
  label: string
  value: string
  onPress: () => void
  isLast?: boolean
}) {
  return (
    <>
      <button
        type="button"
        onClick={onPress}
        aria-label={`${label}: ${value}. Change`}
        className={`flex w-full cursor-pointer items-center justify-between py-3.5 text-start transition active:opacity-60 ${FOCUS}`}
      >
        <span className="text-[15px] text-ink-secondary">{label}</span>
        <span className="flex flex-1 items-center justify-end gap-1.5 pl-4">
          <span className="truncate text-[15px] font-semibold text-ink">{value}</span>
          <ChevronForward className="text-ink-muted" size={16} strokeWidth={2} aria-hidden />
        </span>
      </button>

      {isLast ? null : <div className="h-px bg-line" />}
    </>
  )
}

export function ReviewSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-4">
      <h3 className="mb-2.5 text-xs font-semibold tracking-widest text-ink-muted uppercase">
        {title}
      </h3>
      <div className="rounded-2xl border border-line bg-surface px-4">{children}</div>
    </section>
  )
}

/** Hoisted: declared inside the renderer, it would remount on every render. */
function PreviewHalf({ tone }: { tone: "light" | "dark" }) {
  // The palette for `tone`, not the live one: showing the theme the athlete has
  // not picked yet is the point of the thumbnail.
  const p = getColors(tone)

  return (
    <span className="block h-full flex-1 px-1.5 py-2" style={{ backgroundColor: p.surface }}>
      <span className="mb-1 block h-1 w-4 rounded-full" style={{ backgroundColor: p.lineStrong }} />
      <span className="mb-1 block h-1 w-6 rounded-full" style={{ backgroundColor: p.line }} />
      <span className="block h-1 w-5 rounded-full" style={{ backgroundColor: p.accent }} />
    </span>
  )
}

/** Miniature of the app in a given theme, so the choice is made by looking. */
export function ThemePreview({ scheme }: { scheme: "light" | "dark" | "system" }) {
  const dominant = scheme === "system" ? "light" : scheme

  return (
    <span
      className="block h-16 w-full overflow-hidden rounded-xl border"
      style={{ borderColor: getColors(dominant).lineStrong }}
    >
      <span className="flex h-full flex-1">
        {scheme === "system" ? (
          <>
            <PreviewHalf tone="light" />
            <span className="w-px" style={{ backgroundColor: COLORS.light.inkDisabled }} />
            <PreviewHalf tone="dark" />
          </>
        ) : (
          <PreviewHalf tone={scheme} />
        )}
      </span>
    </span>
  )
}
