import { Ionicons } from "@expo/vector-icons"
import type { PreferencesType, ProfileStatistics } from "@repo/types"
import { useRouter } from "expo-router"
import { useState } from "react"
import { Pressable, RefreshControl, ScrollView, View } from "react-native"
import { FeedText } from "@/components/FeedText"
import { useRouteSession } from "@/components/map/RouteSession"
import { Skeleton } from "@/components/ui/loading/Skeleton"
import { type ProfileScope, useProfileData, useProfileRefresh } from "@/hooks/useProfile"
import { useTheme } from "@/hooks/useTheme"
import { distanceLabel, type HistoryFilter } from "@/lib/progress"
import { useAthlete } from "./AthleteProvider"
import { GearLibrary } from "./GearLibrary"
import { type ProfileChrome, ReadFailure } from "./ProfileUI"
import { Segments } from "./Segments"
import { Statistics } from "./Statistics"

function Destination({ icon, title, detail, onPress, loading }: {
  icon: keyof typeof Ionicons.glyphMap, title: string, detail?: string, onPress: () => void, loading: boolean
}) {
  const { colors } = useTheme()
  return (
    <Pressable accessibilityRole="button" onPress={onPress} accessibilityLabel={detail ? `${title}, ${detail}` : title}
      className="min-h-20 flex-row items-center gap-4 bg-surface px-5 py-4 active:bg-surface-pressed">
      <Ionicons name={icon} size={25} color={colors.ink} />
      <View className="flex-1 gap-1">
        <FeedText weight="600" className="text-lg tracking-tight text-ink">{title}</FeedText>
        {detail ? <FeedText className="text-sm text-ink-secondary">{detail}</FeedText> :
          loading && <Skeleton className="h-4 w-2/3 rounded" />}
      </View>
      <Ionicons name="chevron-forward" size={19} color={colors.inkMuted} />
    </Pressable>
  )
}

export function More({ chrome, scope, preferences, showStatistics, setShowStatistics, openHistory }: {
  chrome: ProfileChrome, scope: ProfileScope, preferences: PreferencesType,
  showStatistics: boolean, setShowStatistics: (open: boolean) => void, openHistory: (filter: HistoryFilter) => void
}) {
  const router = useRouter()
  const { colors } = useTheme()
  const { libraryVersion } = useRouteSession()
  const [panel, setPanel] = useState<"segments" | "gear">()
  const { moreRevision } = useAthlete()
  const path = `profile/statistics?timeZone=${encodeURIComponent(scope.zone)}`
  // Several gear edits can happen in one visit. Refresh the summary once
  // when its rows become visible again.
  const current = useProfileData<ProfileStatistics>({
    ...scope, active: scope.active && !panel, revision: `${moreRevision}/routes/${libraryVersion.current}`,
  }, path)
  const { data, loading } = current
  const refresh = useProfileRefresh(scope, loading && !panel)
  const metres = data?.months.reduce((total, row) => total + row.distance, 0)
  return (
    <>
      <ScrollView stickyHeaderIndices={[1]} contentContainerStyle={{ paddingBottom: 32 }}
        refreshControl={<RefreshControl {...refresh} tintColor={colors.accent} />}>
        {chrome.identity}
        {chrome.tabs}
        <View className="border-b border-line bg-surface">
          {current.error && <ReadFailure label="your statistics" {...current} />}
          <Destination icon="bar-chart-outline" title="Statistics" onPress={() => setShowStatistics(true)} loading={loading}
            detail={metres === undefined ? undefined : `${distanceLabel(metres, preferences.distanceUnit)} this year`} />
          <Destination icon="trail-sign-outline" title="Routes" onPress={() => router.push("/routes")} loading={loading}
            detail={data && `${data.routes} saved ${data.routes === 1 ? "route" : "routes"}`} />
          <Destination icon="git-commit-outline" title="Segments" onPress={() => setPanel("segments")} loading={loading}
            detail={data && `${data.segments} private ${data.segments === 1 ? "segment" : "segments"}`} />
          <Destination icon={data?.gear?.kind === "bike" ? "bicycle-outline" : data?.gear?.kind === "other" ? "bag-outline" : "footsteps-outline"}
            title="Gear" onPress={() => setPanel("gear")} loading={loading}
            detail={data && (data.gear
              ? `${data.gear.name} · ${distanceLabel(data.gear.distance, preferences.distanceUnit)}${data.gear.retired ? " · Retired" : ""}`
              : "Track shoes, bikes and other equipment")} />
        </View>
      </ScrollView>
      <Statistics visible={scope.active && showStatistics} close={() => setShowStatistics(false)} current={current}
        scope={scope} path={path} preferences={preferences} openHistory={openHistory} />
      {scope.active && panel === "segments" && <Segments unit={preferences.distanceUnit} close={() => setPanel(undefined)} />}
      {scope.active && panel === "gear" && <GearLibrary unit={preferences.distanceUnit} close={() => setPanel(undefined)} />}
    </>
  )
}
