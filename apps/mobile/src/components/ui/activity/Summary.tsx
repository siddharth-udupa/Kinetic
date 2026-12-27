import { MaterialCommunityIcons } from "@expo/vector-icons"
import { useBottomSheet } from "@gorhom/bottom-sheet"
import type { ActivityDetailsType } from "@repo/types"
import { useWindowDimensions, View } from "react-native"
import Animated, { Extrapolation, interpolate, useAnimatedStyle, useDerivedValue } from "react-native-reanimated"
import { FeedText } from "@/components/FeedText"
import { feedSport } from "@/components/feedSport"
import { HeaderIconButton } from "@/components/ui/shell/Navigation"
import { useTheme } from "@/hooks/useTheme"
import type { ActivityMetrics } from "@/lib/activityMetrics"

function Metric({ label, value, unit, size }: {
  label: string
  value: string
  unit?: string
  size?: number
}) {
  return (
    <View accessible className="flex-1">
      <FeedText weight="500" className="text-[13px] leading-[18px] text-activity-ink-secondary">{label}</FeedText>
      <FeedText weight={size ? "800" : "700"} numberOfLines={1} adjustsFontSizeToFit
        style={[{ fontVariant: ["tabular-nums"], includeFontPadding: false }, size ? { fontSize: size } : undefined]}
        className={size
          ? "leading-[43px] tracking-[-1.5px] text-activity-ink"
          : "text-[21px] leading-7 tracking-[-0.5px] text-activity-ink"}>
        {value}
        {unit && <FeedText weight="600" className="text-lg tracking-normal text-activity-ink-secondary"> {unit}</FeedText>}
      </FeedText>
    </View>
  )
}

export default function ActivitySummary({ data, metrics, expanded, collapsed, peekHeight, showFullTitle, onToggle }: {
  data: ActivityDetailsType
  metrics: ActivityMetrics
  expanded: boolean
  collapsed: boolean
  peekHeight: number
  showFullTitle: boolean
  onToggle?: () => void
}) {
  const { colors } = useTheme()
  const { width, fontScale } = useWindowDimensions()
  const { animatedIndex } = useBottomSheet()
  const sport = feedSport(data.type)
  const longest = Math.max(metrics.duration.length, metrics.distance.length + 1.5)
  const size = Math.min(36, Math.floor((width - 56) / (longest * 1.15)))
  // In the map's largest view, keep whole rows above the system gesture area.
  const hideTitle = !!onToggle && peekHeight < 80 + 66 * fontScale
  const hideSecondary = !!onToggle && peekHeight < 96 + 108 * fontScale
  const visibility = useDerivedValue(() => interpolate(animatedIndex.value, [0, 0.35], [0, 1], Extrapolation.CLAMP))
  const titleStyle = useAnimatedStyle(() => ({
    opacity: hideTitle ? visibility.value : 1,
    marginTop: hideTitle ? -44 * (1 - visibility.value) : 0,
  }))
  const secondaryStyle = useAnimatedStyle(() => ({ opacity: hideSecondary ? visibility.value : 1 }))

  return (
    <View className="overflow-hidden pb-3">
      <Animated.View style={titleStyle} aria-hidden={collapsed && hideTitle}
        className="min-h-11 flex-row items-center gap-2">
        <MaterialCommunityIcons name={sport.icon} size={25} color={colors.accent} accessibilityLabel={sport.label} />
        <FeedText weight="700" accessibilityRole="header" numberOfLines={expanded && showFullTitle ? undefined : 1}
          className="flex-1 py-1 text-[22px] leading-7 tracking-[-0.65px] text-activity-ink">
          {data.title.trim() || sport.label}
        </FeedText>
        {onToggle && (
          <View className="-mr-2">
            <HeaderIconButton icon={expanded ? "map-outline" : "chevron-up"}
              label={expanded ? "Show map" : "Expand activity details"} onPress={onToggle} />
          </View>
        )}
      </Animated.View>
      <View className="mt-1 flex-row gap-4">
        <Metric size={size} label="Distance" value={metrics.distance} unit={metrics.distanceUnit} />
        <Metric size={size} label="Duration" value={metrics.duration} />
      </View>
      <Animated.View style={secondaryStyle} aria-hidden={collapsed && hideSecondary} className="mt-3 flex-row gap-4">
        <Metric {...metrics.primary} />
        <Metric label="Elevation gain" value={metrics.gain} />
      </Animated.View>
    </View>
  )
}
