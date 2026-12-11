'use client'

import { useEffect, useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import type maplibregl from 'maplibre-gl'

type MapZoomControlsProps = {
  map: maplibregl.Map | null
  minZoom: number
  maxZoom: number
}

/**
 * MapLibre's NavigationControl paints its own white buttons and hard-coded black
 * icons, so it cannot follow the app palette (or a live theme preview). These
 * buttons use the same tokens as the Layers control and drive the map directly.
 */
export function MapZoomControls({ map, minZoom, maxZoom }: MapZoomControlsProps) {
  const [zoom, setZoom] = useState(() => map?.getZoom() ?? 0)

  useEffect(() => {
    if (!map) return

    const syncZoom = () => setZoom(map.getZoom())
    syncZoom()
    // `zoom` follows the camera through an animated zoom, `zoomend` catches
    // programmatic moves and the clamp applied when a provider changes.
    map.on('zoom', syncZoom)
    map.on('zoomend', syncZoom)

    return () => {
      map.off('zoom', syncZoom)
      map.off('zoomend', syncZoom)
    }
  }, [map])

  if (!map) return null

  // MapLibre stores zoom as a float, so allow a sliver at the ends.
  const atMin = zoom <= minZoom + 0.001
  const atMax = zoom >= maxZoom - 0.001

  return (
    <div className="absolute top-16 right-3 z-10 flex flex-col overflow-hidden rounded-xl border border-line bg-surface/95 shadow-card backdrop-blur-md">
      <button
        type="button"
        aria-label="Zoom in"
        title="Zoom in"
        disabled={atMax}
        onClick={() => map.zoomIn({ duration: 200 })}
        className="flex size-10 cursor-pointer items-center justify-center text-ink transition enabled:hover:bg-surface-hover enabled:active:bg-surface-pressed disabled:cursor-not-allowed disabled:text-ink-disabled"
      >
        <Plus size={17} strokeWidth={2.2} aria-hidden />
      </button>
      <div className="border-t border-line" />
      <button
        type="button"
        aria-label="Zoom out"
        title="Zoom out"
        disabled={atMin}
        onClick={() => map.zoomOut({ duration: 200 })}
        className="flex size-10 cursor-pointer items-center justify-center text-ink transition enabled:hover:bg-surface-hover enabled:active:bg-surface-pressed disabled:cursor-not-allowed disabled:text-ink-disabled"
      >
        <Minus size={17} strokeWidth={2.2} aria-hidden />
      </button>
    </div>
  )
}
