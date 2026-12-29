import { ActivityIndicator, Pressable, View } from "react-native"
import { FeedText } from "@/components/FeedText"
import { useTheme } from "@/hooks/useTheme"

export function ChoiceRow<K extends string>({ options, selected, onChange }: {
  options: readonly { value: K, label: string }[], selected: K, onChange: (value: K) => void
}) {
  return (
    <View className="flex-row rounded-2xl bg-surface-muted p-1">
      {options.map(({ label, value }) => {
        const active = value === selected
        return (
          <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked: active }}
            onPress={() => onChange(value)} className={`min-h-11 flex-1 items-center justify-center rounded-xl px-1 py-1.5 active:opacity-60 ${active ? "bg-raised" : ""}`}>
            <FeedText weight={active ? "700" : "500"} className={active ? "text-center text-sm text-ink" : "text-center text-sm text-ink-secondary"}>
              {label}
            </FeedText>
          </Pressable>
        )
      })}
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
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled || pending}
      accessibilityState={{ busy: pending, disabled: disabled || pending }} onPress={onPress}
      className={`min-h-12 flex-row items-center justify-center gap-2 rounded-full px-4 py-3 active:opacity-70 ${disabled ? "bg-disabled" : "bg-accent"}`}>
      {pending && <ActivityIndicator size="small" color={colors.onAccent} />}
      <FeedText weight="700" className={disabled ? "text-base text-ink-secondary" : "text-base text-on-accent"}>{label}</FeedText>
    </Pressable>
  )
}
