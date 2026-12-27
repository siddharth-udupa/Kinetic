import { useRouter } from "expo-router"
import { useState } from "react"
import { FlatList, Pressable, Text, TextInput } from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"
import PageHeader from "@/components/ui/shell/PageHeader"
import { useActivities } from "@/hooks/useActivities"
import { useTheme } from "@/hooks/useTheme"
import { useSession } from "@/lib/auth-client"

export default function SearchScreen() {
  const router = useRouter()
  const { colors } = useTheme()
  const { data: session } = useSession()
  const { activities, hasMore, loadMore, loadingMore, isLoading, error } = useActivities(session?.user.id)
  const [query, setQuery] = useState("")
  const term = query.trim().toLowerCase()
  const results = activities.filter(activity =>
    [activity.title || "Untitled activity", activity.type].some(value => value?.toLowerCase().includes(term)),
  )

  return (
    <SafeAreaView edges={["left", "right", "bottom"]} style={{ flex: 1, backgroundColor: colors.surface, paddingBottom: 6 }}>
      <PageHeader title="Search activities" onBack={() => router.dismissTo("/(app)/dashboard")} />
      <TextInput
        accessibilityLabel="Search by title or sport"
        placeholder="Search by title or sport"
        placeholderTextColor={colors.inkMuted}
        value={query}
        onChangeText={setQuery}
        returnKeyType="search"
        className="m-4 rounded-xl bg-surface-muted px-4 py-3 text-base text-ink"
      />
      <FlatList
        keyboardShouldPersistTaps="handled"
        data={results}
        keyExtractor={item => item.activityId}
        renderItem={({ item }) => (
          <Pressable accessibilityRole="button" onPress={() => router.push(`/activities/${item.activityId}`)}
            className="border-b border-line px-5 py-4 active:opacity-70">
            <Text className="text-base font-semibold text-ink">{item.title || "Untitled activity"}</Text>
            <Text className="mt-1 text-sm text-ink-secondary">{item.type}</Text>
          </Pressable>
        )}
        ListEmptyComponent={
          <Text className="p-5 text-center text-ink-secondary">
            {isLoading ? "Loading activities…" : error || "No matches in loaded activities."}
          </Text>
        }
        ListFooterComponent={hasMore ? (
          <Pressable accessibilityRole="button" disabled={loadingMore} onPress={loadMore} className="p-5">
            <Text className="text-center font-semibold text-accent-text">
              {loadingMore ? "Loading…" : "Search older activities"}
            </Text>
          </Pressable>
        ) : null}
      />
    </SafeAreaView>
  )
}
