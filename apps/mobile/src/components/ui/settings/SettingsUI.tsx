import type { ReactNode } from "react"
import { Pressable, ScrollView, Text, View } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { useRouter } from "expo-router"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { useTheme } from "@/hooks/useTheme"
import { ThemeStatusBar } from "@/components/ui/shell/ThemeStatusBar"

/** The settings screens own their header — the (app) stack hides the native one. */
export function SettingsShell({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle?: string
  children: ReactNode
}) {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { colors } = useTheme()

  return (
    <View className="flex-1 bg-page">
      <ThemeStatusBar />

      <View
        className="border-b px-4 pb-3"
        style={{
          paddingTop: Math.max(insets.top, 12),
          backgroundColor: colors.surface,
          borderColor: colors.line,
        }}
      >
        <View className="h-11 flex-row items-center gap-3">
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            hitSlop={8}
            className="size-9 items-center justify-center rounded-xl active:opacity-70"
            style={{ backgroundColor: colors.surfaceMuted }}
          >
            <Ionicons name="arrow-back" size={19} color={colors.inkSecondary} />
          </Pressable>
          <Text className="text-[17px] font-bold" style={{ color: colors.ink }}>
            {title}
          </Text>
        </View>
      </View>

      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: 20,
          paddingBottom: Math.max(insets.bottom, 16) + 32,
        }}
      >
        {subtitle ? (
          <Text className="mb-6 text-[14px] leading-5" style={{ color: colors.inkMuted }}>
            {subtitle}
          </Text>
        ) : null}
        {children}
      </ScrollView>
    </View>
  )
}

export function SettingsGroup({ children }: { children: ReactNode }) {
  const { colors } = useTheme()

  return (
    <View
      className="mb-5 overflow-hidden rounded-2xl border"
      style={{ backgroundColor: colors.surface, borderColor: colors.line }}
    >
      {children}
    </View>
  )
}

export function SettingsDivider() {
  const { colors } = useTheme()
  return <View className="h-px" style={{ backgroundColor: colors.line }} />
}

export function SettingsLabel({ children }: { children: ReactNode }) {
  const { colors } = useTheme()

  return (
    <Text
      className="mb-2.5 text-[11px] font-semibold uppercase tracking-widest"
      style={{ color: colors.inkMuted, letterSpacing: 1.4 }}
    >
      {children}
    </Text>
  )
}

/** A destination on the settings hub. Value doubles as a summary of the screen. */
export function SettingsMenuRow({
  icon,
  label,
  value,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap
  label: string
  value?: string
  onPress: () => void
}) {
  const { colors } = useTheme()

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      className="flex-row items-center gap-3 px-4 py-4 active:opacity-70"
    >
      <View
        className="size-9 items-center justify-center rounded-xl"
        style={{ backgroundColor: colors.accentSoft }}
      >
        <Ionicons name={icon} size={18} color={colors.accent} />
      </View>

      <View className="min-w-0 flex-1">
        <Text className="text-[15px] font-semibold" style={{ color: colors.ink }}>
          {label}
        </Text>
        {value ? (
          <Text className="mt-0.5 text-[12px]" numberOfLines={1} style={{ color: colors.inkMuted }}>
            {value}
          </Text>
        ) : null}
      </View>

      <Ionicons name="chevron-forward" size={18} color={colors.inkMuted} />
    </Pressable>
  )
}
