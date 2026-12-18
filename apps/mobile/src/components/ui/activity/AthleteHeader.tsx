import { View, Text, Image, TouchableOpacity } from "react-native"
import { MaterialCommunityIcons } from "@expo/vector-icons"
import { useTheme } from "@/hooks/useTheme"
import type { ActivityTypes } from "@repo/types"

export type ActivityAthleteHeaderProps = {
  userName: string
  createdAt: string | Date
  activityType: ActivityTypes
  title?: string | null
  description?: string | null
  avatarUrl?: string
  location?: string | null
  startTime?: string | Date | null
  endTime?: string | Date | null
  onAddDescription?: () => void
}

function formatTime(value: string | Date | null | undefined) {
  if (!value) return ""
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ""

  return date.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  })
}

export default function ActivityAthleteHeader({
  userName,
  createdAt,
  activityType,
  title,
  description,
  avatarUrl,
  location,
  startTime,
  endTime,
  onAddDescription,
}: ActivityAthleteHeaderProps) {
  const { colors } = useTheme()
  const formattedDate = new Date(createdAt).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  })
  const startLabel = formatTime(startTime)
  const endLabel = formatTime(endTime)

  const getIconName = (type: ActivityTypes) => {
    switch (type) {
      case "ride":
        return "bike"
      case "hike":
        return "hiking"
      case "swim":
        return "swim"
      case "walk":
        return "walk"
      default:
        return "run"
    }
  }

  return (
    <View className="mb-5">
      <View className="flex-row items-center justify-between mb-5">
        <View className="flex-row items-center flex-1 mr-3">
          <View className="size-10 rounded-full bg-accent-soft items-center justify-center overflow-hidden">
            {avatarUrl ? <Image source={{ uri: avatarUrl }} className="w-full h-full" /> : (
              <Text className="font-black text-accent-text">{userName?.[0]?.toUpperCase() || "A"}</Text>
            )}
          </View>
          <View className="flex-1 justify-center ml-3">
            <Text className="text-activity-ink font-black text-base leading-tight mb-1">{userName}</Text>
            <Text className="text-activity-ink-muted text-xs leading-none">{formattedDate}</Text>
          </View>
        </View>

        <View className="py-2 flex-row items-center">
          <MaterialCommunityIcons name={getIconName(activityType)} size={15} color={colors.accent} />
          <Text className="text-accent-text font-bold text-sm capitalize ml-1.5 leading-none">
            {activityType}
          </Text>
        </View>
      </View>


      <Text className="text-activity-ink text-[30px] font-black tracking-[-0.5px] leading-9 mb-2">
        {title || "Untitled activity"}
      </Text>
      {description ? (
        <Text className="text-activity-ink-secondary text-sm mb-4 leading-6">{description}</Text>
      ) : onAddDescription ? (
        <TouchableOpacity onPress={onAddDescription} className="mb-4 self-start active:opacity-70">
          <Text className="text-activity-ink-muted text-xs italic bg-activity-card border border-activity-line px-3 py-2 rounded-lg leading-tight">
            + Add a description
          </Text>
        </TouchableOpacity>
      ) : null}

      <View className="flex-row items-center flex-wrap">
        {location ? (
          <View className="flex-row items-center max-w-full py-1 mr-4">
            <MaterialCommunityIcons name="map-marker-outline" size={14} color={colors.info} />
            <Text className="text-activity-ink-secondary shrink text-sm font-medium ml-1.5" numberOfLines={1}>
              {location}
            </Text>
          </View>
        ) : null}
        {startLabel ? (
          <View className="flex-row items-center max-w-full py-1 mr-4">
            <MaterialCommunityIcons name="clock-outline" size={14} color={colors.purpleText} />
            <Text className="text-activity-ink-secondary shrink text-sm font-medium ml-1.5">
              {startLabel}{endLabel ? ` – ${endLabel}` : ""}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  )
}
