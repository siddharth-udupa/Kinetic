import { Ionicons } from "@expo/vector-icons"
import { distanceUnitLabel, metersToDistance } from "@repo/units"
import type { ComponentProps, ReactNode } from "react"
import { KeyboardAvoidingView, Modal, Platform, Pressable, Text, View } from "react-native"
import Animated, { FadeIn, FadeInDown, useReducedMotion } from "react-native-reanimated"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { useTheme } from "@/hooks/useTheme"
import { usePreferences } from "@/lib/preferencesStore"

export function useDistance() {
  const { preferences } = usePreferences()
  const unit = preferences?.distanceUnit ?? "metric"
  return (m: number) => `${metersToDistance(m, unit).toFixed(2)} ${distanceUnitLabel(unit)}`
}

export function Tool({ icon, label, onPress, active, disabled, danger }: {
  icon: ComponentProps<typeof Ionicons>["name"]
  label: string
  onPress: () => void
  active?: boolean
  disabled?: boolean
  danger?: boolean
}) {
  const { colors } = useTheme()
  return <Pressable accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{ disabled, selected: active }} disabled={disabled} onPress={onPress}
    className={`size-11 items-center justify-center rounded-xl active:bg-surface-pressed ${disabled ? "opacity-30" : ""}`}>
    <Ionicons name={icon} size={21} color={danger ? colors.dangerText : active ? colors.accentText : colors.ink} />
  </Pressable>
}

export function Sheet({ title, close, children }: {
  title: string, close: () => void, children: ReactNode
}) {
  const { bottom, top } = useSafeAreaInsets()
  const reduced = useReducedMotion()
  const { colors } = useTheme()
  return <Modal visible transparent onRequestClose={close} statusBarTranslucent>
    <KeyboardAvoidingView style={{ flex: 1, justifyContent: "flex-end", paddingTop: top + 20 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <Animated.View entering={reduced ? undefined : FadeIn.duration(140)} style={{ position: "absolute", inset: 0, backgroundColor: colors.overlay }}>
        <Pressable accessibilityLabel="Dismiss" onPress={close} className="flex-1" />
      </Animated.View>
      <Animated.View entering={reduced ? undefined : FadeInDown.duration(190).withInitialValues({ transform: [{ translateY: 14 }] })}
        style={{ paddingBottom: Math.max(16, bottom), maxHeight: "90%", backgroundColor: colors.surface,
          borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 16, paddingTop: 8 }}>
        <View className="flex-row items-center justify-between pb-2">
          <Text className="text-lg font-bold text-ink">{title}</Text>
          <Tool icon="close" label="Close" onPress={close} />
        </View>
        {children}
      </Animated.View>
    </KeyboardAvoidingView>
  </Modal>
}
