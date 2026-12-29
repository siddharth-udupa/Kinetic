import { Ionicons } from "@expo/vector-icons"
import type { ProfileHeader, WeeklyStreak } from "@repo/types"
import { useCallback, useEffect, useState } from "react"
import { BackHandler, Keyboard, Platform, View } from "react-native"
import Animated, {
  type SharedValue, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming,
} from "react-native-reanimated"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { FeedFonts, FeedText } from "@/components/FeedText"
import { FeedbackButton } from "@/components/ui/PressFeedback"
import { TabPanel } from "@/components/ui/shell/TabPanel"
import { useProfileData } from "@/hooks/useProfile"
import { useTheme } from "@/hooks/useTheme"
import type { User } from "@/lib/auth-client"
import { easeOutCubic } from "@/lib/motion"
import { DEFAULT_PREFERENCES, usePreferences } from "@/lib/preferencesStore"
import { loadStreak } from "@/lib/profileApi"
import { allHistory, type HistoryFilter } from "@/lib/progress"
import { useAthlete } from "./AthleteProvider"
import { Connections, type ConnectionView } from "./Connections"
import { EditProfile } from "./EditProfile"
import { Gallery } from "./Gallery"
import { History, type HistoryVisit } from "./History"
import { Identity, StreakSheet } from "./Identity"
import { More } from "./More"
import { Progress } from "./Progress"

const tabs = [
  { key: "progress", label: "Progress", icon: "stats-chart" },
  { key: "activities", label: "Activities", icon: "pulse" },
  { key: "gallery", label: "Gallery", icon: "grid" },
  { key: "more", label: "More", icon: "menu" },
] as const
type Tab = typeof tabs[number]["key"]

function ProfileTabs({ selected, select, position }: {
  selected: Tab, select: (tab: Tab) => void, position: SharedValue<number>
}) {
  const { colors } = useTheme()
  const indicator = useAnimatedStyle(() => ({
    transform: [{ translateX: `${position.value * 100}%` as const }],
  }))
  return (
    <View accessibilityRole="tablist" className="flex-row border-b border-line bg-surface">
      {tabs.map(({ key, label, icon }) => {
        const active = selected === key
        return (
          <FeedbackButton key={key} accessibilityRole="tab" accessibilityLabel={label} aria-selected={active}
            onPress={() => select(key)} className="flex-1 active:bg-surface-muted"
            contentClassName="min-h-16 flex-1 items-center justify-center gap-1 py-2">
            <Ionicons name={active ? icon : `${icon}-outline`} size={22} color={active ? colors.ink : colors.inkSecondary} />
            <FeedText weight={active ? "700" : "500"} className={active ? "text-sm text-ink" : "text-sm text-ink-secondary"}>
              {label}
            </FeedText>
          </FeedbackButton>
        )
      })}
      <Animated.View pointerEvents="none" style={[{
        position: "absolute", left: 0, bottom: 0, width: `${100 / tabs.length}%`, alignItems: "center",
      }, indicator]}>
        <View className="h-[3px] w-4/5 rounded-t-full bg-accent" />
      </Animated.View>
    </View>
  )
}

export default function ProfileTab({ user, active, searchRequest, sharedId, dismissLink }: {
  user: User, active: boolean, searchRequest: number, sharedId?: string, dismissLink: () => void
}) {
  const insets = useSafeAreaInsets()
  const { scope: sharedScope, photoScope, profile } = useAthlete()
  const scope = { ...sharedScope, active }
  const { preferences } = usePreferences()
  const [editing, setEditing] = useState<ProfileHeader>()
  const [connections, setConnections] = useState<ConnectionView>()
  const streak = useProfileData<WeeklyStreak>(scope, scope.zone, loadStreak)
  const [showStreak, setShowStreak] = useState(false)
  const [showStatistics, setShowStatistics] = useState(false)
  const [tab, setTab] = useState<Tab>("progress")
  const [visit, setVisit] = useState<HistoryVisit>({ id: 0, filter: allHistory })

  // Each scroll view owns a sticky tab row. Share the position across them
  // so even the first visit to a panel continues from the previous tab.
  const position = useSharedValue(0)
  const reduced = useReducedMotion()
  useEffect(() => {
    const index = tabs.findIndex(item => item.key === tab)
    position.value = reduced ? index : withTiming(index, { duration: 220, easing: easeOutCubic })
  }, [tab, position, reduced])

  const openHistory = useCallback((filter: HistoryFilter, focus = false) => {
    setShowStatistics(false)
    setVisit(previous => ({ id: previous.id + 1, filter, focus }))
    setTab("activities")
  }, [])
  useEffect(() => {
    if (searchRequest) openHistory(allHistory, true)
  }, [searchRequest, openHistory])

  const select = useCallback((next: Tab) => {
    Keyboard.dismiss()
    if (next === "activities" && tab !== next && (visit.filter.week || visit.filter.month)) openHistory(allHistory)
    else setTab(next)
  }, [tab, openHistory, visit.filter.week, visit.filter.month])

  const back = useCallback(() => {
    if (tab === "activities" && visit.filter.month) {
      select("more")
      setShowStatistics(true)
    } else select("progress")
  }, [select, tab, visit.filter.month])

  useEffect(() => {
    if (!active || tab === "progress" || Platform.OS !== "android") return
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      back()
      return true
    })
    return () => subscription.remove()
  }, [tab, active, back])

  const chrome = {
    identity: <Identity user={user} profile={profile} streak={streak} edit={() => setEditing(profile.data)} connect={setConnections}
      openActivities={() => openHistory(allHistory)} openStreak={() => setShowStreak(true)} />,
    tabs: <ProfileTabs selected={tab} select={select} position={position} />,
  }
  const props = { chrome, preferences: preferences ?? DEFAULT_PREFERENCES }
  return (
    <FeedFonts>
      <View className="flex-1" style={{ marginLeft: insets.left, marginRight: insets.right }}>
        <TabPanel active={tab === "progress"}>
          <Progress {...props} scope={{ ...scope, active: active && tab === "progress" }}
            openHistory={openHistory} empty={profile.data?.activityCount === 0} />
        </TabPanel>
        <TabPanel active={tab === "activities"}>
          <History key={visit.id} {...props} scope={{ ...scope, active: active && tab === "activities" }}
            visit={visit} back={back} />
        </TabPanel>
        <TabPanel active={tab === "gallery"}>
          <Gallery chrome={chrome} scope={{ ...photoScope, active: active && tab === "gallery" }}
            chooseActivity={() => openHistory(allHistory)} />
        </TabPanel>
        <TabPanel active={tab === "more"}>
          <More {...props} scope={{ ...scope, active: active && tab === "more" && !sharedId }}
            showStatistics={showStatistics && !sharedId} setShowStatistics={setShowStatistics} openHistory={openHistory} />
        </TabPanel>
        <StreakSheet streak={showStreak ? streak.data : undefined} close={() => setShowStreak(false)} />
        {editing && <EditProfile initial={editing} close={retry => {
          setEditing(undefined)
          if (retry) profile.retry()
        }} />}
        {active && (sharedId || connections) && !editing && !showStreak && (
          <Connections key={sharedId ?? connections} initial={connections ?? "find"} sharedId={sharedId}
            close={() => { setConnections(undefined); dismissLink() }} />
        )}
      </View>
    </FeedFonts>
  )
}
