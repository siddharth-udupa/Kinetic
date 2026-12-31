import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons"
import type BottomSheet from "@gorhom/bottom-sheet"
import { type BottomSheetHandleProps, TouchableOpacity, useBottomSheetSpringConfigs } from "@gorhom/bottom-sheet"
import type { ActivityTypes } from "@repo/types"
import { useEffect, useRef } from "react"
import { BackHandler, StyleSheet, View } from "react-native"
import Animated, {
  Extrapolation, interpolate, useAnimatedReaction, useAnimatedStyle, useReducedMotion, useSharedValue,
} from "react-native-reanimated"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { scheduleOnRN } from "react-native-worklets"
import { FeedText } from "@/components/FeedText"
import { feedSport } from "@/components/feedSport"
import ActionModal from "@/components/ui/ActionModal"
import type { LocationStatus, RecorderState } from "@/hooks/useActivityRecorder"
import { useTheme } from "@/hooks/useTheme"
import FullScreenMetrics, { type LiveMetrics, Reading } from "./FullScreenMetrics"
import GpsHeaderBanner from "./GpsHeaderBanner"

export const COMPACT_HEIGHT = 152
const STOPS = [COMPACT_HEIGHT, "100%"]
const HEADER_HEIGHT = 48

function Handle({ animatedIndex }: BottomSheetHandleProps) {
  const indicator = useAnimatedStyle(() => ({
    opacity: interpolate(animatedIndex.value, [0.86, 1], [1, 0], Extrapolation.CLAMP),
  }))
  return (
    <View style={{ height: 20 }} className="items-center justify-center">
      <Animated.View style={indicator} className="h-1 w-10 rounded-full bg-line-strong" />
    </View>
  )
}

export default function LiveMetricsCard({ height, expanded, onExpandedChange, status, activityType,
  locationStatus, isBackgroundActive, metrics, onChangeSport, onRetry, focused }: {
  height: number
  expanded: boolean
  onExpandedChange: (expanded: boolean) => void
  status: RecorderState
  activityType: ActivityTypes
  locationStatus: LocationStatus
  isBackgroundActive: boolean
  metrics: LiveMetrics
  onChangeSport: () => void
  onRetry: () => void
  focused: boolean
}) {
  const { colors } = useTheme()
  const insets = useSafeAreaInsets()
  const reduced = useReducedMotion()
  const sheet = useRef<BottomSheet>(null)
  const index = useSharedValue(0)
  const spring = useBottomSheetSpringConfigs({
    damping: 32, stiffness: 300, mass: 0.9, overshootClamping: true,
  })
  const sport = feedSport(activityType)
  const idle = status === "idle"
  const topSpace = Math.max(insets.top + 4 - 20, 0)
  const availableHeight = Math.max(0, height - topSpace - 20 - HEADER_HEIGHT)

  useAnimatedReaction(() => index.value, (value, prev) => {
    if ((value === 0 || value === 1) && value !== prev) scheduleOnRN(onExpandedChange, value === 1)
  })
  useEffect(() => {
    if (!expanded || !focused) return
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      sheet.current?.collapse()
      return true
    })
    return () => back.remove()
  }, [expanded, focused])

  const surface = useAnimatedStyle(() => ({
    borderTopLeftRadius: 28 * (1 - index.value),
    borderTopRightRadius: 28 * (1 - index.value),
  }))
  const header = useAnimatedStyle(() => ({
    marginTop: interpolate(index.value, [0.75, 1], [0, topSpace], Extrapolation.CLAMP),
  }))
  const compact = useAnimatedStyle(() => ({
    opacity: interpolate(index.value, [0, 0.24], [1, 0], Extrapolation.CLAMP),
  }))
  const full = useAnimatedStyle(() => ({
    opacity: interpolate(index.value, [0.14, 0.56], [0, 1], Extrapolation.CLAMP),
    transform: [{ translateY: reduced ? 0 : -32 * (1 - index.value) }],
  }))

  function toggle() {
    if (expanded) sheet.current?.collapse()
    else sheet.current?.expand()
  }

  return (
    <ActionModal visible presentation="docked" sheetRef={sheet} index={0}
      snapPoints={STOPS} animatedIndex={index} handleComponent={Handle} animationConfigs={spring}
      style={[{ backgroundColor: colors.surface, shadowColor: colors.ink, shadowOpacity: 0.14,
        shadowRadius: 14, shadowOffset: { width: 0, height: -3 }, elevation: 8 }, surface]}>
      <View style={{ paddingLeft: insets.left + 12, paddingRight: insets.right + 12 }}>
        <Animated.View style={[styles.header, header]}>
          <TouchableOpacity onPress={onChangeSport} disabled={!idle}
            accessibilityRole={idle ? "button" : "text"}
            accessibilityLabel={idle ? `Change sport, currently ${sport.label}` : sport.label}
            style={{ ...styles.sport, backgroundColor: idle ? colors.accentSoft : colors.surface }}>
            <MaterialCommunityIcons name={sport.icon} size={23} color={colors.accent} />
            <FeedText weight="700" className="text-base text-ink" maxFontSizeMultiplier={1.15}>{sport.label}</FeedText>
            {idle && <Ionicons name="chevron-down" size={15} color={colors.accentText} />}
          </TouchableOpacity>
          <View className="flex-1 items-end">
            <GpsHeaderBanner {...{ status, locationStatus, isBackgroundActive, onRetry }} />
          </View>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={expanded ? "Show map" : "Expand live stats"}
            accessibilityState={{ expanded }} onPress={toggle} style={styles.toggle}>
            <Ionicons name={expanded ? "map-outline" : "expand-outline"} size={21} color={colors.ink} />
          </TouchableOpacity>
        </Animated.View>
        <View>
          <Animated.View aria-hidden={expanded} pointerEvents={expanded ? "none" : "auto"} style={compact}>
            <TouchableOpacity onPress={toggle} accessibilityRole="button" accessibilityHint="Expand live stats"
              style={styles.compact}>
              <Reading metric={metrics.time} size={29} />
              <Reading metric={metrics.motion} size={29} />
              <Reading metric={metrics.distance} size={29} />
            </TouchableOpacity>
          </Animated.View>
          <Animated.View aria-hidden={!expanded} pointerEvents="none" style={[styles.full, full]}>
            <FullScreenMetrics metrics={metrics} height={availableHeight} />
          </Animated.View>
        </View>
      </View>
    </ActionModal>
  )
}

const styles = StyleSheet.create({
  header: { height: HEADER_HEIGHT, flexDirection: "row", alignItems: "center", gap: 6 },
  sport: { height: 44, paddingHorizontal: 12, borderRadius: 22, flexDirection: "row", alignItems: "center", gap: 6 },
  toggle: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  full: { position: "absolute", left: 0, right: 0, top: 0 },
  compact: { height: COMPACT_HEIGHT - HEADER_HEIGHT - 20, flexDirection: "row", paddingTop: 6 },
})
