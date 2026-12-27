"use client"

import { useMemo } from "react"
import { getColors } from "@repo/shared"
import { ELEVATION, PACE, SPEED, THEME_LABELS, TIME_LABELS, WEIGHT, type OnboardingPrefs } from "@repo/units"
import { ICONS } from "@/components/onboarding/icons"
import SegmentedControl from "@/components/SegmentedControl"

export const distanceLabels = { metric: "Kilometres", imperial: "Miles" }
export const themeLabels = { ...THEME_LABELS, system: "System" }

const unitFields = [
  {
    key: "distanceUnit",
    label: "Distance",
    icon: "flag-outline",
    options: [
      { label: distanceLabels.metric, value: "metric" },
      { label: distanceLabels.imperial, value: "imperial" },
    ],
  },
  ELEVATION,
  PACE,
  SPEED,
  WEIGHT,
] as const

type UnitProps = {
  prefs: OnboardingPrefs
  onChange: <K extends keyof OnboardingPrefs>(key: K, value: OnboardingPrefs[K]) => void
}

export function UnitFields({ prefs, onChange }: UnitProps) {
  return (
    <div className="grid gap-2 sm:gap-3">
      {unitFields.map(({ key, label, icon, options }) => {
        const Icon = ICONS[icon]
        return (
          <div key={key} className="grid grid-cols-[30%_minmax(0,1fr)] items-center gap-2">
            <div className="flex items-center gap-2">
              <Icon size={15} className="hidden shrink-0 text-ink-muted min-[380px]:block" aria-hidden />
              <span className="text-sm font-semibold text-ink">{label}</span>
            </div>
            <SegmentedControl<OnboardingPrefs[typeof key]>
              label={label}
              options={options}
              value={prefs[key]}
              onChange={(value) => onChange(key, value)}
            />
          </div>
        )
      })}
    </div>
  )
}

export type AppearanceProps = {
  prefs: OnboardingPrefs
  onThemeChange: (value: OnboardingPrefs["theme"]) => void
  onTimeChange: (value: OnboardingPrefs["timeFormat"]) => void
}

// Keep each example in its own palette while the surrounding page changes theme.
function ElevationPreview({ tone, split = false }: { tone: "light" | "dark"; split?: boolean }) {
  const colors = getColors(tone)
  return (
    <svg
      aria-hidden
      viewBox="0 0 128 64"
      preserveAspectRatio="none"
      className={`absolute inset-0 size-full ${split ? "[clip-path:inset(0_0_0_50%)]" : ""}`}
    >
      <rect width="128" height="64" fill={colors.surface} />
      <rect x="10" y="10" width="34" height="5" rx="2.5" fill={colors.ink} />
      <rect x="10" y="19" width="22" height="3" rx="1.5" fill={colors.lineStrong} />
      <path d="M0 51 18 45 26 47 43 33 54 39 65 30 74 32 91 18 106 31 112 29 128 39V64H0Z" fill={colors.chartFill} />
      <path d="M0 51 18 45 26 47 43 33 54 39 65 30 74 32 91 18 106 31 112 29 128 39" fill="none" stroke={colors.chartLine} strokeWidth="2.5" strokeLinejoin="round" />
    </svg>
  )
}

const themes = (["system", "light", "dark"] as const).map((value) => ({
  value,
  label: themeLabels[value],
  preview: (
    <span className="relative block h-12 overflow-hidden rounded-md border border-line-strong sm:h-16">
      <ElevationPreview tone={value === "dark" ? "dark" : "light"} />
      {value === "system" && <ElevationPreview tone="dark" split />}
    </span>
  ),
}))

export function AppearanceFields({ prefs, onThemeChange, onTimeChange }: AppearanceProps) {
  const sampleTime = useMemo(() => new Date(), [])
  const twelveHour = prefs.timeFormat === "12h"
  const time = sampleTime.toLocaleTimeString("en-US", {
    hour: twelveHour ? "numeric" : "2-digit",
    minute: "2-digit",
    hourCycle: twelveHour ? "h12" : "h23",
  })

  return (
    <div className="grid gap-6">
      <div>
        <p className="mb-2.5 text-sm font-semibold text-ink">Theme</p>
        <SegmentedControl label="Theme" value={prefs.theme} onChange={onThemeChange} options={themes} />
      </div>
      <div>
        <div className="mb-2.5 flex items-baseline gap-3 text-sm">
          <p className="font-semibold text-ink">Time format</p>
          <span className="text-ink-secondary tabular-nums">{time}</span>
        </div>
        <SegmentedControl
          label="Time format"
          value={prefs.timeFormat}
          onChange={onTimeChange}
          options={[
            { label: TIME_LABELS["24h"], value: "24h" },
            { label: TIME_LABELS["12h"], value: "12h" },
          ]}
        />
      </div>
    </div>
  )
}
