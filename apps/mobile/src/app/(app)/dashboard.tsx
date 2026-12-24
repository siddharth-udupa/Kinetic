import { useState, Suspense, lazy } from "react"
import { View, Text, ScrollView, Pressable } from "react-native"
import Animated, { FadeIn, useReducedMotion } from "react-native-reanimated"
import { Image } from "expo-image"
import { useSession, signOut } from "@/lib/auth-client"
import { Redirect, useRouter } from "expo-router"
import { Ionicons } from "@expo/vector-icons"
import { MapSkeleton } from "@/components/ui/loading/MapSkeletons"
import ActivityFeed from "@/components/ActivityFeed"
import { useActivities } from "@/hooks/useActivities"
import { useTheme } from "@/hooks/useTheme"
import { HeaderIconButton, TabBar, TopBar, type TabKey } from "@/components/ui/shell/Navigation"
import { ThemeStatusBar } from "@/components/ui/shell/ThemeStatusBar"

// The map bundle is large and only the maps tab needs it.
const LazyMapScreen = lazy(() => import("@/components/MapScreen"))

export default function DashboardScreen() {
  const { data: session } = useSession()
  const router = useRouter()
  const { colors } = useTheme()
  const reducedMotion = useReducedMotion()
  const [activeTab, setActiveTab] = useState<TabKey>("home")

  const { revision, activities, isLoading, refreshing, error, refetch, hasMore, loadingMore, loadMore } = useActivities(session?.user.id)

  if (!session) {
    return <Redirect href="/(auth)/auth" />
  }

  return (
    <View className="flex-1" style={{ backgroundColor: colors.page }}>
      {/* Follows the resolved theme: a pinned `dark-content` puts dark glyphs on a dark bar. */}
      <ThemeStatusBar />

      <TopBar>
        <HeaderIconButton icon="add-outline" label="Log activity manually" onPress={() => router.push("/(app)/upload/manual")} />
        <HeaderIconButton icon="chatbubble-ellipses-outline" label="Messages" onPress={() => router.push("/(app)/messages")} />
        <HeaderIconButton icon="search-outline" label="Search activities" onPress={() => router.push("/(app)/search")} />
        <HeaderIconButton icon="notifications-outline" label="Notifications" onPress={() => router.push("/(app)/notifications")} />
      </TopBar>

      <Animated.View key={activeTab} style={{ flex: 1 }} entering={reducedMotion ? undefined : FadeIn.duration(200)}>
        {activeTab === "home" && (
          <ActivityFeed
            user={session.user}
            revision={revision}
            activities={activities}
            isLoading={isLoading}
            refreshing={refreshing}
            onRefresh={refetch}
            hasMore={hasMore}
            loadingMore={loadingMore}
            onLoadMore={loadMore}
            error={error}
            contentContainerStyle={{ paddingBottom: 32 }}
          />
        )}

        {activeTab === "maps" && (
          <Suspense fallback={<MapSkeleton />}>
            <LazyMapScreen />
          </Suspense>
        )}

        {activeTab === "you" ? (
          <AccountTab user={session.user} />
        ) : null}

        {activeTab !== "home" && activeTab !== "maps" && activeTab !== "you" ? (
          <PlaceholderTab tab={activeTab} />
        ) : null}
      </Animated.View>

      {/* BOTTOM TAB BAR — in flow rather than absolutely positioned, so the
          content above it is never hidden underneath it. */}
      <TabBar
        activeTab={activeTab}
        onSelect={setActiveTab}
        onRecord={() => router.push("/(app)/recorder/recorder")}
      />
    </View>
  )
}

/** The account tab. Sign-out sits under the profile it acts on, as a full-width
 *  row, so the consequence of the tap is legible before it happens. */
function AccountTab({ user }: { user: { name?: string | null; email?: string | null; image?: string | null } }) {
  const { colors } = useTheme()
  const router = useRouter()
  const [isSigningOut, setIsSigningOut] = useState(false)

  async function handleSignOut() {
    setIsSigningOut(true)
    try {
      await signOut()
    } finally {
      setIsSigningOut(false)
    }
  }

  return (
    <ScrollView className="flex-1">
      <View className="px-4 pt-6 pb-10">
        <View
          className="items-center gap-4 py-7"
          style={{ backgroundColor: colors.surface, borderColor: colors.line }}
        >
          <View
            className="size-20 items-center justify-center rounded-full"
            style={{ backgroundColor: colors.accentSoft }}
          >
            {user.image ? (
              <Image source={user.image} style={{ width: 80, height: 80, borderRadius: 40 }} />
            ) : (
              <Text className="text-3xl font-black text-accent-text">{user.name?.[0]?.toUpperCase() || "A"}</Text>
            )}
          </View>

          <View className="items-center">
            <Text className="text-[26px] font-black tracking-tight" style={{ color: colors.ink }}>
              {user.name || "Athlete"}
            </Text>
            <Text className="mt-1 text-[13px]" style={{ color: colors.inkMuted }}>
              {user.email}
            </Text>
          </View>
        </View>

        <Pressable
          onPress={() => router.push("/(app)/settings")}
          accessibilityRole="button"
          accessibilityLabel="Settings"
          className="my-4 flex-row items-center gap-3 rounded-2xl border px-4 py-3.5 active:opacity-70"
          style={{ backgroundColor: colors.surface, borderColor: colors.line }}
        >
          <Ionicons name="settings-outline" size={19} color={colors.accent} />
          <Text className="flex-1 text-[15px] font-medium" style={{ color: colors.ink }}>
            Settings
          </Text>
          <Ionicons name="chevron-forward" size={18} color={colors.inkMuted} />
        </Pressable>

        <View
          className="overflow-hidden rounded-2xl border"
          style={{ backgroundColor: colors.surface, borderColor: colors.line }}
        >
          <Pressable
            onPress={handleSignOut}
            disabled={isSigningOut}
            accessibilityRole="button"
            accessibilityLabel="Sign out"
            accessibilityState={{ disabled: isSigningOut, busy: isSigningOut }}
            className="flex-row items-center gap-3 px-4 py-4 active:opacity-70"
          >
            <Ionicons name="log-out-outline" size={19} color={colors.danger} />
            <Text className="flex-1 text-[15px] font-medium" style={{ color: colors.danger }}>
              {isSigningOut ? "Signing out…" : "Sign out"}
            </Text>
          </Pressable>
        </View>
      </View>
    </ScrollView>
  )
}

/** A tab with no screen yet — the real tabs minus the content. */
function PlaceholderTab({ tab }: { tab: TabKey }) {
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
}