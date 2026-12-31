import { Ionicons } from "@expo/vector-icons"
import type { ActivityDetailsType, PersonalRecord, PreferencesType } from "@repo/types"
import { formatPace, mpsToSpeed } from "@repo/units"
import { ActivityIndicator, View } from "react-native"
import { FeedText } from "@/components/FeedText"
import { ReadFailure } from "@/components/profile/ProfileUI"
import { useProfileData, useProfileScope } from "@/hooks/useProfile"
import { useTheme } from "@/hooks/useTheme"
import { DEFAULT_PREFERENCES } from "@/lib/preferencesStore"
import { distanceLabel } from "@/lib/progress"
import { recordLabel, recordValue } from "@/lib/records"

function TimedSection({ row, preferences, total }: {
  row: PersonalRecord, preferences: PreferencesType, total: number
}) {
  const { distance, startDistance, value: seconds } = row
  const end = startDistance + distance
  const scale = Math.max(total, end)
  const label = (metres: number) => distanceLabel(metres, preferences.distanceUnit)
  const pace = row.type === "ride"
    ? `${mpsToSpeed(distance / seconds, preferences.speedUnit)} ${preferences.speedUnit}`
    : formatPace(seconds, distance, preferences.paceUnit)
  return (
    <View className="mt-2 gap-1.5">
      <View className="h-1.5 overflow-hidden rounded-full bg-activity-line" aria-hidden>
        <View className="h-full rounded-full bg-accent"
          style={{ marginLeft: `${100 * startDistance / scale}%`, width: `${100 * distance / scale}%` }} />
      </View>
      <View className="flex-row flex-wrap items-center justify-between gap-1">
        <FeedText className="text-xs text-activity-ink-secondary">{label(startDistance)} – {label(end)}</FeedText>
        <FeedText weight="600" className="text-xs text-activity-ink-secondary">{pace}</FeedText>
      </View>
    </View>
  )
}

export function BestEffortsTab({ data, userId }: { data: ActivityDetailsType, userId: string }) {
  const { colors } = useTheme()
  const scope = useProfileScope(userId, true)
  const records = useProfileData<PersonalRecord[]>(scope,
    `profile/records?activityId=${encodeURIComponent(data.activityId)}&timeZone=${encodeURIComponent(scope.zone)}`)
  const rows = records.data ?? []
  const preferences = data.user.preferences ?? DEFAULT_PREFERENCES
  const timed = rows.filter(row => row.kind === "timed")
  return (
    <View className="gap-3 pt-5">
      {records.loading && !records.data && <ActivityIndicator color={colors.accent} />}
      {records.error && <ReadFailure label="best efforts" {...records} />}
      {records.data && <>
        <FeedText weight="700" className="text-lg text-activity-ink">Your all-time rankings</FeedText>
        {[...timed, ...rows.filter(row => row.kind !== "timed")].map(row => (
          <View key={`${row.kind}/${row.distance}`} className="rounded-2xl bg-activity-card px-4 py-3">
            <View className="flex-row flex-wrap items-center justify-between gap-2">
              <View className="flex-1">
                <FeedText weight="700" className="text-base text-activity-ink">{recordLabel(row)}</FeedText>
                <View className="mt-0.5 flex-row items-center gap-1">
                  {row.rank === 1 && <Ionicons name="medal" size={15} color={colors.warningText} />}
                  <FeedText weight="600" className={row.rank === 1 ? "shrink text-xs text-warning-text" : "text-xs text-activity-ink-secondary"}>
                    {row.rank === 1 ? "Personal record" : `Rank ${row.rank}`}
                  </FeedText>
                </View>
              </View>
              <FeedText weight="700" className="max-w-[48%] text-right text-xl text-activity-ink"
                style={{ fontVariant: ["tabular-nums"] }}>{recordValue(row, preferences)}</FeedText>
            </View>
            {row.kind === "timed" && <TimedSection row={row} preferences={preferences} total={data.distance} />}
          </View>
        ))}
        <FeedText className="text-sm leading-5 text-activity-ink-secondary">
          {timed.length ? "The line shows where each fastest section falls along this activity. Stops within a section count toward its time."
            : "No qualifying timed sections. They require enough continuous GPS with reliable timestamps. Manual and older entries only contribute distance and climbing."}
        </FeedText>
      </>}
    </View>
  )
}
