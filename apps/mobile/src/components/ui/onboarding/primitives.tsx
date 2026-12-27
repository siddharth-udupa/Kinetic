import type { ReactNode } from "react"
import { ActivityIndicator, Pressable, Text, View } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { COLORS, getColors } from "@repo/shared"
import type { OnboardingPrefs, PrefValue } from "@repo/units"
import { useTheme } from "@/hooks/useTheme"

export type IconName = keyof typeof Ionicons.glyphMap

/** The one saturated surface allowed on a slide; every other control is muted. */
export function PrimaryButton({
  label,
  onPress,
  disabled = false,
  loading = false,
  icon,
}: {
  label: string
  onPress: () => void
  disabled?: boolean
  loading?: boolean
  icon?: IconName
}) {
  const { colors } = useTheme()
  const blocked = disabled && !loading
  const contentColor = blocked ? colors.inkMuted : colors.onAccent

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      className="h-14 w-full rounded-2xl flex-row items-center justify-center gap-2 active:opacity-80"
      style={{ backgroundColor: blocked ? colors.surfaceMuted : colors.accent }}
    >
      {loading ? (
        <ActivityIndicator color={colors.onAccent} />
      ) : (
        <>
          <Text className="text-[16px] font-semibold" style={{ color: contentColor }}>
            {label}
          </Text>
          {icon ? <Ionicons name={icon} size={18} color={contentColor} /> : null}
        </>
      )}
    </Pressable>
  )
}

/** Muted track with the chosen option lifted onto a raised pill. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { label: string; value: T }[]
  value: T
  onChange: (value: T) => void
}) {
  const { colors } = useTheme()

  return (
    <View
      className="flex-row rounded-xl p-1 gap-1"
      style={{ backgroundColor: colors.surfaceMuted }}
    >
      {options.map((option) => {
        const selected = option.value === value
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={option.label}
            className="flex-1 h-10 rounded-lg items-center justify-center px-1 border active:opacity-70"
            style={{
              backgroundColor: selected ? colors.raised : "transparent",
              borderColor: selected ? colors.raisedBorder : "transparent",
            }}
          >
            <Text
              className="text-[13px] font-semibold"
              numberOfLines={1}
              style={{ color: selected ? colors.accentText : colors.inkSecondary }}
            >
              {option.label}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

/** A labelled segmented control — the repeating unit of the units screen. */
export function SettingRow<K extends keyof OnboardingPrefs>({
  label,
  icon,
  options,
  value,
  onChange,
}: {
  label: string
  icon: IconName
  options: { label: string; value: PrefValue<K> }[]
  value: PrefValue<K>
  onChange: (value: PrefValue<K>) => void
}) {
  const { colors } = useTheme()

  return (
    <View className="mb-4">
      <View className="flex-row items-center gap-2 mb-2.5">
        <Ionicons name={icon} size={15} color={colors.inkMuted} />
        <Text className="text-[13px] font-semibold" style={{ color: colors.inkSecondary }}>
          {label}
        </Text>
      </View>
      <Segmented options={options} value={value} onChange={onChange} />
    </View>
  )
}

export function Banner({
  tone,
  icon,
  children,
}: {
  tone: "info" | "danger"
  icon: IconName
  children: ReactNode
}) {
  const { colors } = useTheme()
  const isDanger = tone === "danger"

  return (
    <View
      className="flex-row items-start gap-2.5 rounded-xl px-3.5 py-3 mb-4"
      style={{ backgroundColor: isDanger ? colors.dangerSoft : colors.accentSoft }}
    >
      <Ionicons
        name={icon}
        size={16}
        color={isDanger ? colors.danger : colors.accent}
        style={{ marginTop: 1 }}
      />
      <Text
        className="flex-1 text-[13px] leading-5"
        style={{ color: isDanger ? colors.danger : colors.inkSecondary }}
      >
        {children}
      </Text>
    </View>
  )
}

/** Hoisted: declared inside the renderer, it would remount on every render. */
function PreviewHalf({ tone }: { tone: "light" | "dark" }) {
  // The palette for `tone`, not the live one: showing the unpicked theme is the point.
  const p = getColors(tone)
  return (
    <View className="flex-1 h-full px-1.5 py-2" style={{ backgroundColor: p.surface }}>
      <View className="h-1 w-4 rounded-full mb-1" style={{ backgroundColor: p.lineStrong }} />
      <View className="h-1 w-6 rounded-full mb-1" style={{ backgroundColor: p.line }} />
      <View className="h-1 w-5 rounded-full" style={{ backgroundColor: p.accent }} />
    </View>
  )
}

/** Miniature of the app in a given theme, so the choice is made by looking. */
export function ThemePreview({ scheme }: { scheme: "light" | "dark" | "system" }) {
  const dominant = scheme === "system" ? "light" : scheme

  return (
    <View
      className="h-16 w-full rounded-xl overflow-hidden border"
      style={{ borderColor: getColors(dominant).lineStrong }}
    >
      <View className="flex-1 flex-row">
        {scheme === "system" ? (
          <>
            <PreviewHalf tone="light" />
            <View className="w-px" style={{ backgroundColor: COLORS.light.inkDisabled }} />
            <PreviewHalf tone="dark" />
          </>
        ) : (
          <PreviewHalf tone={scheme} />
        )}
      </View>
    </View>
  )
}
