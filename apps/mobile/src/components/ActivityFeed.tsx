import { FlatList, TouchableOpacity, View, Text, ActivityIndicator, type FlatListProps } from "react-native"
import TrackBend from "@/components/ui/shell/TrackBend"
import ActivtyCard from "./ActivtyCard"
import { Ionicons } from "@expo/vector-icons"
import type { ActivityCardType } from "@repo/types"
import { DEFAULT_PREFERENCES, usePreferences } from "@/lib/preferencesStore"
import type { User } from "@/lib/auth-client"
import { useTheme } from "@/hooks/useTheme"

interface ActivityFeedProps {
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

  if (isLoading && activities.length === 0) {
    return (
      <View className="flex-1 justify-center items-center p-8 bg-page">
        <ActivityIndicator size="large" color={colors.accent} />
        <Text className="text-ink-muted text-sm mt-3 font-medium">
          Loading activities...
        </Text>
      </View>
    )
  }

  return (
    <FlatList
      data={activities}
      ListHeaderComponent={
        <View className="w-full max-w-[680px] self-center flex-row items-center bg-surface overflow-hidden">
          <Text accessibilityRole="header" className="flex-1 pl-5 py-6 text-3xl tracking-tight font-black text-ink">Training log</Text>
          <View className="w-32 h-20"><TrackBend /></View>
        </View>
      }
      keyExtractor={(item) => item.activityId}
      renderItem={({ item }) => (
        <ActivtyCard
          activity={item}
          preferences={preferences ?? DEFAULT_PREFERENCES}
          user={user}
        />
      )}
      ListEmptyComponent={
        error ? (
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
      onEndReached={hasMore && !error ? onLoadMore : undefined}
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
      refreshing={refreshing}
      onRefresh={onRefresh}
    />
  )
}
