import { Redirect } from "expo-router"
import { ActivityIndicator, Pressable, Text, View } from "react-native"
import { useSession } from "@/lib/auth-client"
import { hydratePreferences, usePreferences } from "@/lib/preferencesStore"
import { useTheme } from "@/hooks/useTheme"

export default function Index() {
  const { data: session, isPending } = useSession()
  const { status, preferences } = usePreferences()
  const { colors } = useTheme()

  if (isPending || (session && (status === "idle" || status === "loading"))) {
    return (
      <View className="flex-1 items-center justify-center bg-page">
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    )
  }

  if (!session) return <Redirect href="/(auth)/auth" />

  if (status === "error") {
    return (
      <View className="flex-1 items-center justify-center gap-4 bg-page p-6">
        <Text className="text-ink text-center">Could not load your preferences.</Text>
        <Pressable
          onPress={() => void hydratePreferences(session.user.id)}
          className="rounded-xl bg-accent px-5 py-3"
          accessibilityRole="button"
        >
          <Text className="font-semibold text-on-accent">Try again</Text>
        </Pressable>
      </View>
    )
  }

  if (!preferences?.onBoarded) return <Redirect href="/(onboarding)" />

  return <Redirect href="/(app)/dashboard" />
}
