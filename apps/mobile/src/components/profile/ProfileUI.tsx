import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons"
import type { PreferencesType } from "@repo/types"
import { type ReactElement, useState } from "react"
import { Pressable, ScrollView, View, useWindowDimensions } from "react-native"
import { metersToElevation } from "@repo/units"
import { FeedText } from "@/components/FeedText"
import { feedSport } from "@/components/feedSport"
import { useTheme } from "@/hooks/useTheme"
import type { SportFilter } from "@/lib/progress"

export type ProfileChrome = { identity: ReactElement, tabs: ReactElement }

export function formatTime(seconds: number) {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor(seconds % 3600 / 60)
  return [hours && `${hours}h`, minutes && `${minutes}m`, seconds % 60 && `${seconds % 60}s`]
    .filter(Boolean).join(" ") || "0s"
}

export function formatGain(metres: number, preferences: PreferencesType) {
  const unit = preferences.elevationUnit
  return `${metersToElevation(metres, unit)} ${unit === "feet" ? "ft" : "m"}`
}

export function TextAction({ label, onPress, disabled = false, chevron = false }: {
  label: string, onPress: () => void, disabled?: boolean, chevron?: boolean
}) {
  const { colors } = useTheme()
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
      className="min-h-11 flex-row items-center gap-1 py-2 active:opacity-60">
      <FeedText weight="700" className={disabled ? "text-sm text-ink-muted" : "shrink text-sm text-accent-text"}>
        {label}
      </FeedText>
      {chevron && <Ionicons name="chevron-forward" size={16} color={colors.accentText} />}
    </Pressable>
  )
}

export function ReadFailure({ label, retry, updated }: { label: string, retry: () => void, updated?: number }) {
  return (
    <View className="flex-row items-center gap-3 px-4 py-2">
      <FeedText className="flex-1 text-sm text-ink-secondary" accessibilityRole="alert">
        Couldn't load {label}.{updated ? ` Last updated ${new Date(updated).toLocaleString()}.` : ""}
      </FeedText>
      <TextAction label="Retry" onPress={retry} />
    </View>
  )
}

const sports: SportFilter[] = ["all", "run", "ride", "walk", "hike", "swim"]

export function SportChips({ sport, onSelect, options = sports }: {
  sport: SportFilter, onSelect: (sport: SportFilter) => void, options?: SportFilter[]
}) {
  const { colors } = useTheme()
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} className="grow-0"
      contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
      {options.map(value => {
        const current = value === sport
        const { label, icon } = value === "all" ? { label: "All sports", icon: "lightning-bolt" as const } : feedSport(value)
        return (
          <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: current }}
            onPress={() => onSelect(value)} className="min-h-11 justify-center active:opacity-60">
            <View className="min-h-9 flex-row items-center justify-center gap-1.5 rounded-full border px-3 py-1.5"
              style={{ backgroundColor: current ? colors.accentSoft : colors.surface,
                borderColor: current ? colors.accent : colors.lineStrong }}>
              <MaterialCommunityIcons name={icon} size={17} color={current ? colors.accentText : colors.inkSecondary} />
              <FeedText weight={current ? "700" : "500"} className={current ? "text-sm text-accent-text" : "text-sm text-ink"}>
                {label}
              </FeedText>
            </View>
          </Pressable>
        )
      })}
    </ScrollView>
  )
}

export function Stats({ values, compact }: {
  values: { label: string, value: string }[], compact?: boolean
}) {
  const { fontScale } = useWindowDimensions()
  const [width, setWidth] = useState(320)
  const stacked = width / fontScale < 255
  return (
    <View onLayout={event => setWidth(event.nativeEvent.layout.width)}
      className={stacked ? "gap-1" : "flex-row gap-2"}>
      {values.map(({ label, value }) => (
        <View key={label} className={stacked ? "flex-row flex-wrap items-center justify-between gap-1" : "flex-1 gap-0.5"}>
          <FeedText weight="500" className="text-xs text-ink-secondary">{label}</FeedText>
          <FeedText weight="700" numberOfLines={stacked ? undefined : 1} adjustsFontSizeToFit
            className={compact ? "text-base tracking-tight text-ink" : "text-xl tracking-tight text-ink"}
            style={{ fontVariant: ["tabular-nums"] }}>
            {value}
          </FeedText>
        </View>
      ))}
    </View>
  )
}
