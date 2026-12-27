import { createContext, type ReactNode, useContext, useLayoutEffect } from "react"
import { ActivityIndicator, Pressable, ScrollView, Text, type TextProps, View } from "react-native"
import { ArrowLeft, ArrowRight } from "lucide-react-native"
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated"
import type { OnboardingPrefs } from "@repo/units"
import { useTheme } from "@/hooks/useTheme"

export type Navigation = { onBack: () => void; onNext: () => void }
export type Fields = Navigation & {
  prefs: OnboardingPrefs
  onChange: <K extends keyof OnboardingPrefs>(key: K, value: OnboardingPrefs[K]) => void
}

const faces = {
  regular: "Geist_400Regular",
  medium: "Geist_500Medium",
  semibold: "Geist_600SemiBold",
  bold: "Geist_700Bold",
}

export function Label({ weight = "regular", style, ...props }: TextProps & { weight?: keyof typeof faces }) {
  return <Text {...props} style={[{ fontFamily: faces[weight] }, style]} />
}

export const SlideDirection = createContext<1 | -1>(1)

function useSlideEntrance() {
  const direction = useContext(SlideDirection)
  const reducedMotion = useReducedMotion()
  const progress = useSharedValue(reducedMotion ? 1 : 0)

  // Each step mounts a new shell. Keep the footer fixed while the content settles.
  useLayoutEffect(() => {
    progress.set(withTiming(1, { duration: 360, easing: Easing.bezier(0.2, 0.75, 0.25, 1) }))
  }, [progress])

  return useAnimatedStyle(() => ({
    opacity: progress.get(),
    transform: [{ translateX: direction * 28 * (1 - progress.get()) }],
  }))
}

export function SlideShell({
  children, onBack, onNext, nextLabel = "Next", loading = false, disabled = false,
}: {
  children: ReactNode
  onBack?: () => void
  onNext: () => void
  nextLabel?: string
  loading?: boolean
  disabled?: boolean
}) {
  const { colors } = useTheme()
  const entrance = useSlideEntrance()
  const blocked = disabled || loading
  const foreground = blocked ? colors.inkMuted : colors.onAccent
  return (
    <>
      <ScrollView style={{ flex: 1, marginHorizontal: -8 }} showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
        contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingHorizontal: 8, paddingVertical: 12 }}>
        <Animated.View style={entrance} pointerEvents={loading ? "none" : "auto"}
          importantForAccessibility={loading ? "no-hide-descendants" : "auto"} accessibilityElementsHidden={loading}>
          {children}
        </Animated.View>
      </ScrollView>
      <View className="flex-row gap-3 pt-3">
        {onBack && (
          <Pressable accessibilityRole="button" disabled={loading} onPress={onBack}
            className="min-h-[48px] flex-row items-center justify-center gap-2 rounded-xl border border-line-strong bg-surface px-5 active:bg-surface-muted">
            <ArrowLeft size={17} color={colors.ink} />
            <Label weight="semibold" className="text-[16px] text-ink">Back</Label>
          </Pressable>
        )}
        <Pressable accessibilityRole="button" accessibilityState={{ busy: loading, disabled: blocked }}
          disabled={blocked} onPress={onNext}
          className="min-h-[48px] flex-1 flex-row items-center justify-center gap-2 rounded-xl active:opacity-80"
          style={{ backgroundColor: blocked ? colors.surfaceMuted : colors.accent }}>
          <Label weight="semibold" className="text-[16px]" style={{ color: foreground }}>{nextLabel}</Label>
          {loading ? <ActivityIndicator color={foreground} /> : <ArrowRight size={17} color={foreground} />}
        </Pressable>
      </View>
    </>
  )
}

export function SlideHeading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <View className="mb-5 flex-row items-center justify-between gap-3">
      <Label accessibilityRole="header" weight="bold" className="flex-1 text-[26px] leading-[33px] tracking-tight text-ink">
        {title}
      </Label>
      {children}
    </View>
  )
}

export function Segments<T extends string>({ options, value, label, onChange }: {
  options: readonly { label: string; value: T; preview?: ReactNode }[]
  value: T
  label: string
  onChange: (value: T) => void
}) {
  const { colors } = useTheme()
  const index = options.findIndex((option) => option.value === value)
  // Options can contain React previews. Only capture scalar values in the worklet.
  const offset = index * 100
  const ink = colors.ink
  const indicator = useAnimatedStyle(() => ({
    transform: [{ translateX: withTiming(`${offset}%`, { duration: 240, easing: Easing.out(Easing.cubic) }) }],
    backgroundColor: withTiming(ink, { duration: 200 }),
  }))
  return (
    <View className="rounded-xl border border-line-strong bg-surface p-1">
      <View accessibilityRole="radiogroup" accessibilityLabel={label} className="flex-row">
        <Animated.View style={[{ position: "absolute", left: 0, top: 0, bottom: 0, borderRadius: 8,
          width: `${100 / options.length}%` }, indicator]} />
        {options.map((option) => {
          const checked = option.value === value
          return (
            <Pressable key={option.value} accessibilityRole="radio" accessibilityState={{ checked }}
              accessibilityLabel={`${label}, ${option.label}`} onPress={() => onChange(option.value)}
              className="min-h-[40px] flex-1 items-center justify-center px-1">
              {option.preview}
              <Label weight="semibold" className="text-center text-[14px] leading-[20px]"
                style={{ color: checked ? colors.page : colors.inkSecondary, paddingBottom: option.preview ? 8 : 0 }}>
                {option.label}
              </Label>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}
