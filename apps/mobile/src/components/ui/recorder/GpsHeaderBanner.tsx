import { Ionicons } from "@expo/vector-icons"
import { TouchableOpacity } from "@gorhom/bottom-sheet"
import { View } from "react-native"
import { FeedText } from "@/components/FeedText"
import type { LocationStatus, RecorderState } from "@/hooks/useActivityRecorder"
import { useTheme } from "@/hooks/useTheme"

export default function GpsHeaderBanner({ status, locationStatus, isBackgroundActive, onRetry }: {
  status: RecorderState
  locationStatus: LocationStatus
  isBackgroundActive: boolean
  onRetry: () => void
}) {
  const { colors } = useTheme()
  const unavailable = locationStatus === "denied" || locationStatus === "disabled"
  const paused = status === "paused"
  const waiting = locationStatus === "acquiring" || locationStatus === "weak"
  const recording = status === "recording"
  const color = unavailable ? colors.dangerText : paused || waiting ? colors.warningText : colors.successText
  const label = locationStatus === "denied" ? "Allow GPS"
    : locationStatus === "disabled" ? "GPS off"
    : paused ? "Paused"
    : locationStatus === "acquiring" ? "Finding GPS…"
    : locationStatus === "weak" ? "Weak GPS"
    : recording ? "Recording" : "GPS ready"

  const content = (
    <View className="flex-row items-center gap-1.5" accessible accessibilityLiveRegion="polite"
      accessibilityLabel={recording && isBackgroundActive ? `${label}, background tracking on` : label}>
      <Ionicons name={unavailable ? "refresh" : paused ? "pause-circle" : waiting || !recording ? "cellular" : "radio-button-on"}
        size={16} color={color} />
      <FeedText weight="600" numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 14, color, flexShrink: 1 }}>
        {label}
      </FeedText>
      {recording && isBackgroundActive && <Ionicons name="lock-closed-outline" size={14} color={color} />}
    </View>
  )
  return unavailable ? (
    <TouchableOpacity onPress={onRetry} accessibilityRole="button" accessibilityLabel="Retry location access"
      style={{ minHeight: 44, justifyContent: "center" }}>{content}</TouchableOpacity>
  ) : content
}
