import { memo, useCallback, useLayoutEffect, useRef, useState } from "react"
import { FlatList, TouchableOpacity, View, ActivityIndicator, type ViewToken, type FlatListProps } from "react-native"
import { FeedFonts, FeedText } from "./FeedText"
import { FeedSkeleton } from "./ui/loading/FeedSkeleton"
import { Loading } from "./ui/loading/Skeleton"
import WeeklyStreakBar from "./WeeklyStreakBar"
import ActivityCard from "./ActivtyCard"
import { useTabMaps } from "@/hooks/useTabMaps"
import { Ionicons } from "@expo/vector-icons"
import type { ActivityCardType } from "@repo/types"
import { DEFAULT_PREFERENCES, usePreferences } from "@/lib/preferencesStore"
import type { User } from "@/lib/auth-client"
import { useTheme } from "@/hooks/useTheme"

const FeedCard = memo(ActivityCard)
const visibility = { minimumViewTime: 200, itemVisiblePercentThreshold: 5 }

interface ActivityFeedProps {
  active: boolean
  revision: number
  user: User
  activities: ActivityCardType[]
  contentContainerStyle?: FlatListProps<ActivityCardType>["contentContainerStyle"]
  refreshing?: boolean
  onRefresh?: () => void
  isLoading?: boolean
  hasMore: boolean
  loadingMore: boolean
  onLoadMore: () => void
  error?: string | null
}

export default function ActivityFeed({
  active,
  revision,
  user,
  activities,
  contentContainerStyle,
  refreshing = false,
  onRefresh,
  isLoading = false,
  hasMore,
  loadingMore,
  onLoadMore,
  error = null,
}: ActivityFeedProps) {
  const { preferences } = usePreferences()
  const { colors } = useTheme()

  const showMaps = useTabMaps(active, true)
  // A delayed FlatList viewability event can arrive after leaving Home.
  // Remember it for the return without creating a map behind another tab.
  const pending = useRef<Set<string> | null>(null)
  // FlatList keeps the callback for its lifetime, including visits to You.
  const isActive = useRef(active)
  const [visible, setVisible] = useState(() => new Set<string>())
  const onVisible = useCallback(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const next = new Set(viewableItems.map(token => token.key))
    if (!isActive.current) {
      pending.current = next
      return
    }
    pending.current = null
    setVisible(next)
  }, [])

  useLayoutEffect(() => {
    isActive.current = active
    if (!active || !pending.current) return
    setVisible(pending.current)
    pending.current = null
  }, [active])

  const renderItem = useCallback(({ item }: { item: ActivityCardType }) => (
    <FeedCard
      activity={item}
      showMap={showMaps && visible.has(item.activityId)}
      preferences={preferences ?? DEFAULT_PREFERENCES}
      user={user}
    />
  ), [showMaps, visible, preferences, user])

  const scrolled = useRef(false)

  return (
    <FeedFonts>
      <FlatList
        data={activities}
        extraData={visible}
        viewabilityConfig={visibility}
        onViewableItemsChanged={onVisible}
        ListHeaderComponent={
          <WeeklyStreakBar active={active} key={`${user.id}:${revision}`} userId={user.id} />
        }
        keyExtractor={(item) => item.activityId}
        renderItem={renderItem}
        ListEmptyComponent={!active ? null :
          isLoading || refreshing ? (
            <Loading label="Loading your feed"><FeedSkeleton /></Loading>
          ) : error ? (
            <View className="p-8 items-center justify-center">
              <FeedText weight="500" className="text-danger-text text-sm text-center">
                {error}
              </FeedText>
              <TouchableOpacity onPress={onRefresh} accessibilityRole="button" className="mt-3 px-4 py-2">
                <FeedText weight="500" className="text-accent-text">Try again</FeedText>
              </TouchableOpacity>
            </View>
          ) : (
            <View className="p-8 items-center justify-center">
              <Ionicons name="fitness-outline" size={48} color={colors.inkDisabled} />
              <FeedText weight="500" className="text-ink-muted text-sm mt-2 text-center">
                Tap Record to start tracking or use + to log a past activity.
              </FeedText>
            </View>
          )
        }
        onScrollBeginDrag={() => { scrolled.current = true }}
        onEndReached={() => {
          if (active && scrolled.current && hasMore && !error) onLoadMore()
        }}
        onEndReachedThreshold={0.5}
        ListFooterComponent={
          loadingMore && active ? (
            <ActivityIndicator className="py-4" color={colors.accent} />
          ) : activities.length > 0 && (hasMore || error) ? (
            <View className="items-center gap-2 py-4">
              {error && <FeedText weight="500" className="text-danger-text text-sm">{error}</FeedText>}
              <TouchableOpacity
                onPress={hasMore ? onLoadMore : onRefresh}
                accessibilityRole="button"
                className="rounded-xl bg-surface px-4 py-2"
              >
                <FeedText weight="500" className="text-ink">
                  {error ? "Try again" : "Load more"}
                </FeedText>
              </TouchableOpacity>
            </View>
          ) : null
        }
        showsVerticalScrollIndicator={false}
        contentContainerStyle={contentContainerStyle}
        refreshing={refreshing && activities.length > 0}
        onRefresh={onRefresh}
      />
    </FeedFonts>
  )
}
