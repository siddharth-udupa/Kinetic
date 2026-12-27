import { Ionicons } from "@expo/vector-icons"
import type { LoopResponse } from "@repo/validation"
import { useRouter } from "expo-router"
import { memo, useMemo, useState } from "react"
import { Pressable, Text, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { useTheme } from "@/hooks/useTheme"
import { useUserLocation } from "@/hooks/useUserLocation"
import MapView from "./map/Map"
import RouteOptions from "./map/RouteOptions"
import RoutePlannerSheet, { PLANNER_PEEK } from "./map/RoutePlannerSheet"
import { useRouteSession } from "./map/RouteSession"

export type MapScreenProps = {
  showMap: boolean
  encodedPolyline?: string
}

export default memo(function MapScreen({ showMap, encodedPolyline }: MapScreenProps) {
  const { colors } = useTheme()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { providerId, camera } = useRouteSession()
  const [expanded, setExpanded] = useState(false)
  const [loops, setLoops] = useState<LoopResponse | null>(null)
  const [activeRouteId, setActiveRouteId] = useState<string>()
  const [isPicking, setPicking] = useState(false)
  const location = useUserLocation({ requestOnMount: showMap })
  const [height, setHeight] = useState(0)

  function changeRoutes(response: LoopResponse | null) {
    setLoops(response)
    setActiveRouteId(response ? String(response.routes[0].rank) : undefined)
    if (response) setExpanded(false)
  }

  const mapRoutes = useMemo(() => loops?.routes.map(route => ({
    id: String(route.rank),
    polyline: route.polyline,
  })), [loops])

  // Leave room for the loop cards without exhausting a short landscape viewport.
  const padding = useMemo(() => ({
    top: insets.top + 82, left: insets.left + 32, right: insets.right + 32,
    bottom: Math.min(PLANNER_PEEK + 176, Math.max(32, height - insets.top - 180)),
  }), [height, insets])

  // Keep the planner and selected loop when idle native resources are released.
  if (!showMap) return null

  return (
    <View className="flex-1 bg-page" onLayout={event => setHeight(event.nativeEvent.layout.height)}>
      <MapView
        onCameraChange={view => { camera.current = view }}
        routes={mapRoutes}
        activeRouteId={activeRouteId}
        boundsPadding={padding}
        encodedPolyline={encodedPolyline}
        androidView="texture"
        providerId={providerId}
        userLocation={location.location}
        isPicking={isPicking}
        onPickLocation={fix => {
          changeRoutes(null)
          location.setManualLocation(fix)
          setPicking(false)
        }}
      />

      <Pressable accessibilityRole="button" accessibilityLabel="My routes" onPress={() => router.push("/routes")}
        style={{ top: insets.top + 10, left: insets.left + 12, maxWidth: "35%" }}
        className="absolute min-h-11 flex-row items-center gap-1.5 rounded-full bg-surface px-3 shadow-md active:opacity-80">
        <Ionicons name="bookmarks-outline" size={18} color={colors.ink} />
        <Text numberOfLines={1} adjustsFontSizeToFit className="shrink text-sm font-semibold text-ink">My routes</Text>
      </Pressable>

      {isPicking ? (
        <View accessibilityRole="alert" style={{ left: insets.left + 12, right: insets.right + 12 }}
          className="absolute bottom-3 flex-row items-center gap-3 rounded-2xl bg-surface px-4 py-2 shadow-md">
          <Ionicons name="location-outline" size={20} color={colors.accentText} />
          <Text className="flex-1 text-sm font-medium text-ink">Tap the map to set your start and finish.</Text>
          <Pressable onPress={() => setPicking(false)} accessibilityRole="button" className="min-h-11 justify-center">
            <Text className="font-semibold text-accent-text">Cancel</Text>
          </Pressable>
        </View>
      ) : loops && !expanded && (
        <View style={{ position: "absolute", bottom: PLANNER_PEEK + 8, left: insets.left, right: insets.right }}>
          <RouteOptions routes={loops.routes} activeRouteId={activeRouteId}
            onSelect={route => setActiveRouteId(String(route.rank))} />
        </View>
      )}

      <RoutePlannerSheet visible={!isPicking} expanded={expanded} onExpandedChange={setExpanded}
        location={location} result={loops} onRouteChange={changeRoutes}
        onPickLocation={() => { setExpanded(true); setPicking(true) }} />
    </View>
  )
})
