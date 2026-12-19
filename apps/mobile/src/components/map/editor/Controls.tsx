import { Ionicons } from "@expo/vector-icons"
import { distanceUnitLabel, metersToDistance } from "@repo/units"
import type { ComponentProps } from "react"
import { Pressable, StyleSheet, Text } from "react-native"
import Animated, { useAnimatedStyle, useReducedMotion, withTiming } from "react-native-reanimated"
import { useTheme } from "@/hooks/useTheme"
import { usePreferences } from "@/lib/preferencesStore"

export function useDistance() {
  return useRouteUnits().distance
}

export function useRouteUnits() {
  const { preferences } = usePreferences()
  const unit = preferences?.distanceUnit ?? "metric"
  const distance = (m: number) => `${metersToDistance(m, unit).toFixed(2)} ${distanceUnitLabel(unit)}`
  return { distance, unit }
}

export function Tool({ icon, label, onPress, active, disabled, danger, caption }: {
  icon: ComponentProps<typeof Ionicons>["name"]
  label: string
  onPress: () => void
  active?: boolean
  disabled?: boolean
  danger?: boolean
  caption?: string
}) {
  const { colors } = useTheme()
  const reduced = useReducedMotion()
  const highlight = useAnimatedStyle(() => ({
    opacity: withTiming(active ? 1 : 0, { duration: reduced ? 0 : 130 }),
  }))
  const color = danger ? colors.dangerText : active ? colors.accentText : colors.ink
  return <Pressable accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{ disabled, selected: active }} disabled={disabled} onPress={onPress}
    style={caption ? styles.tool : styles.iconButton}
    className={`items-center justify-center rounded-xl active:bg-surface-pressed ${disabled ? "opacity-35" : ""}`}>
    {active !== undefined && <Animated.View pointerEvents="none"
      style={[StyleSheet.absoluteFill, { borderRadius: 12, backgroundColor: colors.accentSoft }, highlight]} />}
    <Ionicons name={icon} size={21} color={color} style={styles.icon} />
    {caption && <Text style={{ color }} className="mt-1 text-center text-xs font-semibold">{caption}</Text>}
  </Pressable>
}

const styles = StyleSheet.create({
  tool: { flex: 1, minHeight: 60, paddingVertical: 7 },
  iconButton: { width: 44, height: 44 },
  icon: { width: 24, lineHeight: 24, textAlign: "center", includeFontPadding: false },
})
