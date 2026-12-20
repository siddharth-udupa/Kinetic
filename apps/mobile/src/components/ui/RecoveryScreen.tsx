import { APP_NAME, type ColorTokens, getColors } from "@repo/shared"
import { type ErrorBoundaryProps, useCurrentRouteInfo, useRouter } from "expo-router"
import { Pressable, ScrollView, Text, useColorScheme, View } from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"
import Svg, { Circle, Path } from "react-native-svg"
import { useTheme } from "@/hooks/useTheme"

type Action = { label: string, onPress: () => void }
type RecoveryProps = {
  title: string
  description: string
  primary: Action
  secondary?: Action
}

function RecoveryView({ colors, title, description, primary, secondary }: RecoveryProps & { colors: ColorTokens }) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.page }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", alignItems: "center", padding: 24 }}>
        <View className="w-full max-w-sm items-center py-6">
          <Svg width={160} height={64} viewBox="0 0 180 72" fill="none" stroke={colors.accent}
            strokeWidth={5} strokeLinecap="round" accessible={false}>
            <Path d="M14 56h34a12 12 0 0 0 0-24H36a12 12 0 0 1 0-24h43a12 12 0 0 1 12 12v8" />
            <Path stroke={colors.inkMuted} strokeDasharray="2 10" d="M91 40v2a14 14 0 0 0 14 14h8" />
            <Path d="M128 56h6a14 14 0 0 0 14-14v-8a14 14 0 0 1 14-14h4" />
            <Circle fill={colors.page} cx={14} cy={56} r={7} />
            <Circle fill={colors.ink} stroke={colors.page} cx={166} cy={20} r={10} />
          </Svg>
          <Text accessibilityRole="header" accessibilityLiveRegion="polite"
            className="mt-7 text-center text-3xl font-bold tracking-tight text-ink">{title}</Text>
          <Text className="mt-3 text-center text-base leading-6 text-ink-secondary">{description}</Text>
          <Pressable accessibilityRole="button" onPress={primary.onPress}
            className="mt-7 min-h-12 justify-center rounded-full bg-ink px-8 py-3 active:opacity-75">
            <Text className="text-center text-base font-semibold text-surface">{primary.label}</Text>
          </Pressable>
          {secondary && (
            <Pressable accessibilityRole="button" onPress={secondary.onPress}
              className="mt-2 min-h-12 justify-center px-6 py-3 active:opacity-75">
              <Text className="text-center text-base font-semibold text-accent-text">{secondary.label}</Text>
            </Pressable>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

export default function RecoveryScreen(props: RecoveryProps) {
  const { colors } = useTheme()
  return <RecoveryView {...props} colors={colors} />
}

// The root layout, including ThemeProvider and the navigator, may have failed.
export function RootErrorBoundary({ retry }: ErrorBoundaryProps) {
  const scheme = useColorScheme()
  return (
    <RecoveryView
      colors={getColors(scheme === "dark" ? "dark" : "light")}
      title={`We couldn't open ${APP_NAME}`}
      description="Try again to reload the app. If it still won't open, close it and reopen it."
      primary={{ label: "Try again", onPress: retry }}
    />
  )
}

function screenTitle(section?: string, page?: string) {
  switch (section) {
    case "auth": return "We couldn't open sign-in"
    case "(onboarding)": return "We couldn't open account setup"
    case "dashboard": return "We couldn't open your dashboard"
    case "activities": return "We couldn't open this activity"
    case "routes": return page ? "We couldn't open the route editor" : "We couldn't load your routes"
    case "settings": return "We couldn't open your settings"
    case "upload": return "We couldn't open the activity form"
    case "recorder": return page === "save" ? "We couldn't show your recording" : "We couldn't open the recorder"
    default: return "We couldn't open this screen"
  }
}

export function ScreenErrorBoundary({ retry }: ErrorBoundaryProps) {
  const router = useRouter()
  const [group, section, page] = useCurrentRouteInfo()?.segments ?? []
  const saving = section === "upload" || (section === "recorder" && page === "save")
  const editing = section === "routes" && page
  const description = saving
    ? "If you already tapped Save, check your feed before saving again to avoid a duplicate."
    : section === "recorder"
      ? "Try opening the recorder again to check whether your activity is still recording."
      : "Try again to reopen this screen. If it still won't load, close the app and reopen it."

  return (
    <RecoveryScreen
      title={screenTitle(section ?? group, page)}
      description={description}
      primary={{ label: "Try again", onPress: retry }}
      secondary={editing
        ? { label: "My routes", onPress: () => router.dismissTo("/routes") }
        : group === "(app)" && section !== "dashboard"
          ? { label: "Go to dashboard", onPress: () => router.dismissTo("/dashboard") }
          : undefined}
    />
  )
}
