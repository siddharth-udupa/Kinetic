import { useEffect, useMemo, useRef, useState, type Ref } from "react"
import { Platform, View, Text, StyleSheet, type StyleProp, type ViewStyle } from "react-native"
import { Gesture, GestureDetector } from "react-native-gesture-handler"
import { MaterialCommunityIcons } from "@expo/vector-icons"
import type { CameraRef, InitialViewState, LngLatBounds, MapRef, ViewState } from "@maplibre/maplibre-react-native"
import { decodePolyline } from "@repo/gpx"
import {
  getMapLibreStyle,
  resolveArchiveUrl,
  getTileProvider,
  getTileProviderForScheme,
  getTileProviderScheme,
  getTileProviderView,
  getTileProviderZoomLimits,
  DEFAULT_TILE_PROVIDER,
  tileProviders,
  type TileProviderId,
} from "@repo/maps"
import { COLORS } from "@repo/shared"
import { hitLegs, type Waypoint } from "@repo/validation"
import WaypointBadge, { pointLabel } from "./editor/WaypointBadge"
import RouteTrace from "./RouteTrace"
import { recordingSegments } from "@/lib/recorderStats"
import { useTheme } from "@/hooks/useTheme"

const archiveUrl = resolveArchiveUrl(process.env.EXPO_PUBLIC_PMTILES_URL)

let MapLibreModule: typeof import("@maplibre/maplibre-react-native") | null = null

try {
  MapLibreModule = require("@maplibre/maplibre-react-native")
} catch {
  MapLibreModule = null
}

export const hasNativeMap = !!MapLibreModule?.Map

/** One alternative from a route search. `id` only needs to be unique within
 *  the set, so the engine's rank is enough. */
export type MapRoute = {
  id: string
  polyline: string
}

export type MapProps = {
  mapRef?: Ref<MapRef>
  onCameraChange?: (view: Pick<ViewState, "center" | "zoom">) => void
  editor?: {
    camera: Ref<CameraRef>
    initialView?: InitialViewState
    points: Waypoint[]
    closed: boolean
    pending: boolean
    reset: number
    onMove?: (index: number, point: Waypoint | { dx: number; dy: number }) => Promise<void>
    onSelect?: (index: number) => void
    onLegs?: (indices: number[]) => void
    onMapError: (failed: boolean) => void
  }
  encodedPolyline?: string
  showEndpoints?: boolean
  /** A set of alternative routes. When present these replace `encodedPolyline`. */
  routes?: MapRoute[]
  /** Which route in `routes` is drawn at full strength; the rest stay faint. */
  activeRouteId?: string
  isStatic?: boolean
  /** Layered tabs need a texture that follows the parent view's opacity. */
  androidView?: "texture" | "surface"
  providerId?: TileProviderId
  style?: StyleProp<ViewStyle>
  boundsPadding?: { top: number; bottom: number; left: number; right: number }
  userLocation?: { latitude: number; longitude: number } | null
  livePoints?: Array<{ latitude: number; longitude: number; pausedDurationMs?: number }>
  recorder?: {
    showLocation: boolean
    follow: "heading" | "default" | undefined
    onDismissFollow: () => void
    pitch: number
    compassPosition: { top: number; right: number }
    duration: number
    northUp: boolean
  }
  /** Forward map taps to the active placement tool. */
  isPicking?: boolean
  onPickLocation?: (fix: { lat: number; lng: number }) => void
}

type RouteProperties = {
  id: string
  active: boolean
}

const ROUTE_ARROW_IMAGE = "routeArrow"

/* A narrow chevron that sits inside the 4.5 dp active stroke. MapLibre aligns
   a line symbol's x-axis with the line, so it is drawn pointing right and the
   renderer rotates it into the direction of travel, forward from the start. */
const routeArrowSource = require("../../../assets/images/route-arrow.png")

export function routeBounds(points: Waypoint[], minDelta = 0.004): LngLatBounds | null {
  if (!points.length) return null
  let minLng = 180, minLat = 90, maxLng = -180, maxLat = -90
  for (const { lat, lng } of points) {
    minLng = Math.min(minLng, lng)
    minLat = Math.min(minLat, lat)
    maxLng = Math.max(maxLng, lng)
    maxLat = Math.max(maxLat, lat)
  }
  // Default to ~400 m, with a closer view when inspecting nearby roads.
  const lngDelta = maxLng - minLng
  const latDelta = maxLat - minLat

  if (lngDelta < minDelta) {
    const midLng = (minLng + maxLng) / 2
    minLng = midLng - minDelta / 2
    maxLng = midLng + minDelta / 2
  }

  if (latDelta < minDelta) {
    const midLat = (minLat + maxLat) / 2
    minLat = midLat - minDelta / 2
    maxLat = midLat + minDelta / 2
  }

  return [minLng, minLat, maxLng, maxLat]
}

function EditorPin({ editor, index }: { editor: NonNullable<MapProps["editor"]>, index: number }) {
  const [offset, setOffset] = useState<[number, number]>([0, 0])
  if (!MapLibreModule) return null
  const { Marker, ViewAnnotation } = MapLibreModule
  const { points, closed, onMove } = editor
  const { lat, lng } = points[index]
  const badge = <WaypointBadge index={index} count={points.length} closed={closed} />
  const pin = {
    lngLat: [lng, lat] as [number, number],
    style: styles.pin,
    onPress(event: { stopPropagation(): void }) {
      event.stopPropagation()
      editor.onSelect?.(index)
    },
  }

  // iOS annotations are live views and support native dragging in place.
  if (Platform.OS === "ios") return <ViewAnnotation {...pin} draggable={!!onMove}
    onDragEnd={({ nativeEvent: { lngLat: [lng, lat] } }) => onMove?.(index, { lat, lng })}>
    {badge}
  </ViewAnnotation>

  // Android snapshots ViewAnnotation offscreen. Keep the same live Marker
  // mounted when changing tools, including while a route preview is pending.
  // Offset the entire native marker, so dragging outside its 44pt bounds
  // never clips the badge. Only the final drop changes the route draft.
  const drag = Gesture.Pan().enabled(!!onMove).minDistance(5).maxPointers(1).runOnJS(true)
    .onUpdate(event => setOffset([event.translationX, event.translationY]))
    .onEnd(async (event, success) => {
      if (success) await onMove?.(index, { dx: event.translationX, dy: event.translationY })
      setOffset([0, 0])
    })
  const tap = Gesture.Tap().enabled(!!onMove).runOnJS(true)
    .onEnd((_, success) => { if (success) editor.onSelect?.(index) })

  // The focusable Android view takes the touch before the map can start
  // panning. Other tools use Marker's ordinary onPress.
  return <Marker {...pin} offset={offset}>
    <GestureDetector gesture={Gesture.Race(drag, tap)}>
      <View focusable={!!onMove} collapsable={false}>
        {badge}
      </View>
    </GestureDetector>
  </Marker>
}

export default function MapView({
  editor,
  mapRef,
  onCameraChange,
  encodedPolyline,
  showEndpoints = false,
  routes,
  activeRouteId,
  isStatic = false,
  androidView = isStatic ? "texture" : undefined,
  providerId: selectedProviderId,
  style,
  boundsPadding,
  userLocation,
  livePoints,
  recorder,
  isPicking = false,
  onPickLocation,
}: MapProps) {
  // MapLibre paint props take literal colours, so the layer colours come from
  // the theme hook rather than a CSS var.
  const { colors, isDark } = useTheme()
  // Feed previews have no picker. Explicit providers already account for map overrides.
  const providerId = selectedProviderId ?? getTileProviderForScheme(DEFAULT_TILE_PROVIDER, isDark ? "dark" : "light")

  const recording = !!recorder
  const decodedRoutes = useMemo(() => {
    if (recording) return []
    if (livePoints?.length) {
      return [
        {
          id: "live",
          points: livePoints.map((p) => ({ lat: p.latitude, lng: p.longitude })),
        },
      ]
    }

    const inputs: MapRoute[] =
      routes && routes.length > 0
        ? routes
        : encodedPolyline
          ? [{ id: "route", polyline: encodedPolyline }]
          : []

    return inputs
      .map((route) => ({
        id: route.id,
        points: decodePolyline(route.polyline),
      }))
      .filter((route) => route.points.length >= 2)
  }, [livePoints, routes, encodedPolyline, recording])

  /* A response with no selection yet (the first route is the best one) and an
     id that no longer exists both fall back to the first route. */
  const activeId = decodedRoutes.some((route) => route.id === activeRouteId)
    ? activeRouteId
    : decodedRoutes[0]?.id

  // Planned routes carry direction arrows. Recorded traces stay plain.
  const showRouteArrows = Boolean(routes && routes.length > 0)

  const editing = Boolean(editor)
  const routeGeoJSON: GeoJSON.FeatureCollection<
    GeoJSON.LineString,
    RouteProperties
  > | null = useMemo(() => {
    if (livePoints) {
      const segments = recordingSegments(livePoints)
      if (!segments.length) return null
      return {
        type: "FeatureCollection",
        features: segments.map(coordinates => ({
          type: "Feature",
          geometry: { type: "LineString", coordinates },
          properties: { id: "live", active: true },
        })),
      }
    }
    if (decodedRoutes.length === 0) return null

    const features = decodedRoutes.map<
      GeoJSON.Feature<GeoJSON.LineString, RouteProperties>
    >((route) => ({
      type: "Feature",
      geometry: {
        type: "LineString",
        coordinates: route.points.map(
          (point) => [point.lng, point.lat] as [number, number],
        ),
      },
      properties: {
        id: route.id,
        active: editing || route.id === activeId,
      },
    }))

    return {
      type: "FeatureCollection",
      // The active loop goes last so MapLibre paints it over the faint ones.
      features: [
        ...features.filter((feature) => !feature.properties.active),
        ...features.filter((feature) => feature.properties.active),
      ],
    }
  }, [decodedRoutes, activeId, editing, livePoints])

  // GeoJSONSource stringifies objects on each render, including unrelated
  // edits such as typing a name. Serialize a long route only when it changes.
  const routeData = useMemo(() => routeGeoJSON && JSON.stringify(routeGeoJSON), [routeGeoJSON])

  const endpoints = useMemo<GeoJSON.FeatureCollection<GeoJSON.Point> | null>(() => {
    const route = decodedRoutes[0]?.points
    if (!showEndpoints || !route) return null
    return {
      type: "FeatureCollection",
      features: [route[0], route[route.length - 1]].map(({ lng, lat }, i) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [lng, lat] },
        properties: { start: i === 0 },
      })),
    }
  }, [decodedRoutes, showEndpoints])

  const userLocationGeoJSON: GeoJSON.Feature<GeoJSON.Point> | null = useMemo(
    () =>
      userLocation
        ? {
            type: "Feature",
            geometry: {
              type: "Point",
              coordinates: [userLocation.longitude, userLocation.latitude],
            },
            properties: {},
          }
        : null,
    [userLocation]
  )

  const cameraBounds = useMemo(() => {
    if (editing) return null
    const points = decodedRoutes.flatMap(route => route.points)
    return points.length < 2 ? null : routeBounds(points)
  }, [decodedRoutes, editing])

  /* The Camera is declarative, so a cleared route would snap back to the
     provider default while the next loop is being built. Hold the last route
     bounds and only replace them when a new route arrives. */
  const lastBoundsRef = useRef<{ bounds: LngLatBounds; origin: MapProps["userLocation"] } | null>(null)
  useEffect(() => {
    if (cameraBounds) lastBoundsRef.current = { bounds: cameraBounds, origin: userLocation }
  }, [cameraBounds, userLocation])

  // A newly chosen origin should recenter even if the previous loop was far away.
  const last = lastBoundsRef.current
  const viewBounds = cameraBounds ?? (last && last.origin === userLocation ? last.bounds : null)

  // The camera must stop where the tiles stop: a source's maxzoom only ends
  // tile requests, MapLibre otherwise overzooms the last tiles indefinitely.
  const { minZoom: providerMinZoom, maxZoom: providerMaxZoom } =
    getTileProviderZoomLimits(providerId)

  const defaultView = useMemo(() => {
    if (userLocation) {
      return {
        center: [userLocation.longitude, userLocation.latitude] as [number, number],
        zoom: Math.min(15, providerMaxZoom),
      }
    }

    // A provider with its own coverage (the South India tiles) carries the view
    // it should open on; unrestricted providers keep the world default.
    const providerView = getTileProviderView(providerId)
    return providerView.center
      ? {
          center: [providerView.center[0], providerView.center[1]] as [number, number],
          zoom: providerView.center[2],
        }
      : { center: [-0.09, 51.505] as [number, number], zoom: Math.min(15, providerMaxZoom) }
  }, [providerId, providerMaxZoom, userLocation])

  const familyId = getTileProviderForScheme(providerId, "light")
  const isVectorProvider = getTileProvider(familyId).type === "vector"
  const scheme = getTileProviderScheme(providerId) ?? "light"

  /* Native `setStyle` removes and re-adds every source, which is the ~500 ms
     tile flash on a palette switch. Key the style off the light *family* id so
     light and dark produce the same object, and render the basemap layers as
     declarative children instead — their paint props update in place. */
  const mapStyle = useMemo(
    () => getMapLibreStyle(familyId, "light", { layers: !isVectorProvider, archiveUrl }),
    [familyId, isVectorProvider]
  )
  const baseLayers = useMemo(
    () =>
      isVectorProvider ? getMapLibreStyle(providerId, scheme).layers : [],
    [providerId, scheme, isVectorProvider]
  )

  const activeProvider = tileProviders[providerId] || tileProviders[DEFAULT_TILE_PROVIDER]

  const pointCount = livePoints?.length ?? decodedRoutes.reduce(
    (total, route) => total + route.points.length,
    0,
  )

  const containerStyles = [styles.container, style]
  const mapStyles = style ? [styles.map, style] : styles.map

  // Saved activities still have an accurate trace without native map tiles.
  if (!MapLibreModule?.Map) {
    if (showEndpoints && cameraBounds) {
      return <RouteTrace points={decodedRoutes[0].points} bounds={cameraBounds} padding={boundsPadding} />
    }
    return (
      <View style={containerStyles} className="bg-page justify-center items-center relative overflow-hidden flex-1 w-full h-full">
        <View className="absolute inset-0 opacity-10 bg-line" />
        <View className="items-center justify-center p-4">
          <View className="relative mb-2 items-center justify-center">
            <MaterialCommunityIcons
              name="map-marker-path"
              size={48}
              color={colors.accent}
              opacity={0.8}
            />
            {userLocation && (
              <View className="absolute w-4 h-4 rounded-full bg-accent border-2 border-on-accent shadow-xs" />
            )}
          </View>
          <Text className="text-ink-secondary text-xs font-semibold mt-1">
            Map Route ({pointCount} points)
          </Text>
          {editor ? (
            <Text className="text-center text-xs text-ink-secondary">
              Use a native build with MapLibre to edit points on the map.
            </Text>
          ) : userLocation ? (
            <Text className="text-accent text-[11px] font-bold mt-1 bg-accent-soft px-2.5 py-1 rounded-full border border-accent/30">
              User Location: {userLocation.latitude.toFixed(5)}, {userLocation.longitude.toFixed(5)}
            </Text>
          ) : (
            <Text className="text-ink-muted text-[10px] mt-0.5 text-center">
              Acquiring location...
            </Text>
          )}
          <Text className="text-ink-secondary text-[11px] font-medium mt-2 bg-surface/80 px-2.5 py-1 rounded-md border border-line">
            Active Style: {activeProvider.name}
          </Text>
        </View>
      </View>
    )
  }

  const casing = scheme === "dark" || providerId === "esriSatellite" ? COLORS.light.inkInverse : COLORS.light.ink
  const { Map: MapLibreView, Camera, GeoJSONSource, Images, Layer } =
    MapLibreModule

  return (
    <View style={containerStyles} className="bg-page overflow-hidden relative flex-1 w-full h-full">
      <MapLibreView
        ref={mapRef}
        onRegionDidChange={onCameraChange ? ({ nativeEvent: { center, zoom } }) => onCameraChange({ center, zoom }) : undefined}
        onDidFailLoadingMap={editor ? () => editor.onMapError(true) : undefined}
        onDidFinishLoadingStyle={editor ? () => editor.onMapError(false) : undefined}
        style={mapStyles}
        mapStyle={mapStyle}
        androidView={androidView}
        dragPan={!isStatic}
        touchZoom={!isStatic}
        doubleTapZoom={!isStatic && !editor}
        doubleTapHoldZoom={!isStatic}
        touchPitch={false}
        attribution={false}
        logo={false}
        compass={!!recorder}
        compassPosition={recorder?.compassPosition}
        compassHiddenFacingNorth={!recorder}
        /* Only armed while picking, so ordinary taps keep their normal meaning. */
        onPress={
          isPicking && onPickLocation
            ? (event) => {
                const [lng, lat] = event.nativeEvent.lngLat
                onPickLocation({ lat, lng })
              }
            : undefined
        }
      >
        {/* Keep the world-view floor, but never go below a provider's own
            minimum (the local tiles start at z4). */}
        {editor ? <Camera
          ref={editor.camera}
          minZoom={Math.max(2, providerMinZoom)}
          maxZoom={providerMaxZoom}
          initialViewState={editor.initialView ?? defaultView}
        /> : recorder ? (
          <Camera
            initialViewState={{ ...defaultView, zoom: Math.min(16, providerMaxZoom) }}
            maxZoom={providerMaxZoom}
            minZoom={Math.max(2, providerMinZoom)}
            trackUserLocation={recorder.showLocation ? recorder.follow : undefined}
            onTrackUserLocationChange={({ nativeEvent: { trackUserLocation: mode } }) => {
              if (recorder.showLocation && !mode) recorder.onDismissFollow()
            }}
            pitch={recorder.pitch}
            bearing={recorder.northUp ? 0 : undefined}
            duration={recorder.duration}
            easing="ease"
          />
        ) : <Camera
          maxZoom={providerMaxZoom}
          minZoom={Math.max(2, providerMinZoom)}
          duration={0}
          {...(viewBounds
            ? {
                bounds: viewBounds,
                padding: boundsPadding || { top: 24, bottom: 24, left: 24, right: 24 },
              }
            : { center: defaultView.center, zoom: defaultView.zoom })}
        />}

        {/* Basemap layers live here rather than inside `mapStyle`: their paint
            props update in place when the palette changes, so the tiles stay
            put and the colour transitions can fade. */}
        {baseLayers.map((layer) => {
          const spec = layer as {
            id: string
            type: string
            source?: string
            "source-layer"?: string
            minzoom?: number
            maxzoom?: number
            filter?: unknown
            layout?: Record<string, unknown>
            paint?: Record<string, unknown>
          }
          return (
            <Layer
              key={spec.id}
              id={spec.id}
              type={spec.type as "background" | "fill" | "line" | "symbol"}
              source={spec.source}
              source-layer={spec["source-layer"]}
              minzoom={spec.minzoom}
              maxzoom={spec.maxzoom}
              filter={spec.filter as never}
              layout={spec.layout as never}
              paint={spec.paint as never}
            />
          )
        })}

        {showRouteArrows ? (
          <Images images={{ [ROUTE_ARROW_IMAGE]: routeArrowSource }} />
        ) : null}

        {routeData && (
          <GeoJSONSource id="routes" data={routeData}
            onPress={editor?.onLegs ? event => {
              event.stopPropagation()
              const legs = hitLegs(event.nativeEvent.features.map(f => f.properties?.id), routes?.length ?? 0)
              if (legs.length) editor.onLegs?.(legs)
            } : undefined}>
            {editor && <Layer id="routesCasing" type="line"
              layout={{ "line-cap": "round", "line-join": "round" }}
              paint={{ "line-color": casing, "line-width": 7.5, "line-opacity": editor.pending ? 0.25 : 1 }} />}
            <Layer
              id="routesLine"
              type="line"
              paint={{
                "line-color": colors.accent,
                "line-width": ["case", ["get", "active"], 4.5, 3],
                "line-opacity": editor?.pending ? 0.35 : ["case", ["get", "active"], 0.95, 0.3],
              }}
              layout={{
                "line-cap": "round",
                "line-join": "round",
              }}
            />

            {/* Only the highlighted loop carries arrows: the faint
                alternatives stay a plain hint of their shape. */}
            {showRouteArrows && !editor?.pending ? (
              <Layer
                id="routesArrow"
                type="symbol"
                filter={["==", ["get", "active"], true]}
                layout={{
                  "symbol-placement": "line",
                  "symbol-spacing": 64,
                  "icon-image": ROUTE_ARROW_IMAGE,
                  "icon-size": 1,
                  "icon-allow-overlap": true,
                  "icon-ignore-placement": true,
                  "icon-rotation-alignment": "map",
                }}
              />
            ) : null}
          </GeoJSONSource>
        )}

        {endpoints && (
          <GeoJSONSource id="activityEndpoints" data={endpoints}>
            <Layer id="activityStops" type="circle" paint={{
              "circle-radius": ["case", ["get", "start"], 8, 5],
              "circle-color": ["case", ["get", "start"], colors.success, colors.ink],
              "circle-stroke-width": 2,
              "circle-stroke-color": colors.surface,
            }} />
          </GeoJSONSource>
        )}

        {recorder?.showLocation && <MapLibreModule.NativeUserLocation mode="heading" />}
        {!recorder && userLocationGeoJSON && (
          <GeoJSONSource id="userLocationSource" data={userLocationGeoJSON}>
            <Layer
              id="userLocationHalo"
              type="circle"
              paint={{
                "circle-radius": 14,
                "circle-color": colors.accent,
                "circle-opacity": 0.25,
              }}
            />
            <Layer
              id="userLocationDot"
              type="circle"
              paint={{
                "circle-radius": 7,
                "circle-color": colors.accent,
                "circle-stroke-width": 2.5,
                "circle-stroke-color": colors.onAccent,
              }}
            />
          </GeoJSONSource>
        )}
        {editor?.points.map((point, index) => (
          <EditorPin
            key={`${editor.reset}-${point.id ?? point.lat}-${pointLabel(index, editor.points.length, editor.closed)}-${isDark}`}
            editor={editor} index={index}
          />
        ))}
      </MapLibreView>
    </View>
  )
}

const styles = StyleSheet.create({
  pin: { width: 44, height: 44 },
  container: {
    width: "100%",
    height: "100%",
    flex: 1,
  },
  map: {
    width: "100%",
    height: "100%",
    flex: 1,
  },
})
