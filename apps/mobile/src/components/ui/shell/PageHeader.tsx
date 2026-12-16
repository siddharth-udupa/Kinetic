import { Ionicons } from "@expo/vector-icons"
import { Pressable, Text, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { useTheme } from "@/hooks/useTheme"

export default function PageHeader({ title, onBack, disabled }: {
  title: string
  onBack: () => void
  disabled?: boolean
}) {
  const { colors } = useTheme()
  const insets = useSafeAreaInsets()

  return (
    <View className="flex-row items-center gap-3 px-4 pb-3 bg-surface border-b border-line"
      style={{ paddingTop: Math.max(insets.top, 12) + 4 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Go back" disabled={disabled}
        onPress={onBack} className="size-11 rounded-full items-center justify-center bg-surface-muted active:opacity-70">
        <Ionicons name="arrow-back" size={22} color={colors.ink} />
      </Pressable>
      <Text accessibilityRole="header" className="flex-1 text-2xl font-black tracking-tight text-ink">{title}</Text>
    </View>
  )
}
