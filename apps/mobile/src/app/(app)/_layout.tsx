import { RouteSession } from "@/components/map/RouteSession"
import { AthleteProvider } from "@/components/profile/AthleteProvider"
import { Redirect, Stack } from "expo-router"
import AppOpeningScreen from "@/components/ui/loading/AppOpeningScreen"
import ScreenSkeleton from "@/components/ui/loading/ScreenSkeleton"
import { usePreferences } from "@/lib/preferencesStore"
import { useSession } from "@/lib/auth-client"
import { useThemeStatusBarStyle } from "@/components/ui/shell/ThemeStatusBar"

export default function AppLayout() {
  const { data: session, isPending } = useSession()
  const { status, preferences } = usePreferences()
  const statusBarStyle = useThemeStatusBarStyle()

  // Gated here rather than per screen, so a protected screen never mounts
  // unauthenticated and never fires a doomed request.
  if (isPending) return <AppOpeningScreen />
  if (session && (status === "idle" || status === "loading")) {
    return <ScreenSkeleton />
  }

  if (!session) {
    return <Redirect href="/(auth)/auth" />
  }

  if (status === "error") return <Redirect href="/" />
  if (!preferences?.onBoarded) return <Redirect href="/(onboarding)" />

  // Explicit, not "auto": react-native-screens falls back to light glyphs on
  // Android when this is unset (or "auto"), which vanishes on a light screen.
  return <RouteSession key={session.user.id}>
    <AthleteProvider account={session.user}>
      <Stack screenOptions={{ headerShown: false, statusBarStyle }}>
        <Stack.Screen name="dashboard" />
        <Stack.Screen name="activities/[id]" dangerouslySingular />
      </Stack>
    </AthleteProvider>
  </RouteSession>
}
