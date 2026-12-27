import { type ReactNode, useEffect } from "react"
import { View } from "react-native"
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated"

// One pulse and one screen reader stop per independently loading region.
export function Loading({ label, fill, children }: {
  label: string
  fill?: boolean
  children: ReactNode
}) {
  const reducedMotion = useReducedMotion()
  const opacity = useSharedValue(1)
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }))

  useEffect(() => {
    if (reducedMotion) return
    opacity.value = withRepeat(withTiming(0.55, { duration: 1000 }), -1, true)
    return () => cancelAnimation(opacity)
  }, [opacity, reducedMotion])

  return (
    <Animated.View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityState={{ busy: true }}
      style={[{ pointerEvents: "none" }, fill && { flex: 1, overflow: "hidden" }, style]}
    >
      {children}
    </Animated.View>
  )
}

export function Skeleton({ className }: { className: string }) {
  return <View className={`bg-line ${className}`} />
}

export function Metrics({ centered = false }: { centered?: boolean }) {
  return (
    <View className="flex-row gap-2">
      {["distance", "pace", "time"].map(key => (
        <View key={key} className={centered ? "flex-1 flex-col-reverse items-center gap-2" : "flex-1 gap-2"}>
          <Skeleton className="h-3 w-3/5 max-w-20 rounded" />
          <Skeleton className="h-5 w-4/5 max-w-24 rounded" />
        </View>
      ))}
    </View>
  )
}

export function Profile() {
  return (
    <View className="flex-row items-center gap-3">
      <Skeleton className="size-10 rounded-full" />
      <View className="flex-1 gap-2">
        <Skeleton className="h-4 w-1/2 max-w-36 rounded" />
        <Skeleton className="h-3 w-2/3 max-w-48 rounded" />
      </View>
    </View>
  )
}
