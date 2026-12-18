import { useEffect, useEffectEvent, useState } from "react"
import { Marker, type Map as MapLibre, type MapMouseEvent } from "maplibre-gl"
import type { Waypoint } from "@repo/validation"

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
  const move = useEffectEvent(onMove)
  const select = useEffectEvent(onSelect)

  // biome-ignore lint/correctness/useExhaustiveDependencies: cancellation rebuilds markers at confirmed positions
  useEffect(() => {
    const pins = points.map((point, i) => {
      const button = document.createElement("button")
      button.type = "button"
      button.className = "grid size-11 cursor-grab place-items-center rounded-full focus-visible:ring-2 focus-visible:ring-focus-ring"
      button.setAttribute("aria-label", `Select point ${i + 1}`)
      const dot = document.createElement("span")
      dot.className = `grid size-7 place-items-center rounded-full border-2 text-xs font-bold shadow-card ${pending ? "border-accent bg-surface text-accent-text" : "border-surface bg-ink text-surface"} ${selected === i ? "ring-4 ring-accent" : ""}`
      dot.innerText = i === 0 ? (closed ? "↻" : "S") : i === points.length - 1 && !closed ? "F" : String(i + 1)
      button.append(dot)
      button.onclick = e => { e.stopPropagation(); select(i) }
      const marker = new Marker({ element: button, draggable: true, clickTolerance: 5 })
        .setLngLat(point).addTo(map)
      marker.on("dragend", () => move(i, marker.getLngLat().wrap()))
      return marker
    })
    return () => { for (const pin of pins) pin.remove() }
  }, [map, points, selected, closed, pending, generation])

  // biome-ignore lint/correctness/useExhaustiveDependencies: cancellation also releases a dragged insertion handle
  useEffect(() => {
    const canvas = map.getCanvas()
    map.doubleClickZoom.disable()
    canvas.style.cursor = picking ? "crosshair" : "grab"
    const legsAt = ({ point: { x, y } }: MapMouseEvent) => {
      if (pending || !map.getLayer("routesLine")) return []
      const hits = map.queryRenderedFeatures([[x-8, y-8], [x+8, y+8]], { layers: ["routesLine"] })
      return [...new Set(hits.map(f => Number(f.properties.id)))]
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
  }, [map, pending, picking, generation])
  return null
}
