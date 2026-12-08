"use client"

import { useId, useMemo } from "react"
import { ICONS, type IconName } from "./icons"
import {
  PrimaryButton,
  Segmented,
  SlideHeading,
  SlideShell,
  ThemePreview,
} from "./primitives"
import { THEME_LABELS, TIME_LABELS, type OnboardingPrefs } from "@repo/units"

type Props = {
  prefs: OnboardingPrefs
  onChange: <K extends keyof OnboardingPrefs>(key: K, value: OnboardingPrefs[K]) => void
  onNext: () => void
}

const THEMES: { value: OnboardingPrefs["theme"]; icon: IconName }[] = [
  { value: "system", icon: "phone-portrait-outline" },
  { value: "light", icon: "sunny-outline" },
  { value: "dark", icon: "moon-outline" },
]

// Theme and time format, with the theme applied to the running screen. Tapping a
// card repaints this flow through the same scheme context, so there is no
// separate preview mode to fall out of sync.
export default function AppearanceSlide({ prefs, onChange, onNext }: Props) {
  const themeGroup = useId()
  const Clock = ICONS["time-outline"]

  // Captured once so the sample clock does not re-render on every tick.
  const sampleTime = useMemo(() => new Date(), [])

  function formatSample(format: OnboardingPrefs["timeFormat"]): string {
    const hours = sampleTime.getHours()
    const minutes = String(sampleTime.getMinutes()).padStart(2, "0")

    if (format === "24h") {
      return `${String(hours).padStart(2, "0")}:${minutes}`
    }

    const suffix = hours >= 12 ? "PM" : "AM"
    const twelve = hours % 12 === 0 ? 12 : hours % 12
    return `${twelve}:${minutes} ${suffix}`
  }

  return (
    <SlideShell footer={<PrimaryButton label="Continue" icon="arrow-forward" onPress={onNext} />}>
      <SlideHeading
        icon="color-palette-outline"
        title="Make it yours"
        subtitle="Pick a look and the app changes as you tap — so you can see it before you commit."
      />

      <h3 className="mb-3 text-xs font-semibold tracking-widest text-ink-muted uppercase">
        Theme
      </h3>

      <div role="radiogroup" aria-label="Theme" className="mb-7 flex gap-2.5">
        {THEMES.map((option) => {
          const selected = prefs.theme === option.value
          const Icon = ICONS[option.icon]

          return (
            <label
              key={option.value}
              className={`min-w-0 flex-1 cursor-pointer rounded-2xl border-2 p-2.5 transition active:opacity-80 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent ${
                selected
                  ? "border-accent bg-accent-soft"
                  : "border-line bg-surface hover:bg-surface-hover"
              }`}
            >
              <input
                type="radio"
                name={themeGroup}
                checked={selected}
                aria-label={THEME_LABELS[option.value]}
                onChange={() => onChange("theme", option.value)}
                className="sr-only"
              />
              <ThemePreview scheme={option.value} />

              <span className="mt-2.5 flex items-center gap-1.5">
                <Icon
                  size={14}
                  strokeWidth={2}
                  className={`shrink-0 ${selected ? "text-accent" : "text-ink-muted"}`}
                  aria-hidden
                />
                <span
                  className={`truncate text-[13px] font-semibold ${
                    selected ? "text-accent-text" : "text-ink-secondary"
                  }`}
                >
                  {THEME_LABELS[option.value]}
                </span>
              </span>
            </label>
          )
        })}
      </div>

      {/* Time format, with a live sample of the difference. */}
      <h3 className="mb-3 text-xs font-semibold tracking-widest text-ink-muted uppercase">
        Time format
      </h3>

      <div className="rounded-2xl border border-line bg-surface px-4 py-4">
        <Segmented
          value={prefs.timeFormat}
          onChange={(v) => onChange("timeFormat", v)}
          options={[
            { label: "24-hour", value: "24h" },
            { label: "12-hour", value: "12h" },
          ]}
        />

        <div className="mt-3 flex items-center justify-between rounded-xl bg-surface-muted px-3.5 py-3">
          <span className="flex items-center gap-2">
            <Clock size={15} strokeWidth={2} className="shrink-0 text-ink-muted" aria-hidden />
            <span className="text-[13px] text-ink-secondary">
              {TIME_LABELS[prefs.timeFormat]} clock
            </span>
          </span>
          {/* Rendered on the server and again on the client: the clock is
              whichever minute the visitor arrived on. */}
          <span
            className="text-[15px] font-semibold text-ink tabular-nums"
            suppressHydrationWarning
          >
            {formatSample(prefs.timeFormat)}
          </span>
        </div>
      </div>
    </SlideShell>
  )
}
