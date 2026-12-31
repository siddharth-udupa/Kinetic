import { Ionicons } from "@expo/vector-icons"
import type { PreferencesType, ProfileProgress } from "@repo/types"
import { useRouter } from "expo-router"
import { useEffect, useMemo, useState } from "react"
import { Pressable, RefreshControl, ScrollView, useWindowDimensions, View } from "react-native"
import { FeedText } from "@/components/FeedText"
import { ActionModal } from "@/components/ui/ActionModal"
import { Loading, Metrics, Skeleton } from "@/components/ui/loading/Skeleton"
import { type ProfileScope, useProfileData, useProfileRefresh } from "@/hooks/useProfile"
import { useTheme } from "@/hooks/useTheme"
import { countLabel, distanceLabel, type HistoryFilter, progressCalendar, type SportFilter, weekLabel } from "@/lib/progress"
import { useAthlete } from "./AthleteProvider"
import { formatGain, formatTime, type ProfileChrome, ReadFailure, SportChips, Stats, TextAction } from "./ProfileUI"
import { TrainingLog } from "./TrainingLog"
import { BestEfforts } from "./BestEfforts"
import { WeeklyGoals } from "./WeeklyGoals"
import { RelativeEffort } from "./RelativeEffort"
import { RunEstimates } from "./RunEstimates"
import { WeekChart } from "./WeekChart"

export function Progress({ scope, chrome, preferences, openHistory, empty }: {
  scope: ProfileScope, chrome: ProfileChrome, preferences: PreferencesType,
  openHistory: (filter: HistoryFilter) => void, empty: boolean
}) {
  const { progress } = useAthlete()
  const progressScope = { ...scope, revision: `${scope.revision}/progress/${progress}` }
  const summary = useProfileData<ProfileProgress>(progressScope, `profile/progress?timeZone=${encodeURIComponent(scope.zone)}`)
  const refresh = useProfileRefresh(scope, summary.loading)
  const { colors } = useTheme()
  const { fontScale } = useWindowDimensions()
  const router = useRouter()
  const [sport, setSport] = useState<SportFilter>("all")
  const [monday, setMonday] = useState<string | null>(null)
  const [rollover, setRollover] = useState(false)
  const [info, setInfo] = useState(false)
  const weeks = useMemo(() => summary.data ? progressCalendar(summary.data, sport) : [], [summary.data, sport])
  const found = weeks.findIndex(week => week.monday === monday)
  const index = found < 0 ? weeks.length - 1 : found
  const current = index === weeks.length - 1
  const week = weeks[index]
  const hasSport = weeks.some(item => item.count > 0)
  const unit = preferences.distanceUnit
  useEffect(() => {
    if (weeks.length && monday && found < 0) {
      setMonday(null)
      setRollover(true)
    }
  }, [monday, found, weeks.length])

  function select(next: number) {
    setMonday(weeks[next].monday)
    setRollover(false)
  }

  return (
    <ScrollView stickyHeaderIndices={[1]} contentContainerStyle={{ paddingBottom: 32 }}
      refreshControl={<RefreshControl {...refresh} tintColor={colors.accent} />}>
      {chrome.identity}
      {chrome.tabs}
      {summary.error && <ReadFailure label="progress" {...summary} />}
      {!summary.data && summary.loading && (
        <Loading label="Loading your progress">
          <View className="m-4 gap-6 rounded-2xl bg-surface p-4">
            <Skeleton className="h-9 w-4/5 rounded-full" />
            <Skeleton className="h-5 w-1/2 rounded" />
            <Metrics />
            <Skeleton className="h-36 w-full rounded-xl" />
          </View>
        </Loading>
      )}
      {week && (
        <View className="gap-3 px-3 pt-3">
          {empty && !summary.data?.groups.length ? (
            <View className="items-center gap-2 rounded-2xl border border-line bg-surface px-6 py-10">
              <Ionicons name="analytics-outline" size={36} color={colors.accent} />
              <FeedText weight="700" className="text-center text-xl text-ink">Your first week</FeedText>
              <FeedText className="text-center text-sm text-ink-secondary">
                Record a workout or add one you’ve already finished to see your weekly progress.
              </FeedText>
              <TextAction label="Log your first activity" onPress={() => router.push("/(app)/upload/manual")} chevron />
            </View>
          ) : (
            <View className="overflow-hidden rounded-2xl border border-line bg-surface pt-3">
              <SportChips sport={sport} onSelect={setSport} />
              <View className="px-4 pb-2">
                {rollover && <FeedText accessibilityRole="alert" className="mt-2 text-sm text-ink-secondary">
                  Your previous selection is older than 12 weeks. Showing this week.
                </FeedText>}
                <View className="mt-2 flex-row items-center">
                  <View className="flex-1">
                    <FeedText accessibilityRole="header" weight="700" className="text-lg tracking-tight text-ink">
                      {weekLabel(week.monday)}
                    </FeedText>
                    {current && <FeedText weight="500" className="text-xs text-ink-secondary">So far</FeedText>}
                  </View>
                  {(["back", "forward"] as const).map((direction, i) => {
                    const disabled = i ? current : index === 0
                    return (
                      <Pressable key={direction} accessibilityRole="button" accessibilityLabel={i ? "Next week" : "Previous week"}
                        accessibilityState={{ disabled }} disabled={disabled} onPress={() => select(index + (i ? 1 : -1))}
                        className="size-11 items-center justify-center rounded-full active:bg-surface-muted">
                        <Ionicons name={`chevron-${direction}`} size={21} color={disabled ? colors.inkDisabled : colors.ink} />
                      </Pressable>
                    )
                  })}
                </View>
                <View className="mt-4" accessibilityLiveRegion="polite" accessible accessibilityLabel={[
                  weekLabel(week.monday), countLabel(week.count, sport), distanceLabel(week.distance, unit),
                  week.count && !week.timed ? "Time unavailable" : formatTime(week.duration),
                  `${formatGain(week.gain, preferences)} recorded gain`,
                ].join(", ")}>
                  <Stats values={[
                    { label: "Distance", value: distanceLabel(week.distance, unit) },
                    { label: "Time", value: week.count && !week.timed ? "—" : formatTime(week.duration) },
                    { label: "Recorded gain", value: formatGain(week.gain, preferences) },
                  ]} />
                </View>
                {week.timed < week.count && <FeedText className="mt-2 text-xs text-ink-secondary">
                  {week.timed ? `Time from ${week.timed} of ${week.count} activities` : "Time unavailable"}
                </FeedText>}
                <View className="mt-1 flex-row flex-wrap items-center justify-between">
                  {week.count > 0
                    ? <TextAction label={`View ${countLabel(week.count, sport)}`} onPress={() => openHistory({ sport, week: week.monday })} chevron />
                    : <FeedText className="py-3 text-sm text-ink-secondary">No {countLabel(0, sport).slice(2)} this week</FeedText>}
                  {!current && <TextAction label="This week" onPress={() => select(weeks.length - 1)} />}
                </View>
                <View className="flex-row items-center justify-between border-t border-line">
                  <FeedText weight="600" className="text-sm text-ink-secondary">Past 12 weeks</FeedText>
                  <Pressable accessibilityLabel="How weekly totals are measured" accessibilityRole="button" onPress={() => setInfo(true)}
                    className="size-11 items-end justify-center active:opacity-60">
                    <Ionicons name="information-circle-outline" size={20} color={colors.inkMuted} />
                  </Pressable>
                </View>
                {hasSport ? <WeekChart weeks={weeks} index={index} select={select} unit={unit} /> : (
                  <View className="items-center py-5">
                    <FeedText weight="600" className="text-center text-base text-ink">
                      No {countLabel(0, sport).slice(2)} in these 12 weeks
                    </FeedText>
                    {sport === "all" ? <TextAction label="Browse older activities" onPress={() => openHistory({ sport })} />
                      : <TextAction label="Show all sports" onPress={() => setSport("all")} />}
                  </View>
                )}
              </View>
            </View>
          )}
          {hasSport && <TrainingLog week={week} unit={unit}
            onDay={day => openHistory({ sport, week: week.monday, day })} />}
          {!empty && summary.data && (sport === "all" || sport === "run") &&
            <RunEstimates scope={scope} unit={preferences.paceUnit} today={summary.data.today} />}
          {!empty && <BestEfforts scope={scope} sport={sport} preferences={preferences} />}
          {summary.data && (
            <View className="flex-row flex-wrap gap-3">
              <View style={{ flexBasis: 162 * fontScale, flexGrow: 1, maxWidth: "100%" }}>
                <WeeklyGoals scope={scope} sport={sport} unit={unit} data={summary.data} openHistory={openHistory} />
              </View>
              {!empty && <View style={{ flexBasis: 162 * fontScale, flexGrow: 1, maxWidth: "100%" }}>
                <RelativeEffort weeks={weeks} sport={sport} openHistory={openHistory} />
              </View>}
            </View>
          )}
        </View>
      )}
      <ActionModal visible={info} onClose={() => setInfo(false)} title="How totals work" icon="analytics-outline"
        description="Weeks start on Monday in your time zone. Each activity counts on the day it started. If the start is missing we use its upload date. Time excludes sessions without a duration. Recorded gain adds uphill metres where elevation is available."
        primaryText="Got it" onPrimaryPress={() => setInfo(false)} />
    </ScrollView>
  )
}
