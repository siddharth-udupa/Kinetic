"use client"

import { useCallback, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { Pencil, Route } from "lucide-react"
import type { LoopResponse, LoopRoute } from "@repo/validation"
import MapView from "./Map"
import { useMapLaunch, type MapViewState } from "./MapLaunch"
import RouteOptions from "./RouteOptions"
import RoutePlanner from "./RoutePlanner"
import { isApproximateFix, useUserLocation } from "@/hooks/useUserLocation"

/** The map page asks for a precise fix on load and owns the loop builder that
 *  floats over it, so opening the planner no longer navigates to a second map
 *  and both views always read the same fix. A refusal simply leaves the
 *  provider view and the layer controls as they were. A browser fix that lands
 *  in the wrong city can be corrected by tapping the map, because a desk-bound
 *  laptop often has no better answer than an IP guess. */
export default function MapsScreen({
  accountId,
  /** Open the loop builder as soon as the page lands, for the nav's shortcut. */
  openPlanner = false,
}: {
  accountId: string
  openPlanner?: boolean
}) {
  const [routeOptions, setRouteOptions] = useState<LoopRoute[]>([])
  /* The best route in the response is highlighted until the visitor picks
     another card. Rank is unique within a response, so it doubles as the id. */
  const [activeRouteId, setActiveRouteId] = useState<string>()
  const [isPlannerOpen, setIsPlannerOpen] = useState(openPlanner)
  const [isPicking, setIsPicking] = useState(false)
  /* Whether a pick started from the planner, and should hand control back to it
     once the visitor has tapped (or cancelled). */
  const returnToPlannerRef = useRef(false)

  const { location, status, request, isManual, setManualLocation } =
    useUserLocation({ requestOnMount: true })

  /* A city-level guess is not a start point: it is usually an IP lookup rather
     than a Wi-Fi or GPS fix, and it can be hundreds of kilometres out. */
  const isApproximate = !isManual && isApproximateFix(location)

  /* A successful request replaces the whole set; a failure or a request in
     flight clears it, so no cards survive an error. */
  const handleRouteChange = useCallback((response: LoopResponse | null) => {
    if (!response || response.routes.length === 0) {
      setRouteOptions([])
      setActiveRouteId(undefined)
      return
    }

    setRouteOptions(response.routes)
    setActiveRouteId(String(response.routes[0].rank))
  }, [])

  const mapRoutes = useMemo(
    () =>
      routeOptions.map((route) => ({
        id: String(route.rank),
        polyline: route.polyline,
      })),
    [routeOptions],
  )

  const startPicking = useCallback((returnToPlanner: boolean) => {
    returnToPlannerRef.current = returnToPlanner
    setIsPicking(true)
    // The panel covers the map on a small screen, so it steps aside to pick.
    setIsPlannerOpen(false)
  }, [])

  const stopPicking = useCallback(() => {
    setIsPicking(false)
    if (!returnToPlannerRef.current) return
    returnToPlannerRef.current = false
    setIsPlannerOpen(true)
  }, [])

  const handlePickLocation = useCallback(
    (fix: { lat: number; lng: number }) => {
      setManualLocation(fix)
      stopPicking()
    },
    [setManualLocation, stopPicking],
  )

  const { setLaunch } = useMapLaunch()
  const camera = useRef<(() => MapViewState) | null>(null)
  return (
    <main className="relative h-[calc(100dvh-var(--shell-header-h))] w-full font-(family-name:--font-geist-sans)">
      <MapView
        onMap={(map, providerId) => {
          camera.current = () => ({ center: map.getCenter().toArray(), zoom: map.getZoom(), providerId })
        }}
        routes={mapRoutes}
        activeRouteId={activeRouteId}
        isChangeable
        userLocation={location}
        isPicking={isPicking}
        onPickLocation={handlePickLocation}
      />

      {isPicking ? (
        <div role="status" className="absolute left-3 top-3 sm:left-6 sm:top-6 z-20 flex max-w-[calc(100%-5rem)] items-center gap-4 rounded-lg border border-line bg-surface px-4 py-3 text-sm text-ink shadow-card">
          Choose a start point on the map
          <button type="button" onClick={stopPicking} className="text-accent-text hover:underline">Cancel</button>
        </div>
      ) : null}
      <div hidden={isPicking} className={`absolute left-3 top-3 sm:left-6 sm:top-6 z-20 max-w-[calc(100%-5rem)] rounded-2xl shadow-card ${isPlannerOpen ? "w-88 border border-line bg-surface" : "w-fit"}`}>
        <div hidden={!isPlannerOpen} className="max-h-[min(32rem,60dvh)] overflow-y-auto overscroll-contain">
          <RoutePlanner
            userLocation={location}
            locationStatus={status}
            isManualLocation={isManual}
            isApproximateLocation={isApproximate}
            onRequestLocation={request}
            onPickLocation={() => startPicking(true)}
            onClearManualLocation={() => setManualLocation(null)}
            onRouteChange={handleRouteChange}
            onClose={() => setIsPlannerOpen(false)}
          />
        </div>
        {!isPlannerOpen ? (
          <div className="divide-y divide-line rounded-2xl bg-surface">
          <Link href="/maps/routes/new" onNavigate={() => {
            if (camera.current) setLaunch({ accountId, view: camera.current() })
          }} className="flex items-center gap-3 rounded-t-2xl py-2 pl-2 pr-5 font-bold tracking-tight hover:bg-surface-hover">
            <span className="grid size-10 place-items-center rounded-xl bg-accent text-on-accent"><Pencil size={20} /></span>
            <span>Create a route<span className="hidden text-xs font-medium tracking-normal text-ink-secondary sm:block">Choose points along the way</span></span>
          </Link>
          <button
            type="button"
            onClick={() => setIsPlannerOpen(true)}
            className="flex cursor-pointer items-center gap-3 rounded-2xl bg-surface py-2 pl-2 pr-5 text-left font-bold tracking-tight text-ink transition hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <span className="grid size-10 place-items-center rounded-xl bg-accent-soft text-accent-text">
              <Route size={22} aria-hidden />
            </span>
            <span>Plan a loop<span className="hidden text-xs font-medium tracking-normal text-ink-secondary sm:block">Ride or walk from a starting point</span></span>
          </button>
          <Link href="/maps/routes" className="block p-3 text-center text-sm font-semibold text-accent-text">My routes</Link>
          </div>
        ) : null}
      </div>
      <RouteOptions routes={routeOptions} activeRouteId={activeRouteId} onSelect={route => setActiveRouteId(String(route.rank))} className="pointer-events-none absolute bottom-7 left-3 right-3 z-10 flex justify-center" />
    </main>
  )
}
