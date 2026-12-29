import type { ReactNode } from "react"
import { Pressable, type PressableProps } from "react-native"
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated"
import { easeOutCubic } from "@/lib/motion"

export function usePressFeedback(pressedScale = 0.94) {
  const reduced = useReducedMotion()
  const scale = useSharedValue(1)
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }))
  return {
    style,
    handlers: {
      onPressIn: () => { if (!reduced) scale.value = withTiming(pressedScale, { duration: 85, easing: easeOutCubic }) },
      onPressOut: () => { if (!reduced) scale.value = withTiming(1, { duration: 180, easing: easeOutCubic }) },
    },
  }
}

// Scale the face of the control while keeping its hit area and layout fixed.
export function FeedbackButton({ children, contentClassName, accessibilityRole = "button", ...props }:
  Pick<PressableProps, "accessibilityRole" | "accessibilityLabel" | "aria-selected" | "aria-busy" | "disabled" | "onPress"> & {
    className?: string, contentClassName: string, children: ReactNode
  }) {
  const press = usePressFeedback(0.975)
  return (
    <Pressable {...props} {...press.handlers} accessibilityRole={accessibilityRole}>
      <Animated.View className={contentClassName} style={press.style}>{children}</Animated.View>
    </Pressable>
  )
}
