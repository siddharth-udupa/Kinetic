import { Ionicons } from "@expo/vector-icons"
import type { PreferencesType, ProfileStatistics } from "@repo/types"
import { useState } from "react"
import { Pressable, ScrollView, View } from "react-native"
import Animated, { useReducedMotion } from "react-native-reanimated"
import { FeedText } from "@/components/FeedText"
import { ActionModal } from "@/components/ui/ActionModal"
import { Loading, Metrics, Skeleton } from "@/components/ui/loading/Skeleton"
import { type ProfileScope, useProfileData } from "@/hooks/useProfile"
import { useTheme } from "@/hooks/useTheme"
import {
  countLabel, distanceLabel, type HistoryFilter, monthLabel, monthName, type SportFilter, statisticsCalendar,
} from "@/lib/progress"
import { formatGain, formatTime, ReadFailure, SportChips, Stats, TextAction } from "./ProfileUI"

type Summary = ReturnType<typeof statisticsCalendar>["year"]

function Totals({ totals, preferences }: { totals: Summary, preferences: PreferencesType }) {
  return (
    <View className="gap-1.5 pb-4 pt-2">
      <Stats compact values={[
        { label: "Distance", value: distanceLabel(totals.distance, preferences.distanceUnit) },
        { label: "Time", value: totals.count && !totals.timed ? "—" : formatTime(totals.duration) },
        { label: "Recorded gain", value: formatGain(totals.gain, preferences) },
      ]} />
      {totals.timed < totals.count && <FeedText className="text-xs text-ink-secondary">
        {totals.timed ? `Time from ${totals.timed} of ${totals.count} activities` : "Time unavailable"}
      </FeedText>}
    </View>
  )
}

function Breakdown({ data, preferences, sport, openHistory, select }: {
  data: ProfileStatistics, preferences: PreferencesType, sport: SportFilter,
  openHistory: (filter: HistoryFilter) => void, select: (year?: string) => void
}) {
  const { colors } = useTheme()
  const reduced = useReducedMotion()
  const { year, months, lifetime } = statisticsCalendar(data, sport)
  const peak = Math.max(1, ...months.map(row => row.distance))
  const current = data.year === data.currentMonth.slice(0, 4)
  return (
    <>
      <View className="flex-row flex-wrap items-center justify-between gap-x-2 pt-2">
        <View className="min-w-28 flex-1" accessibilityLiveRegion="polite">
          <FeedText weight="700" accessibilityRole="header" className="text-xl tracking-tight text-ink">
            {data.year}{current ? " so far" : ""}
          </FeedText>
          <FeedText className="text-sm text-ink-secondary">{countLabel(year.count, sport)}</FeedText>
        </View>
        {!current && <TextAction label="This year" onPress={() => select()} />}
        <View className="flex-row">
          {([data.previousYear, data.nextYear] as const).map((value, i) => (
            <Pressable key={i ? "next" : "previous"} accessibilityRole="button"
              accessibilityLabel={value ? `Show ${value}` : i ? "Next year" : "Previous year"}
              accessibilityState={{ disabled: !value }} disabled={!value} onPress={() => value && select(value)}
              className="size-11 items-center justify-center rounded-full active:bg-surface-muted">
              <Ionicons name={i ? "chevron-forward" : "chevron-back"} size={21} color={value ? colors.ink : colors.inkDisabled} />
            </Pressable>
          ))}
        </View>
      </View>
      <Totals totals={year} preferences={preferences} />
      {year.count > 0 ? (
        <View className="border-t border-line pb-3">
          <FeedText weight="600" className="pb-1 pt-3 text-sm text-ink-secondary">Distance by month</FeedText>
          {months.map(({ month, count, distance }) => {
            const label = distanceLabel(distance, preferences.distanceUnit)
            return (
              <Pressable key={month} disabled={!count} accessibilityRole={count ? "button" : "text"}
                accessibilityLabel={`${monthLabel(month)}, ${countLabel(count, sport)}, ${label}`}
                accessibilityHint={count ? "Open activities for this month" : undefined}
                onPress={() => openHistory({ month, sport })}
                className="min-h-12 flex-row items-center gap-2.5 py-1.5 active:opacity-60">
                <FeedText weight="600" className="min-w-9 text-sm text-ink">{monthName(month)}</FeedText>
                <View className="flex-1 gap-1.5">
                  <View className="flex-row flex-wrap items-center justify-between gap-x-2">
                    <FeedText className="text-xs text-ink-secondary">{countLabel(count, sport)}</FeedText>
                    {!!count && <FeedText weight="600" className="text-sm text-ink"
                      style={{ fontVariant: ["tabular-nums"] }}>{label}</FeedText>}
                  </View>
                  <View className="h-1.5 overflow-hidden rounded-full bg-surface-muted">
                    <Animated.View className="h-full rounded-full bg-chart-line" style={{
                      width: `${distance / peak * 100}%`, transitionProperty: "width",
                      transitionTimingFunction: "ease-out", transitionDuration: reduced ? 0 : 190,
                    }} />
                  </View>
                </View>
                <View className="w-4">
                  {!!count && <Ionicons name="chevron-forward" size={15} color={colors.inkMuted} />}
                </View>
              </Pressable>
            )
          })}
        </View>
      ) : (
        <FeedText className="border-t border-line py-5 text-sm text-ink-secondary">
          {lifetime.count ? `No ${countLabel(0, sport).slice(2)} in ${data.year}. Try another year.`
            : `No ${countLabel(0, sport).slice(2)} yet. Record or log one to see monthly distances.`}
        </FeedText>
      )}
      <View className="border-t border-line pt-4">
        <FeedText accessibilityRole="header" weight="700" className="text-lg tracking-tight text-ink">All time</FeedText>
        <FeedText className="text-sm text-ink-secondary">{countLabel(lifetime.count, sport)}</FeedText>
        <Totals totals={lifetime} preferences={preferences} />
        <FeedText className="text-xs leading-5 text-ink-secondary">
          Activities count in the month they started in your time zone. When the start date is missing, we use the upload date.
        </FeedText>
      </View>
    </>
  )
}

export function Statistics({ visible, close, current, scope, path, preferences, openHistory }: {
  visible: boolean, close: () => void, current: ReturnType<typeof useProfileData<ProfileStatistics>>,
  scope: ProfileScope, path: string, preferences: PreferencesType, openHistory: (filter: HistoryFilter) => void
}) {
  const [year, setYear] = useState<string>()
  const [sport, setSport] = useState<SportFilter>("all")
  const past = useProfileData<ProfileStatistics>({ ...scope, active: visible && !!year }, `${path}&year=${year}`)
  const result = year ? past : current
  return (
    <ActionModal presentation="sheet" visible={visible} title="Statistics" onClose={close}>
      <View className="-mx-4"><SportChips sport={sport} onSelect={setSport} /></View>
      <ScrollView key={year ?? "current"} contentContainerStyle={{ paddingBottom: 10 }}>
        {result.error && <ReadFailure label="statistics" {...result} />}
        {!result.data && result.loading && (
          <Loading label="Loading statistics">
            <View className="gap-4 py-4">
              <Skeleton className="h-6 w-28 rounded" />
              <Metrics />
              <Skeleton className="h-48 rounded-xl" />
            </View>
          </Loading>
        )}
        {result.data ? <Breakdown data={result.data} preferences={preferences} sport={sport} openHistory={openHistory}
          select={value => setYear(value === current.data?.year ? undefined : value)} /> :
          year && <TextAction label="This year" onPress={() => setYear(undefined)} />}
      </ScrollView>
    </ActionModal>
  )
}
