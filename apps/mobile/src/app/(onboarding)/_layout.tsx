import { Stack } from "expo-router"
import { useThemeStatusBarStyle } from "@/components/ui/shell/ThemeStatusBar"

export default function OnboardingLayout() {
  const statusBarStyle = useThemeStatusBarStyle()

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        statusBarStyle,
        animation: "fade",
      }}
    />
  )
}
