import { View } from "react-native"
import Animated, { Easing, useAnimatedStyle, withTiming } from "react-native-reanimated"
import { useTheme } from "@/hooks/useTheme"
import { Label } from "./Slide"

export default function ProgressHeader({ step, total }: { step: number; total: number }) {
  const { colors } = useTheme()
  const progress = useAnimatedStyle(() => ({
    transform: [{ scaleX: withTiming(step / total, { duration: 300, easing: Easing.out(Easing.cubic) }) }],
  }))
  const text = `Step ${step} of ${total}`
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel="Setup progress"
      accessibilityLiveRegion="polite" accessibilityValue={{ min: 0, now: step, max: total, text }}
      className="flex-row items-center gap-4 py-4">
      <Label weight="medium" className="text-[14px] leading-[20px] text-ink-secondary tabular-nums">{text}</Label>
      <View className="h-[6px] flex-1 overflow-hidden rounded-full bg-line">
        <Animated.View style={[{ height: 6, backgroundColor: colors.accent, borderRadius: 3,
          transformOrigin: "left" }, progress]} />
      </View>
    </View>
  )
}
