import { useEffect, useEffectEvent, useState } from "react"
import { createPortal } from "react-dom"
import { WaypointBadge } from "./WaypointBadge"
import { Marker, type Map as MapLibre, type MapMouseEvent } from "maplibre-gl"
import { hitLegs, snapRadius, type Waypoint } from "@repo/validation"

type Props = {
  map: MapLibre
  points: Waypoint[]
  selected: number
  closed: boolean
  pending: boolean
  picking: boolean
  onPick: (point: Waypoint, leg?: number) => void
  onMove: (index: number, point: Waypoint) => void
  onSelect: (index: number) => void
}

function Pin({ map, points, index, closed, pending, selected, onMove, onSelect }: Omit<Props, "onPick" | "picking"> & { index: number }) {
  const [element] = useState(() => document.createElement("button"))
  const [splitting, setSplitting] = useState(false)
  const [joining, setJoining] = useState(false)
  const move = useEffectEvent(onMove)
  const select = useEffectEvent(onSelect)
  const point = points[index]
  const joined = index === 0 && closed
  const last = points.length - 1
  const label = joined ? "Start and finish. Drag to move finish" : index === 0 ? "Start"
    : index === last && !closed ? "Finish" : `Point ${index + 1}`

  useEffect(() => {
    element.type = "button"
    element.className = "grid size-11 cursor-grab place-items-center rounded-full focus-visible:ring-2 focus-visible:ring-focus-ring"
    element.setAttribute("aria-label", label)
    element.title = label
    element.onclick = event => { event.stopPropagation(); select(index) }
    const marker = new Marker({ element, draggable: true, clickTolerance: 5 })
      .setLngLat(point).addTo(map)
    const anchor = points[joined || index !== 0 ? 0 : last]
    if (joined || (!closed && last > 0 && (index === 0 || index === last))) {
      marker.on("drag", () => {
        const near = map.project(marker.getLngLat()).dist(map.project(anchor)) <= snapRadius
        if (near) marker.setLngLat(anchor)
        if (joined) setSplitting(!near)
        else {
          element.style.zIndex = near ? "1" : ""
          setJoining(near)
        }
      })
    }
    marker.on("dragend", () => {
      const target = marker.getLngLat().wrap()
      marker.setLngLat(point)
      element.style.zIndex = ""
      setJoining(false)
      setSplitting(false)
      move(index, target)
    })
    return () => { marker.remove() }
  }, [map, element, point, points, index, last, joined, label, closed])

  return <>
    {splitting && <StartAnchor map={map} point={point} />}
    {createPortal(<WaypointBadge index={joining ? 0 : splitting ? 1 : index} count={splitting ? 2 : points.length}
      closed={joining || (closed && !splitting)} pending={pending} selected={selected === index} />, element)}
  </>
}

function StartAnchor({ map, point }: { map: MapLibre, point: Waypoint }) {
  const [element] = useState(() => document.createElement("div"))
  useEffect(() => {
    element.className = "pointer-events-none"
    const marker = new Marker({ element }).setLngLat(point).addTo(map)
    return () => { marker.remove() }
  }, [map, point, element])
  return createPortal(<WaypointBadge index={0} count={1} closed={false} />, element)
}

export default function Handles({ map, points, selected, closed, pending, picking, onPick, onMove, onSelect }: Props) {
  const [generation, reset] = useState(0)
  useEffect(() => {
    const cancel = () => reset(n => n + 1)
    const handleEscape = (event: KeyboardEvent) => { if (event.key === "Escape") cancel() }
    window.addEventListener("keydown", handleEscape)
    window.addEventListener("pointercancel", cancel)
    return () => {
      window.removeEventListener("keydown", handleEscape)
      window.removeEventListener("pointercancel", cancel)
    }
  }, [])
  const pick = useEffectEvent(onPick)

  // biome-ignore lint/correctness/useExhaustiveDependencies: cancellation also releases a dragged insertion handle
  useEffect(() => {
    const canvas = map.getCanvas()
    map.doubleClickZoom.disable()
    canvas.style.cursor = picking ? "crosshair" : "grab"
    const legsAt = ({ point: { x, y } }: MapMouseEvent) => {
      if (pending || !map.getLayer("routesLine")) return []
      const hits = map.queryRenderedFeatures([[x-8, y-8], [x+8, y+8]], { layers: ["routesLine"] })
      return hitLegs(hits.map(f => f.properties.id), closed ? points.length : points.length - 1)
    }
    const button = document.createElement("button")
    button.type = "button"
    button.title = "Drag to insert a point"
    button.className = "grid size-6 cursor-grab place-items-center rounded-full border-2 border-accent bg-surface font-bold text-accent-text"
    button.innerText = "+"
    const handle = new Marker({ element: button, draggable: true })
    let leg = -1
    let dragging = false
    handle.on("dragstart", () => { dragging = true })
    handle.on("dragend", () => {
      dragging = false
      pick(handle.getLngLat().wrap(), leg)
      handle.remove()
    })
    button.onclick = e => {
      e.stopPropagation()
      pick(handle.getLngLat().wrap(), leg)
      handle.remove()
    }
    const hover = (event: MapMouseEvent) => {
      if (dragging || event.originalEvent.buttons) return
      const target = event.originalEvent.target
      if (target instanceof Element && target.closest("button") && target !== button) {
        handle.remove()
        return
      }
      const hits = legsAt(event)
      if (hits.length !== 1) return void handle.remove()
      leg = hits[0]
      handle.setLngLat(event.lngLat)
      if (!button.isConnected) handle.addTo(map)
    }
    const click = (event: MapMouseEvent) => {
      if (event.originalEvent.target instanceof Element && event.originalEvent.target.closest("button")) return
      if (event.originalEvent.detail > 1) return
      const hits = legsAt(event)
      if (hits.length > 1) {
        const choice = prompt(`Insert after which point? ${hits.map(i => i + 1).join(", ")}`)
        if (!choice || !hits.includes(Number(choice) - 1)) return
        pick(event.lngLat.wrap(), Number(choice) - 1)
      } else pick(event.lngLat.wrap(), hits[0])
    }
    const keyboard = (e: KeyboardEvent) => {
      if (e.key === "Enter") pick(map.getCenter().wrap())
    }
    canvas.addEventListener("keydown", keyboard)
    const clearHover = () => { if (!dragging) handle.remove() }
    map.on("movestart", clearHover)
    map.on("click", click)
    map.on("mousemove", hover)
    return () => {
      handle.remove()
      canvas.removeEventListener("keydown", keyboard)
      map.off("movestart", clearHover)
      map.off("click", click)
      map.off("mousemove", hover)
    }
  }, [map, pending, picking, generation, closed, points.length])
  return points.map((point, index) => <Pin key={`${generation}-${point.id ?? `${point.lat},${point.lng}`}`}
    index={index} map={map} points={points} selected={selected} closed={closed}
    pending={pending} onMove={onMove} onSelect={onSelect} />)
}
