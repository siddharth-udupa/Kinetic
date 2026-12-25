import { Pressable, useWindowDimensions, View } from "react-native"
import { Dumbbell, Flag, Gauge, RotateCcw, Timer, TrendingUp } from "lucide-react-native"
import { ELEVATION, PACE, SPEED, SYSTEM_DEFAULTS, WEIGHT, initialUnitChoice, type OnboardingPrefs } from "@repo/units"
import { useTheme } from "@/hooks/useTheme"
import { type Fields, Label, Segments, SlideHeading, SlideShell } from "./Slide"

export const distanceLabels = { metric: "Kilometres", imperial: "Miles" }
const rows = [
  { key: "distanceUnit", label: "Distance", icon: "flag-outline", options: [
    { label: distanceLabels.metric, value: "metric" },
    { label: distanceLabels.imperial, value: "imperial" },
  ] },
  ELEVATION, PACE, SPEED, WEIGHT,
] as const

const icons = {
  "flag-outline": Flag,
  "trending-up-outline": TrendingUp,
  "timer-outline": Timer,
  "speedometer-outline": Gauge,
  "barbell-outline": Dumbbell,
}

export default function UnitsDetailSlide({ prefs, onChange, ...navigation }: Fields) {
  const { colors } = useTheme()
  const { width, fontScale } = useWindowDimensions()
  const stacked = width / fontScale < 340
  const isDefault = initialUnitChoice(prefs) !== "custom"
  const resetColor = isDefault ? colors.inkMuted : colors.accentText

  function reset() {
    const defaults = SYSTEM_DEFAULTS[prefs.distanceUnit]
    onChange("elevationUnit", defaults.elevationUnit)
    onChange("paceUnit", defaults.paceUnit)
    onChange("speedUnit", defaults.speedUnit)
    onChange("weightUnit", defaults.weightUnit)
  }

  return (
    <SlideShell {...navigation}>
      <SlideHeading title="Custom units">
        <Pressable accessibilityRole="button" accessibilityLabel={`Reset to ${prefs.distanceUnit} units`}
          disabled={isDefault} onPress={reset} className="min-h-[44px] flex-row items-center gap-1.5 px-1">
          <RotateCcw size={15} color={resetColor} />
          <Label weight="semibold" className="text-[14px]" style={{ color: resetColor }}>Reset</Label>
        </Pressable>
      </SlideHeading>
      <View className="gap-2">
        {rows.map(({ key, label, icon, options }) => {
          const Icon = icons[icon]
          return (
            <View key={key} className={stacked ? "gap-2" : "flex-row items-center gap-2"}>
              <View className="flex-row items-center gap-2" style={{ width: stacked ? "100%" : "30%" }}>
                {width / fontScale >= 380 && <Icon size={15} color={colors.inkMuted} />}
                <Label weight="semibold" className="shrink text-[14px] text-ink">{label}</Label>
              </View>
              <View style={stacked ? undefined : { flex: 1 }}>
                <Segments<OnboardingPrefs[typeof key]> label={label} options={options}
                  value={prefs[key]} onChange={(value) => onChange(key, value)} />
              </View>
            </View>
          )
        })}
      </View>
    </SlideShell>
  )
}
