import TrackBend from "@/components/ui/shell/TrackBend"
import { BrandMark } from "@/components/ui/shell/Navigation"
import { useRef, useState } from "react"
import { Keyboard, Platform, Text, type TextInput, useWindowDimensions, View } from "react-native"
import { KeyboardAwareScrollView, KeyboardProvider } from "react-native-keyboard-controller"
import { useRouter } from "expo-router"
import { SafeAreaView } from "react-native-safe-area-context"
import Animated, { useAnimatedStyle, withDelay, withTiming } from "react-native-reanimated"
import { signIn, signUp } from "@/lib/auth-client"
import { hydratePreferences } from "@/lib/preferencesStore"
import { Banner, PrimaryButton } from "@/components/ui/onboarding/primitives"
import { useTheme } from "@/hooks/useTheme"
import {
  AuthField,
  AuthTabs,
  type Mode,
  OrDivider,
  PasswordToggle,
  Reveal,
  SocialButton,
  TrustNote,
} from "@/components/ui/auth/primitives"

const MIN_PASSWORD_LENGTH = 8

/** Every user-visible string for a mode, so the tabs are two real screens. */
const COPY: Record<Mode, { title: string; subtitle: string; google: string; divider: string; cta: string; trust: string }> = {
  signin: {
    title: "Welcome back",
    subtitle: "Sign in to see your training history and plan your next loop.",
    google: "Continue with Google",
    divider: "or continue with email",
    cta: "Sign in",
    trust: "You’ll stay signed in on this device.",
  },
  signup: {
    title: "Create your account",
    subtitle: "Choose your units and set up your profile after signing up.",
    google: "Sign up with Google",
    divider: "or sign up with email",
    cta: "Create account",
    trust: "We only use your email to sign you in.",
  },
}

// Stack the two headings so wrapping never moves the tabs during a crossfade.
function Heading({ mode, active }: { mode: Mode; active: boolean }) {
  const { width } = useWindowDimensions()
  const transition = useAnimatedStyle(() => ({
    opacity: active ? withDelay(80, withTiming(1, { duration: 160 })) : withTiming(0, { duration: 120 }),
  }))

  return (
    <Animated.View
      aria-hidden={!active}
      importantForAccessibility={active ? "auto" : "no-hide-descendants"}
      style={[{ width: "100%", marginLeft: mode === "signup" ? "-100%" : 0 }, transition]}
    >
      <Text
        accessibilityRole="header"
        className="font-bold text-ink"
        style={{ fontSize: width < 360 ? 29 : 34, lineHeight: 40, letterSpacing: -1.4 }}
      >
        {COPY[mode].title}
      </Text>
      <Text className="mt-2 text-[15px] leading-[22px] text-ink-secondary">{COPY[mode].subtitle}</Text>
    </Animated.View>
  )
}

export default function AuthScreen() {
  const router = useRouter()
  const { colors } = useTheme()
  const { width } = useWindowDimensions()
  const emailInput = useRef<TextInput>(null)
  const passwordInput = useRef<TextInput>(null)

  const [mode, setMode] = useState<Mode>("signin")
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<"form" | "google" | null>(null)

  const copy = COPY[mode]
  const isSignup = mode === "signup"

  const isComplete =
    email.trim().length > 0 &&
    password.length >= MIN_PASSWORD_LENGTH &&
    (!isSignup || name.trim().length > 0)

  function changeMode(next: Mode) {
    if (pending || next === mode) return
    Keyboard.dismiss()
    setShowPassword(false)
    setMode(next)
    // An error belongs to the attempt that produced it.
    setError(null)
  }

  async function handleSubmit() {
    if (pending || !isComplete) return

    Keyboard.dismiss()
    setError(null)
    setPending("form")

    try {
      const result = isSignup
        ? await signUp.email({ name: name.trim(), email: email.trim(), password })
        : await signIn.email({ email: email.trim(), password })

      if (result.error) {
        setError(result.error.message ?? (isSignup ? "Could not create your account." : "Could not sign you in."))
        return
      }

      const userId = result.data?.user?.id

      // Pull preferences once per account, so the onboarding gate never asks again.
      if (userId) {
        await hydratePreferences(userId)
      }

      // Through the index gate, not the dashboard, so new accounts hit onboarding.
      router.replace("/")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.")
    } finally {
      setPending(null)
    }
  }

  async function handleGoogle() {
    if (pending) return

    Keyboard.dismiss()
    setError(null)
    setPending("google")

    try {
      const { error: oauthError } = await signIn.social({ provider: "google", callbackURL: "/" })
      if (oauthError) setError(oauthError.message ?? "Google sign-in failed.")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Google sign-in failed.")
    } finally {
      setPending(null)
    }
  }

  const remaining = MIN_PASSWORD_LENGTH - password.length
  const shortPassword = password.length > 0 && remaining > 0

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.page }}>
      <KeyboardProvider>
        <KeyboardAwareScrollView
          bottomOffset={isSignup ? 128 : 104}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            flexGrow: 1,
            paddingHorizontal: width < 360 ? 20 : 24,
            paddingVertical: 12,
          }}
        >
          <View style={{ width: "100%", maxWidth: 448, alignSelf: "center", flexGrow: 1, justifyContent: "center" }}>
            {/* Share spare height across the form, keeping each gap bounded on tablets. */}
            <View style={styles.gap} />
            <View className="flex-row items-center justify-between gap-3">
              <BrandMark />
              <View className="h-14 w-28 shrink overflow-hidden" aria-hidden>
                <TrackBend />
              </View>
            </View>

            <View style={styles.gap} />
            <View className="mt-3 mb-4 flex-row">
              <Heading mode="signin" active={!isSignup} />
              <Heading mode="signup" active={isSignup} />
            </View>

            <View style={styles.gap} />
            <AuthTabs mode={mode} onChange={changeMode} disabled={pending !== null} />
            <SocialButton onPress={handleGoogle} busy={pending === "google"} disabled={pending !== null}>
              {copy.google}
            </SocialButton>
            <View style={styles.gap} />
            <OrDivider>{copy.divider}</OrDivider>
            <View style={styles.gap} />

            <View nativeID="auth-fields">
              <Reveal visible={isSignup}>
                <View className="pb-3.5">
                  <AuthField
                    label="Name"
                    icon="user"
                    placeholder="Your name"
                    value={name}
                    readOnly={!isSignup}
                    tabIndex={isSignup ? 0 : -1}
                    onChangeText={setName}
                    autoCapitalize="words"
                    autoComplete={isSignup ? "name" : "off"}
                    enterKeyHint="next"
                    submitBehavior="submit"
                    onSubmitEditing={() => emailInput.current?.focus()}
                  />
                </View>
              </Reveal>

              <View className="gap-3.5">
                <AuthField
                  ref={emailInput}
                  label="Email"
                  icon="mail"
                  placeholder="you@example.com"
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoComplete={isSignup ? "email" : "username"}
                  enterKeyHint="next"
                  submitBehavior="submit"
                  onSubmitEditing={() => passwordInput.current?.focus()}
                />
                <AuthField
                  ref={passwordInput}
                  label="Password"
                  icon="lock"
                  placeholder={isSignup ? "Create a password" : "Your password"}
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoComplete={isSignup ? "new-password" : "current-password"}
                  enterKeyHint="go"
                  onSubmitEditing={handleSubmit}
                  trailing={
                    <PasswordToggle visible={showPassword} onPress={() => setShowPassword(!showPassword)} />
                  }
                />
              </View>
            </View>

            <Reveal visible={isSignup || shortPassword}>
              <Text className="pt-2 text-[13px] leading-[18px] text-ink-secondary">
                {shortPassword
                  ? `${remaining} more character${remaining === 1 ? "" : "s"} needed`
                  : `Use at least ${MIN_PASSWORD_LENGTH} characters`}
              </Text>
            </Reveal>

            <View style={styles.gap} />
            <View className="mt-4">
              {error ? (
                <View accessibilityRole="alert" accessibilityLiveRegion="polite">
                  <Banner tone="danger" icon="alert-circle-outline">{error}</Banner>
                </View>
              ) : null}
              <PrimaryButton
                label={copy.cta}
                icon="arrow-forward"
                disabled={!isComplete || pending !== null}
                loading={pending === "form"}
                onPress={handleSubmit}
              />
              <TrustNote>{copy.trust}</TrustNote>
            </View>
            <View style={styles.gap} />
          </View>
        </KeyboardAwareScrollView>
      </KeyboardProvider>
    </SafeAreaView>
  )
}

const styles = {
  gap: { flexGrow: 1, maxHeight: 36 },
}
