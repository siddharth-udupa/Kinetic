import { Ionicons } from "@expo/vector-icons"
import { tileProviders } from "@repo/maps"
import type { ActivityPoint } from "@repo/types"
import { memo, useEffect, useState } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import { useReducedMotion } from "react-native-reanimated"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { FeedText } from "@/components/FeedText"
import MapView, { hasNativeMap, type MapProps } from "@/components/map/Map"
import TileProviderPicker from "@/components/map/TileProviderPicker"
import ActionModal from "@/components/ui/ActionModal"
import { HeaderIconButton } from "@/components/ui/shell/Navigation"
import { useMapProvider } from "@/hooks/useMapProvider"
import { useTheme } from "@/hooks/useTheme"
import { COMPACT_HEIGHT } from "./LiveMetricsCard"

// Keep the native camera and tile layers out of the one-second clock render.
export const RecorderMap = memo(function RecorderMap({ currentPoint, points, permitted, hidden, onRetry }: {
  currentPoint: ActivityPoint | null
  points: ActivityPoint[]
  permitted: boolean
  hidden: boolean
  onRetry: () => void
}) {
  const { colors } = useTheme()
  const insets = useSafeAreaInsets()
  const reducedMotion = useReducedMotion()
  const { providerId, selectProvider } = useMapProvider()
  const [infoOpen, setInfoOpen] = useState(false)
  const [tilted, setTilted] = useState(false)
  const [follow, setFollow] = useState<NonNullable<MapProps["recorder"]>["follow"]>("heading")
  // A native camera animation cancels tracking on Android. Release it for
  // that move, then reapply the chosen mode once the camera settles.
  const [adjustment, setAdjustment] = useState(0)
  const duration = reducedMotion ? 0 : 300
  useEffect(() => {
    if (!adjustment) return
    const timer = setTimeout(() => setAdjustment(0), duration + 50)
    return () => clearTimeout(timer)
  }, [adjustment, duration])

  const heading = permitted && follow === "heading"
  const centered = permitted && follow === "default"
  function toggleFollow() {
    if (!permitted) onRetry()
    if (permitted && follow) setAdjustment(value => value + 1)
    setFollow(heading ? "default" : "heading")
  }

  return (
    <View aria-hidden={hidden} pointerEvents={hidden ? "none" : "auto"}
      style={[StyleSheet.absoluteFill, { bottom: COMPACT_HEIGHT - 28 }]}>
      <MapView providerId={providerId} livePoints={points} userLocation={currentPoint}
        recorder={{
          showLocation: permitted, follow: adjustment ? undefined : follow,
          onDismissFollow: () => { if (!adjustment) setFollow(undefined) },
          northUp: centered, pitch: tilted ? 48 : 0, duration,
          compassPosition: { top: insets.top + 12, right: insets.right + 18 },
        }} />
      {hasNativeMap && (
        <View pointerEvents="box-none" className="absolute flex-row items-end justify-between" style={{
          left: insets.left + 16, right: insets.right + 16, bottom: 44,
        }}>
          <View className="rounded-full bg-surface shadow-md">
            <HeaderIconButton icon="information-outline" label="Map info" onPress={() => setInfoOpen(true)} />
          </View>
          <View className="items-center gap-3">
            <View className="overflow-hidden rounded-full bg-surface shadow-md">
              <TileProviderPicker compact currentProviderId={providerId} onSelectProvider={selectProvider} />
              <View className="mx-2 h-px bg-line" />
              <Pressable accessibilityRole="button" accessibilityLabel={tilted ? "Flatten map" : "Tilt map"}
                className="size-11 items-center justify-center active:bg-surface-pressed"
                onPress={() => {
                  setAdjustment(value => value + 1)
                  setTilted(value => !value)
                }}>
                <FeedText weight="700" className="text-base text-ink">{tilted ? "2D" : "3D"}</FeedText>
              </Pressable>
            </View>
            <Pressable accessibilityRole="button"
              accessibilityLabel={heading ? "Keep north up" : centered ? "Follow heading" : "Recenter and follow heading"}
              onPress={toggleFollow} className="size-12 items-center justify-center rounded-full bg-surface shadow-md active:bg-surface-pressed">
              <Ionicons name={heading ? "navigate" : centered ? "locate" : "locate-outline"}
                size={24} color={heading || centered ? colors.accent : colors.ink} />
            </Pressable>
          </View>
        </View>
      )}
      <ActionModal visible={infoOpen} title="Map info" icon="map-outline"
        description={tileProviders[providerId].name} onClose={() => setInfoOpen(false)}
        primaryText="Done" onPrimaryPress={() => setInfoOpen(false)} />
    </View>
  )
})
