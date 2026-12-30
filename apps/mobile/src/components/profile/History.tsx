import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons"
import type { PreferencesType, ProfileHistory } from "@repo/types"
import { formatPace, mpsToSpeed } from "@repo/units"
import { useRouter } from "expo-router"
import { memo, useEffect, useRef, useState } from "react"
import { ActivityIndicator, FlatList, Pressable, TextInput, View } from "react-native"
import { FeedText } from "@/components/FeedText"
import { feedSport } from "@/components/feedSport"
import { Loading, Metrics, Skeleton } from "@/components/ui/loading/Skeleton"
import { type ProfileScope, useProfilePages, useProfileRefresh } from "@/hooks/useProfile"
import { useTheme } from "@/hooks/useTheme"
import {
  allHistory, countLabel, dayLabel, distanceLabel, type HistoryFilter, historyParams, monthLabel, weekLabel,
} from "@/lib/progress"
import { formatGain, formatTime, type ProfileChrome, ReadFailure, SportChips, Stats, TextAction } from "./ProfileUI"

type Activity = ProfileHistory["items"][number]
type HistoryItem = Activity | "tabs" | "filters"

const ActivityRow = memo(function ActivityRow({ activity, preferences }: {
  activity: Activity, preferences: PreferencesType
}) {
  const router = useRouter()
  const { colors } = useTheme()
  const sport = feedSport(activity.type)
  const { distance, duration, type } = activity
  const started = new Date(`${activity.started.slice(0, 23)}Z`)
  const timestamp = started.toLocaleString("en", {
    day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: preferences.timeFormat === "12h",
  })
  const rate = !distance || !duration || type === "swim" ? undefined
    : type === "ride" ? { label: "Speed", value: `${mpsToSpeed(distance / duration, preferences.speedUnit)} ${preferences.speedUnit}` }
    : { label: "Pace", value: formatPace(duration, distance, preferences.paceUnit) }
  const gain = formatGain(activity.gain, preferences)
  return (
    <Pressable accessibilityRole="link" onPress={() => router.push(`/activities/${activity.id}`)}
      className="mt-2 border-y border-line bg-surface px-4 py-4 active:bg-surface-pressed">
      <View className="flex-row items-center gap-2">
        <MaterialCommunityIcons name={sport.icon} size={20} color={colors.accentText} />
        <FeedText weight="600" className="text-sm text-ink">{sport.label}</FeedText>
        <FeedText className="flex-1 text-xs text-ink-secondary">{timestamp}</FeedText>
        <Ionicons name="chevron-forward" size={17} color={colors.inkMuted} />
      </View>
      {activity.uploadDate && <FeedText className="mt-1 text-xs text-ink-secondary">Date based on upload</FeedText>}
      <FeedText weight="700" className="mb-3 mt-2 text-xl tracking-tight text-ink">{activity.title || sport.label}</FeedText>
      <Stats compact values={[
        { label: "Distance", value: distanceLabel(distance, preferences.distanceUnit) },
        rate ?? { label: "Recorded gain", value: gain },
        { label: "Time", value: duration ? formatTime(duration) : "Unavailable" },
      ]} />
      {rate && <FeedText className="mt-2 text-xs text-ink-secondary">{gain} recorded gain</FeedText>}
    </Pressable>
  )
})

export type HistoryVisit = { id: number, filter: HistoryFilter, focus?: boolean }

export function History({ scope, preferences, chrome, visit, back }: {
  scope: ProfileScope, preferences: PreferencesType, chrome: ProfileChrome, visit: HistoryVisit, back: () => void
}) {
  const { colors } = useTheme()
  const router = useRouter()
  const search = useRef<TextInput>(null)
  const [filter, setFilter] = useState(visit.filter)
  const [draft, setDraft] = useState("")
  const [keyword, setKeyword] = useState("")
  const pending = draft.trim() !== keyword
  const params = historyParams(filter, keyword, scope.zone)
  const results = useProfilePages<Activity>({ ...scope, active: scope.active && !pending }, `profile/activities?${params}`)
  const { data, loading, error } = results
  const refresh = useProfileRefresh(scope, loading && !pending)
  const filtered = filter.week || filter.day || filter.month || filter.sport !== "all" || draft

  useEffect(() => {
    if (!visit.focus) return
    const frame = requestAnimationFrame(() => search.current?.focus())
    return () => cancelAnimationFrame(frame)
  }, [visit.focus])

  useEffect(() => {
    if (!pending) return
    const delay = setTimeout(() => setKeyword(draft.trim()), 300)
    return () => clearTimeout(delay)
  }, [draft, pending])

  const items: HistoryItem[] = ["tabs", "filters", ...(!pending && data ? data.items : [])]
  return (
    <FlatList<HistoryItem> data={items} stickyHeaderIndices={[1]}
      ListHeaderComponent={chrome.identity} keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag" contentContainerStyle={{ paddingBottom: 28 }}
      keyExtractor={item => typeof item === "string" ? item : item.id}
      {...refresh}
      renderItem={({ item }) => {
        if (item === "tabs") return <>{chrome.tabs}</>
        if (item !== "filters") return <ActivityRow activity={item} preferences={preferences} />
        return (
          <View className="bg-surface pt-3">
            <View className="mx-4 mb-1 flex-row items-center gap-2 rounded-full bg-surface-muted pl-4 pr-1">
              <Ionicons name="search-outline" size={19} color={colors.inkSecondary} />
              <TextInput ref={search} accessibilityLabel="Search my activities" placeholder="Search by keyword"
                placeholderTextColor={colors.inkMuted} value={draft} onChangeText={setDraft}
                onSubmitEditing={() => setKeyword(draft.trim())} maxLength={100} autoCorrect={false}
                returnKeyType="search" className="min-h-11 flex-1 text-base text-ink" />
              {!!draft && (
                <Pressable accessibilityLabel="Clear search" accessibilityRole="button"
                  className="size-11 items-center justify-center" onPress={() => { setDraft(""); setKeyword("") }}>
                  <Ionicons name="close-circle" size={20} color={colors.inkSecondary} />
                </Pressable>
              )}
            </View>
            <SportChips sport={filter.sport} onSelect={sport => setFilter({ ...filter, sport })} />
            {!!(visit.filter.week || visit.filter.month) && (
              <View className="flex-row flex-wrap items-center justify-between gap-x-3 px-4">
                <TextAction label={visit.filter.month ? "Back to statistics" : "Back to progress"} onPress={back} />
                {filter.day && <TextAction label="Whole week" onPress={() => setFilter({ ...filter, day: undefined })} />}
              </View>
            )}
            {(filter.day || filter.week || filter.month) && (
              <FeedText weight="700" className="px-4 pt-1 text-base text-ink">
                {filter.month ? monthLabel(filter.month) : filter.day ? dayLabel(filter.day) : weekLabel(filter.week ?? "")}
              </FeedText>
            )}
            <View className="min-h-11 flex-row flex-wrap items-center justify-between gap-x-3 px-4">
              <FeedText accessibilityLiveRegion="polite" weight="600" className="text-sm text-ink-secondary">
                {pending || (!data && loading) ? "Searching…" : data ? countLabel(data.total ?? 0, filter.sport) : ""}
              </FeedText>
              {!!filtered && <TextAction label="Clear filters" onPress={() => {
                setFilter(allHistory)
                setDraft("")
                setKeyword("")
              }} />}
            </View>
            {!pending && error && <ReadFailure label="your activities" {...results} />}
          </View>
        )
      }}
      ListFooterComponent={
        pending || (!data && loading) ? (
          <Loading label="Loading activities">
            <View className="mt-2 gap-4 bg-surface p-4">
              <Skeleton className="h-4 w-40 rounded" />
              <Skeleton className="h-6 w-2/3 rounded" />
              <Metrics />
            </View>
          </Loading>
        ) : data?.next ? (
          <View className="items-center p-3">
            {results.loadingMore ? <ActivityIndicator color={colors.accent} />
              : <TextAction label={results.moreError ? "Retry loading more" : "Load more activities"} onPress={results.loadMore} />}
          </View>
        ) : data && !data.items.length ? (
          <View className="items-center gap-2 px-6 py-10">
            <Ionicons name="footsteps-outline" size={32} color={colors.inkMuted} />
            <FeedText weight="600" className="text-center text-base text-ink">
              {filtered ? "No activities match these filters" : "No activities yet"}
            </FeedText>
            {!filtered && <TextAction label="Log your first activity" onPress={() => router.push("/(app)/upload/manual")} />}
          </View>
        ) : null
      }
    />
  )
}
