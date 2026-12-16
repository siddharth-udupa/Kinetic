import Svg, { G, Path } from "react-native-svg"
import { useTheme } from "@/hooks/useTheme"

/** Cropped running lanes with staggered start lines, matching the web track. */
export default function TrackBend() {
  const { colors } = useTheme()
  return (
    <Svg width="100%" height="100%" viewBox="0 0 240 120" preserveAspectRatio="xMidYMid slice" accessible={false}>
      <G transform="rotate(-32 120 60)" fill="none">
        <Path d="M-100 22 H120 a78 78 0 0 1 0 156 H-100" stroke={colors.accent} strokeWidth={80} />
        {Array.from({ length: 9 }, (_, i) => {
          const r = 38 + i * 10
          return (
            <G key={r} stroke={colors.onAccent}>
              <Path d={`M-100 ${100-r} H120 a${r} ${r} 0 0 1 0 ${2*r} H-100`} />
              {i < 8 && <Path d={`M120 ${100-r} v-10`} transform={`rotate(${10+i*10} 120 100)`} strokeWidth={2} />}
            </G>
          )
        })}
      </G>
    </Svg>
  )
}
