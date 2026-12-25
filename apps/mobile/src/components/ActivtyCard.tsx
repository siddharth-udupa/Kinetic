import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons"
import { Image } from "expo-image"
import type { ActivityCardType, PreferencesType } from "@repo/types"
import {
  distanceUnitLabel,
  formatDateAndTime,
  formatDurationShort,
  formatPace,
  metersToDistance,
  metersToElevation,
  mpsToSpeed,
} from "@repo/units"
import { useRouter } from "expo-router"
import { TouchableOpacity, useWindowDimensions, View } from "react-native"
import { useTheme } from "@/hooks/useTheme"
import type { User } from "@/lib/auth-client"
import { FeedText } from "./FeedText"
import { feedSport } from "./feedSport"
import ActivityMap from "./map/Map"

interface ActivityCardProps {
  showMap: boolean
  activity: ActivityCardType
  preferences: PreferencesType
  user: User
}

export default function ActivityCard({
  activity,
  showMap,
  preferences,
  user,
}: ActivityCardProps) {
  const router = useRouter()

  const { date: formattedDate, time: formattedTime } = formatDateAndTime(
    activity.createdAt,
    preferences?.timeFormat,
  )

  const { colors } = useTheme()
  const { width, fontScale } = useWindowDimensions()
  const showMetricIcons = width >= 380 * fontScale
  const sport = feedSport(activity.type)
  const isRunOrWalk = ["Run", "Walk", "Hike"].includes(sport.label)
  const isRide = sport.label === "Ride"

  const distanceVal = metersToDistance(
    activity.distance,
    preferences?.distanceUnit,
  )
  const durationStr = formatDurationShort(activity.duration)

  let elevation = { label: "Elev gain", value: activity.elevationGain }
  if (activity.elevationLoss > activity.elevationGain) {
    elevation = { label: "Elev loss", value: activity.elevationLoss }
  }

  let secondaryStatLabel = elevation.label
  let secondaryStatValue = `${metersToElevation(elevation.value, preferences?.elevationUnit)} ${
    preferences?.elevationUnit === "feet" ? "ft" : "m"
  }`

  if (isRunOrWalk && activity.distance > 0) {
    secondaryStatLabel = "Avg pace"
    secondaryStatValue = formatPace(
      activity.duration,
      activity.distance,
      preferences?.paceUnit ?? "min/km",
    )
  } else if (isRide && activity.distance > 0 && activity.duration > 0) {
    secondaryStatLabel = "Avg speed"
    const averageMps = activity.distance / activity.duration
    const speedValue = mpsToSpeed(averageMps, preferences?.speedUnit ?? "km/h")
    const speedUnit =
      preferences?.speedUnit === "mph"
        ? "mph"
        : preferences?.speedUnit === "m/s"
          ? "m/s"
          : "km/h"
    secondaryStatValue = `${speedValue} ${speedUnit}`
  }

  const stats = [
    { label: "Distance", value: `${distanceVal} ${distanceUnitLabel(preferences.distanceUnit)}`, icon: "map-marker-distance" },
    { label: secondaryStatLabel, value: secondaryStatValue, icon: "speedometer" },
    { label: "Moving time", value: durationStr, icon: "timer-outline" },
  ] as const

  return (
    <View className="w-full max-w-[680px] self-center px-3 mb-4">
      <TouchableOpacity
        onPress={() => router.push(`/activities/${activity.activityId}`)}
        activeOpacity={0.8}
        accessibilityRole="link"
        className="overflow-hidden rounded-2xl border border-line bg-surface"
      >
        <View className="p-4">
          <View className="flex-row items-center gap-3">
            <View className="size-10 items-center justify-center overflow-hidden rounded-full bg-surface-muted">
              {user.image ? (
                <Image source={user.image} style={{ width: 40, height: 40 }} />
              ) : (
                <Ionicons name="person-outline" size={20} color={colors.inkMuted} />
              )}
            </View>
            <View className="flex-1">
              <FeedText weight="700" numberOfLines={1} className="text-[15px] tracking-tight text-ink">
                {user.name || "User"}
              </FeedText>
              <View className="mt-0.5 flex-row items-center gap-1.5">
                <Ionicons name="calendar-outline" size={14} color={colors.inkMuted} />
                <FeedText weight="500" className="flex-1 text-xs text-ink-muted">
                  {formattedDate} · {formattedTime}
                </FeedText>
              </View>
            </View>
            <View className="size-10 items-center justify-center rounded-xl border border-accent-soft bg-accent-soft">
              <MaterialCommunityIcons name={sport.icon} size={22} color={colors.accent} />
            </View>
          </View>
          <FeedText weight="600" className="mt-4 text-sm text-accent-text">{sport.label}</FeedText>
          <FeedText weight="800" className="mt-1 text-[19px] leading-6 tracking-[-0.57px] text-ink">
            {activity.title || "Untitled activity"}
          </FeedText>
          {activity.description ? (
            <FeedText numberOfLines={3} className="mt-2 text-[13px] leading-5 text-ink-secondary">
              {activity.description}
            </FeedText>
          ) : null}
          <View className="mt-4 flex-row py-3">
            {stats.map(({ label, value, icon }, index) => (
              <View key={label} className={index ? "flex-1 border-l border-line-strong px-1.5" : "flex-1 pl-1 pr-2"}>
                <View className="flex-row items-center gap-1">
                  {showMetricIcons && <MaterialCommunityIcons name={icon} size={14} color={colors.inkMuted} />}
                  <FeedText weight="500" className="shrink text-xs text-ink-muted">{label}</FeedText>
                </View>
                <FeedText weight="800" numberOfLines={1} adjustsFontSizeToFit style={{ fontVariant: ["tabular-nums"] }}
                  className="mt-1 text-[15px] tracking-[-0.45px] text-ink">
                  {value}
                </FeedText>
              </View>
            ))}
          </View>
          {activity.location ? (
            <View className="mt-3 flex-row items-center gap-1.5">
              <Ionicons name="location-outline" size={14} color={colors.inkMuted} />
              <FeedText weight="500" numberOfLines={1} className="flex-1 text-xs text-ink-muted">{activity.location}</FeedText>
            </View>
          ) : null}
        </View>
        {activity.encodedPolyline ? (
          <View pointerEvents="none" className="mx-3 mb-3 h-56 overflow-hidden rounded-xl border border-line bg-surface-muted">
            {showMap && <ActivityMap encodedPolyline={activity.encodedPolyline} isStatic style={{ width: "100%", height: "100%" }} />}
          </View>
        ) : null}
      </TouchableOpacity>
    </View>
  )
}
