import { Ionicons } from "@expo/vector-icons"
import { distanceUnitLabel, metersToDistance } from "@repo/units"
import type { ComponentProps } from "react"
import { Pressable, StyleSheet, Text } from "react-native"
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

export function Tool({ icon, label, onPress, disabled, danger, floating }: {
  icon: ComponentProps<typeof Ionicons>["name"]
  label: string
  onPress: () => void
  disabled?: boolean
  danger?: boolean
  floating?: boolean
}) {
  const { colors } = useTheme()
  return <Pressable accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={styles.iconButton}
    className={`items-center justify-center active:bg-surface-pressed ${floating ? "rounded-full bg-surface shadow-md" : "rounded-xl"}`}>
    <Ionicons name={icon} size={22} color={danger ? colors.dangerText : colors.ink}
      style={[styles.icon, disabled && { opacity: 0.3 }]} />
  </Pressable>
}

export function Metric({ label, value }: { label: string; value: string }) {
  return <>
    <Text numberOfLines={1} adjustsFontSizeToFit className="text-xs font-medium text-ink-secondary">{label}</Text>
    <Text numberOfLines={1} adjustsFontSizeToFit className="text-xl font-bold tracking-tight tabular-nums text-ink">{value}</Text>
  </>
}

const styles = StyleSheet.create({
  iconButton: { width: 44, height: 44 },
  icon: { width: 24, lineHeight: 24, textAlign: "center", includeFontPadding: false },
})
