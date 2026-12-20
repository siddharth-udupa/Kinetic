import "../../global.css"
import { useEffect } from "react"
import { cleanupStaleLocationTasks } from "../lib/locationTask"
import { ThemeProvider } from "../components/ThemeProvider"
import { ScreenErrorBoundary } from "../components/ui/RecoveryScreen"
import { ThemeStatusBar } from "../components/ui/shell/ThemeStatusBar"
import { Slot } from "expo-router"
import { GestureHandlerRootView } from "react-native-gesture-handler"

export { RootErrorBoundary as ErrorBoundary } from "../components/ui/RecoveryScreen"

export default function RootLayout() {
  useEffect(() => {
    cleanupStaleLocationTasks().catch((err) => {
      console.warn("[RootLayout] Stale task cleanup warning:", err)
    })
  }, [])

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider>
        {/* Every screen inherits the theme-inverted bar style. Screens that
            need translucency or a different fill can lay their own on top. */}
        <ThemeStatusBar />
        <Slot unstable_screenErrorBoundary={ScreenErrorBoundary} />
      </ThemeProvider>
    </GestureHandlerRootView>
  )
}
