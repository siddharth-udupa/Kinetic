import { Pressable, View } from "react-native"
import { Flag, Gauge, SlidersHorizontal } from "lucide-react-native"
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated"
import { SYSTEMS, type UnitChoice } from "@repo/units"
import { useTheme } from "@/hooks/useTheme"
import { Label, type Navigation, SlideHeading, SlideShell } from "./Slide"

const choices = [
  ...SYSTEMS,
  { value: "custom", label: "Custom", summary: "Choose each unit separately" },
] as const
const icons = { metric: Gauge, imperial: Flag, custom: SlidersHorizontal }

type Props = Navigation & { choice: UnitChoice; onChange: (value: UnitChoice) => void }

function UnitCard({ option, checked, onChange }: {
  option: typeof choices[number]
  checked: boolean
  onChange: Props["onChange"]
}) {
  const { colors } = useTheme()
  const { value, label, summary } = option
  const Icon = icons[value]
  const pressed = useSharedValue(1)
  const fill = checked ? colors.accentSoft : colors.surface
  const border = checked ? colors.accent : colors.line
  const ring = checked ? colors.accent : colors.lineStrong
  const card = useAnimatedStyle(() => ({
    backgroundColor: withTiming(fill, { duration: 230 }),
    borderColor: withTiming(border, { duration: 210 }),
    transform: [{ scale: pressed.get() }],
  }))
  const radio = useAnimatedStyle(() => ({
    borderColor: withTiming(ring, { duration: 180 }),
  }))
  const dot = useAnimatedStyle(() => ({
    opacity: withTiming(checked ? 1 : 0, { duration: 160 }),
    transform: [{ scale: withTiming(checked ? 1 : 0, {
      duration: 250, easing: Easing.bezier(0.2, 0.8, 0.3, 1),
    }) }],
  }))

  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked }}
      onPressIn={() => pressed.set(withTiming(0.983, { duration: 90 }))}
      onPressOut={() => pressed.set(withTiming(1, { duration: 210, easing: Easing.out(Easing.cubic) }))}
      onPress={() => onChange(value)}>
      <Animated.View style={[{ borderWidth: 2, borderRadius: 16 }, card]}>
        <View className="flex-row items-center gap-3 p-3">
          <Icon size={22} color={checked ? colors.accentText : colors.inkMuted} />
          <View className="flex-1">
            <Label weight="semibold" className="text-[16px] leading-[24px] text-ink">{label}</Label>
            <Label className="mt-0.5 text-[14px] leading-[20px] text-ink-secondary">{summary}</Label>
          </View>
          <Animated.View style={[{ width: 20, height: 20, borderRadius: 10, borderWidth: 2,
            alignItems: "center", justifyContent: "center" }, radio]}>
            <Animated.View style={[{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent }, dot]} />
          </Animated.View>
        </View>
      </Animated.View>
    </Pressable>
  )
}

export default function UnitsSystemSlide({ choice, onChange, ...navigation }: Props) {
  return (
    <SlideShell {...navigation}>
      <SlideHeading title="Choose your units" />
      <View accessibilityRole="radiogroup" accessibilityLabel="Measurement system" className="gap-3">
        {choices.map((option) => (
          <UnitCard key={option.value} option={option} checked={choice === option.value} onChange={onChange} />
        ))}
      </View>
    </SlideShell>
  )
}
