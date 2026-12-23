import type { OnboardingPrefs } from "@repo/units"

type Key = keyof OnboardingPrefs

export function createPreferenceSaver(
  initial: OnboardingPrefs,
  write: (patch: Partial<OnboardingPrefs>) => Promise<string | null>,
  onSaving: (saving: boolean) => void,
  onFailure: (error: string, rollback: Partial<OnboardingPrefs>) => void,
) {
  const confirmed = { ...initial }
  const desired = { ...initial }
  const pending = new Set<Key>()

  // Independent fields can save concurrently. Each field has one writer that
  // picks up only the latest choice after its current request settles.
  return async function save<K extends Key>(key: K, value: OnboardingPrefs[K]) {
    desired[key] = value
    if (pending.has(key)) return
    pending.add(key)
    onSaving(true)
    try {
      while (true) {
        const next = desired[key]
        const error = await write({ [key]: next })
        if (!error) confirmed[key] = next
        if (desired[key] !== next) continue
        if (error) {
          desired[key] = confirmed[key]
          onFailure(error, { [key]: confirmed[key] })
        }
        break
      }
    } finally {
      pending.delete(key)
      if (!pending.size) onSaving(false)
    }
  }
}
