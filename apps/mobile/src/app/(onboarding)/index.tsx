import { useFonts } from "expo-font"
import { Geist_400Regular } from "@expo-google-fonts/geist/400Regular"
import { Geist_500Medium } from "@expo-google-fonts/geist/500Medium"
import { Geist_600SemiBold } from "@expo-google-fonts/geist/600SemiBold"
import { Geist_700Bold } from "@expo-google-fonts/geist/700Bold"
import { useEffect, useLayoutEffect, useState } from "react"
import { BackHandler, KeyboardAvoidingView, Platform, View } from "react-native"
import { Redirect } from "expo-router"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { initialUnitChoice, resolveOnboarding, type OnboardingPrefs, type Step } from "@repo/units"
import { useSession } from "@/lib/auth-client"
import { usePreferences } from "@/lib/preferencesStore"
import { useOnboarding } from "@/hooks/useOnboarding"
import { useThemeScheme } from "@/components/ThemeProvider"
import AppOpeningScreen from "@/components/ui/loading/AppOpeningScreen"
import { SlideDirection } from "@/components/ui/onboarding/Slide"
import ProgressHeader from "@/components/ui/onboarding/ProgressHeader"
import WelcomeSlide from "@/components/ui/onboarding/WelcomeSlide"
import UsernameSlide from "@/components/ui/onboarding/UsernameSlide"
import UnitsSystemSlide from "@/components/ui/onboarding/UnitsSystemSlide"
import UnitsDetailSlide from "@/components/ui/onboarding/UnitsDetailSlide"
import AppearanceSlide from "@/components/ui/onboarding/AppearanceSlide"
import ReviewSlide from "@/components/ui/onboarding/ReviewSlide"

export default function OnboardingScreen() {
  const [loaded, fontError] = useFonts({ Geist_400Regular, Geist_500Medium, Geist_600SemiBold, Geist_700Bold })
  const { data: session, isPending } = useSession()
  const { preferences, status } = usePreferences()
  if (isPending || (!loaded && !fontError)) return <AppOpeningScreen />
  if (!session) return <Redirect href="/(auth)/auth" />
  if (status === "error") return <Redirect href="/" />
  if (!preferences) return <AppOpeningScreen />
  if (preferences.onBoarded) return <Redirect href="/(app)/dashboard" />

  const { theme, distanceUnit, elevationUnit, paceUnit, speedUnit, weightUnit, timeFormat } = preferences
  return (
    <Flow
      key={session.user.id}
      name={session.user.name.trim()}
      image={session.user.image}
      initial={{ theme, distanceUnit, elevationUnit, paceUnit, speedUnit, weightUnit, timeFormat }}
    />
  )
}

function Flow({ name, image, initial }: { name: string; image?: string | null; initial: OnboardingPrefs }) {
  const insets = useSafeAreaInsets()
  const { isLoading, updateUsername, completeOnboarding } = useOnboarding()
  const [direction, setDirection] = useState<1 | -1>(1)
  const [slide, setSlide] = useState<Step>("welcome")
  const [username, setUsername] = useState("")
  const [units, setUnits] = useState(() => initialUnitChoice(initial))
  const [draft, setDraft] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const { steps, prefs } = resolveOnboarding(units, draft)
  const index = steps.indexOf(slide)
  const previous = steps[index - 1]
  const { setScheme } = useThemeScheme()

  // Clear the temporary override before ThemeProvider applies the saved account theme.
  useLayoutEffect(() => () => setScheme("system"), [setScheme])

  useLayoutEffect(() => {
    setScheme(draft.theme)
  }, [draft.theme, setScheme])

  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (isLoading) return true
      if (!previous) return false
      setError(null)
      setDirection(-1)
      setSlide(previous)
      return true
    })
    return () => subscription.remove()
  }, [previous, isLoading])

  function goTo(step: Step) {
    setError(null)
    setDirection(steps.indexOf(step) < index ? -1 : 1)
    setSlide(step)
  }

  function updatePref<K extends keyof OnboardingPrefs>(key: K, value: OnboardingPrefs[K]) {
    setDraft((prev) => ({ ...prev, [key]: value }))
  }

  async function finish() {
    if (isLoading) return
    setError(null)
    // Applying the server response updates the preferences gate above.
    const message = await completeOnboarding(prefs)
    if (message) setError(message)
  }

  const navigation = { onBack: () => goTo(previous), onNext: () => goTo(steps[index + 1]) }
  return (
    <KeyboardAvoidingView className="flex-1 bg-page" behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <View style={{ flex: 1, paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right,
        paddingBottom: insets.bottom + 16 }}>
        <View className="flex-1 w-full max-w-xl self-center px-4">
          <ProgressHeader step={index + 1} total={steps.length} />
          <SlideDirection.Provider value={direction}>
            {slide === "welcome" && <WelcomeSlide name={name} onNext={navigation.onNext} />}
            {slide === "username" && (
              <UsernameSlide {...navigation} name={name} image={image} username={username}
                onChange={setUsername} onSave={updateUsername} isSaving={isLoading} />
            )}
            {slide === "units" && <UnitsSystemSlide {...navigation} choice={units} onChange={setUnits} />}
            {slide === "details" && <UnitsDetailSlide {...navigation} prefs={prefs} onChange={updatePref} />}
            {slide === "appearance" && <AppearanceSlide {...navigation} prefs={prefs} onChange={updatePref} />}
            {slide === "review" && (
              <ReviewSlide prefs={prefs} units={units} username={username} onEdit={goTo}
                onBack={navigation.onBack} onFinish={finish} isSaving={isLoading} error={error} />
            )}
          </SlideDirection.Provider>
        </View>
      </View>
    </KeyboardAvoidingView>
  )
}
