import { Ionicons as ExpoIonicons, MaterialCommunityIcons as ExpoMaterialCommunityIcons } from "@expo/vector-icons"
import type { ActivityCardType, PreferencesType } from "@repo/types"
import {
  formatDateAndTime,
  formatDurationShort,
  formatPace,
  metersToDistance,
  metersToElevation,
  mpsToSpeed,
} from "@repo/units"
import { useRouter } from "expo-router"
import { styled } from "nativewind"
import { useMemo } from "react"
import { Text, TouchableOpacity, View } from "react-native"
import type { User } from "@/lib/auth-client"
import ActivityMap from "./map/Map"

// v5 dropped the global `cssInterop` registration, so third-party components
// need a `styled` wrapper to take `className`. `styled` returns a new component
// rather than mutating the original, hence these local names.
const Ionicons = styled(ExpoIonicons)
const MaterialCommunityIcons = styled(ExpoMaterialCommunityIcons)

interface ActivityCardProps {
  showMap: boolean
  activity: ActivityCardType
  preferences: PreferencesType
  user: User
}

const getSportIcon = (type: string, size = 22) => {
  const normalized = type?.toLowerCase() || ""

  if (normalized.includes("walk")) {
    return <MaterialCommunityIcons name="walk" size={size} className="text-accent" />
  }
  if (normalized.includes("run")) {
    return (
      <MaterialCommunityIcons name="run" size={size} className="text-accent" />
    )
  }
  if (
    normalized.includes("ride") ||
    normalized.includes("cycle") ||
    normalized.includes("bike")
  ) {
    return (
      <MaterialCommunityIcons name="bike" size={size} className="text-accent" />
    )
  }
  if (normalized.includes("hike")) {
    return (
      <MaterialCommunityIcons
        name="hiking"
        size={size}
        className="text-accent"
      />
    )
  }
  if (normalized.includes("swim")) {
    return (
      <MaterialCommunityIcons name="swim" size={size} className="text-accent" />
    )
  }
  return (
    <MaterialCommunityIcons
      name="lightning-bolt"
      size={size}
      className="text-accent"
    />
  )
}

const getSportLabel = (type: string) => {
  const normalized = type?.toLowerCase() || ""
  if (normalized.includes("run")) return "Run"
  if (normalized.includes("walk")) return "Walk"
  if (
    normalized.includes("ride") ||
    normalized.includes("cycle") ||
    normalized.includes("bike")
  ) {
    return "Ride"
  }
  if (normalized.includes("hike")) return "Hike"
  if (normalized.includes("swim")) return "Swim"
  return "Activity"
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

  const isRunOrWalk = ["run", "walk", "hike"].some((type) =>
    activity.type?.toLowerCase().includes(type),
  )
  const isRide = ["ride", "cycle", "bike"].some((type) =>
    activity.type?.toLowerCase().includes(type),
  )

  const distanceVal = metersToDistance(
    activity.distance,
    preferences?.distanceUnit,
  )
  const distanceUnitLabel =
    preferences?.distanceUnit === "imperial" ? "mi" : "km"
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

  const stats = useMemo(
    () => [
      { label: "Distance", value: `${distanceVal} ${distanceUnitLabel}` },
      { label: secondaryStatLabel, value: secondaryStatValue },
      { label: "Moving time", value: durationStr },
    ],
    [
      distanceVal,
      distanceUnitLabel,
      durationStr,
      secondaryStatLabel,
      secondaryStatValue,
    ],
  )

  const handlePressCard = () => {
    if (activity.activityId) {
      router.push(`/activities/${activity.activityId}`)
    }
  }

  return (
    <TouchableOpacity
      onPress={handlePressCard}
      activeOpacity={0.8}
      accessibilityRole="button"
      className="w-full max-w-[680px] self-center bg-surface mb-3 border-t border-line"
    >
      <View className="px-5 pt-5">
        <View className="flex-row items-center gap-2">
          {getSportIcon(activity.type, 19)}
          <Text className="font-bold text-accent-text">{getSportLabel(activity.type)}</Text>
          <Text className="flex-1 text-xs text-ink-secondary text-right">{formattedDate} at {formattedTime}</Text>
        </View>
        <Text className="mt-2 text-[25px] leading-8 tracking-tight font-black text-ink">
          {activity.title || "Untitled activity"}
        </Text>
        {activity.description ? (
          <Text numberOfLines={4} className="mt-1 text-sm leading-5 text-ink-secondary">{activity.description}</Text>
        ) : null}
        {activity.location ? (
          <View className="flex-row items-center mt-3.5">
            <Ionicons
              name="location-outline"
              size={15}
              className="text-ink-muted"
            />
            <Text
              numberOfLines={1}
              className="flex-1 text-xs leading-4 font-medium text-ink-muted ml-1.5"
            >
              {activity.location}
            </Text>
          </View>
        ) : null}
      </View>
      {activity.encodedPolyline ? (
        <View pointerEvents="none" className="h-52 mt-4 bg-surface-muted">
          {showMap && <ActivityMap encodedPolyline={activity.encodedPolyline} isStatic style={{ width: "100%", height: "100%" }} />}
        </View>
      ) : null}
      <View className="flex-row gap-2 px-5 py-5">
        {stats.map(stat => (
          <View key={stat.label} className="flex-1">
            <Text className="text-xs font-medium text-ink-secondary">{stat.label}</Text>
            <Text numberOfLines={1} adjustsFontSizeToFit className="mt-1 text-xl tracking-tight font-extrabold text-ink">
              {stat.value}
            </Text>
          </View>
        ))}
      </View>
      <View className="mx-5 flex-row items-center gap-2 border-t border-line py-3">
        <Ionicons name="person-circle-outline" size={19} className="text-ink-muted" />
        <Text numberOfLines={1} className="flex-1 text-sm text-ink-secondary">{user.name || "Athlete"}</Text>
        <Text className="font-semibold text-accent-text">View details</Text>
        <Ionicons name="chevron-forward" size={16} className="text-accent-text" />
      </View>
    </TouchableOpacity>
  )
}
