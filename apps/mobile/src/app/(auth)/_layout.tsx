import { Stack } from "expo-router"
import { useThemeStatusBarStyle } from "@/components/ui/shell/ThemeStatusBar"

export default function AuthLayout() {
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