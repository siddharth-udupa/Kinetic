import { type ReactNode, type Ref, useState } from "react"
import { ActivityIndicator, Pressable, Text, TextInput, type TextInputProps, View } from "react-native"
import { Feather } from "@expo/vector-icons"
import Animated, { Easing, FadeIn, useAnimatedStyle, useDerivedValue, useReducedMotion, withTiming } from "react-native-reanimated"
import Svg, { Path } from "react-native-svg"
import { GOOGLE_MARK } from "@repo/shared"
import { useTheme } from "@/hooks/useTheme"

export type Mode = "signin" | "signup"

const slide = { duration: 240, easing: Easing.out(Easing.cubic) }
const fade = FadeIn.duration(200)

export function AuthTabs({ mode, onChange, disabled }: {
  mode: Mode
  onChange: (mode: Mode) => void
  disabled: boolean
}) {
  const { colors } = useTheme()
  const reducedMotion = useReducedMotion()
  const indicator = useAnimatedStyle(() => ({
    left: withTiming(mode === "signup" ? "50%" : "0%", slide),
  }))

  return (
    <View className="rounded-xl border border-line-strong bg-surface p-1">
      <View className="flex-row" accessibilityRole="radiogroup" accessibilityLabel="Account access">
        <Animated.View
          pointerEvents="none"
          style={[{
            position: "absolute", top: 0, bottom: 0, width: "50%",
            borderRadius: 8, backgroundColor: colors.ink,
          }, indicator]}
        />
        {(["signin", "signup"] as const).map((value) => (
          <Pressable
            key={value}
            accessibilityRole="radio"
            accessibilityState={{ checked: mode === value, disabled }}
            disabled={disabled}
            onPress={() => onChange(value)}
            className="min-h-11 flex-1 items-center justify-center py-2"
          >
            <Animated.Text
              style={{
                fontSize: 14,
                fontWeight: "600",
                color: mode === value ? colors.page : colors.inkSecondary,
                transitionProperty: "color",
                transitionDuration: reducedMotion ? 0 : 180,
              }}
            >
              {value === "signin" ? "Sign in" : "Sign up"}
            </Animated.Text>
          </Pressable>
        ))}
      </View>
    </View>
  )
}

const easeOut = Easing.bezier(0, 0, 0.58, 1)

/** Match the web reveal. A missing measurement must never hide a required input. */
export function Reveal({ visible, children }: { visible: boolean; children: ReactNode }) {
  const [height, setHeight] = useState(0)
  const expansion = useDerivedValue(() => withTiming(visible ? 1 : 0, { duration: 300, easing: easeOut }))
  const style = useAnimatedStyle(() => ({
    height: height > 0 ? height * expansion.value : visible ? "auto" : 0,
    opacity: withTiming(visible ? 1 : 0, { duration: 220, easing: easeOut }),
  }))

  return (
    <Animated.View
      aria-hidden={!visible}
      importantForAccessibility={visible ? "auto" : "no-hide-descendants"}
      pointerEvents={visible ? "auto" : "none"}
      style={[{ overflow: "hidden" }, style]}
    >
      <View
        // Measure independently of the collapsing parent, including on Android.
        style={visible && !height ? undefined : { position: "absolute", top: 0, left: 0, right: 0 }}
        onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
      >
        {children}
      </View>
    </Animated.View>
  )
}

type AuthFieldProps = TextInputProps & {
  ref?: Ref<TextInput>
  label: string
  icon: "user" | "mail" | "lock"
  trailing?: ReactNode
}

export function AuthField({ ref, label, icon, trailing, ...inputProps }: AuthFieldProps) {
  const { colors, isDark } = useTheme()
  const [focused, setFocused] = useState(false)
  const border = useAnimatedStyle(() => ({
    borderColor: withTiming(focused ? colors.accent : colors.lineStrong, { duration: 160 }),
  }))

  return (
    <View className="gap-1.5">
      <Text className="text-[13px] leading-[18px] font-semibold text-ink">{label}</Text>
      <Animated.View
        style={[{
          flexDirection: "row", alignItems: "center", minHeight: 52, paddingLeft: 15,
          paddingRight: trailing ? 3 : 15, borderWidth: 1, borderRadius: 12,
          backgroundColor: colors.surface,
        }, border]}
      >
        <Feather name={icon} size={19} color={focused ? colors.accent : colors.inkSecondary} />
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          importantForAutofill={inputProps.readOnly ? "no" : "yes"}
          keyboardAppearance={isDark ? "dark" : "light"}
          placeholderTextColor={colors.inkMuted}
          selectionColor={colors.accent}
          cursorColor={colors.accent}
          autoCorrect={false}
          spellCheck={false}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          className="min-h-[50px] min-w-0 flex-1 px-3 py-2 text-[16px] text-ink"
          {...inputProps}
        />
        {trailing}
      </Animated.View>
    </View>
  )
}

export function PasswordToggle({ visible, onPress }: { visible: boolean; onPress: () => void }) {
  const { colors } = useTheme()

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={visible ? "Hide password" : "Show password"}
      className="size-11 items-center justify-center rounded-lg active:bg-surface-muted"
    >
      <Feather name={visible ? "eye-off" : "eye"} size={20} color={colors.inkSecondary} />
    </Pressable>
  )
}

export function OrDivider({ children }: { children: string }) {
  const { colors } = useTheme()
  return (
    <View className="flex-row items-center gap-3 my-3">
      <View className="flex-1 h-px bg-line" />
      <Animated.Text
        key={children}
        entering={fade}
        style={{ flexShrink: 1, textAlign: "center", fontSize: 13, color: colors.inkMuted }}
      >
        {children}
      </Animated.Text>
      <View className="flex-1 h-px bg-line" />
    </View>
  )
}

export function SocialButton({ children, onPress, busy, disabled }: {
  children: string
  onPress: () => void
  busy: boolean
  disabled: boolean
}) {
  const { colors } = useTheme()
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={children}
      accessibilityState={{ disabled, busy }}
      className="mt-3 min-h-[52px] flex-row items-center justify-center gap-2.5 rounded-2xl border border-line bg-surface px-4 py-3 active:opacity-70"
      style={{ opacity: disabled ? 0.6 : 1 }}
    >
      {busy ? <ActivityIndicator color={colors.ink} /> : (
        <Svg width={21} height={21} viewBox="0 0 24 24" accessible={false}>
          {GOOGLE_MARK.map(({ fill, d }) => <Path key={fill} fill={fill} d={d} />)}
        </Svg>
      )}
      <Animated.Text
        key={children}
        entering={fade}
        style={{ flexShrink: 1, textAlign: "center", fontSize: 15, fontWeight: "600", color: colors.ink }}
      >
        {children}
      </Animated.Text>
    </Pressable>
  )
}

export function TrustNote({ children }: { children: string }) {
  const { colors } = useTheme()
  return (
    <Animated.View
      key={children}
      entering={fade}
      style={{ flexDirection: "row", justifyContent: "center", gap: 6, marginTop: 12 }}
    >
      <Feather name="lock" size={13} color={colors.inkMuted} style={{ marginTop: 2 }} />
      <Text className="shrink text-center text-[12px] leading-[17px] text-ink-muted">{children}</Text>
    </Animated.View>
  )
}
