import { useEffect, useState, Suspense, lazy, memo } from "react"
import { View, Text } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { TabPanel } from "@/components/ui/shell/TabPanel"
import { useAthlete } from "@/components/profile/AthleteProvider"
import { useSession, type User } from "@/lib/auth-client"
import { Redirect, useIsFocused, useRouter } from "expo-router"
import { takeAthlete } from "@/lib/athleteLink"
import { Ionicons } from "@expo/vector-icons"
import { MapSkeleton } from "@/components/ui/loading/MapSkeletons"
import ActivityFeed from "@/components/ActivityFeed"
import { useTabMaps } from "@/hooks/useTabMaps"
import { useActivities } from "@/hooks/useActivities"
import { useTheme } from "@/hooks/useTheme"
import { HeaderIconButton, TabBar, TopBar, type TabKey } from "@/components/ui/shell/Navigation"
import { ThemeStatusBar } from "@/components/ui/shell/ThemeStatusBar"

// The map bundle is large and only the maps tab needs it.
const LazyMapScreen = lazy(() => import("@/components/MapScreen"))

const LazyProfile = lazy(() => import("@/components/profile/ProfileTab"))

export default function DashboardScreen() {
  const { data: session } = useSession()
  const { colors } = useTheme()
  const { user } = useAthlete()

  if (!session) {
    return <Redirect href="/(auth)/auth" />
  }

  return (
    <View className="flex-1" style={{ backgroundColor: colors.page }}>
      {/* Follows the resolved theme: a pinned `dark-content` puts dark glyphs on a dark bar. */}
      <ThemeStatusBar />

      <DashboardTabs key={session.user.id} user={user} />
    </View>
  )
}

function DashboardTabs({ user }: { user: User }) {
  const router = useRouter()
  const focused = useIsFocused()
  const insets = useSafeAreaInsets()
  const [activeTab, setActiveTab] = useState<TabKey>("home")
  const [sharedId, setSharedId] = useState<string>()
  useEffect(() => {
    if (!focused) return
    const id = takeAthlete()
    if (id) {
      setActiveTab("you")
      setSharedId(id)
    }
  }, [focused])

  const [searchRequest, setSearchRequest] = useState(0)
  const actions = activeTab === "you" ? (
    <>
      <HeaderIconButton icon="add-outline" label="Log activity" onPress={() => router.push("/(app)/upload/manual")} />
      <HeaderIconButton icon="search-outline" label="Search my activities" onPress={() => setSearchRequest(id => id + 1)} />
      <HeaderIconButton icon="settings-outline" label="Settings" onPress={() => router.push("/(app)/settings")} />
    </>
  ) : (
    <>
      <HeaderIconButton icon="add-outline" label="Log activity" onPress={() => router.push("/(app)/upload/manual")} />
      <HeaderIconButton icon="chatbubble-ellipses-outline" label="Messages" onPress={() => router.push("/(app)/messages")} />
      <HeaderIconButton icon="search-outline" label="Search activities" onPress={() => router.push("/(app)/search")} />
      <HeaderIconButton icon="notifications-outline" label="Notifications" onPress={() => router.push("/(app)/notifications")} />
    </>
  )

  return (
    <>
      {activeTab !== "maps" && <TopBar>{actions}</TopBar>}
      <View className="flex-1 overflow-hidden">
        <TabPanel active={activeTab === "home"}>
          <HomeTab user={user} active={focused && activeTab === "home"} />
        </TabPanel>
        <TabPanel active={activeTab === "maps"}>
          <MapsTab active={focused && activeTab === "maps"} />
          <View className="absolute flex-row rounded-full bg-surface shadow-md"
            style={{ top: insets.top + 10, right: insets.right + 12 }}>
            {actions}
          </View>
        </TabPanel>
        <TabPanel active={activeTab === "groups"}>
          <PlaceholderTab tab="groups" />
        </TabPanel>
        <TabPanel active={activeTab === "you"}>
          <Suspense fallback={null}>
            <LazyProfile user={user} active={focused && activeTab === "you"} searchRequest={searchRequest}
              sharedId={sharedId} dismissLink={() => setSharedId(undefined)} />
          </Suspense>
        </TabPanel>
      </View>
      <TabBar
        activeTab={activeTab}
        onSelect={setActiveTab}
        onRecord={() => router.push("/(app)/recorder/recorder")}
      />
    </>
  )
}

const HomeTab = memo(function HomeTab({ user, active }: { user: User, active: boolean }) {
  const { refetch, loadMore, ...feed } = useActivities(user.id)
  return (
    <ActivityFeed
      {...feed}
      active={active}
      user={user}
      onRefresh={refetch}
      onLoadMore={loadMore}
      contentContainerStyle={{ paddingBottom: 32 }}
    />
  )
})

function MapsTab({ active }: { active: boolean }) {
  const ready = useTabMaps(active)
  return (
    <Suspense fallback={active ? <MapSkeleton /> : null}>
      <LazyMapScreen showMap={ready} />
      {active && !ready && <MapSkeleton />}
    </Suspense>
  )
}

/** A tab with no screen yet — the real tabs minus the content. */
const PlaceholderTab = memo(function PlaceholderTab({ tab }: { tab: TabKey }) {
  const { colors } = useTheme()
  const label = tab.charAt(0).toUpperCase() + tab.slice(1)

  return (
    <View className="flex-1 items-center justify-center px-8">
      <View
        className="mb-4 size-16 items-center justify-center rounded-2xl"
        style={{ backgroundColor: colors.accentSoft }}
      >
        <Ionicons name="people-outline" size={28} color={colors.accent} />
      </View>

      <Text className="text-[17px] font-bold" style={{ color: colors.ink }}>
        {label}
      </Text>
      <Text className="mt-1.5 text-[14px] text-center" style={{ color: colors.inkMuted }}>
        Group activities aren't available yet.
      </Text>
    </View>
  )
})
