import type { MapRef } from "@maplibre/maplibre-react-native"
import {
  activityFor, forActivity, movePoint, snapRadius, type PathDraft, type Waypoint,
} from "@repo/validation"
import { useMemo, useRef, useState } from "react"
import type { SavedRoute } from "@/lib/routes"
import { usePreview } from "./usePreview"

const empty: PathDraft = { profile: "bike", points: [], closed: false }
type Mode = "add" | "select" | "move" | "insert"

export function useDraft(saved?: SavedRoute) {
  const map = useRef<MapRef>(null)
  const original = saved?.snapshot.draft ?? empty
  const initialActivity = saved?.snapshot.activity ?? activityFor(original)
  const [activity, setActivity] = useState(initialActivity)
  const [draft, setDraft] = useState(original)
  const [past, setPast] = useState<PathDraft[]>([])
  const [future, setFuture] = useState<PathDraft[]>([])
  const [mode, setMode] = useState<Mode>(saved ? "select" : "add")
  const [index, setIndex] = useState(-1)
  const [message, tell] = useState("")
  const [reset, resetMarkers] = useState(0)
  const operation = useRef(0)
  const preview = usePreview(draft, saved?.snapshot.result)
  const { previous, resultDraft } = preview
  const { points, closed } = draft
  // Edits retain unchanged point objects, even after insertions or reordering.
  // Keep those pins on their road until the new preview has been accepted.
  const pins = useMemo(() => {
    if (!previous || !resultDraft) return points
    return points.map(point => {
      const i = resultDraft.points.indexOf(point)
      return i < 0 ? point : { ...previous.snapped[i], id: point.id }
    })
  }, [points, previous, resultDraft])

  function choose(tool: Mode, at = -1) {
    operation.current++
    setMode(tool)
    setIndex(at)
    tell("")
  }

  function edit(next: PathDraft) {
    if (next.points.length + Number(next.closed) > 20) {
      tell("Limit reached. Remove a point first.")
      return
    }
    if (next.points.some((p, i, list) => i && p.lat === list[i-1].lat && p.lng === list[i-1].lng)) {
      resetMarkers(n => n + 1)
      tell("Choose a different position.")
      return
    }
    setPast([...past.slice(-49), draft])
    setFuture([])
    setDraft(forActivity(next, activity))
    choose(!next.points.length || (mode === "add" && !next.closed) ? "add" : "select")
  }

  function history(redo: boolean) {
    const next = (redo ? future : past).at(-1)
    if (!next) return
    setPast(redo ? [...past, draft] : past.slice(0, -1))
    setFuture(redo ? future.slice(0, -1) : [...future, draft])
    setDraft(next)
    choose(next.closed ? "select" : "add")
  }

  async function move(i: number, target: Waypoint) {
    const last = points.length - 1
    const anchor = pins[closed || i !== 0 ? 0 : last]
    const token = ++operation.current
    let near = false
    if (map.current && (i === 0 || (!closed && i === last))) {
      try {
        const [[x, y], [a, b]] = await Promise.all([
          map.current.project([target.lng, target.lat]),
          map.current.project([anchor.lng, anchor.lat]),
        ])
        near = Math.hypot(x - a, y - b) <= snapRadius
      } catch {
        if (operation.current === token) {
          resetMarkers(n => n + 1)
          tell("Could not move this point. Try again.")
        }
        return
      }
    }
    if (operation.current !== token) return
    const next = movePoint(draft, i, target, near, () => globalThis.expo.uuidv4())
    if (next === draft) resetMarkers(n => n + 1)
    else edit(next)
  }

  function pick({ lat, lng }: Waypoint) {
    if (mode === "move") return move(index, { lat, lng })
    if (closed && mode !== "insert") {
      if (points.length === 1) return move(0, { lat, lng })
      return tell("Reopen the route to extend it.")
    }
    const next = [...points]
    next.splice(mode === "insert" ? index + 1 : points.length, 0, { id: globalThis.expo.uuidv4(), lat, lng })
    edit({ ...draft, points: next })
  }

  return {
    map, draft, activity, setActivity, pins, preview, mode, choose, pick, move, edit, reset,
    canUndo: Boolean(past.length), canRedo: Boolean(future.length), history,
    dirty: original !== draft || initialActivity !== activity, message, tell,
  }
}
