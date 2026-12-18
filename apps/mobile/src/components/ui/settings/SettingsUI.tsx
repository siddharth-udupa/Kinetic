import PageHeader from "@/components/ui/shell/PageHeader"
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

      <PageHeader title={title} onBack={() => router.back()} />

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
          <Text className="mb-6 text-base leading-6" style={{ color: colors.inkMuted }}>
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
      className="mb-3 text-lg tracking-tight font-bold"
      style={{ color: colors.ink }}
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
        className="size-11 items-center justify-center rounded-full"
        style={{ backgroundColor: colors.accentSoft }}
      >
        <Ionicons name={icon} size={18} color={colors.accent} />
      </View>

      <View className="min-w-0 flex-1">
        <Text className="text-base font-bold" style={{ color: colors.ink }}>
          {label}
        </Text>
        {value ? (
          <Text className="mt-1 text-sm" numberOfLines={1} style={{ color: colors.inkMuted }}>
            {value}
          </Text>
        ) : null}
      </View>

      <Ionicons name="chevron-forward" size={18} color={colors.inkMuted} />
    </Pressable>
  )
}
