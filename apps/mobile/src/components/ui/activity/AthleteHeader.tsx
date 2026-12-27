import { Image } from "expo-image"
import { View } from "react-native"
import { FeedText } from "@/components/FeedText"

export type ActivityAthleteHeaderProps = {
  userName: string
  avatarUrl?: string | null
  date: string | Date
}

export default function ActivityAthleteHeader({ userName, avatarUrl, date }: ActivityAthleteHeaderProps) {
  const day = new Date(date).toLocaleDateString(undefined, {
    weekday: "short", day: "numeric", month: "long", year: "numeric",
  })

  return (
    <View className="flex-row items-center gap-3">
      <View className="size-10 items-center justify-center overflow-hidden rounded-full bg-accent-soft">
        {avatarUrl ? (
          <Image source={{ uri: avatarUrl }} style={{ width: 40, height: 40 }} />
        ) : (
          <FeedText weight="700" className="text-base text-accent-text">{userName.trim()[0]?.toUpperCase() || "A"}</FeedText>
        )}
      </View>
      <View className="flex-1">
        <FeedText weight="700" className="text-base text-activity-ink">{userName || "Athlete"}</FeedText>
        <FeedText weight="500" className="text-[13px] leading-5 text-activity-ink-secondary">{day}</FeedText>
      </View>
    </View>
  )
}
