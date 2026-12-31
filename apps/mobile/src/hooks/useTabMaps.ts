import { useEffect, useState } from "react"
import { AppState } from "react-native"

// Skip a cold native renderer entirely when a tap just passes through Maps.
// Once created, let the same surface survive a burst of tab / stack changes.
const COLD_START_MS = 100
const IDLE_MS = 20_000

export function useTabMaps(active: boolean, initiallyReady = false) {
  const [ready, setReady] = useState(initiallyReady)

  useEffect(() => {
    if (active === ready) return
    if (active) {
      const timer = setTimeout(() => setReady(true), COLD_START_MS)
      return () => clearTimeout(timer)
    }

    const release = () => setReady(false)
    const timer = setTimeout(release, IDLE_MS)
    const warning = AppState.addEventListener("memoryWarning", release)
    return () => {
      clearTimeout(timer)
      warning?.remove()
    }
  }, [active, ready])

  return ready
}
