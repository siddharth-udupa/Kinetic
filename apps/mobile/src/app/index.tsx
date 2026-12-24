import RecoveryScreen from "@/components/ui/RecoveryScreen"
import { Redirect } from "expo-router"
import { DashboardSkeleton } from "@/components/ui/loading/FeedSkeleton"
import { useSession } from "@/lib/auth-client"
import { hydratePreferences, usePreferences } from "@/lib/preferencesStore"

export default function Index() {
  const { data: session, isPending } = useSession()
  const { status, preferences } = usePreferences()

  if (isPending || (session && (status === "idle" || status === "loading"))) {
    return <DashboardSkeleton label="Opening app" />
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
