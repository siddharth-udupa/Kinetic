import { Pressable, Text, View } from "react-native"
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated"
import { Ionicons } from "@expo/vector-icons"
import type { ComponentProps, ReactNode } from "react"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { useTheme } from "@/hooks/useTheme"
import { APP_NAME } from "@repo/shared"

type IconName = ComponentProps<typeof Ionicons>["name"]

/** Mark and wordmark, on the same accent-soft plate the onboarding badges use. */
export function BrandMark({ compact = false }: { compact?: boolean }) {
  const { colors } = useTheme()

  return (
    <View className="flex-row items-center gap-2.5">
      <View
        className="items-center justify-center rounded-xl"
        style={{ width: 34, height: 34, backgroundColor: colors.accentSoft }}
      >
        <Ionicons name="flash" size={16} color={colors.accent} />
      </View>

      {compact ? null : (
        <Text className="text-[21px] font-black tracking-tight" style={{ color: colors.ink }}>
          {APP_NAME}
        </Text>
      )}
    </View>
  )
}

export function usePressFeedback() {
  const scale = useSharedValue(1)
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }))
  return {
    style,
    handlers: {
      onPressIn: () => { scale.value = withTiming(0.89, { duration: 80 }) },
      onPressOut: () => { scale.value = withTiming(1, { duration: 170 }) },
    },
  }
}

export function HeaderIconButton({ icon, label, onPress }: {
  icon: IconName
  label: string
  onPress: () => void
}) {
  const { colors } = useTheme()
  const press = usePressFeedback()

  return (
    <Pressable
      {...press.handlers}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      className="size-11 items-center justify-center"
    >
      <Animated.View style={press.style}>
        <Ionicons name={icon} size={icon === "add-outline" ? 29 : 24} color={colors.ink} />
      </Animated.View>
    </Pressable>
  )
}

export function TopBar({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets()
  const { colors } = useTheme()

  return (
    <View
      className="border-b border-line bg-surface"
      style={{ paddingTop: insets.top, paddingLeft: insets.left + 14, paddingRight: insets.right + 6 }}
    >
      <View className="min-h-[68px] flex-row items-center justify-between">
        <View className="flex-1 flex-row items-center gap-1">
          <Ionicons name="flash" size={26} color={colors.accent} />
          <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2}
            className="shrink text-2xl font-black tracking-tight text-ink">
            {APP_NAME}
          </Text>
        </View>
        <View className="flex-row items-center">{children}</View>
      </View>
    </View>
  )
}

export type TabKey = "home" | "maps" | "groups" | "you"

type TabItem = {
  key: TabKey | "record"
  label: string
  icon: IconName
  iconActive: IconName
}

export const TABS: TabItem[] = [
  { key: "home", label: "Home", icon: "home-outline", iconActive: "home" },
  { key: "maps", label: "Maps", icon: "map-outline", iconActive: "map" },
  { key: "record", label: "Record", icon: "radio-button-on", iconActive: "radio-button-on" },
  { key: "groups", label: "Groups", icon: "people-outline", iconActive: "people" },
  { key: "you", label: "You", icon: "person-outline", iconActive: "person" },
]

export function TabBarFrame({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets()
  return (
    <View className="border-t border-line bg-surface" style={{
      paddingLeft: insets.left + 6,
      paddingRight: insets.right + 6,
      paddingBottom: insets.bottom + 6,
    }}>
      <View className="min-h-[76px] flex-row">{children}</View>
    </View>
  )
}

export function TabBar({ activeTab, onSelect, onRecord }: {
  activeTab: TabKey
  onSelect: (tab: TabKey) => void
  onRecord: () => void
}) {
  const reducedMotion = useReducedMotion()
  const index = TABS.findIndex(tab => tab.key === activeTab)

  return (
    <TabBarFrame>
      <Animated.View pointerEvents="none" style={{
        position: "absolute",
        top: 7,
        bottom: 7,
        left: 0,
        transform: [{ translateX: `${index * 100}%` }],
        width: `${100 / TABS.length}%`,
        alignItems: "center",
        transitionProperty: "transform",
        transitionDuration: reducedMotion ? 0 : 230,
        transitionTimingFunction: "ease-out",
      }}>
        <View className="w-full max-w-24 flex-1 px-1">
          <View className="flex-1 rounded-2xl bg-accent-soft" />
        </View>
      </Animated.View>
      {TABS.map(tab => {
        const key = tab.key
        return (
          <TabButton key={key} tab={tab} selected={activeTab === key}
            onPress={key === "record" ? onRecord : () => onSelect(key)} />
        )
      })}
    </TabBarFrame>
  )
}

function TabButton({ tab, selected, onPress }: {
  tab: TabItem
  selected: boolean
  onPress: () => void
}) {
  const { colors, isDark } = useTheme()
  const press = usePressFeedback()
  const record = tab.key === "record"

  return (
    <Pressable
      {...press.handlers}
      onPress={onPress}
      accessibilityRole={record ? "button" : "tab"}
      accessibilityState={record ? undefined : { selected }}
      accessibilityLabel={record ? "Record an activity" : tab.label}
      className="flex-1 items-center justify-center gap-1 py-3"
    >
      <Animated.View style={[{ height: 32, justifyContent: "center" }, press.style]}>
        <Ionicons name={selected ? tab.iconActive : tab.icon} size={record ? 30 : 23}
          color={record ? colors.accent : colors.ink}
          style={{ opacity: record && isDark ? 0.82 : 1 }} />
      </Animated.View>
      <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.25}
        className="text-[13px] leading-[17px] font-semibold"
        style={{ color: selected ? colors.ink : colors.inkSecondary }}>
        {tab.label}
      </Text>
    </Pressable>
  )
}
