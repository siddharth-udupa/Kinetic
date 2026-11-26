import { Stack } from "expo-router"
import { SettingsProvider } from "@/components/ui/settings/SettingsProvider"
import { useThemeStatusBarStyle } from "@/components/ui/shell/ThemeStatusBar"

/** Keeps one preference context across the hub and its menu screens. */
export default function SettingsLayout() {
  const statusBarStyle = useThemeStatusBarStyle()

  return (
    <SettingsProvider>
      <Stack screenOptions={{ headerShown: false, statusBarStyle }} />
    </SettingsProvider>
  )
}
