import { Ionicons } from "@expo/vector-icons"
import type { PersonalSegment, SegmentAttempt } from "@repo/types"
import { type DistanceUnit, formatDurationShort } from "@repo/units"
import { ActivityIndicator, Pressable, View } from "react-native"
import { FeedText } from "@/components/FeedText"
import { feedSport } from "@/components/feedSport"
import { type ProfileScope, useProfilePages } from "@/hooks/useProfile"
import { useTheme } from "@/hooks/useTheme"
import { countLabel, dayLabel, distanceLabel } from "@/lib/progress"
import { ReadFailure, Stats, TextAction } from "./ProfileUI"
import { SegmentTrace } from "./SegmentTrace"

export function MoreRows({ result }: { result: {
  data?: { next: string | null }, loadingMore?: boolean, moreError?: boolean, loadMore: () => void
} }) {
  const { colors } = useTheme()
  if (!result.data?.next) return null
  return result.loadingMore ? <ActivityIndicator color={colors.accent} /> :
    <TextAction label={result.moreError ? "Retry loading more" : "Load more"} onPress={result.loadMore} />
}

export function SegmentRow({ item, unit, open }: {
  item: PersonalSegment, unit: DistanceUnit, open: () => void,
}) {
  const { colors } = useTheme()
  const { attempt, best, name, count } = item
  const time = formatDurationShort(attempt?.duration ?? best)
  const detail = attempt ? attempt.rank === 1 ? "Personal record" : `Rank ${attempt.rank} of ${count}` : countLabel(count)
  const distance = distanceLabel(item.distance, unit)
  const sport = feedSport(item.type).label
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${name}, ${sport}, ${distance}, ${time}, ${detail}`}
      onPress={open} className="flex-row items-center gap-3 border-b border-line py-4 active:opacity-60">
      <SegmentTrace trace={item.trace} compact />
      <View className="flex-1 gap-1">
        <FeedText weight="700" className="text-base tracking-tight text-ink">{name}</FeedText>
        <FeedText className="text-sm text-ink-secondary">{sport} · {distance}</FeedText>
        <View className="flex-row flex-wrap items-center gap-x-2">
          <FeedText weight="700" className="text-sm text-ink">{!attempt && "Best "}{time}</FeedText>
          <FeedText weight="500" className={attempt?.rank === 1 ? "text-sm text-accent-text" : "text-sm text-ink-secondary"}>
            {detail}
          </FeedText>
        </View>
        {attempt && <FeedText className="text-xs text-ink-secondary">
          {distanceLabel(attempt.startDistance, unit)} – {distanceLabel(attempt.endDistance, unit)}
        </FeedText>}
      </View>
      <Ionicons name="chevron-forward" size={17} color={colors.inkMuted} />
    </Pressable>
  )
}

export function SegmentResults({ scope, segment, unit, activityId, open, remove, confirming }: {
  scope: ProfileScope, segment: PersonalSegment, unit: DistanceUnit, activityId?: string,
  open: (id: string) => void, remove: () => void, confirming: boolean,
}) {
  const { colors } = useTheme()
  const results = useProfilePages<SegmentAttempt>(scope,
    `profile/segments/attempts?id=${segment.id}&timeZone=${encodeURIComponent(scope.zone)}`)
  const { data } = results
  if (confirming) return null
  return (
    <View className="gap-3">
      <SegmentTrace trace={segment.trace} />
      <Stats compact values={[
        { label: feedSport(segment.type).label, value: distanceLabel(segment.distance, unit) },
        { label: "Personal record", value: data?.items[0] ? formatDurationShort(data.items[0].duration) : "—" },
        { label: "Activities", value: data ? String(data.total) : "—" },
      ]} />
      <FeedText className="text-sm leading-5 text-ink-secondary">
        Your fastest pass per activity, including stops. GPS must follow the same path and direction.
      </FeedText>
      {results.error && <ReadFailure label="your times" {...results} />}
      {results.loading && !data && <ActivityIndicator color={colors.accent} />}
      <View>
        {data?.items.map(row => {
          const current = row.id === activityId
          return (
            <Pressable key={row.id} disabled={current} onPress={() => open(row.id)}
              accessibilityRole={current ? "text" : "link"} accessibilityHint={current ? undefined : "Open activity"}
              className="flex-row items-center gap-2.5 border-t border-line py-3 active:opacity-60">
              <View className="min-w-6 items-center">
                {row.rank === 1 ? <Ionicons name="medal" accessibilityLabel="Personal record" size={23} color={colors.warningText} /> :
                  <FeedText weight="600" className="text-base text-ink-secondary">{row.rank}</FeedText>}
              </View>
              <View className="flex-1 gap-1">
                <FeedText weight="600" className="text-base text-ink">{row.title}</FeedText>
                <FeedText className="text-xs text-ink-secondary">{row.uploadDate && "Uploaded "}{dayLabel(row.date)}</FeedText>
                <FeedText className="text-xs text-ink-secondary">
                  {distanceLabel(row.startDistance, unit)} – {distanceLabel(row.endDistance, unit)}
                </FeedText>
                {(current || row.id === segment.sourceId) && <FeedText weight="600" className="text-xs text-accent-text">
                  {current ? "This activity" : "Source activity"}
                </FeedText>}
              </View>
              <FeedText weight="700" className="text-base text-ink" style={{ fontVariant: ["tabular-nums"] }}>
                {formatDurationShort(row.duration)}
              </FeedText>
              {!current && <Ionicons name="chevron-forward" size={16} color={colors.inkMuted} />}
            </Pressable>
          )
        })}
        <MoreRows result={results} />
      </View>
      <Pressable accessibilityRole="button" onPress={remove}
        className="min-h-12 flex-row items-center justify-center gap-2 border-t border-line py-3 active:opacity-60">
        <Ionicons name="trash-outline" size={17} color={colors.dangerText} />
        <FeedText weight="600" className="text-sm text-danger-text">Delete segment</FeedText>
      </Pressable>
    </View>
  )
}
