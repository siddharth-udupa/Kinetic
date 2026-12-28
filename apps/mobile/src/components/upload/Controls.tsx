import { useState, type ReactNode } from "react"
import { Pressable, Text, TextInput, type TextInputProps, View, useWindowDimensions } from "react-native"
import Animated, { useAnimatedStyle, useReducedMotion, withTiming } from "react-native-reanimated"
import { FileUp, SquarePen } from "lucide-react-native"
import { useTheme } from "@/hooks/useTheme"

export function Pair({ labels, second, select, tabs = false }: {
  labels: [string, string]
  second: boolean
  select: (second: boolean) => void
  tabs?: boolean
}) {
  const { colors } = useTheme()
  const { width, fontScale } = useWindowDimensions()
  const reduced = useReducedMotion()
  const marker = useAnimatedStyle(() => ({
    left: withTiming(second ? "50%" : "0%", { duration: reduced ? 0 : 230 }),
  }))
  return (
    <View className={tabs ? "rounded-full border border-line bg-surface-muted p-1" : "rounded-xl bg-surface-muted p-0.5"}>
      <View className="flex-row" accessibilityRole="radiogroup">
        <Animated.View style={[{
          position: "absolute", width: "50%", top: 0, bottom: 0, borderRadius: tabs ? 40 : 10,
          backgroundColor: colors.raised, borderWidth: 1, borderColor: colors.line,
        }, marker]} />
        {labels.map((label, i) => {
          const active = second === (i === 1)
          const Icon = i ? FileUp : SquarePen
          return (
            <Pressable key={label} accessibilityRole="radio" accessibilityState={{ checked: active }}
              className="flex-1 flex-row items-center justify-center gap-1.5 min-h-11 py-1"
              onPress={() => select(i === 1)}>
              {tabs && width / fontScale >= 360 && <Icon size={18} color={active ? colors.accentText : colors.inkSecondary} />}
              <Text className="font-semibold text-center shrink" style={{ fontSize: tabs ? 16 : 15, color: active ? colors.accentText : colors.inkSecondary }}>{label}</Text>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}

export function Field({ label, optional, error, onPosition, children }: {
  label: string; optional?: boolean; error?: string; onPosition?: (y: number) => void; children: ReactNode
}) {
  return (
    <View className="gap-1.5" onLayout={onPosition ? event => onPosition(event.nativeEvent.layout.y) : undefined}>
      <Text className="text-base font-semibold text-ink">{label}
        {optional && <Text className="font-normal text-ink-secondary"> (optional)</Text>}
      </Text>
      {children}
      {error && <Text accessibilityRole="alert" className="text-danger-text">{error}</Text>}
    </View>
  )
}

export function Input({ invalid, ...props }: TextInputProps & { invalid?: boolean }) {
  const [focused, focus] = useState(false)
  const { colors } = useTheme()
  return (
    <TextInput className="text-base text-ink rounded-xl border px-3 py-2"
      placeholderTextColor={colors.inkMuted} onFocus={() => focus(true)} onBlur={() => focus(false)}
      style={{ minHeight: props.multiline ? 90 : 48, borderColor: invalid ? colors.danger : focused ? colors.accent : colors.lineStrong }}
      {...props} />
  )
}
