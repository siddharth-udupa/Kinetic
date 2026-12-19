"use client"

import { decodePolyline } from "@repo/gpx"
import { distanceUnitLabel, metersToDistance } from "@repo/units"
import {
  activityFor, applyNearby, estimatedSeconds, forActivity, movePoint, nearbyPrompt, routeEditError, snapRadius, toggleReturn, WaypointSchema,
  type PathDraft, type PathResult, type RouteActivity, type Waypoint,
} from "@repo/validation"
import { ArrowDown, ArrowLeft, ArrowUp, Bike, ChevronDown, ChevronUp, Footprints, Maximize, MousePointer2, Pencil, Redo2, RotateCcw, Trash2, Undo2 } from "lucide-react"
import type { Map as MapLibre } from "maplibre-gl"
import dynamic from "next/dynamic"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useMemo, useRef, useState } from "react"
import { useSession } from "@/lib/auth-client"
import MapView from "../Map"
import { useMapLaunch } from "../MapLaunch"
import { WaypointBadge } from "./WaypointBadge"
import { guardDraft } from "./guardDraft"
import { usePreview } from "./usePreview"

const Handles = dynamic(() => import("./Handles"), { ssr: false })
type Saved = { activity?: RouteActivity, name: string, id: string, revision: number, draft: PathDraft, result: PathResult }
const empty: PathDraft = { profile: "bike", closed: false, points: [] }
const tool = "flex h-11 min-w-11 items-center justify-center gap-2 rounded-lg px-2 font-semibold hover:bg-surface-hover disabled:opacity-35 aria-pressed:bg-accent-soft aria-pressed:text-accent-text"
const action = "rounded-xl bg-accent px-4 py-3 font-semibold text-on-accent disabled:opacity-45"

function fit(map: MapLibre, points: Waypoint[]) {
  if (!points.length) return
  const bounds: [[number, number], [number, number]] = [[180, 90], [-180, -90]]
  for (const { lat, lng } of points) {
    bounds[0][0] = Math.min(bounds[0][0], lng)
    bounds[0][1] = Math.min(bounds[0][1], lat)
    bounds[1][0] = Math.max(bounds[1][0], lng)
    bounds[1][1] = Math.max(bounds[1][1], lat)
  }
  map.fitBounds(bounds, { padding: Math.min(76, map.getCanvas().clientHeight / 4), maxZoom: 17, animate: false })
}

export default function Editor({ accountId, saved: initial, unit }: { accountId: string, saved?: Saved, unit: "metric" | "imperial" }) {
  const router = useRouter()
  const { data: session, isPending } = useSession()
  const switched = !isPending && session?.user.id !== accountId
  // A server refresh must not advance the revision under an unsaved draft.
  const [saved] = useState(initial)
  const { launch, setLaunch } = useMapLaunch()
  const [initialView] = useState(!saved && launch?.accountId === accountId ? launch.view : undefined)
  useEffect(() => setLaunch(undefined), [setLaunch])
  const [map, setMap] = useState<MapLibre>()
  const [tileError, setTileError] = useState(false)
  const [draft, setDraft] = useState(saved?.draft ?? empty)
  const initialActivity = saved?.activity ?? activityFor(saved?.draft ?? empty)
  const [activity, setActivity] = useState(initialActivity)
  const [past, setPast] = useState<PathDraft[]>([])
  const [future, setFuture] = useState<PathDraft[]>([])
  const [selected, select] = useState(-1)
  const [mode, setMode] = useState<"add" | "select" | "move" | "insert">(saved ? "select" : "add")
  const [expanded, expand] = useState(false)
  const [message, tell] = useState("")
  const [saving, setSaving] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const createId = useRef("")
  const [copyId, setCopyId] = useState<string>()
  const saveLabel = copyId ? "Save a copy" : "Save route"
  const [name, setName] = useState(saved?.name ?? "")
  const preview = usePreview(accountId, draft, saved?.result)
  const { result, previous, error, suggestion } = preview
  const changeProfile = (error || suggestion) && activityFor(draft) !== activity
  const { points, closed, profile } = draft
  const full = points.length + Number(closed) >= 20
  const toggled = toggleReturn(draft)
  const dirty = activity !== initialActivity || draft !== (saved?.draft ?? empty) || name !== (saved?.name ?? "")
  const routes = useMemo(() => previous?.legs.map(({ shape }, i) => ({ id: String(i), polyline: shape })), [previous])
  const distance = (m: number) => `${metersToDistance(m, unit).toFixed(2)} ${distanceUnitLabel(unit)}`
  const pins = useMemo(() => result ? points.map((p, i) => ({ ...result.snapped[i], id: p.id })) : points, [points, result])

  useEffect(() => {
    if (switched) {
      setMap(undefined)
      return
    }
    if (!map) return
    if (saved) fit(map, saved.result.legs.flatMap(leg => decodePolyline(leg.shape)))
    const failed = (event: { error: Error }) => {
      if ("tile" in event || "sourceId" in event) setTileError(true)
    }
    const loaded = (event: { sourceId?: string, sourceDataType?: string }) => {
      if (event.sourceId === "base-map" && event.sourceDataType === "content") setTileError(false)
    }
    map.on("error", failed)
    map.on("sourcedata", loaded)
    const observer = new ResizeObserver(() => map.resize())
    observer.observe(map.getContainer())
    return () => {
      observer.disconnect()
      map.off("error", failed)
      map.off("sourcedata", loaded)
    }
  }, [map, saved, switched])

  useEffect(() => dirty ? guardDraft() : undefined, [dirty])

  function resetSelection() {
    select(-1)
    tell("")
    if (mode === "move" || mode === "insert") setMode("select")
  }

  function edit(next: PathDraft) {
    if (saving) return
    const error = routeEditError(next)
    if (error) return tell(error)
    setPast([...past.slice(-49), draft])
    setFuture([])
    setDraft(forActivity(next, activity))
    resetSelection()
    return true
  }

  function history(redo: boolean) {
    const source = redo ? future : past
    const next = source.at(-1)
    if (!next || saving) return
    setPast(redo ? [...past, draft] : past.slice(0, -1))
    setFuture(redo ? future.slice(0, -1) : [...future, draft])
    setDraft(next)
    resetSelection()
  }

  useEffect(() => {
    function key(event: KeyboardEvent) {
      if (switched || dialog.current?.open || event.target instanceof HTMLInputElement) return
      if (event.key === "Escape") resetSelection()
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
        event.preventDefault()
        history(event.shiftKey)
      }
    }
    window.addEventListener("keydown", key)
    return () => window.removeEventListener("keydown", key)
  })

  function move(index: number, target: Waypoint) {
    const anchor = pins[closed || index !== 0 ? 0 : pins.length - 1]
    const overlaps = map ? map.project(target).dist(map.project(anchor)) <= snapRadius
      : target.lat === anchor.lat && target.lng === anchor.lng
    const next = movePoint(draft, index, target, overlaps, () => crypto.randomUUID())
    if (next !== draft) edit(next)
    else resetSelection()
  }

  function pick({ lat, lng }: Waypoint, leg?: number) {
    if (tileError) return tell("Change map layers or retry before placing points.")
    if (mode === "move") return move(selected, { lat, lng })
    if (mode === "select" && leg === undefined) return resetSelection()
    if (closed && points.length === 1) return move(0, { lat, lng })
    if (closed && leg === undefined && mode !== "insert") return tell("Reopen the route to extend it.")
    const next = [...points]
    const at = mode === "insert" ? selected + 1 : leg === undefined ? points.length : leg + 1
    next.splice(at, 0, { id: crypto.randomUUID(), lat, lng })
    edit({ ...draft, points: next })
  }

  function reorder(index: number, delta: number) {
    const next = [...points]
    next.splice(index + delta, 0, ...next.splice(index, 1))
    if (edit({ ...draft, points: next })) select(index + delta)
  }

  async function save() {
    if (!result || !name.trim() || saving) return
    setSaving(true)
    tell("")
    createId.current ||= crypto.randomUUID()
    try {
      const response = await fetch("/api/routes", {
        method: "POST", headers: { "content-type": "application/json", "x-route-account": accountId },
        body: JSON.stringify({
          id: copyId ?? saved?.id ?? createId.current,
          revision: copyId ? 0 : saved?.revision ?? 0,
          name, snapshot: { version: 1, activity, draft, result },
        }),
        signal: AbortSignal.timeout(10000),
      })
      const data = await response.json()
      if (!response.ok) {
        // Only a definitive conflict retires this ID. Retry timeouts with the same one.
        if (data.result) preview.accept(data.result)
        else if (response.status === 409) setCopyId(crypto.randomUUID())
        tell(data.error)
        dialog.current?.close()
        return
      }
      router.replace("/maps/routes")
      router.refresh()
    } catch {
      tell("Could not save. Check your connection and try again.")
      dialog.current?.close()
    } finally {
      setSaving(false)
    }
  }

  if (switched) return <p role="alert" className="p-6 text-ink">
    Account changed. Sign back in to the original account in another tab to resume this draft.
  </p>

  const activityMenu = (
    <label className="relative flex h-11 items-center gap-2 rounded-xl border border-line bg-surface pl-3 pr-2 focus-within:ring-2 focus-within:ring-focus-ring">
      {activity === "ride" ? <Bike size={18} aria-hidden /> : <Footprints size={18} aria-hidden />}
      <select aria-label="Activity" value={activity} disabled={saving}
        onChange={event => setActivity(event.target.value === "run" ? "run" : "ride")}
        className="absolute inset-0 w-full cursor-pointer appearance-none rounded-xl bg-transparent pl-10 pr-7 font-semibold outline-none">
        <option className="bg-surface" value="ride">Ride</option>
        <option className="bg-surface" value="run">Run</option>
      </select>
      <ChevronDown size={16} aria-hidden className="pointer-events-none ml-auto" />
    </label>
  )
  const estimateBasis = activity === "run" ? (unit === "metric" ? "6:00/km" : "9:39/mi")
    : profile === "foot" ? (unit === "metric" ? "18 km/h" : "11.2 mph") : undefined

  const instruction = mode === "move" ? "Tap a new position" : mode === "insert" ? "Tap to insert a point"
    : changeProfile ? `Try these points with ${activity === "ride" ? "cycling" : "running"} directions?`
    : suggestion ? nearbyPrompt(draft, suggestion, unit === "imperial")
    : error ? error
    : closed ? "Drag the combined pin to separate the finish"
    : mode === "select" && points.length < 2 ? "Choose Add point to continue"
    : !points.length ? "Tap a road to start" : points.length === 1 ? "Choose the next point"
    : !result ? "Finding a road…" : full ? "20 point limit reached. Remove a point to add another."
    : mode === "select" ? "Select a pin or drag the line" : "Tap to extend or drag the line to reshape"
  const status = message || instruction

  return <main className="flex h-[calc(100dvh-var(--shell-header-h))] min-h-0 flex-col overflow-hidden bg-surface text-sm text-ink min-[880px]:flex-row">
    <aside className={`order-last flex min-h-0 flex-col border-line bg-surface pb-[env(safe-area-inset-bottom)] min-[880px]:order-first min-[880px]:w-80 min-[880px]:border-r ${expanded ? "max-[879px]:h-[52%]" : ""}`}>
      <div className="flex items-center gap-2 border-b border-line px-3 py-2 max-[879px]:hidden">
        <Link href="/maps" aria-label="Back to maps" className={tool}><ArrowLeft size={18} /></Link>
        <h1 className="flex-1 truncate text-base font-semibold">{saved?.name ?? "Create a route"}</h1>
        <Link href="/maps/routes" className="text-xs font-semibold text-accent-text">My routes</Link>
      </div>
      <div className="flex items-center justify-between gap-2 px-4 py-2 min-[880px]:flex-col min-[880px]:items-stretch min-[880px]:gap-5 min-[880px]:pt-5">
        <div className="max-[879px]:hidden">{activityMenu}</div>
        <div aria-live="polite" className="flex flex-wrap items-baseline gap-x-3 tabular-nums">
          {previous && !result && <span className="w-full text-xs text-ink-muted">Previous route</span>}
          <strong className="text-lg tracking-tight min-[880px]:text-2xl">{previous ? distance(previous.distance) : "—"}</strong>
          <span className="text-ink-secondary">{result ? `${Math.ceil(estimatedSeconds(activity, draft, result) / 60)} min est.` : "Distance"}</span>
          {result && estimateBasis && <span className="text-xs text-ink-muted">at {estimateBasis}</span>}
        </div>
        <button type="button" className={`${tool} min-[880px]:hidden`} aria-expanded={expanded} onClick={() => expand(!expanded)}>Points ({points.length}) <ChevronUp size={16} className={expanded ? "rotate-180" : ""}/></button>
      </div>
      <div role="status" className={`px-4 pb-3 text-xs ${error || message ? "text-danger-text" : "text-ink-secondary"}`}>
        {status}
        {result && activityFor(draft) !== activity && <p className="mt-1">Route unchanged. The next point edit will use {activity === "run" ? "running" : "cycling"} directions.</p>}
        {mode === "move" || mode === "insert" ? <button type="button" className="ml-2 underline" onClick={resetSelection}>Cancel</button>
        : suggestion && !changeProfile && !message && !tileError ? <button type="button" className="ml-2 min-h-11 font-semibold text-accent-text underline" onClick={() => {
          if (edit(applyNearby(draft, suggestion)) && map) fit(map, suggestion.nearby)
        }}>{suggestion.nearby.length === 1 ? "Move pin" : "Move pins"}</button>
        : (error || changeProfile) && <button type="button" onClick={() => changeProfile ? edit(draft) : preview.retry()} className="ml-2 underline">Retry</button>}
      </div>
      <div className={`min-h-0 flex-1 overflow-y-auto border-t border-line px-3 ${expanded ? "" : "max-[879px]:hidden"}`}>
        <div className="flex items-center justify-between px-1 pt-2">
          <h2 className="font-semibold">Waypoints</h2>
          <button type="button" className={tool} onClick={() => {
            const value = prompt("Latitude, longitude", map?.getCenter().toArray().reverse().join(", "))
            if (!value) return
            const pair = value.split(",").map(s => s.trim() ? Number(s) : Number.NaN)
            const parsed = WaypointSchema.safeParse({ lat: pair[0], lng: pair[1] })
            if (pair.length === 2 && parsed.success) pick(parsed.data, mode === "select" && !closed ? points.length - 1 : undefined)
            else tell("Enter a valid latitude and longitude.")
          }}>Coordinates</button>
        </div>
        {points.map((p, i) => <div key={p.id ?? `${p.lat}-${p.lng}`} className="border-b border-line">
          <button type="button" aria-expanded={selected === i} onClick={() => {
            resetSelection()
            if (selected !== i) { select(i); map?.jumpTo({ center: pins[i] }) }
          }} className="flex min-h-13 w-full items-center gap-3 rounded-lg px-2 text-left hover:bg-surface-muted aria-expanded:bg-accent-soft">
            <WaypointBadge index={i} count={points.length} closed={closed} compact />
            <span className="flex-1 font-medium">{!i ? closed ? "Start & finish" : "Start" : i === points.length-1 && !closed ? "Finish" : `Point ${i+1}`}</span>
            <span className="text-xs tabular-nums text-ink-secondary">{result && distance(result.legs.slice(0,i).reduce((sum,l) => sum + l.distance, 0))}</span>
          </button>
          {selected === i && <div className="flex flex-wrap py-1 text-xs">
            <button type="button" className={tool} onClick={() => { setMode("move"); expand(false) }}>{closed && i === 0 ? "Move finish" : "Move"}</button>
            <button type="button" className={tool} disabled={full} onClick={() => { setMode("insert"); expand(false) }}>Insert after</button>
            <button type="button" className={tool} aria-label="Move up" disabled={!i} onClick={() => reorder(i,-1)}><ArrowUp size={16}/></button>
            <button type="button" className={tool} aria-label="Move down" disabled={i === points.length-1} onClick={() => reorder(i,1)}><ArrowDown size={16}/></button>
            <button type="button" className={tool} aria-label="Remove point" onClick={() => edit({ ...draft, points: points.filter((_, n) => n !== i), closed: closed && points.length > 2 })}><Trash2 size={16}/></button>
          </div>}
        </div>)}
        <div className="flex items-center justify-between py-2">
          <button type="button" className={tool} disabled={!closed && (points.length < 2 || !!routeEditError(toggled))} onClick={() => edit(toggled)}><RotateCcw size={16}/>{closed ? "Reopen" : "Return to start"}</button>
          <button type="button" className={tool} disabled={!points.length} onClick={() => { if (confirm("Clear all points?")) edit({ ...empty, profile }) }}>Clear</button>
        </div>
      </div>
      <div className="border-t border-line p-4 max-[879px]:hidden">
        <button type="button" className={`${action} w-full`} disabled={!result || saving} onClick={() => dialog.current?.showModal()}>{saveLabel}</button>
      </div>
    </aside>
    <div className="flex items-center justify-between p-2 min-[880px]:hidden">
      <Link href="/maps" className={tool} aria-label="Back to maps"><ArrowLeft size={18}/></Link>
      <Link href="/maps/routes" className="text-xs font-semibold text-accent-text max-[360px]:hidden">My routes</Link>
      <div className="w-26 shrink-0">{activityMenu}</div>
      <button type="button" className={action} disabled={!result || saving} onClick={() => dialog.current?.showModal()}>{saveLabel}</button>
    </div>
    <section aria-label="Route map" className="group relative min-h-0 min-w-0 flex-1">
      <MapView onMap={setMap} initialView={initialView} editing isChangeable routes={routes} activeRouteId={result ? undefined : "pending"}/>
      {tileError && <div className="absolute bottom-8 left-3 z-10 max-w-[70%] rounded-xl bg-surface p-3 shadow-card" role="alert">
        Map tiles unavailable. <button type="button" className="underline" onClick={() => {
          setTileError(false)
          tell("")
          map?.refreshTiles("base-map")
        }}>Retry</button>
      </div>}
      {map && !tileError && <Handles map={map} points={pins} closed={closed} pending={!result} picking={mode !== "select"} selected={selected}
        onMove={move} onPick={pick} onSelect={i => { resetSelection(); select(i); expand(true) }}/>}
      <div className="pointer-events-none absolute inset-0 hidden place-items-center group-has-[canvas:focus-visible]:grid"><span className="text-2xl text-ink">+</span></div>
      <div className="absolute left-3 top-3 flex gap-1 rounded-xl border border-line bg-surface p-1 shadow-card">
        <button type="button" className={tool} aria-label="Select" aria-pressed={mode === "select"} onClick={() => { resetSelection(); setMode("select") }}><MousePointer2 size={17}/></button>
        <button type="button" className={tool} aria-label="Add point" aria-pressed={mode === "add"} onClick={() => { resetSelection(); setMode("add") }}><Pencil size={17}/><span className="hidden sm:inline">Add point</span></button>
        <button type="button" className={tool} aria-label="Undo" disabled={!past.length} onClick={() => history(false)}><Undo2 size={17}/></button>
        <button type="button" className={tool} aria-label="Redo" disabled={!future.length} onClick={() => history(true)}><Redo2 size={17}/></button>
      </div>
      <button type="button" aria-label="Fit route" className={`${tool} absolute bottom-9 right-3 border border-line bg-surface shadow-card`} disabled={!points.length} onClick={() => map && fit(map, result ? result.legs.flatMap(leg => decodePolyline(leg.shape)) : points)}><Maximize size={17}/></button>
    </section>
    <dialog ref={dialog} aria-label={saveLabel} onCancel={event => { if (saving) event.preventDefault() }} className="m-auto w-88 max-w-[94vw] rounded-2xl border border-line bg-surface p-6 text-ink backdrop:bg-overlay">
      <form onSubmit={e => { e.preventDefault(); save() }}>
        <label className="block text-base font-semibold">Route name<input required disabled={saving} maxLength={100} value={name} onChange={e => setName(e.target.value)} placeholder={activity === "run" ? "Morning run" : "Morning ride"} className="my-3 w-full rounded-lg border border-line-strong bg-surface p-3 font-normal"/></label>
        <p className="text-xs text-ink-secondary">Only you can see this route.</p>
        <div className="mt-5 flex justify-end gap-3">
          <button type="button" className={tool} disabled={saving} onClick={() => dialog.current?.close()}>Cancel</button>
          <button type="submit" className={action} disabled={saving || !name.trim()}>{saving ? "Saving…" : saveLabel}</button>
        </div>
      </form>
    </dialog>
  </main>
}
