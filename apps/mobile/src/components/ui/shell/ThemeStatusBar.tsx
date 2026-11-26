import { StatusBar } from "react-native"
import { useTheme } from "@/hooks/useTheme"

type Props = {
  /** Screens that paint under the bar (maps, headers) keep their edge-to-edge look. */
  translucent?: boolean
  backgroundColor?: string
}

/**
 * Expo Router's native Stack manages the Android status-bar tint itself and
 * defaults to `"light"` (white glyphs), which overrides the React Native
 * `StatusBar` component on focus. This is the value that Stack needs:
 * dark glyphs on a light theme, light glyphs on a dark one.
 */
export function useThemeStatusBarStyle(): "dark" | "light" {
  const { isDark } = useTheme()
  return isDark ? "light" : "dark"
}

/**
 * The React Native side of the same rule — needed for the fill colour and for
 * screens that are not hosted by a Stack. Kept in agreement with the hook so
 * neither can drift back to white-on-white.
 */
export function ThemeStatusBar({ translucent, backgroundColor }: Props) {
  const style = useThemeStatusBarStyle()
  const { colors } = useTheme()

  return (
    <StatusBar
      barStyle={style === "dark" ? "dark-content" : "light-content"}
      backgroundColor={backgroundColor ?? colors.surface}
      {...(translucent === undefined ? {} : { translucent })}
    />
  )
}
