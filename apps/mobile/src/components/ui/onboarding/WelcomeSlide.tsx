import { View } from "react-native"
import Svg, { Circle, Path } from "react-native-svg"
import { useTheme } from "@/hooks/useTheme"
import { Label, SlideShell } from "./Slide"

const route = "M14 65h19c17 0 18-40 36-40 15 0 9 30 24 30s17-36 37-36h39"

export default function WelcomeSlide({ name, onNext }: { name: string; onNext: () => void }) {
  const { colors } = useTheme()
  return (
    <SlideShell nextLabel="Get started" onNext={onNext}>
      <View className="items-center">
        <Svg width={176} height={80} viewBox="0 0 184 84" fill="none" stroke={colors.accent} strokeWidth={4}>
          <Path d={route} stroke={colors.accentSoft} strokeWidth={16} />
          <Path d={route} />
          <Circle cx={14} cy={65} r={7} fill={colors.page} />
          <Circle cx={169} cy={19} r={12} stroke="none" fill={colors.accentSoft} />
          <Circle cx={169} cy={19} r={6} fill={colors.accent} />
        </Svg>
        <Label accessibilityRole="header" weight="bold" className="mt-6 text-center text-[30px] leading-[36px] tracking-tight text-ink">
          Welcome{name ? `, ${name}` : ""}
        </Label>
        <Label className="mt-3 text-center text-[16px] leading-[24px] text-ink-secondary">Let’s set up your profile.</Label>
      </View>
    </SlideShell>
  )
}
