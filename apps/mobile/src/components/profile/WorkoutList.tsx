import { Ionicons } from "@expo/vector-icons"
import type { ProfileHistory } from "@repo/types"
import type { DistanceUnit } from "@repo/units"
import { ActivityIndicator, Pressable, View } from "react-native"
import { FeedText } from "@/components/FeedText"
import { feedSport } from "@/components/feedSport"
import { type ProfileScope, useProfilePages } from "@/hooks/useProfile"
import { useTheme } from "@/hooks/useTheme"
import { distanceLabel } from "@/lib/progress"
import { ReadFailure, TextAction } from "./ProfileUI"

export function MoreRows({ result }: { result: {
  data?: { next: string | null }, loadingMore?: boolean, moreError?: boolean, loadMore: () => void
} }) {
  const { colors } = useTheme()
  if (!result.data?.next) return null
  return result.loadingMore ? <ActivityIndicator color={colors.accent} /> :
    <TextAction label={result.moreError ? "Retry loading more" : "Load more"} onPress={result.loadMore} />
}

export function WorkoutList({ scope, unit, choose, query, message, empty }: {
  scope: ProfileScope, unit: DistanceUnit, choose: (id: string) => void,
  query: string, message?: string, empty: string
}) {
  const { colors } = useTheme()
  const result = useProfilePages<ProfileHistory["items"][number]>(scope, `profile/activities?${query}`)
  return (
    <View className="gap-2">
      {message && <FeedText className="pb-2 text-sm leading-5 text-ink-secondary">{message}</FeedText>}
      {result.error && <ReadFailure label="workouts" {...result} />}
      {result.loading && !result.data && <ActivityIndicator color={colors.accent} />}
      {result.data?.items.length === 0 && <FeedText weight="600" className="pb-5 text-base leading-6 text-ink">
        {empty}
      </FeedText>}
      {result.data?.items.map(row => (
        <Pressable key={row.id} accessibilityRole="button" onPress={() => choose(row.id)}
          className="flex-row items-center gap-3 border-t border-line py-3 active:opacity-60">
          <View className="flex-1 gap-1">
            <FeedText weight="600" className="text-base text-ink">{row.title}</FeedText>
            <FeedText className="text-sm text-ink-secondary">
              {feedSport(row.type).label} · {distanceLabel(row.distance, unit)} · {row.uploadDate && "Uploaded "}
              {new Date(`${row.started.slice(0, 23)}Z`).toLocaleDateString("en", { day: "numeric", month: "short", year: "numeric" })}
            </FeedText>
          </View>
          <Ionicons name="chevron-forward" color={colors.inkMuted} size={17} />
        </Pressable>
      ))}
      <MoreRows result={result} />
    </View>
  )
}
