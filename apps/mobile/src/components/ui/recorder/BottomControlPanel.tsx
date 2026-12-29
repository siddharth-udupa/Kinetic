import { Ionicons } from "@expo/vector-icons"
import type { ActivityTypes } from "@repo/types"
import { ActivityIndicator, Pressable, View } from "react-native"
import Animated, {
  FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming,
} from "react-native-reanimated"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { FeedText } from "@/components/FeedText"
import { feedSport } from "@/components/feedSport"
import type { RecorderState } from "@/hooks/useActivityRecorder"
import { useTheme } from "@/hooks/useTheme"

function Control({ label, icon, busy, onPress, secondary = false }: {
  label: string
  icon: "play" | "pause" | "stop"
  busy: boolean
  onPress: () => void
  secondary?: boolean
}) {
  const { colors } = useTheme()
  const reduced = useReducedMotion()
  const scale = useSharedValue(1)
  const pressStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }))
  const color = secondary ? colors.inkInverse : colors.onAccent

  return (
    <Animated.View style={[{ flex: 1 }, pressStyle]}>
      <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={busy}
        accessibilityState={{ disabled: busy, busy }}
        onPressIn={() => { scale.value = withTiming(0.97, { duration: 80 }) }}
        onPressOut={() => { scale.value = withSpring(1, { damping: 20, stiffness: 320 }) }}
        onPress={onPress}
        className={`h-16 items-center justify-center rounded-full px-3 ${secondary ? "bg-ink" : "bg-accent"}`}>
        <Animated.View key={label} entering={reduced ? undefined : FadeIn.duration(160)}
          style={{ flexDirection: "row", alignItems: "center", gap: 9 }}>
          {busy && !secondary
            ? <ActivityIndicator color={color} />
            : <Ionicons name={icon} size={22} color={color} />}
          <FeedText weight="700" numberOfLines={1} adjustsFontSizeToFit
            style={{ color, fontSize: 19, letterSpacing: -0.5, flexShrink: 1 }}>
            {label}
          </FeedText>
        </Animated.View>
      </Pressable>
    </Animated.View>
  )
}

export default function BottomControlPanel({ status, activityType, busy, onStart, onPause, onResume, onFinish }: {
  status: RecorderState
  activityType: ActivityTypes
  busy: boolean
  onStart: () => void
  onPause: () => void
  onResume: () => void
  onFinish: () => void
}) {
  const insets = useSafeAreaInsets()
  const paused = status === "paused"
  const recording = status === "recording"
  return (
    <View className="flex-row gap-3 bg-surface pt-3" style={{
      paddingLeft: insets.left + 18, paddingRight: insets.right + 18, paddingBottom: insets.bottom + 16,
    }}>
      <Control label={recording ? "Pause" : paused ? "Resume" : `Start ${feedSport(activityType).label.toLowerCase()}`}
        icon={recording ? "pause" : "play"} busy={busy}
        onPress={recording ? onPause : paused ? onResume : onStart} />
      {paused && <Control secondary label="Finish" icon="stop" busy={busy} onPress={onFinish} />}
    </View>
  )
}
