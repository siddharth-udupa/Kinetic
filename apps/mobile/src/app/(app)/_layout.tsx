import { RouteSession } from "@/components/map/RouteSession"
import { Redirect, Stack } from "expo-router"
import { ActivityIndicator, View } from "react-native"
import { usePreferences } from "@/lib/preferencesStore"
import { useSession } from "@/lib/auth-client"
import { useTheme } from "@/hooks/useTheme"
import { useThemeStatusBarStyle } from "@/components/ui/shell/ThemeStatusBar"

export default function AppLayout() {
  const { data: session, isPending } = useSession()
  const { status, preferences } = usePreferences()
  const { colors } = useTheme()
  const statusBarStyle = useThemeStatusBarStyle()

  // Gated here rather than per screen, so a protected screen never mounts
  // unauthenticated and never fires a doomed request.
  if (isPending || (session && (status === "idle" || status === "loading"))) {
    return (
      <View className="flex-1 items-center justify-center bg-page">
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    )
  }

  if (!session) {
    return <Redirect href="/(auth)/auth" />
  }

  if (status === "error") return <Redirect href="/" />
  if (!preferences?.onBoarded) return <Redirect href="/(onboarding)" />

  // Explicit, not "auto": react-native-screens falls back to light glyphs on
  // Android when this is unset (or "auto"), which vanishes on a light screen.
  return <RouteSession key={session.user.id}>
    <Stack screenOptions={{ headerShown: false, statusBarStyle }} />
  </RouteSession>
}
