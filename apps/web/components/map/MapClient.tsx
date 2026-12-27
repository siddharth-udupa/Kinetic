'use client'

import { useCallback, useEffect, useEffectEvent, useRef, useState, useMemo } from 'react'
import { Protocol } from "pmtiles"
import maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { Feature, FeatureCollection, LineString, Point } from 'geojson'
import { TileLayers } from './TileLayers'
import { MapZoomControls } from './MapZoomControls'
import { decodePolyline } from '@repo/gpx'
import { COLORS } from '@repo/shared'
import {
  resolveArchiveUrl,
  applyMapLibrePaint,
  getMapLibreStyle,
  getTileProviderScheme,
  getTileProviderView,
  getTileProviderZoomLimits,
  sharesTileSource,
  DEFAULT_TILE_PROVIDER,
  type TileProviderId,
} from '@repo/maps'
import { useTheme } from '@/hooks/useTheme'
import { useMapProvider } from '@/hooks/useMapProvider'
import type { UserLocation } from '@/hooks/useUserLocation'
import type { MapProps, MapRoute } from "./Map"

const archiveUrl = resolveArchiveUrl(process.env.NEXT_PUBLIC_PMTILES_URL)
if (archiveUrl) maplibregl.addProtocol("pmtiles", new Protocol().tile)

function getWebStyle(id: TileProviderId): maplibregl.StyleSpecification {
  return getMapLibreStyle(id, undefined, { archiveUrl }) as maplibregl.StyleSpecification
}

type RouteProperties = {
  id: string
  active: boolean
}

type RouteCollection = FeatureCollection<LineString, RouteProperties>

const ROUTE_ARROW_IMAGE = 'routeArrow'

/* A narrow chevron that reads as a direction marker without spilling out of the
   4.5 px active stroke. MapLibre aligns a line symbol's x-axis with the line, so
   it is drawn pointing right; the renderer then rotates it into the direction of
   travel, forward from the loop's start. Registered at 2× so it stays sharp. */
function ensureRouteArrowImage(map: maplibregl.Map, color: string) {
  if (map.hasImage(ROUTE_ARROW_IMAGE)) return

  const size = 16
  const pixelRatio = 2
  const canvas = document.createElement('canvas')
  canvas.width = size * pixelRatio
  canvas.height = size * pixelRatio

  const context = canvas.getContext('2d')
  if (!context) return

  context.scale(pixelRatio, pixelRatio)
  context.fillStyle = color
  context.beginPath()
  context.moveTo(15.5, 8)
  context.lineTo(5.5, 4.5)
  context.lineTo(8, 8)
  context.lineTo(5.5, 11.5)
  context.closePath()
  context.fill()

  map.addImage(
    ROUTE_ARROW_IMAGE,
    context.getImageData(0, 0, canvas.width, canvas.height),
    { pixelRatio },
  )
}

/* Alternative loops share the same start and finish, so the visitor needs to
   see a hint of all of them while one is read at full strength. The active
   feature is appended last so it paints over the faint ones. */
function syncRouteLayer(
  map: maplibregl.Map,
  collection: RouteCollection,
  activeColor: string,
  arrowColor: string,
  showArrows: boolean,
  casingColor?: string,
) {
  const source = map.getSource('routes') as maplibregl.GeoJSONSource | undefined

  if (collection.features.length === 0) {
    if (map.getLayer('routesArrow')) map.removeLayer('routesArrow')
    if (map.getLayer('routesCasing')) map.removeLayer('routesCasing')
    if (map.getLayer('routesLine')) map.removeLayer('routesLine')
    if (source) map.removeSource('routes')
    return
  }

  const paint = {
    'line-color': activeColor,
    'line-width': ['case', ['get', 'active'], 4.5, 3] as maplibregl.ExpressionSpecification,
    'line-opacity': ['case', ['get', 'active'], 0.95, 0.3] as maplibregl.ExpressionSpecification,
  }

  if (source) {
    source.setData(collection)
    if (casingColor && map.getLayer('routesCasing')) {
      map.setPaintProperty('routesCasing', 'line-color', casingColor)
    }
    map.setPaintProperty('routesLine', 'line-color', paint['line-color'])
    map.setPaintProperty('routesLine', 'line-width', paint['line-width'])
    map.setPaintProperty('routesLine', 'line-opacity', paint['line-opacity'])
  } else {
    map.addSource('routes', {
      type: 'geojson',
      data: collection,
    })

    if (casingColor) map.addLayer({
      id: 'routesCasing',
      source: 'routes',
      type: 'line',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': casingColor,
        'line-width': 8,
        'line-opacity': ['case', ['get', 'active'], 1, 0.1],
      },
    })
    map.addLayer({
      id: 'routesLine',
      type: 'line',
      source: 'routes',
      layout: {
        'line-cap': 'round',
        'line-join': 'round',
      },
      paint,
    })
  }

  const hasArrowLayer = Boolean(map.getLayer('routesArrow'))

  if (!showArrows) {
    if (hasArrowLayer) map.removeLayer('routesArrow')
    return
  }

  if (hasArrowLayer) return

  ensureRouteArrowImage(map, arrowColor)

  /* Only the highlighted loop carries arrows: the faint alternatives stay a
     plain hint of their shape until the visitor picks one. */
  map.addLayer({
    id: 'routesArrow',
    type: 'symbol',
    source: 'routes',
    filter: ['==', ['get', 'active'], true],
    layout: {
      'symbol-placement': 'line',
      'symbol-spacing': 64,
      'icon-image': ROUTE_ARROW_IMAGE,
      'icon-size': 1,
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
      'icon-rotation-alignment': 'map',
    },
  })
}

/* The athlete's position is the same two-circle mark the native map uses:
   a soft accent halo under a solid accent dot with an `on-accent` ring. */
function syncUserLocationLayer(
  map: maplibregl.Map,
  location: UserLocation | null,
  dotColor: string,
  ringColor: string
) {
  const source = map.getSource('userLocation') as maplibregl.GeoJSONSource | undefined

  if (!location) {
    if (map.getLayer('userLocationDot')) map.removeLayer('userLocationDot')
    if (map.getLayer('userLocationHalo')) map.removeLayer('userLocationHalo')
    if (source) map.removeSource('userLocation')
    return
  }

  const data: Feature<Point> = {
    type: 'Feature',
    geometry: {
      type: 'Point',
      coordinates: [location.lng, location.lat],
    },
    properties: {},
  }

  if (source) {
    source.setData(data)
    map.setPaintProperty('userLocationHalo', 'circle-color', dotColor)
    map.setPaintProperty('userLocationDot', 'circle-color', dotColor)
    map.setPaintProperty('userLocationDot', 'circle-stroke-color', ringColor)
    return
  }

  map.addSource('userLocation', {
    type: 'geojson',
    data,
  })

  map.addLayer({
    id: 'userLocationHalo',
    type: 'circle',
    source: 'userLocation',
    paint: {
      'circle-radius': 14,
      'circle-color': dotColor,
      'circle-opacity': 0.25,
    },
  })

  map.addLayer({
    id: 'userLocationDot',
    type: 'circle',
    source: 'userLocation',
    paint: {
      'circle-radius': 7,
      'circle-color': dotColor,
      'circle-stroke-width': 2.5,
      'circle-stroke-color': ringColor,
    },
  })
}

/* Metres between two fixes, for telling a real move from the same fix being
   re-applied a few times in a row. */
function distanceMetres(
  a: { lng: number; lat: number },
  b: { lng: number; lat: number },
) {
  const earthRadius = 6_371_000
  const toRadians = Math.PI / 180
  const dLat = (b.lat - a.lat) * toRadians
  const dLng = (b.lng - a.lng) * toRadians
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * toRadians) *
      Math.cos(b.lat * toRadians) *
      Math.sin(dLng / 2) ** 2
  return 2 * earthRadius * Math.asin(Math.min(1, Math.sqrt(h)))
}

/* A refreshed fix can differ from the previous one by accuracy noise. Below
   this the movement is not a real relocation — recentring on it would make the
   map twitch under the visitor — so only a correction past it moves the camera. */
const RECENTER_THRESHOLD_METRES = 100

export default function MapClient({
  onMap,
  initialView,
  editing,
  encodedPolyline,
  routes,
  activeRouteId,
  isStatic = false,
  isChangeable,
  userLocation,
  isPicking = false,
  onPickLocation,
}: MapProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null)
  /* Effects must key off the live map instance: React can
     mount, discard and re-create the map (Strict Mode does exactly this), and a
     camera or layer applied to the discarded instance would never be repeated. */
  const [mapInstance, setMapInstance] = useState<maplibregl.Map | null>(null)
  const fittedRoutesRef = useRef<string | null>(null)
  /* The fix that last centred the camera, and which map it was centred on. A
     retry (or a refined fix) should move the map again; a re-render of the same
     fix, or a pan the visitor made, should not. */
  const centeredOnRef = useRef<{
    map: maplibregl.Map
    lng: number
    lat: number
  } | null>(null)
  /* `style.load` fires once per style, before the source tiles finish. Track it
     explicitly: `isStyleLoaded()` can still be false afterwards when a source is
     unreachable, and a listener added that late would never fire. The map itself
     records which instance is ready, so a stale map cannot mark a new one. */
  const styleReadyRef = useRef<maplibregl.Map | null>(null)
  /* The theme chooses the default palette; a manual Light/Dark choice lives in
     the hook and is discarded when the theme changes again. */
  const { providerId: currentProviderId, selectProvider } = useMapProvider(initialView?.providerId)
  /* Which style the live map is actually painting. Lets a palette swap skip
     setStyle entirely — that would reload every tile for ~500 ms. */
  const appliedProviderRef = useRef<TileProviderId | null>(null)
  // MapLibre paints from a literal, not a class, so read the route colour off the palette.
  const { colors } = useTheme()

  const routeInputs = useMemo<MapRoute[]>(() => {
    if (routes && routes.length > 0) return routes
    return encodedPolyline ? [{ id: 'route', polyline: encodedPolyline }] : []
  }, [routes, encodedPolyline])

  /* Direction arrows belong to a loop the route engine proposed — an activity
     trace is just a line to look at, so it stays plain. */
  const showRouteArrows = Boolean(routes && routes.length > 0)

  const decodedRoutes = useMemo(() => {
    return routeInputs
      .map((route) => ({
        id: route.id,
        polyline: route.polyline,
        points: decodePolyline(route.polyline),
      }))
      .filter((route) => route.points.length >= 2)
  }, [routeInputs])

  /* A response with no selection yet (the first route is the best one) and an
     id that no longer exists both fall back to the first route. */
  const activeId = decodedRoutes.some((route) => route.id === activeRouteId)
    ? activeRouteId
    : decodedRoutes[0]?.id

  const routeGeoJSON = useMemo<RouteCollection>(() => {
    const features = decodedRoutes.map<Feature<LineString, RouteProperties>>(
      (route) => ({
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates: route.points.map(
            (point) => [point.lng, point.lat] as [number, number],
          ),
        },
        properties: {
          id: route.id,
          active: editing ? activeRouteId !== "pending" : route.id === activeId,
        },
      }),
    )

    return {
      type: 'FeatureCollection',
      // The active loop goes last so MapLibre paints it over the faint ones.
      features: [
        ...features.filter((feature) => !feature.properties.active),
        ...features.filter((feature) => feature.properties.active),
      ],
    }
  }, [decodedRoutes, activeId, editing, activeRouteId])

  /* Identifies the set, not the selection: switching cards must not move the
     camera, while a new request should frame its loops. */
  const routesKey = useMemo(
    () => decodedRoutes.map((route) => `${route.id}:${route.polyline}`).join('|'),
    [decodedRoutes],
  )

  const cameraBounds = useMemo<[[number, number], [number, number]] | null>(() => {
    if (!decodedRoutes.length) return null
    // Avoid four temporary arrays and spreading long tracks into Math.min/max.
    let minLng = Infinity
    let maxLng = -Infinity
    let minLat = Infinity
    let maxLat = -Infinity
    for (const route of decodedRoutes) {
      for (const { lat, lng } of route.points) {
        minLng = Math.min(minLng, lng)
        maxLng = Math.max(maxLng, lng)
        minLat = Math.min(minLat, lat)
        maxLat = Math.max(maxLat, lat)
      }
    }
    return [
      [minLng, minLat],
      [maxLng, maxLat],
    ]
  }, [decodedRoutes])

  const hasRoutes = routeGeoJSON.features.length > 0

  // The default provider has bounded coverage, so open on the view it declares
  // rather than a world city whose tiles it does not contain.
  const providerView = getTileProviderView(DEFAULT_TILE_PROVIDER)
  const { minZoom: providerMinZoom, maxZoom: providerMaxZoom } =
    getTileProviderZoomLimits(currentProviderId)

  /* A fix can land before this component mounts (the page asks for it on load),
     so open on the athlete when it is already known; a fix that arrives later is
     animated by the effect below. Otherwise a granted permission still opened on
     the provider's city and the map read as the wrong location. */
  const firstRoutePoint = decodedRoutes[0]?.points[0]
  const defaultCenter: [number, number] = firstRoutePoint
    ? [firstRoutePoint.lng, firstRoutePoint.lat]
    : userLocation
      ? [userLocation.lng, userLocation.lat]
      : providerView.center
        ? [providerView.center[0], providerView.center[1]]
        : [-0.09, 51.505]

  const defaultZoom = Math.min(
    userLocation ? 15 : (providerView.center?.[2] ?? 13),
    providerMaxZoom,
  )

  // The basemap can override the shell theme. Satellite imagery keeps the
  // white outline, while the standard OpenStreetMap raster is light.
  const darkMap = getTileProviderScheme(currentProviderId) === 'dark' || currentProviderId === 'esriSatellite'
  const casingColor = darkMap ? COLORS.light.inkInverse : COLORS.light.ink

  const drawRoutes = useCallback((map: maplibregl.Map) => {
    syncRouteLayer(map, routeGeoJSON, colors.accent, colors.onAccent, showRouteArrows, editing ? casingColor : undefined)

    if (!hasRoutes) {
      fittedRoutesRef.current = null
      return
    }
    if (editing || !cameraBounds || fittedRoutesRef.current === routesKey) return

    map.fitBounds(cameraBounds, {
      padding: 40,
      maxZoom: Math.min(16, providerMaxZoom),
      animate: false,
    })
    fittedRoutesRef.current = routesKey
  }, [editing, casingColor, routeGeoJSON, cameraBounds, routesKey, hasRoutes, colors.accent,
    colors.onAccent, showRouteArrows, providerMaxZoom])

  const drawUserLocation = useCallback((map: maplibregl.Map) => {
    syncUserLocationLayer(map, userLocation ?? null, colors.accent, colors.onAccent)
  }, [userLocation, colors.accent, colors.onAccent])

  const restoreOverlays = useEffectEvent((map: maplibregl.Map) => {
    drawRoutes(map)
    drawUserLocation(map)
  })

  const mountMap = useEffectEvent((container: HTMLDivElement, staticMap: boolean) => {
    const initialStyle = getWebStyle(currentProviderId)
    const { minZoom, maxZoom } = getTileProviderZoomLimits(currentProviderId)

    const map = new maplibregl.Map({
      container,
      style: initialStyle,
      center: initialView?.center ?? defaultCenter,
      zoom: initialView?.zoom ?? defaultZoom,
      // Static cards can start on the final bounds and avoid fetching a second
      // set of tiles for the default city zoom before the style loads.
      ...(staticMap && cameraBounds ? {
        bounds: cameraBounds,
        fitBoundsOptions: { padding: 40, maxZoom: Math.min(16, maxZoom) },
      } : {}),
      // Without these the camera reaches MapLibre's z22 default and keeps
      // overzooming past the last tile the provider can serve.
      minZoom,
      maxZoom,
      interactive: !staticMap,
      attributionControl: !staticMap ? undefined : false,
    })

    // Register once, before any provider swaps. A style diff can emit
    // 'style.load' synchronously inside setStyle.
    const handleStyleLoad = () => {
      styleReadyRef.current = map
      restoreOverlays(map)
    }
    map.on('style.load', handleStyleLoad)

    appliedProviderRef.current = currentProviderId
    fittedRoutesRef.current = staticMap && cameraBounds ? routesKey : null
    setMapInstance(map)

    return () => {
      map.off('style.load', handleStyleLoad)
      if (styleReadyRef.current === map) styleReadyRef.current = null
      map.remove()
    }
  })

  useEffect(() => {
    if (mapContainerRef.current) return mountMap(mapContainerRef.current, isStatic)
  }, [isStatic])

  const notifyMap = useEffectEvent((map: maplibregl.Map, id: TileProviderId) => onMap?.(map, id))
  useEffect(() => {
    if (mapInstance) notifyMap(mapInstance, currentProviderId)
  }, [mapInstance, currentProviderId])

  useEffect(() => {
    if (mapInstance && styleReadyRef.current === mapInstance) drawRoutes(mapInstance)
  }, [mapInstance, drawRoutes])

  useEffect(() => {
    if (mapInstance && styleReadyRef.current === mapInstance) drawUserLocation(mapInstance)
  }, [mapInstance, drawUserLocation])

  /* Picking a start point: while the crosshair is armed, the next click on the
     map is the visitor's correction. The handler is only attached in that mode,
     so ordinary map clicks keep their normal meaning. */
  useEffect(() => {
    const map = mapInstance
    if (!map || !isPicking || !onPickLocation) return

    const canvas = map.getCanvas()
    const previousCursor = canvas.style.cursor
    canvas.style.cursor = "crosshair"

    const handleClick = (event: maplibregl.MapMouseEvent) => {
      onPickLocation({ lat: event.lngLat.lat, lng: event.lngLat.lng })
    }

    map.on("click", handleClick)

    return () => {
      map.off("click", handleClick)
      canvas.style.cursor = previousCursor
    }
  }, [mapInstance, isPicking, onPickLocation])

  /* An accepted permission should put the athlete in the middle of the screen.
     The map may already open on the fix (see `defaultCenter`), in which case
     there is nothing to animate. A later, different fix — a retry after a
     refusal, or the watch refining a coarse first answer — moves the camera
     again, because a dot in the right place under a map panned to the old one
     still reads as wrong. A small correction under the threshold is only the
     accuracy estimate moving, so it updates the dot without dragging the map. Panning
     afterwards is the visitor's choice, and a loop fitted from a route request
     must not be pulled back to the start point. The camera does not need the
     style, so move it now rather than waiting for `style.load`. */
  useEffect(() => {
    const map = mapInstance
    if (!map || !userLocation || hasRoutes) return

    const previous = centeredOnRef.current
    // A new map has to be positioned even if the fix itself has not changed.
    const isFirstFixForMap = previous?.map !== map
    const movedMetres =
      !isFirstFixForMap && previous
        ? distanceMetres(previous, userLocation)
        : Number.POSITIVE_INFINITY

    if (movedMetres < RECENTER_THRESHOLD_METRES) return

    const current = map.getCenter()
    const alreadyThere =
      Math.abs(current.lng - userLocation.lng) < 1e-6 &&
      Math.abs(current.lat - userLocation.lat) < 1e-6

    if (!alreadyThere) {
      map.flyTo({
        center: [userLocation.lng, userLocation.lat],
        // Only the first fix picks a zoom. A refinement pans at whatever zoom
        // the visitor has chosen instead of undoing their look around.
        zoom: isFirstFixForMap ? Math.min(15, providerMaxZoom) : map.getZoom(),
        duration: 900,
      })
    }

    centeredOnRef.current = {
      map,
      lng: userLocation.lng,
      lat: userLocation.lat,
    }
  }, [mapInstance, userLocation, hasRoutes, providerMaxZoom])

  /* Applies provider/theme changes to the live map without recreating it. A
     light <-> dark swap shares the same tiles and layer ids, so it only updates
     paint properties and the style's colour transitions fade between them. */
  useEffect(() => {
    const map = mapInstance
    if (!map || appliedProviderRef.current === currentProviderId) return

    const previous = appliedProviderRef.current
    appliedProviderRef.current = currentProviderId

    // A swap can change the source's tile range (z19 for the global rasters,
    // z14 for the local set) and the camera ceiling. Apply both before loading
    // the new style; setMaxZoom also pulls the camera back if it is above the
    // new limit.
    const limits = getTileProviderZoomLimits(currentProviderId)
    map.setMinZoom(limits.minZoom)
    map.setMaxZoom(limits.maxZoom)

    const isPaletteSwap =
      previous !== null &&
      sharesTileSource(previous, currentProviderId) &&
      getTileProviderScheme(previous) !== undefined &&
      getTileProviderScheme(currentProviderId) !== undefined

    if (isPaletteSwap && styleReadyRef.current === map) {
      applyMapLibrePaint(map, currentProviderId)
      return
    }

    const newStyle = getWebStyle(currentProviderId)
    styleReadyRef.current = null
    map.setStyle(newStyle)
  }, [currentProviderId, mapInstance])

  return (
    <div className={`relative w-full h-full min-h-full ${isStatic ? 'static-map-container' : ''}`}>
      <div ref={mapContainerRef} className="w-full h-full min-h-full rounded overflow-hidden" />

      <MapZoomControls
        map={isStatic ? null : mapInstance}
        minZoom={providerMinZoom}
        maxZoom={providerMaxZoom}
      />

      <TileLayers
        isChangeable={isChangeable}
        currentProviderId={currentProviderId}
        onSelectProvider={selectProvider}
      />
    </div>
  )
}
