import { SYSTEM_DEFAULTS, type OnboardingPrefs, type UnitSystem } from "@repo/units"

export type UnitChoice = UnitSystem | "custom"

export function initialUnitChoice(prefs: OnboardingPrefs): UnitChoice {
  const preset = SYSTEM_DEFAULTS[prefs.distanceUnit]
  return prefs.elevationUnit === preset.elevationUnit && prefs.paceUnit === preset.paceUnit
    && prefs.speedUnit === preset.speedUnit && prefs.weightUnit === preset.weightUnit
    ? prefs.distanceUnit
    : "custom"
}

const allSteps = ["welcome", "username", "units", "details", "appearance", "review"] as const
export type Step = typeof allSteps[number]

const presetSteps = allSteps.filter((step) => step !== "details")

// Derive the path and the preferences together. Switching to a preset leaves
// the custom draft intact in case the user goes back and selects Custom again.
export function resolveOnboarding(choice: UnitChoice, draft: OnboardingPrefs): {
  steps: readonly Step[]
  prefs: OnboardingPrefs
} {
  if (choice === "custom") return { steps: allSteps, prefs: draft }

  return {
    steps: presetSteps,
    prefs: { ...draft, ...SYSTEM_DEFAULTS[choice] },
  }
}
