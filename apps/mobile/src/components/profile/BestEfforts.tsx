import { Ionicons } from "@expo/vector-icons"
import type { PersonalRecord, PreferencesType } from "@repo/types"
import { useRouter } from "expo-router"
import { useState } from "react"
import { Pressable, ScrollView, View } from "react-native"
import { FeedText } from "@/components/FeedText"
import { feedSport } from "@/components/feedSport"
import { ActionModal } from "@/components/ui/ActionModal"
import { Skeleton } from "@/components/ui/loading/Skeleton"
import { type ProfileScope, useProfileData } from "@/hooks/useProfile"
import { useTheme } from "@/hooks/useTheme"
import { dayLabel, type SportFilter } from "@/lib/progress"
import { recordHighlights, recordLabel, recordValue } from "@/lib/records"
import { ReadFailure, SportChips, TextAction } from "./ProfileUI"

function RecordRow({ item, preferences, open, expanded = false }: {
  item: PersonalRecord, preferences: PreferencesType, open: (item: PersonalRecord) => void, expanded?: boolean
}) {
  const { colors } = useTheme()
  const label = recordLabel(item)
  const title = item.rank === 1 ? item.kind === "timed" ? `${label} PR` : label
    : item.kind === "timed" ? `#${item.rank} fastest ${label}` : `#${item.rank} · ${label}`
  const date = dayLabel(item.date)
  const value = recordValue(item, preferences)
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`${title}, ${value}, ${item.title}, ${item.uploadDate ? "uploaded " : ""}${date}`}
      onPress={() => open(item)} className="flex-row items-center gap-2.5 py-3 active:opacity-60">
      <View className={item.rank === 1 ? "size-10 items-center justify-center rounded-full bg-warning-soft"
        : "size-10 items-center justify-center rounded-full bg-surface-muted"}>
        {item.rank === 1 ? <Ionicons name="medal" color={colors.warningText} size={24} />
          : <FeedText weight="700" className="text-base text-ink-secondary">{item.rank}</FeedText>}
      </View>
      <View className="flex-1 gap-0.5">
        <FeedText weight="700" className="text-base tracking-tight text-ink">{title}</FeedText>
        {expanded && <FeedText numberOfLines={1} className="text-sm text-ink-secondary">{item.title}</FeedText>}
        <FeedText className="text-xs text-ink-secondary">{item.uploadDate ? "Uploaded " : ""}{date}</FeedText>
      </View>
      <FeedText weight="700" className="max-w-[37%] text-right text-lg tracking-tight text-ink"
        style={{ fontVariant: ["tabular-nums"] }}>{value}</FeedText>
      <Ionicons name="chevron-forward" color={colors.inkMuted} size={15} />
    </Pressable>
  )
}

export function BestEfforts({ scope, sport, preferences }: {
  scope: ProfileScope, sport: SportFilter, preferences: PreferencesType
}) {
  const router = useRouter()
  const records = useProfileData<PersonalRecord[]>(scope, `profile/records?timeZone=${encodeURIComponent(scope.zone)}`)
  const [filter, setFilter] = useState<SportFilter | null>(null)
  const rows = records.data ?? []
  const highlights = recordHighlights(rows, sport)
  const available = [...new Set(rows.map(row => row.type))]
  const selected = available.find(value => value === filter) ?? highlights[0]?.type
  function open(item: PersonalRecord) {
    setFilter(null)
    router.push({ pathname: "/activities/[id]", params: { id: item.activityId, tab: "best_efforts" } })
  }
  if (!records.data && records.loading) return <Skeleton className="h-40 rounded-2xl" />
  if (!highlights.length) return records.error ? <ReadFailure label="best efforts" {...records} /> : null
  return (
    <View className="rounded-2xl border border-line bg-surface px-4 pb-1 pt-4">
      <View className="flex-row flex-wrap items-center justify-between gap-1">
        <FeedText accessibilityRole="header" weight="700" className="text-lg tracking-tight text-ink">Best efforts</FeedText>
        <FeedText weight="500" className="text-xs text-ink-secondary">All time · {feedSport(highlights[0].type).label}</FeedText>
      </View>
      {records.error && <ReadFailure label="best efforts" {...records} />}
      {highlights.map(item => (
        <RecordRow key={`${item.kind}/${item.distance}/${item.rank}`} item={item} preferences={preferences} open={open} />
      ))}
      <View className="items-start border-t border-line">
        <TextAction label="All personal records" onPress={() => setFilter(highlights[0].type)} chevron />
      </View>
      <ActionModal visible={filter !== null} presentation="sheet" title="Personal records" onClose={() => setFilter(null)}>
        {available.length > 1 && <View className="-mx-4">
          <SportChips sport={selected} onSelect={setFilter} options={available} />
        </View>}
        <ScrollView contentContainerStyle={{ paddingBottom: 8 }}>
          <FeedText className="pb-2 pt-3 text-sm leading-5 text-ink-secondary">
            All time · {feedSport(selected).label}. Each workout can place once per distance. Ties go to the earlier activity.
          </FeedText>
          {rows.filter(row => row.type === selected).map(row => (
            <View key={`${row.kind}/${row.distance}/${row.rank}`} className={row.rank === 1 ? "border-t border-line" : ""}>
              <RecordRow item={row} preferences={preferences} open={open} expanded />
            </View>
          ))}
          <FeedText className="border-t border-line pt-4 text-sm leading-5 text-ink-secondary">
            Fastest times require continuous, timestamped GPS. Pauses, jumps and gaps over 30 seconds break a section.
            Manual and older activities still count for distance and climbing.
          </FeedText>
        </ScrollView>
      </ActionModal>
    </View>
  )
}
