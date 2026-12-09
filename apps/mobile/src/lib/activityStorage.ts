import AsyncStorage from "@react-native-async-storage/async-storage"
import type { ActivitySummary, ActivityTypes } from "@repo/types"
import { authClient } from "./auth-client"
import {
  beginPublishing,
  clearActiveSession,
  computeElapsedSeconds,
  endPublishing,
  type RecordingRef,
} from "./activeSessionStorage"

const API_URL = process.env.EXPO_PUBLIC_API_URL!
const ACTIVITIES_PREFIX = "@strava_clone_activities_v2:"

export async function publishRecordedActivity(
  recording: RecordingRef,
  details: { title: string; description?: string; type: ActivityTypes },
) {
  const session = await beginPublishing(recording)
  try {
    const duration = computeElapsedSeconds(session)
    const summary: ActivitySummary = {
      ...details,
      id: session.id,
      startedAt: session.startedAt,
      endedAt: session.pausedAt ?? undefined,
      distanceMeters: session.distanceMeters,
      durationSeconds: duration,
      movingTimeSeconds: duration,
      avgSpeedMps: duration > 0 ? session.distanceMeters / duration : 0,
      maxSpeedMps: session.maxSpeedMps,
      points: session.points,
    }

    const response = await authClient.$fetch<{ success: boolean }>(`${API_URL}/api/activities`, {
      method: "POST",
      body: { source: "mobile", recording, data: summary },
    })
    if (response.error || !response.data?.success) {
      throw new Error(response.error?.message || "The server could not confirm the save.")
    }

    await clearActiveSession(recording, true)
    await archivePublishedActivity(recording.userId, summary)
  } finally {
    endPublishing(recording)
  }
}

let archiveWrite: Promise<void> = Promise.resolve()

function archivePublishedActivity(userId: string, activity: ActivitySummary) {
  const key = ACTIVITIES_PREFIX + userId
  archiveWrite = archiveWrite.then(async () => {
    const raw = await AsyncStorage.getItem(key)
    const existing: ActivitySummary[] = raw ? JSON.parse(raw) : []
    const updated = [activity, ...existing.filter((saved) => saved.id !== activity.id)]
    await AsyncStorage.setItem(key, JSON.stringify(updated))
  }).catch((error) => {
    console.warn("Could not archive the published activity locally:", error)
  })
  return archiveWrite
}
