import AsyncStorage from "@react-native-async-storage/async-storage"
import { useEffect, useSyncExternalStore } from "react"
import type { PreferencesType } from "@repo/types"
import { authClient, useSession } from "@/lib/auth-client"

const API_URL = process.env.EXPO_PUBLIC_API_URL!

const STORAGE_KEY_PREFIX = "@strava_clone_preferences_v1:"

/** Render-time fallback only. Never saved - the server owns the real values. */
export const DEFAULT_PREFERENCES: PreferencesType = {
  userId: "",
  onBoarded: false,
  theme: "system",
  distanceUnit: "metric",
  elevationUnit: "meters",
  paceUnit: "min/km",
  speedUnit: "km/h",
  weightUnit: "kg",
  timeFormat: "24h",
  updatedAt: null,
}

export type PreferencesStatus = "idle" | "loading" | "ready" | "error"

export type PreferencesState = {
  status: PreferencesStatus
  userId: string | null
  preferences: PreferencesType | null
}

const EMPTY_STATE: PreferencesState = { status: "idle", userId: null, preferences: null }
let state = EMPTY_STATE

const listeners = new Set<() => void>()

function setState(next: PreferencesState) {
  // Skips no-op updates so subscribers are not churned.
  if (
    state.status === next.status &&
    state.userId === next.userId &&
    state.preferences === next.preferences
  ) {
    return
  }
  state = next
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

const getSnapshot = () => state

function storageKey(userId: string) {
  return `${STORAGE_KEY_PREFIX}${userId}`
}

/** `updatedAt` comes back from JSON as a string, so it is turned back into a Date. */
function normalize(raw: unknown): PreferencesType | null {
  if (!raw || typeof raw !== "object") return null
  const prefs = raw as Partial<PreferencesType>
  if (typeof prefs.userId !== "string" || typeof prefs.onBoarded !== "boolean") {
    return null
  }
  return {
    ...(prefs as PreferencesType),
    updatedAt: prefs.updatedAt ? new Date(prefs.updatedAt) : null,
  }
}

async function readStoredPreferences(userId: string): Promise<PreferencesType | null> {
  try {
    const raw = await AsyncStorage.getItem(storageKey(userId))
    if (!raw) return null
    const preferences = normalize(JSON.parse(raw))
    return preferences?.userId === userId ? preferences : null
  } catch (err) {
    console.warn("[preferences] Failed to read local preferences:", err)
    return null
  }
}

async function writeStoredPreferences(prefs: PreferencesType): Promise<void> {
  try {
    await AsyncStorage.setItem(storageKey(prefs.userId), JSON.stringify(prefs))
  } catch (err) {
    console.warn("[preferences] Failed to persist preferences:", err)
  }
}

/** The in-flight hydration, so concurrent callers share one disk read. */
let inFlight: { userId: string; promise: Promise<PreferencesType | null> } | null = null

/**
 * Adopt a server row as the new truth. Every mutation goes through here, so the
 * device copy never lags.
 */
export async function applyServerPreferences(prefs: PreferencesType): Promise<void> {
  const normalized = normalize(prefs)
  if (!normalized) return

  // A response that lands after a sign-out is not published, but still saved.
  if (state.userId === normalized.userId) {
    setState({ status: "ready", userId: normalized.userId, preferences: normalized })
  }
  await writeStoredPreferences(normalized)
}

/**
 * Re-read from the server. Never throws: on failure the cached copy stays authoritative,
 * so onboarding cannot replay.
 */
async function refreshPreferences(userId: string): Promise<PreferencesType | null> {
  if (state.userId !== userId) return null

  const beforeRequest = state
  try {
    const res = await authClient.$fetch<PreferencesType>(`${API_URL}/api/preferences`)
    // A sign-out, account switch or preference edit can complete before this read.
    if (state !== beforeRequest) return state.userId === userId ? state.preferences : null

    const remote = res.error ? null : normalize(res.data)
    if (remote?.userId !== userId) return state.preferences
    await applyServerPreferences(remote)
    return remote
  } catch (err) {
    console.warn("[preferences] Sync failed:", err)
    return state.userId === userId ? state.preferences : null
  }
}

/**
 * Make preferences available for `userId`, preferring the device copy.
 * The onboarding gate waits on this.
 */
export async function hydratePreferences(userId: string): Promise<PreferencesType | null> {
  if (inFlight?.userId === userId) return inFlight.promise
  if (state.userId === userId && state.status === "ready") return state.preferences

  setState({ status: "loading", userId, preferences: null })

  const promise = readStoredPreferences(userId).then(async (local) => {
    if (inFlight?.promise !== promise) return null
    if (local) setState({ status: "ready", userId, preferences: local })

    const preferences = await refreshPreferences(userId)
    if (inFlight?.promise !== promise) return null
    if (!preferences && state.status !== "ready") {
      setState({ status: "error", userId, preferences: null })
    }
    return preferences ?? local
  }).finally(() => {
    if (inFlight?.promise === promise) inFlight = null
  })

  inFlight = { userId, promise }
  return promise
}

/**
 * Drop the in-memory snapshot on sign-out. The per-user copy on disk is kept.
 */
function clearPreferences(): void {
  inFlight = null
  setState(EMPTY_STATE)
}

/** Read the user's preferences, hydrating on mount. `status: "ready"` means the values are
 *  trustworthy; consumers needing only units can use DEFAULT_PREFERENCES. */
export function usePreferences(): PreferencesState {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  const { data: session, isPending } = useSession()
  const userId = session?.user.id

  useEffect(() => {
    if (isPending) return
    if (!userId) {
      clearPreferences()
      return
    }
    hydratePreferences(userId).catch((err) => {
      console.warn("[preferences] Hydration failed:", err)
    })
  }, [userId, isPending])

  return snapshot.userId === userId ? snapshot : EMPTY_STATE
}
