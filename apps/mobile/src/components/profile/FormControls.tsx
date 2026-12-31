import { ActivityIndicator, Pressable, View } from "react-native"
import Animated, { useReducedMotion } from "react-native-reanimated"
import { FeedText } from "@/components/FeedText"
import { FeedbackButton } from "@/components/ui/PressFeedback"
import { useTheme } from "@/hooks/useTheme"

export function ChoiceRow<K extends string>({ options, selected, onChange }: {
  options: readonly { value: K, label: string }[], selected: K, onChange: (value: K) => void
}) {
  const { colors } = useTheme()
  const reduced = useReducedMotion()
  const index = options.findIndex(option => option.value === selected)
  return (
    <View className="rounded-2xl bg-surface-muted p-1">
      <View accessibilityRole="radiogroup" className="flex-row">
        {index >= 0 && <Animated.View pointerEvents="none" style={{
          position: "absolute", left: 0, top: 0, bottom: 0, width: `${100 / options.length}%`,
          backgroundColor: colors.raised, borderRadius: 12, transform: [{ translateX: `${index * 100}%` }],
          transitionProperty: "transform", transitionTimingFunction: "ease-out", transitionDuration: reduced ? 0 : 190,
        }} />}
        {options.map(({ label, value }) => {
          const active = value === selected
          return (
            <Pressable key={value} accessibilityRole="radio" aria-checked={active}
              onPress={() => onChange(value)} className="min-h-11 flex-1 items-center justify-center px-1 py-1.5 active:opacity-60">
              <FeedText weight={active ? "700" : "500"} className={active ? "text-center text-sm text-ink" : "text-center text-sm text-ink-secondary"}>
                {label}
              </FeedText>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}

export function FormMessage({ message }: { message?: string }) {
  if (!message) return null
  return <FeedText accessibilityRole="alert" className="text-sm text-danger-text">{message}</FeedText>
}

export function SaveButton({ label, onPress, pending = false, disabled = false }: {
  label: string, onPress: () => void, pending?: boolean, disabled?: boolean
}) {
  const { colors } = useTheme()
  return (
    <FeedbackButton accessibilityLabel={label} disabled={disabled || pending} aria-busy={pending} onPress={onPress}
      className="active:opacity-80"
      contentClassName={`min-h-12 flex-row items-center justify-center gap-2 rounded-full px-4 py-3 ${disabled ? "bg-disabled" : "bg-accent"}`}>
      {pending && <ActivityIndicator size="small" color={colors.onAccent} />}
      <FeedText weight="700" className={disabled ? "text-base text-ink-secondary" : "text-base text-on-accent"}>{label}</FeedText>
    </FeedbackButton>
  )
}
