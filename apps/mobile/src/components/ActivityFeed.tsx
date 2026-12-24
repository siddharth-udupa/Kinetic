import { useCallback, useRef, useState } from "react"
import { FlatList, TouchableOpacity, View, Text, ActivityIndicator, type ViewToken, type FlatListProps } from "react-native"
import { FeedSkeleton } from "./ui/loading/FeedSkeleton"
import { Loading } from "./ui/loading/Skeleton"
import WeeklyStreakBar from "./WeeklyStreakBar"
import ActivtyCard from "./ActivtyCard"
import { Ionicons } from "@expo/vector-icons"
import type { ActivityCardType } from "@repo/types"
import { DEFAULT_PREFERENCES, usePreferences } from "@/lib/preferencesStore"
import type { User } from "@/lib/auth-client"
import { useTheme } from "@/hooks/useTheme"

const visibility = { minimumViewTime: 200, itemVisiblePercentThreshold: 5 }

interface ActivityFeedProps {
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

  const [visible, setVisible] = useState(new Set<string>())
  const onVisible = useCallback(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    setVisible(new Set(viewableItems.map(token => token.key)))
  }, [])
  const scrolled = useRef(false)

  return (
    <FlatList
      data={activities}
      extraData={visible}
      viewabilityConfig={visibility}
      onViewableItemsChanged={onVisible}
      ListHeaderComponent={
        <WeeklyStreakBar key={`${user.id}:${revision}`} userId={user.id} />
      }
      keyExtractor={(item) => item.activityId}
      renderItem={({ item }) => (
        <ActivtyCard
          activity={item}
          showMap={visible.has(item.activityId)}
          preferences={preferences ?? DEFAULT_PREFERENCES}
          user={user}
        />
      )}
      ListEmptyComponent={
        isLoading || refreshing ? (
          <Loading label="Loading your feed"><FeedSkeleton /></Loading>
        ) : error ? (
          <View className="p-8 items-center justify-center">
            <Text className="text-danger-text text-sm text-center font-medium">
              {error}
            </Text>
            <TouchableOpacity onPress={onRefresh} accessibilityRole="button" className="mt-3 px-4 py-2">
              <Text className="text-accent-text font-semibold">Try again</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View className="p-8 items-center justify-center">
            <Ionicons name="fitness-outline" size={48} color={colors.inkDisabled} />
            <Text className="text-ink-muted text-sm mt-2 text-center font-medium">
              Tap Record to start tracking or use + to log a past activity.
            </Text>
          </View>
        )
      }
      onScrollBeginDrag={() => { scrolled.current = true }}
      onEndReached={() => {
        if (scrolled.current && hasMore && !error) onLoadMore()
      }}
      onEndReachedThreshold={0.5}
      ListFooterComponent={
        loadingMore ? (
          <ActivityIndicator className="py-4" color={colors.accent} />
        ) : activities.length > 0 && (hasMore || error) ? (
          <View className="items-center gap-2 py-4">
            {error && <Text className="text-danger-text text-sm">{error}</Text>}
            <TouchableOpacity
              onPress={hasMore ? onLoadMore : onRefresh}
              accessibilityRole="button"
              className="rounded-xl bg-surface px-4 py-2"
            >
              <Text className="text-ink font-semibold">
                {error ? "Try again" : "Load more"}
              </Text>
            </TouchableOpacity>
          </View>
        ) : null
      }
      showsVerticalScrollIndicator={false}
      contentContainerStyle={contentContainerStyle}
      refreshing={refreshing && activities.length > 0}
      onRefresh={onRefresh}
    />
  )
}
