import { useCallback, useEffect, useRef, useState } from "react"
import {
  Dimensions,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  type TextStyle,
} from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import Animated, {
  Easing,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from "react-native-reanimated"
import { ThemeStatusBar } from "@/components/ui/shell/ThemeStatusBar"
import { useTheme } from "@/hooks/useTheme"

/** Window-space bounds of the collapsed stats bar, measured when it is tapped. */
export type MetricsBarRect = {
  x: number
  y: number
  width: number
  height: number
}

export type FullScreenMetricsProps = {
  visible: boolean
  onMinimize: () => void
  origin: MetricsBarRect | null
  formattedTime: string
  paceValue: string
  paceUnit: string
  distanceValue: string
  distanceUnit: string
  elevationValue: string
  elevationUnit: string
}

// Time and average pace are the two numbers that matter while moving, so they
// share one size. Distance and elevation are secondary and share a smaller one.
const HERO_TEXT: TextStyle = {
  fontSize: 76,
  lineHeight: 84,
  letterSpacing: -2.5,
  fontVariant: ["tabular-nums"],
}

const SECONDARY_TEXT: TextStyle = {
  fontSize: 38,
  lineHeight: 46,
  letterSpacing: -1,
  fontVariant: ["tabular-nums"],
}

const EXPAND_MS = 200
const COLLAPSE_MS = 260

function fallbackOrigin(width: number, height: number): MetricsBarRect {
  return { x: 16, y: height - 250, width: width - 32, height: 96 }
}

export default function FullScreenMetrics({
  visible,
  onMinimize,
  origin,
  formattedTime,
  paceValue,
  paceUnit,
  distanceValue,
  distanceUnit,
  elevationValue,
  elevationUnit,
}: FullScreenMetricsProps) {
  const insets = useSafeAreaInsets()
  const { colors } = useTheme()

  const { width: screenWidth, height: screenHeight } = Dimensions.get("screen")
  const progress = useSharedValue(0)
  const [isMounted, setIsMounted] = useState(visible)
  const hasOpened = useRef(false)
  const isMountedRef = useRef(false)
  const shouldExpand = useRef(false)

  const startRect = origin ?? fallbackOrigin(screenWidth, screenHeight)

  const runExpansion = useCallback(() => {
    // Snap to the bar's rect, then grow to full screen. Assigning `0` and then a
    // `withTiming` in the same frame races on the UI thread — the timing can
    // read the old value and finish instantly — so the reset is part of the
    // sequence instead.
    progress.value = withSequence(
      withTiming(0, { duration: 1 }),
      withTiming(1, {
        duration: EXPAND_MS,
        easing: Easing.inOut(Easing.cubic),
      }),
    )
  }, [progress])

  const handleUnmount = useCallback(() => {
    isMountedRef.current = false
    setIsMounted(false)
  }, [])

  useEffect(() => {
    if (visible) {
      hasOpened.current = true
      shouldExpand.current = true

      if (isMountedRef.current) {
        // Reopened while the collapse was still running: the modal is already
        // on screen, so there is no `onShow` to wait for.
        runExpansion()
      } else {
        isMountedRef.current = true
        setIsMounted(true)
        // Expansion starts in `onShow`, once the native modal is actually
        // visible. Starting it here would race the modal presentation and the
        // animation would finish before the first frame appeared.
      }
      return
    }

    shouldExpand.current = false
    if (!hasOpened.current) return

    progress.value = withTiming(0, {
      duration: COLLAPSE_MS,
      easing: Easing.in(Easing.cubic),
    }, (finished) => {
      if (finished) runOnJS(handleUnmount)()
    })
  }, [visible, progress, runExpansion, handleUnmount])

  const handleShow = () => {
    if (!shouldExpand.current) return
    runExpansion()
  }

  // The window itself morphs between the bar's rect and the full screen; the
  // contents are laid out at full size and clip inside it, fading in near the end.
  const windowStyle = useAnimatedStyle(() => ({
    left: interpolate(progress.value, [0, 1], [startRect.x, 0]),
    top: interpolate(progress.value, [0, 1], [startRect.y, 0]),
    width: interpolate(progress.value, [0, 1], [startRect.width, screenWidth]),
    height: interpolate(progress.value, [0, 1], [startRect.height, screenHeight]),
    borderRadius: interpolate(progress.value, [0, 1], [24, 0]),
  }))

  const contentStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.45, 1], [0, 0, 1]),
  }))

  return (
    <Modal
      visible={isMounted}
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onShow={handleShow}
      onRequestClose={onMinimize}
    >
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        <Animated.View
          style={[{ position: "absolute", overflow: "hidden" }, windowStyle]}
          className="bg-surface"
        >
          <Animated.View
            style={[{ width: screenWidth, height: screenHeight }, contentStyle]}
          >
            <Pressable
              onPress={onMinimize}
              accessibilityRole="button"
              accessibilityLabel="Minimise live stats"
              accessibilityHint="Returns to the map and recording controls"
              accessibilityViewIsModal
              style={{ width: screenWidth, height: screenHeight }}
              className="bg-page"
            >
              <ThemeStatusBar translucent backgroundColor="transparent" />

              <View
                style={{
                  paddingTop: Math.max(insets.top, 20),
                  paddingBottom: Math.max(insets.bottom, 20),
                }}
                className="flex-1 px-6"
              >
                <View className="items-center pt-8">
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.55}
                    className="text-ink font-black"
                    style={HERO_TEXT}
                  >
                    {formattedTime}
                  </Text>
                </View>

                <View className="flex-1 items-center justify-center">
                  <View className="flex-row items-baseline">
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.6}
                      className="text-ink font-black"
                      style={HERO_TEXT}
                    >
                      {paceValue}
                    </Text>
                    <Text className="ml-2 text-[22px] font-bold text-ink-muted">
                      {paceUnit}
                    </Text>
                  </View>
                  <Text className="mt-3 text-[11px] font-bold uppercase tracking-[1.8px] text-ink-muted">
                    Avg pace
                  </Text>
                </View>

                <View className="flex-row items-end pb-12">
                  <View className="flex-1 items-center">
                    <View className="flex-row items-baseline">
                      <Text
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.7}
                        className="text-ink font-black"
                        style={SECONDARY_TEXT}
                      >
                        {distanceValue}
                      </Text>
                      <Text className="ml-1.5 text-[16px] font-bold text-ink-muted">
                        {distanceUnit}
                      </Text>
                    </View>
                    <Text className="mt-2 text-[10px] font-bold uppercase tracking-[1.6px] text-ink-muted">
                      Distance
                    </Text>
                  </View>

                  <View className="h-12 w-px bg-line" />

                  <View className="flex-1 items-center">
                    <View className="flex-row items-baseline">
                      <Text
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.7}
                        className="text-ink font-black"
                        style={SECONDARY_TEXT}
                      >
                        {elevationValue}
                      </Text>
                      <Text className="ml-1.5 text-[16px] font-bold text-ink-muted">
                        {elevationUnit}
                      </Text>
                    </View>
                    <Text className="mt-2 text-[10px] font-bold uppercase tracking-[1.6px] text-ink-muted">
                      Elevation
                    </Text>
                  </View>
                </View>

                <View className="flex-row items-center justify-center gap-1.5 pb-1">
                  <Ionicons name="chevron-down" size={15} color={colors.inkMuted} />
                  <Text className="text-[11px] font-semibold tracking-wide text-ink-muted">
                    Tap anywhere to minimise
                  </Text>
                </View>
              </View>
            </Pressable>
          </Animated.View>
        </Animated.View>
      </View>
    </Modal>
  )
}
