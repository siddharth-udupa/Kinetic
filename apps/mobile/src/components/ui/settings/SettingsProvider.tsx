import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react"
import type { ThemeScheme } from "@repo/shared"
import type { OnboardingPrefs } from "@repo/units"
import { useThemeScheme } from "@/components/ThemeProvider"
import { useOnboarding } from "@/hooks/useOnboarding"
import { DEFAULT_PREFERENCES, usePreferences } from "@/lib/preferencesStore"

type SettingsContextValue = {
  prefs: OnboardingPrefs
  error: string | null
  saving: boolean
  updatePref: <K extends keyof OnboardingPrefs>(key: K, value: OnboardingPrefs[K]) => void
}

const SettingsContext = createContext<SettingsContextValue | null>(null)

/** One preference home for the settings screens: the device cache is the source
 *  of truth, the API is the write-through, and theme repaints on the way. */
export function SettingsProvider({ children }: { children: ReactNode }) {
  const { preferences } = usePreferences()
  const { setScheme } = useThemeScheme()
  const { isLoading, error, updatePreferences } = useOnboarding()
  const [localError, setLocalError] = useState<string | null>(null)

  const prefs: OnboardingPrefs = {
    theme: preferences?.theme ?? DEFAULT_PREFERENCES.theme,
    distanceUnit: preferences?.distanceUnit ?? DEFAULT_PREFERENCES.distanceUnit,
    elevationUnit: preferences?.elevationUnit ?? DEFAULT_PREFERENCES.elevationUnit,
    paceUnit: preferences?.paceUnit ?? DEFAULT_PREFERENCES.paceUnit,
    speedUnit: preferences?.speedUnit ?? DEFAULT_PREFERENCES.speedUnit,
    weightUnit: preferences?.weightUnit ?? DEFAULT_PREFERENCES.weightUnit,
    timeFormat: preferences?.timeFormat ?? DEFAULT_PREFERENCES.timeFormat,
  }

  // The saved theme is what this screen edits; the provider starts on the
  // system scheme, so put it on the athlete's choice once preferences arrive.
  const seeded = useRef(false)
  useEffect(() => {
    if (seeded.current || !preferences) return
    seeded.current = true
    setScheme(preferences.theme)
  }, [preferences, setScheme])

  async function updatePref<K extends keyof OnboardingPrefs>(
    key: K,
    value: OnboardingPrefs[K],
  ) {
    if (prefs[key] === value) return

    const previous = prefs[key]
    setLocalError(null)
    if (key === "theme") setScheme(value as ThemeScheme)

    // The onboarding hook writes through to /api/preferences and adopts the
    // merged row into the device cache, which is what all the other screens read.
    const err = await updatePreferences({ [key]: value })
    if (err) {
      if (key === "theme") setScheme(previous as ThemeScheme)
      setLocalError(err)
    }
  }

  return (
    <SettingsContext.Provider
      value={{ prefs, error: localError ?? error, saving: isLoading, updatePref }}
    >
      {children}
    </SettingsContext.Provider>
  )
}

export function useSettings() {
  const context = useContext(SettingsContext)
  if (!context) throw new Error("useSettings must be used inside <SettingsProvider>")
  return context
}
