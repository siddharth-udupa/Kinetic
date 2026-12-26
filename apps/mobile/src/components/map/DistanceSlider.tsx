import { useState } from "react"
import { View } from "react-native"
import { Gesture, GestureDetector } from "react-native-gesture-handler"

const MIN = 2
const MAX = 50
const THUMB = 22

export default function DistanceSlider({ value, onChange, disabled }: {
  value: number
  onChange: (value: number) => void
  disabled: boolean
}) {
  const [width, setWidth] = useState(0)
  const track = Math.max(1, width - THUMB)
  const offset = track * (value - MIN) / (MAX - MIN)
  function update(x: number) {
    const fraction = Math.max(0, Math.min(1, (x - THUMB / 2) / track))
    onChange(Math.round(MIN + fraction * (MAX - MIN)))
  }

  // A vertical swipe starting on the slider still moves the planner.
  const drag = Gesture.Pan().enabled(!disabled).runOnJS(true)
    .activeOffsetX([-5, 5]).failOffsetY([-7, 7])
    .onUpdate(event => update(event.x))
  const tap = Gesture.Tap().enabled(!disabled).runOnJS(true)
    .onEnd((event, success) => { if (success) update(event.x) })

  return (
    <GestureDetector gesture={Gesture.Race(drag, tap)}>
      <View accessible accessibilityRole="adjustable" accessibilityLabel="Target distance"
        accessibilityState={{ disabled }}
        accessibilityValue={{ min: MIN, max: MAX, now: value, text: `${value} kilometres` }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={({ nativeEvent }) => {
          if (disabled) return
          if (nativeEvent.actionName === "increment") onChange(Math.min(MAX, value + 1))
          if (nativeEvent.actionName === "decrement") onChange(Math.max(MIN, value - 1))
        }}
        onLayout={event => setWidth(event.nativeEvent.layout.width)}
        className="h-11 justify-center">
        <View className="h-1 rounded-full bg-line-strong">
          <View className="h-1 rounded-full bg-accent" style={{ width: offset + THUMB / 2 }} />
        </View>
        <View className="absolute rounded-full border-[3px] border-surface bg-accent shadow-md"
          style={{ left: offset, height: THUMB, width: THUMB }} />
      </View>
    </GestureDetector>
  )
}
