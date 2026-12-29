import { Ionicons } from "@expo/vector-icons"
import type { ActivityDetailsType } from "@repo/types"
import { formatDateAndTime } from "@repo/units"
import { View } from "react-native"
import { FeedText } from "@/components/FeedText"
import { useAthlete } from "@/components/profile/AthleteProvider"
import { useTheme } from "@/hooks/useTheme"
import type { ActivityMetrics } from "@/lib/activityMetrics"
import ActivityAthleteHeader from "./AthleteHeader"
import { EffortRating } from "./EffortRating"
import { ActivityPhotos } from "./ActivityPhotos"
import { ActivityGear } from "./ActivityGear"

export type ActivityOverviewTabProps = {
  data: ActivityDetailsType, metrics: ActivityMetrics, userId: string, openPhoto: (id: string) => void
  initialGearRevision: string
}

export default function ActivityOverviewTab({ data, metrics, userId, openPhoto, initialGearRevision }: ActivityOverviewTabProps) {
  const { colors } = useTheme()
  const { user: athlete } = useAthlete()
  const { user, startTime, endTime, description, location } = data
  const timeFormat = user.preferences?.timeFormat
  const start = formatDateAndTime(startTime, timeFormat)
  const finish = formatDateAndTime(endTime, timeFormat)
  const rows = [
    metrics.secondary,
    { label: "Max speed", value: metrics.maxSpeed },
    { label: "Elevation loss", value: metrics.loss },
  ]

  return (
    <View className="gap-5 pt-5">
      <ActivityAthleteHeader userName={athlete.name} avatarUrl={athlete.image} date={startTime ?? data.createdAt} />
      {data.duration > 0 && <EffortRating userId={userId} activityId={data.activityId} />}
      <ActivityGear data={data} initialRevision={initialGearRevision} />
      {description?.trim() && (
        <FeedText className="text-[15px] leading-[23px] text-activity-ink">{description.trim()}</FeedText>
      )}
      {location?.trim() && (
        <View className="flex-row items-start gap-2">
          <Ionicons name="location-outline" size={18} color={colors.activityInkSecondary} />
          <FeedText weight="500" className="flex-1 text-sm text-activity-ink-secondary">{location.trim()}</FeedText>
        </View>
      )}
      <ActivityPhotos activityId={data.activityId} open={openPhoto} />

      {(start.time || finish.time) && (
        <View className="flex-row items-start gap-3 rounded-2xl bg-activity-page p-4">
          {start.time && (
            <View className="flex-1 gap-1">
              <View className="flex-row items-center gap-1.5">
                <Ionicons name="play" size={13} color={colors.successText} />
                <FeedText weight="500" className="shrink text-[13px] text-activity-ink-secondary">Started</FeedText>
              </View>
              <FeedText weight="700" className="text-lg text-activity-ink">{start.time}</FeedText>
            </View>
          )}
          {finish.time && (
            <View className="flex-1 items-end gap-1">
              <View className="flex-row items-center gap-1.5">
                <Ionicons name="flag" size={13} color={colors.activityInk} />
                <FeedText weight="500" className="shrink text-[13px] text-activity-ink-secondary">Finished</FeedText>
              </View>
              <FeedText weight="700" className="text-lg text-activity-ink">{finish.time}</FeedText>
              {start.date && start.date !== finish.date && (
                <FeedText className="text-xs text-activity-ink-secondary">{finish.date}</FeedText>
              )}
            </View>
          )}
        </View>
      )}

      <View>
        {rows.map(({ label, value }) => (
          <View key={label} className="min-h-14 flex-row items-center gap-3 border-b border-activity-line py-3">
            <FeedText weight="500" className="flex-1 text-[15px] text-activity-ink-secondary">{label}</FeedText>
            <FeedText weight="700" className="shrink text-right text-base text-activity-ink">{value}</FeedText>
          </View>
        ))}
      </View>
    </View>
  )
}
