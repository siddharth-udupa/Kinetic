import AsyncStorage from "@react-native-async-storage/async-storage"
import { haversineDistance } from "@repo/gpx"
import type { ActivityPoint, ActivityTypes } from "@repo/types"

export type RecordingRef = { userId: string; id: string }

export type ActiveSession = RecordingRef & {
  type: ActivityTypes
  status: "recording" | "paused"
  startedAt: number
  trackingStartedAt: number
  pausedAt: number | null
  totalPausedMs: number
  segmentPending: boolean
  distanceMeters: number
  currentSpeedMps: number
  maxSpeedMps: number
  points: ActivityPoint[]
}

const SESSION_PREFIX = "@strava_clone_active_session_v2:"
const BACKGROUND_KEY = "@strava_clone_background_recording_v1"
const listeners = new Set<(userId: string, session: ActiveSession | null) => void>()

const publishing = new Set<string>()
let pending: Promise<unknown> = Promise.resolve()

function serialize<T>(operation: () => Promise<T>): Promise<T> {
  const result = pending.then(operation)
  pending = result.catch(() => {})
  return result
}

export function subscribeToActiveSession(
  userId: string,
  listener: (session: ActiveSession | null) => void,
) {
  const receive = (ownerId: string, session: ActiveSession | null) => {
    if (ownerId === userId) listener(session)
  }
  listeners.add(receive)
  return () => { listeners.delete(receive) }
}

async function readSession(userId: string): Promise<ActiveSession | null> {
  const raw = await AsyncStorage.getItem(SESSION_PREFIX + userId)
  const session = raw ? JSON.parse(raw) as ActiveSession : null
  return session?.userId === userId ? session : null
}

async function commitSession(session: ActiveSession) {
  await AsyncStorage.setItem(SESSION_PREFIX + session.userId, JSON.stringify(session))
  for (const listener of listeners) listener(session.userId, session)
  return session
}

export function getActiveSession(userId: string) {
  return serialize(() => readSession(userId))
}

export function createActiveSession(userId: string, type: ActivityTypes) {
  return serialize(async () => {
    const existing = await readSession(userId)
    if (existing) return existing

    const now = Date.now()
    return commitSession({
      userId,
      id: `act_${now}_${Math.random().toString(36).slice(2)}`,
      type,
      status: "recording",
      startedAt: now,
      trackingStartedAt: now,
      pausedAt: null,
      totalPausedMs: 0,
      segmentPending: false,
      distanceMeters: 0,
      currentSpeedMps: 0,
      maxSpeedMps: 0,
      points: [],
    })
  })
}

async function readBackgroundRecording(): Promise<RecordingRef | null> {
  const raw = await AsyncStorage.getItem(BACKGROUND_KEY)
  return raw ? JSON.parse(raw) as RecordingRef : null
}

export function getBackgroundRecording() {
  return serialize(readBackgroundRecording)
}

export function setBackgroundRecording(recording: RecordingRef | null) {
  return serialize(async () => {
    if (recording) {
      const { userId, id } = recording
      const session = await readSession(userId)
      if (session?.id !== id || session.status !== "recording") return false
      await AsyncStorage.setItem(BACKGROUND_KEY, JSON.stringify({ userId, id }))
    } else {
      await AsyncStorage.removeItem(BACKGROUND_KEY)
    }
    return true
  })
}

export function appendPointsToActiveSession(
  newPoints: ActivityPoint[],
  recording?: RecordingRef,
) {
  return serialize(async () => {
    // A headless callback uses the binding established when the task started.
    const target = recording ?? await readBackgroundRecording()
    if (!target) return null

    const session = await readSession(target.userId)
    if (session?.id !== target.id || session.status !== "recording") return null

    const points = [...session.points]
    let lastPoint = points.at(-1)
    let { distanceMeters, currentSpeedMps, maxSpeedMps, segmentPending } = session

    for (const fix of newPoints) {
      if (
        !Number.isSafeInteger(fix.timestamp) ||
        !Number.isFinite(fix.latitude) || Math.abs(fix.latitude) > 90 ||
        !Number.isFinite(fix.longitude) || Math.abs(fix.longitude) > 180 ||
        fix.timestamp < session.trackingStartedAt ||
        (lastPoint && fix.timestamp <= lastPoint.timestamp) ||
        (fix.accuracy !== null && fix.accuracy > 100) ||
        (fix.latitude === 0 && fix.longitude === 0)
      ) continue

      const point = segmentPending
        ? { ...fix, pausedDurationMs: session.totalPausedMs }
        : fix

      if (lastPoint && !segmentPending) {
        const distance = haversineDistance(
          lastPoint.latitude, lastPoint.longitude, point.latitude, point.longitude,
        )
        if (distance > 0.5) distanceMeters += distance
      }
      segmentPending = false

      if (point.speed !== null) {
        currentSpeedMps = point.speed
        maxSpeedMps = Math.max(maxSpeedMps, point.speed)
      }
      points.push(point)
      lastPoint = point
    }

    if (points.length === session.points.length) return session
    return commitSession({
      ...session, points, distanceMeters, currentSpeedMps, maxSpeedMps, segmentPending,
    })
  })
}

export function pauseActiveSession(userId: string, id?: string) {
  return serialize(async () => {
    const session = await readSession(userId)
    if (!session || (id && session.id !== id)) return null
    if (session.status === "paused") return session
    return commitSession({ ...session, status: "paused", pausedAt: Date.now(), currentSpeedMps: 0 })
  })
}

export function resumeActiveSession({ userId, id }: RecordingRef) {
  return serialize(async () => {
    const session = await readSession(userId)
    if (session?.id !== id || session.status !== "paused") return null
    if (publishing.has(id)) throw new Error("An activity is being published.")
    const now = Date.now()
    return commitSession({
      ...session,
      status: "recording",
      trackingStartedAt: now,
      pausedAt: null,
      totalPausedMs: session.totalPausedMs + Math.max(0, now - (session.pausedAt ?? now)),
      segmentPending: true,
    })
  })
}

export function beginPublishing({ userId, id }: RecordingRef) {
  return serialize(async () => {
    const session = await readSession(userId)
    if (session?.id !== id || session.status !== "paused") {
      throw new Error("This recording is unavailable for publishing.")
    }
    if (publishing.has(id)) throw new Error("This recording is already being published.")
    publishing.add(id)
    return session
  })
}

export function endPublishing({ id }: RecordingRef) {
  publishing.delete(id)
}

export function clearActiveSession({ userId, id }: RecordingRef, published = false) {
  return serialize(async () => {
    const session = await readSession(userId)
    if (session?.id !== id) return
    if (publishing.has(id) && !published) {
      throw new Error("This recording is being published.")
    }
    await AsyncStorage.removeItem(SESSION_PREFIX + userId)
    for (const listener of listeners) listener(userId, null)
  })
}

export function computeElapsedSeconds(session: ActiveSession): number {
  const totalMs = (session.pausedAt ?? Date.now()) - session.startedAt - session.totalPausedMs
  return Math.max(0, Math.floor(totalMs / 1000))
}
