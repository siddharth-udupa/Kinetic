import { useState, useEffect, useRef, useCallback } from "react"
import { AppState, Linking, Platform } from "react-native"
import {
  cleanupStaleLocationTasks,
  coordsToPoint,
  hasBackgroundLocationTask,
  startBackgroundLocationTask,
  stopBackgroundLocationTask,
} from "../lib/locationTask"
import {
  type ActiveSession,
  createActiveSession,
  getActiveSession,
  appendPointsToActiveSession,
  pauseActiveSession,
  resumeActiveSession,
  subscribeToActiveSession,
  computeElapsedSeconds,
} from "../lib/activeSessionStorage"
import { gpsSignal } from "../lib/recorderStats"
import type { ActivityPoint, ActivityTypes } from "@repo/types"

let Location: typeof import("expo-location") | null = null
try {
  Location = require("expo-location")
} catch {
  // expo-location is an optional native module. Without it, web geolocation is used.
}

export type RecorderState = "idle" | ActiveSession["status"]
export type LocationStatus = ReturnType<typeof gpsSignal> | "disabled" | "denied"

type RecorderData = {
  status: RecorderState
  activityType: ActivityTypes | null
  locationStatus: LocationStatus
  currentPoint: ActivityPoint | null
  points: ActivityPoint[]
  distanceMeters: number
  elapsedSeconds: number
  currentSpeedMps: number
  isBackgroundActive: boolean
  errorMsg: string | null
}

const INITIAL_DATA: RecorderData = {
  status: "idle",
  activityType: null,
  locationStatus: "acquiring",
  currentPoint: null,
  points: [],
  distanceMeters: 0,
  elapsedSeconds: 0,
  currentSpeedMps: 0,
  isBackgroundActive: false,
  errorMsg: null,
}

const hasExpoLocation = Platform.OS !== "web" && !!Location
const hasWebGeolocation = typeof navigator !== "undefined" && !!navigator.geolocation

export function useActivityRecorder(userId: string | undefined, activityType: ActivityTypes, focused: boolean) {
  const [data, setData] = useState<RecorderData>(INITIAL_DATA)
  const [isReady, setIsReady] = useState(false)
  const sessionRef = useRef<ActiveSession | null>(null)
  const mounted = useRef(false)
  const transitioning = useRef(false)
  const [isTransitioning, setIsTransitioning] = useState(false)
  const [hasPermission, setHasPermission] = useState(false)

  const canAskAgain = useRef(true)
  const checkLocation = useCallback(async (prompt: boolean): Promise<boolean> => {
    setData(prev => prev.locationStatus === "denied" || prev.locationStatus === "disabled"
      ? { ...prev, locationStatus: "acquiring", errorMsg: null }
      : prev)

    if (hasExpoLocation && Location) {
      try {
        if (!await Location.hasServicesEnabledAsync()) {
          setHasPermission(false)
          setData(prev => ({ ...prev, locationStatus: "disabled" }))
          return false
        }
        const permission = prompt
          ? await Location.requestForegroundPermissionsAsync()
          : await Location.getForegroundPermissionsAsync()
        canAskAgain.current = permission.canAskAgain
        setHasPermission(permission.granted)
        if (!permission.granted) {
          setData(prev => ({ ...prev, locationStatus: "denied" }))
          return false
        }
        // The preview watcher warms up GPS independently. Starting the clock
        // never waits on a second, potentially slow position request.
        return true
      } catch (err) {
        setHasPermission(false)
        console.error("Location permission error:", err)
        const message = err && typeof err === "object" && "message" in err &&
          typeof err.message === "string" ? err.message : ""
        setData((prev) => ({
          ...prev,
          locationStatus: "disabled",
          errorMsg: message || "Failed to access location services.",
        }))
        return false
      }
    } else if (hasWebGeolocation) {
      return new Promise<boolean>((resolve) => {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const point = coordsToPoint(pos.coords, pos.timestamp)
            setData((prev) => ({
              ...prev,
              locationStatus: "acquired",
              currentPoint: prev.status === "recording" ? prev.currentPoint : point,
            }))
            setHasPermission(true)
            resolve(true)
          },
          (err) => {
            setHasPermission(false)
            const isDenied = err.code === err.PERMISSION_DENIED
            setData((prev) => ({
              ...prev,
              locationStatus: isDenied ? "denied" : "disabled",
              errorMsg: isDenied
                ? "Location permission denied."
                : "Location service turned off.",
            }))
            resolve(false)
          },
          { enableHighAccuracy: true, timeout: 15000 }
        )
      })
    } else {
      setData((prev) => ({
        ...prev,
        locationStatus: "disabled",
        errorMsg: "Location services are unavailable on this device or build.",
      }))
      return false
    }
  }, [])

  const requestLocationPermissions = useCallback(async () => {
    if (!canAskAgain.current) {
      await Linking.openSettings().catch(() => {
        setData(prev => ({ ...prev, errorMsg: "Allow location access in your device settings." }))
      })
      return false
    }
    return checkLocation(true)
  }, [checkLocation])

  useEffect(() => {
    void checkLocation(true)
  }, [checkLocation])

  const syncFromSession = useCallback((session: ActiveSession | null) => {
    sessionRef.current = session
    const lastPoint = session?.segmentPending ? undefined : session?.points.at(-1)
    setData((prev) => ({
      ...prev,
      status: session?.status ?? "idle",
      activityType: session?.type ?? null,
      locationStatus: lastPoint && session?.status === "recording" &&
        prev.locationStatus !== "denied" && prev.locationStatus !== "disabled" ? "acquired" : prev.locationStatus,
      currentPoint: session ? lastPoint ?? null : prev.currentPoint,
      points: session?.points ?? INITIAL_DATA.points,
      distanceMeters: session?.distanceMeters ?? 0,
      currentSpeedMps: session?.currentSpeedMps ?? 0,
      isBackgroundActive: session?.status === "recording" && prev.isBackgroundActive,
      elapsedSeconds: session ? computeElapsedSeconds(session) : 0,
    }))
  }, [])

  useEffect(() => {
    if (!userId) return
    mounted.current = true

    const reportReadFailure = (error: unknown) => {
      console.warn("Unable to restore recording:", error)
      setData((prev) => ({ ...prev, errorMsg: "Could not restore the recording. Reopen the recorder to retry." }))
    }
    const restore = async (sessionBeforeRead: ActiveSession | null) => {
      await cleanupStaleLocationTasks()
      if (cancelled) return
      const session = await getActiveSession(userId)
      if (cancelled || transitioning.current) return
      if (sessionRef.current === sessionBeforeRead) syncFromSession(session)
      const current = sessionRef.current
      const isBackgroundActive = current?.status === "recording" &&
        await hasBackgroundLocationTask(current).catch(() => false)
      if (cancelled || transitioning.current) return
      if (sessionRef.current?.id === current?.id &&
          sessionRef.current?.trackingStartedAt === current?.trackingStartedAt &&
          sessionRef.current?.status === current?.status) {
        setData((prev) => ({ ...prev, isBackgroundActive }))
      }
      setIsReady(true)
    }
    const refresh = () => {
      void restore(sessionRef.current).catch((error) => {
        if (!cancelled) reportReadFailure(error)
      })
    }
    let cancelled = false
    const unsubscribe = subscribeToActiveSession(userId, syncFromSession)
    refresh()
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        refresh()
        if (hasExpoLocation) void checkLocation(false)
      }
    })
    return () => {
      cancelled = true
      mounted.current = false
      unsubscribe()
      appState.remove()
    }
  }, [userId, syncFromSession, checkLocation])

  useEffect(() => {
    if (data.status !== "recording") return
    const timer = setInterval(() => {
      const session = sessionRef.current
      if (session) {
        setData((prev) => ({ ...prev, elapsedSeconds: computeElapsedSeconds(session) }))
      }
    }, 1000)
    return () => clearInterval(timer)
  }, [data.status])

  const previewEnabled = focused && hasExpoLocation && data.status === "idle"
  useEffect(() => {
    const recording = sessionRef.current
    if (!isReady || !hasPermission || data.status === "paused" || data.isBackgroundActive) return
    const preview = data.status === "idle"
    if (preview && !previewEnabled) return

    let cancelled = false
    let subscription: { remove: () => void } | undefined
    let webWatch: number | undefined

    const reportLocationError = (error: unknown) => {
      if (cancelled) return
      if (preview) {
        setHasPermission(false)
        setData(prev => ({ ...prev, locationStatus: "disabled" }))
        return
      }
      console.warn("Recording GPS error:", error)
      setData((prev) => ({ ...prev, errorMsg: "GPS tracking failed. Check location access and try pausing and resuming." }))
    }

    const append = (point: ActivityPoint) => {
      if (cancelled) return
      if (preview) {
        // Preview fixes are never persisted or counted towards the route.
        setData(prev => prev.status === "idle"
          ? { ...prev, currentPoint: point, locationStatus: "acquired" }
          : prev)
      } else if (recording) {
        void appendPointsToActiveSession([point], recording).catch(reportLocationError)
      }
    }

    if (hasExpoLocation && Location) {
      Location.watchPositionAsync(
        preview
          ? { accuracy: Location.Accuracy.High, timeInterval: 2000, distanceInterval: 0 }
          : { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 1 },
        (loc) => append(coordsToPoint(loc.coords, loc.timestamp)),
        reportLocationError,
      ).then((sub) => {
        if (cancelled) sub.remove()
        else subscription = sub
      }).catch(reportLocationError)
    } else if (hasWebGeolocation) {
      webWatch = navigator.geolocation.watchPosition(
        (pos) => append(coordsToPoint(pos.coords, pos.timestamp)),
        reportLocationError,
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 1000 },
      )
    }

    return () => {
      cancelled = true
      subscription?.remove()
      if (webWatch !== undefined) navigator.geolocation.clearWatch(webWatch)
    }
  }, [data.status, data.isBackgroundActive, isReady, hasPermission, previewEnabled])

  async function runTransition<T>(action: () => Promise<T>, message: string) {
    if (!isReady || transitioning.current) return
    transitioning.current = true
    setIsTransitioning(true)
    setData((prev) => ({ ...prev, errorMsg: null }))
    try {
      return await action()
    } catch (error) {
      console.warn(message, error)
      setData((prev) => ({ ...prev, errorMsg: message }))
    } finally {
      transitioning.current = false
      setIsTransitioning(false)
    }
  }

  async function startTracking(session: ActiveSession, requestPermission: boolean) {
    const isBackgroundActive = await startBackgroundLocationTask(session, requestPermission)
    if (mounted.current && sessionRef.current?.id === session.id &&
        sessionRef.current?.status === "recording") {
      setData((prev) => ({ ...prev, isBackgroundActive }))
    }
  }

  const startRecording = () => runTransition(async () => {
    if (!userId || sessionRef.current) return
    const granted = hasPermission || await requestLocationPermissions()
    if (!granted || !mounted.current) return
    const session = await createActiveSession(userId, activityType)
    if (mounted.current && !sessionRef.current) syncFromSession(session)
    if (session.status === "recording") await startTracking(session, true)
  }, "Could not start recording.")

  const pauseRecording = () => runTransition(async () => {
    const recording = sessionRef.current
    if (!recording) return null
    const paused = await pauseActiveSession(recording.userId, recording.id)
    await stopBackgroundLocationTask(recording.userId, recording.id)
    return paused
  }, "Could not pause the recording.")

  const resumeRecording = () => runTransition(async () => {
    const recording = sessionRef.current
    if (!recording) return
    if (!hasPermission && !(await requestLocationPermissions())) return
    const resumed = await resumeActiveSession(recording)
    if (resumed) await startTracking(resumed, false)
  }, "Could not resume the recording.")

  return {
    ...data,
    activityType: data.activityType ?? activityType,
    locationStatus: data.locationStatus === "acquired" ? gpsSignal(data.currentPoint, Date.now()) : data.locationStatus,
    isReady,
    hasPermission,
    isTransitioning,
    requestLocationPermissions,
    startRecording,
    pauseRecording,
    resumeRecording,
    finishRecordingSession: pauseRecording,
  }
}
