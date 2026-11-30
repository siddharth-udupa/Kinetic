import { View, Text } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import type { LocationStatus } from "@/hooks/useActivityRecorder"
import { useTheme } from "@/hooks/useTheme"

export type GpsHeaderBannerProps = {
  status: "idle" | "recording" | "paused" | "finished"
  locationStatus?: LocationStatus
  isBackgroundActive: boolean
  canExpand?: boolean
}

/**
 * The status strip at the top of the live card. It is deliberately not a button:
 * the card around it handles the tap, so the athlete can hit anywhere on the bar
 * instead of aiming at a resize glyph.
 */
export default function GpsHeaderBanner({
  status,
  locationStatus = "acquired",
  isBackgroundActive,
  canExpand = false,
}: GpsHeaderBannerProps) {
  const { colors } = useTheme()

  // Each branch picks a whole variant, so plate, label and glyph stay on one hue.
  let bannerBg = "bg-success-soft"
  let textColor = "text-success-text"
  let iconName: keyof typeof Ionicons.glyphMap = "cellular"
  let iconColor = colors.success
  let statusText = "GPS Acquired"

  if (locationStatus === "disabled") {
    bannerBg = "bg-danger-soft"
    textColor = "text-danger-text"
    iconName = "warning-outline"
    iconColor = colors.danger
    statusText = "Location service off — tap to fix"
  } else if (locationStatus === "denied") {
    bannerBg = "bg-danger-soft"
    textColor = "text-danger-text"
    iconName = "alert-circle-outline"
    iconColor = colors.danger
    statusText = "Location permission needed — tap to fix"
  } else if (locationStatus === "acquiring") {
    bannerBg = "bg-warning-soft"
    textColor = "text-warning-text"
    iconName = "compass-outline"
    iconColor = colors.warning
    statusText = "Acquiring location…"
  } else if (status === "paused") {
    bannerBg = "bg-warning-soft"
    textColor = "text-warning-text"
    iconName = "pause-circle-outline"
    iconColor = colors.warning
    statusText = "Paused"
  } else if (status === "recording") {
    statusText = isBackgroundActive ? "Recording · background GPS" : "Recording"
    bannerBg = "bg-success-soft"
    textColor = "text-success-text"
    iconName = "radio-button-on"
    iconColor = colors.success
  } else if (status === "finished") {
    statusText = "Session finished"
  }

  return (
    <View className={`${bannerBg} flex-row items-center justify-between px-4 py-2.5`}>
      <View className="flex-1 flex-row items-center gap-2">
        <Ionicons name={iconName} size={14} color={iconColor} />
        <Text
          numberOfLines={1}
          className={`flex-1 text-[10px] font-bold uppercase tracking-[1.1px] ${textColor}`}
        >
          {statusText}
        </Text>
      </View>

      {canExpand ? (
        <View className="ml-2 flex-row items-center gap-1">
          <Text className={`text-[10px] font-semibold ${textColor}`}>Tap to expand</Text>
          <Ionicons name="chevron-up" size={14} color={iconColor} />
        </View>
      ) : null}
    </View>
  )
}
