"use client"

import { useEffect, useLayoutEffect, useRef, useState } from "react"
import Link from "next/link"
import { Bike, Footprints, X } from "lucide-react"
import type {
  LoopRequest,
  LoopResponse,
  RouteProfile,
} from "@repo/validation"
import type { LocationStatus, UserLocation } from "@/hooks/useUserLocation"

const MIN_DISTANCE_KM = 2
const MAX_DISTANCE_KM = 50

const FOCUS =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function errorOf(payload: unknown): string | undefined {
  if (!isRecord(payload)) return undefined
  return typeof payload.error === "string" ? payload.error : undefined
}

type RoutePlannerProps = {
  /** The start point: a chosen map point, the browser's fix, or null. */
  userLocation: UserLocation | null
  locationStatus: LocationStatus
  /** True when the point came from the map, not the browser. */
  isManualLocation: boolean
  /** True when the browser's fix is only city-level and worth correcting. */
  isApproximateLocation: boolean
  /** Prompts for permission, or retries after a refusal. */
  onRequestLocation: () => Promise<UserLocation | null>
  /** Hands control to the map so the visitor can tap a start point. */
  onPickLocation: () => void
  /** Drops a chosen point and goes back to the browser's fix. */
  onClearManualLocation: () => void
  /** The new loop, or null while a request is in flight. */
  onRouteChange?: (route: LoopResponse | null) => void
  /** Dismisses the panel floating over the map. */
  onClose: () => void
}

export default function RoutePlanner({
  userLocation,
  locationStatus,
  isManualLocation,
  isApproximateLocation,
  onRequestLocation,
  onPickLocation,
  onClearManualLocation,
  onRouteChange,
  onClose,
}: RoutePlannerProps) {
  const [distanceKm, setDistanceKm] = useState(10)
  const [profile, setProfile] = useState<RouteProfile>("bike")

  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const hasFocusedRef = useRef(false)
  const pendingRequest = useRef<AbortController | null>(null)

  const [status, setStatus] = useState<
    "idle" | "locating" | "loading" | "success" | "error"
  >("idle")
  const [error, setError] = useState<{
    message: string
    needsSignIn: boolean
    needsLocation?: boolean
  } | null>(null)


  /* A popup should take focus, and Escape should dismiss it like any other
     dialog. Focus once: the parent may pass a new inline callback on a render. */
  useEffect(() => {
    if (hasFocusedRef.current) return
    hasFocusedRef.current = true
    closeButtonRef.current?.focus()
  }, [])

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose()
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [onClose])

  useLayoutEffect(() => () => pendingRequest.current?.abort(), [])

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pendingRequest.current) return

    const request = new AbortController()
    pendingRequest.current = request

    try {
      /* The loop is anchored to the athlete, so a request without a fix waits
         for the permission prompt instead of falling back to a fixed city. */
      let origin = userLocation

      if (!origin) {
        setStatus("locating")
        setError(null)
        origin = await onRequestLocation()
        if (request.signal.aborted) return

        if (!origin) {
          setStatus("error")
              onRouteChange?.(null)
          setError({
            message:
              "Location access is required to build a loop. Allow this site to use your precise location, then try again.",
            needsSignIn: false,
            needsLocation: true,
          })
          return
        }
      }

      const payload: LoopRequest = {
        origin: { lat: origin.lat, lon: origin.lng },
        distanceMeters: distanceKm * 1_000,
        profile,
      }

      setStatus("loading")
      setError(null)
      onRouteChange?.(null)

      const response = await fetch("/api/routes/loop", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
        signal: request.signal,
      })

      const body: unknown = await response.json().catch(() => null)
      if (request.signal.aborted) return

      if (!response.ok) {
        setStatus("error")
        setError({
          message:
            errorOf(body) ?? `The route request failed (${response.status}).`,
          needsSignIn: response.status === 401,
        })
        return
      }

      const route = body as LoopResponse
      setStatus("success")
      onRouteChange?.(route)
    } catch {
      if (request.signal.aborted) return
      setStatus("error")
      setError({
        message:
          "Could not reach the route engine. Check that it is running, then try again.",
        needsSignIn: false,
      })
    } finally {
      pendingRequest.current = null
    }
  }

  /** A retry after a refusal should clear the stale location error, not stack
   *  another one on top of it. Other errors belong to their own attempt. */
  async function retryLocation() {
    if (error?.needsLocation) {
      setError(null)
      setStatus("idle")
    }
    await onRequestLocation()
  }

  return (
    <section aria-labelledby="loop-planner-title" className="p-4 sm:p-5">
      <header className="mb-4 flex items-center justify-between">
        <h1 id="loop-planner-title" className="text-2xl font-bold tracking-[-0.045em] text-ink">Plan a loop</h1>
        <button ref={closeButtonRef} type="button" onClick={onClose} aria-label="Collapse route planner" className={`rounded-md p-2 text-ink-muted hover:bg-surface-muted ${FOCUS}`}><X size={18} /></button>
      </header>
      <form onSubmit={handleSubmit} className="space-y-4">
        <fieldset className="flex gap-1 rounded-lg bg-surface-muted p-1">
          <legend className="sr-only">Activity</legend>
          {([{ value: "bike", label: "Ride" }, { value: "foot", label: "Walk" }] as const).map(option => (
            <label key={option.value} className={`flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-md px-3 py-2.5 text-center text-sm font-medium has-focus-visible:outline-2 has-focus-visible:outline-accent ${profile === option.value ? "bg-surface text-ink shadow-card" : "text-ink-muted"}`}>
              <input type="radio" name="loop-profile" className="sr-only" checked={profile === option.value} onChange={() => setProfile(option.value)} />
              {option.value === "bike" ? <Bike size={18} aria-hidden /> : <Footprints size={18} aria-hidden />}
              {option.label}
            </label>
          ))}
        </fieldset>
        <div>
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-ink-muted">Start & finish</span>
            <button type="button" onClick={() => { if (isManualLocation) onClearManualLocation(); void retryLocation() }} className={`text-accent-text hover:underline ${FOCUS}`}>Use my location</button>
          </div>
          <button type="button" onClick={onPickLocation} className={`mt-2 flex w-full items-center justify-between rounded-lg border border-line px-3 py-3 text-left text-sm hover:bg-surface-muted ${FOCUS}`}>
            <span className="text-ink">{isManualLocation ? "Selected map point" : isApproximateLocation ? "Choose a precise start" : userLocation ? "Current location" : locationStatus === "requesting" ? "Finding location…" : "Choose a start point"}</span>
            <span className="text-xs text-accent-text">{userLocation ? "Change" : "Set on map"}</span>
          </button>
        </div>
        <div>
          <div className="flex items-baseline justify-between">
            <label htmlFor="loop-distance" className="text-xs font-medium text-ink-muted">Target distance</label>
            <output htmlFor="loop-distance" className="text-3xl font-bold tracking-tight tabular-nums text-ink">{distanceKm} <span className="text-xs font-normal text-ink-muted">km</span></output>
          </div>
          <input id="loop-distance" type="range" min={MIN_DISTANCE_KM} max={MAX_DISTANCE_KM} step={1} value={distanceKm} onChange={event => setDistanceKm(Number(event.target.value))} aria-valuetext={`${distanceKm} kilometres`} className={`mt-3 w-full ${FOCUS}`} style={{ accentColor: "var(--color-accent)" }} />
        </div>
        <button type="submit" disabled={status === "loading" || status === "locating"} className={`w-full rounded-full bg-ink py-3 text-sm font-semibold text-surface hover:bg-ink-secondary disabled:cursor-wait disabled:opacity-60 ${FOCUS}`}>
          {status === "loading" ? "Finding routes…" : status === "locating" ? "Finding location…" : status === "success" ? "Find new routes" : "Generate routes"}
        </button>
        <div aria-live="polite">
          {error && status === "error" ? <div role="alert" className="text-xs leading-5 text-danger-text">{error.message}{error.needsSignIn ? <Link href="/auth?callbackUrl=/maps" className="ml-1 underline">Sign in</Link> : null}</div> : null}
        </div>
      </form>
    </section>
  )
}
