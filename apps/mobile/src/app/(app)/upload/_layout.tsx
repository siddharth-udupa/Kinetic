import { Stack } from "expo-router"
import { useThemeStatusBarStyle } from "@/components/ui/shell/ThemeStatusBar"

export default function UploadLayout() {
  const statusBarStyle = useThemeStatusBarStyle()
  return <Stack screenOptions={{ headerShown: false, statusBarStyle }} />
}
