import { useState, type ReactNode } from "react"
import { Pressable, Text, TextInput, type TextInputProps, View, useWindowDimensions } from "react-native"
import Animated, { useReducedMotion } from "react-native-reanimated"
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
  const [pressedTab, setPressedTab] = useState<boolean | null>(null)
  const highlighted = pressedTab ?? second
  return (
    <View className={tabs ? "rounded-full border border-line bg-surface-muted p-1" : "rounded-xl bg-surface-muted p-0.5"}>
      <View className="flex-row" accessibilityRole="radiogroup">
        <Animated.View pointerEvents="none" style={{
          position: "absolute", width: "50%", top: 0, bottom: 0, borderRadius: tabs ? 40 : 10,
          backgroundColor: colors.raised, borderWidth: 1, borderColor: colors.line,
          left: 0, transform: [{ translateX: highlighted ? "100%" : "0%" }],
          transitionProperty: "transform", transitionTimingFunction: "ease-out",
          transitionDuration: reduced ? 0 : 230,
        }} />
        {labels.map((label, i) => {
          const active = highlighted === (i === 1)
          const Icon = i ? FileUp : SquarePen
          return (
            <Pressable key={label} accessibilityRole="radio" accessibilityState={{ checked: second === (i === 1) }}
              className="flex-1 flex-row items-center justify-center gap-1.5 min-h-11 py-1"
              onPressIn={tabs ? () => setPressedTab(i === 1) : undefined}
              onPressOut={tabs ? () => setPressedTab(null) : undefined}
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
    <TextInput className="text-base text-ink rounded-xl border py-2"
      placeholderTextColor={colors.inkMuted} onFocus={() => focus(true)} onBlur={() => focus(false)}
      style={{ paddingHorizontal: 14, minHeight: props.multiline ? 90 : 48, borderColor: invalid ? colors.danger : focused ? colors.accent : colors.lineStrong }}
      {...props} />
  )
}
