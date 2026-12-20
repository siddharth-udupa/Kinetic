import { BrandMark } from "@/components/ui/shell/Navigation"
import RecoveryScreen from "@/components/ui/RecoveryScreen"
import { Redirect } from "expo-router"
import { ActivityIndicator, View } from "react-native"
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
        <BrandMark />
        <ActivityIndicator className="mt-6" size="small" color={colors.accent} />
      </View>
    )
  }

  if (!session) return <Redirect href="/(auth)/auth" />

  if (status === "error") {
    return (
      <RecoveryScreen
        title="We couldn't load your preferences"
        description="We need your settings to finish opening the app. Check your connection and try again."
        primary={{ label: "Try again", onPress: () => hydratePreferences(session.user.id) }}
      />
    )
  }

  if (!preferences?.onBoarded) return <Redirect href="/(onboarding)" />

  return <Redirect href="/(app)/dashboard" />
}
