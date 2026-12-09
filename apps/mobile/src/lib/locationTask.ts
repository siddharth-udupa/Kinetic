import { Platform } from "react-native"
import {
  appendPointsToActiveSession,
  getBackgroundRecording,
  setBackgroundRecording,
  type RecordingRef,
} from "./activeSessionStorage"
import type { LocationObject, LocationTaskOptions } from "expo-location"
import type { ActivityPoint } from "@repo/types"
import { COLORS } from "@repo/shared"

export const LOCATION_TASK_NAME = "activity-location-task"

let TaskManager: typeof import("expo-task-manager") | null = null
let Location: typeof import("expo-location") | null = null

try {
  TaskManager = require("expo-task-manager")
  Location = require("expo-location")
} catch {
  // expo-location is an optional native module. Fail soft so the web build
  // works without it and foreground tracking still runs.
}

/** Convert raw location coords into an ActivityPoint. */
export function coordsToPoint(
  coords: Pick<LocationObject["coords"], "latitude" | "longitude" | "altitude" | "speed" | "accuracy">,
  timestamp: number,
): ActivityPoint {
  return {
    latitude: coords.latitude,
    longitude: coords.longitude,
    altitude: coords.altitude !== null && Number.isFinite(coords.altitude) ? coords.altitude : null,
    speed: coords.speed !== null && coords.speed >= 0 && Number.isFinite(coords.speed) ? coords.speed : null,
    accuracy: coords.accuracy !== null && coords.accuracy >= 0 && Number.isFinite(coords.accuracy) ? coords.accuracy : null,
    timestamp: Math.round(timestamp),
  }
}

/** Read the device's current position using expo-location or web geolocation. */
export function getCurrentPosition(): Promise<ActivityPoint | null> {
  return new Promise((resolve) => {
    if (Location && typeof Location.getCurrentPositionAsync === "function") {
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })
        .then((loc) => resolve(loc?.coords ? coordsToPoint(loc.coords, loc.timestamp) : null))
        .catch(() => resolve(null))
    } else if (typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve(coordsToPoint(pos.coords, pos.timestamp)),
        () => resolve(null),
        { enableHighAccuracy: true },
      )
    } else {
      resolve(null)
    }
  })
}

/** Current position only when permission has already been granted. Never prompts,
 *  so screens that merely want to follow the athlete can call it safely. */
export async function getCurrentPositionIfPermitted(): Promise<ActivityPoint | null> {
  if (Platform.OS !== "web") {
    if (!Location || typeof Location.getForegroundPermissionsAsync !== "function") return null

    try {
      const permission = await Location.getForegroundPermissionsAsync()
      if (permission.status !== "granted") return null
      return await getCurrentPosition()
    } catch {
      return null
    }
  }

  if (typeof navigator === "undefined" || !navigator.geolocation) return null

  // `getCurrentPosition` prompts while the state is undetermined, so read the
  // Permissions API first and keep the caller's default when it is not granted.
  try {
    const permission = await navigator.permissions?.query({ name: "geolocation" })
    if (permission?.state !== "granted") return null
  } catch {
    return null
  }

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve(coordsToPoint(pos.coords, pos.timestamp)),
      () => resolve(null),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
    )
  })
}

let taskOperation: Promise<unknown> = Promise.resolve()

function serializeTask<T>(operation: () => Promise<T>): Promise<T> {
  const result = taskOperation.then(operation)
  taskOperation = result.catch(() => {})
  return result
}

async function stopNativeLocationTask() {
  if (Platform.OS !== "web" && Location && await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME)) {
    await Location.stopLocationUpdatesAsync(LOCATION_TASK_NAME)
  }
}

let startupCleanup: Promise<void> | undefined

/** Complete startup cleanup before a recorder chooses or starts a watcher. */
export function cleanupStaleLocationTasks() {
  startupCleanup ??= serializeTask(async () => {
    await setBackgroundRecording(null)
    await stopNativeLocationTask()
  }).catch((error) => {
    console.warn("[LOCATION_TASK] Startup cleanup failed:", error)
  })
  return startupCleanup
}

export async function hasBackgroundLocationTask({ userId, id }: RecordingRef) {
  await cleanupStaleLocationTasks()
  return serializeTask(async () => {
    const binding = await getBackgroundRecording()
    return binding?.userId === userId && binding.id === id &&
      (await Location?.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME)) === true
  })
}

/** Prefer the native task when allowed, otherwise fall back to foreground GPS. */
export async function startBackgroundLocationTask(recording: RecordingRef, requestPermission: boolean) {
  await cleanupStaleLocationTasks()
  return serializeTask(async () => {
    if (Platform.OS === "web" || !Location) return false

    try {
      if (!await TaskManager?.isAvailableAsync()) return false
      const permission = requestPermission
        ? await Location.requestBackgroundPermissionsAsync()
        : await Location.getBackgroundPermissionsAsync()
      if (permission.status !== "granted") return false

      const binding = await getBackgroundRecording()
      if (binding?.userId === recording.userId && binding.id === recording.id &&
          await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME)) return true

      await setBackgroundRecording(null)
      await stopNativeLocationTask()
      if (!await setBackgroundRecording(recording)) return false

      const taskOptions: LocationTaskOptions = {
        accuracy: Location.Accuracy.BestForNavigation,
        timeInterval: 2000,
        distanceInterval: 2,
        deferredUpdatesInterval: 2000,
        deferredUpdatesDistance: 2,
        showsBackgroundLocationIndicator: true,
        pausesUpdatesAutomatically: false,
      }

      if (Platform.OS === "android") {
        taskOptions.foregroundService = {
          notificationTitle: "Recording Activity",
          notificationBody: "Kinetic is recording your route in the background.",
          notificationColor: COLORS.light.accent,
        }
      }

      await Location.startLocationUpdatesAsync(LOCATION_TASK_NAME, taskOptions)
      if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME)) return true
    } catch (error) {
      console.warn("[LOCATION_TASK] Unable to start background tracking:", error)
    }

    await setBackgroundRecording(null)
    await stopNativeLocationTask().catch(() => {})
    return false
  })
}

export async function stopBackgroundLocationTask(userId: string, id?: string) {
  await cleanupStaleLocationTasks()
  return serializeTask(async () => {
    const binding = await getBackgroundRecording()
    if (binding?.userId !== userId || (id && binding.id !== id)) return

    await setBackgroundRecording(null)
    await stopNativeLocationTask().catch((error) => {
      console.warn("[LOCATION_TASK] Unable to stop native task:", error)
    })
  })
}

if (TaskManager?.defineTask) {
  try {
    TaskManager.defineTask(LOCATION_TASK_NAME, async ({ data, error }) => {
      if (error) {
        console.error("[LOCATION_TASK] Task error:", error)
        return
      }
      if (!data) return

      try {
        const { locations } = data as { locations: LocationObject[] }
        if (!Array.isArray(locations)) return

        const points = locations
          .filter((location) => location?.coords)
          .map(({ coords, timestamp }) => coordsToPoint(coords, timestamp))
          .sort((a, b) => a.timestamp - b.timestamp)

        // Commit before notifying the recorder via the storage subscription.
        if (points.length > 0) await appendPointsToActiveSession(points)
      } catch (err) {
        console.error("[LOCATION_TASK] Error processing location payload:", err)
      }
    })
  } catch {
    // A repeat registration throws here, so this only ever fails once.
    // Background tracking is unavailable either way.
  }
}
