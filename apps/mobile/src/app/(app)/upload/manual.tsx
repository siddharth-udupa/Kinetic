import { useEffect, useRef, useState } from "react"
import { ActivityIndicator, Keyboard, Pressable, Text, View } from "react-native"
import { KeyboardAwareScrollView, KeyboardProvider, KeyboardStickyView, type KeyboardAwareScrollViewRef } from "react-native-keyboard-controller"
import Animated, { FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { useRouter } from "expo-router"
import type { ManualActivityInput } from "@repo/validation"
import { emptyEntry, formatUploadError, gpxTitle, localMinute, validateEntry, type Units } from "@repo/validation/upload"
import ActionModal from "@/components/ui/ActionModal"
import PageHeader from "@/components/ui/shell/PageHeader"
import { ThemeStatusBar } from "@/components/ui/shell/ThemeStatusBar"
import { Field, Input, Pair } from "@/components/upload/Controls"
import FileField from "@/components/upload/FileField"
import ManualFields from "@/components/upload/ManualFields"
import { authClient, useSession } from "@/lib/auth-client"
import { API_URL } from "@/lib/env"
import { gpxUpload, type TrackFile } from "@/lib/gpxUpload"
import { invalidateActivitiesCache } from "@/hooks/useActivities"
import { useTheme } from "@/hooks/useTheme"

const messages = ["Uploading GPX…", "Processing your track…", "Preparing your activity…"]

export default function UploadScreen() {
  const router = useRouter()
  const { data: session } = useSession()
  const insets = useSafeAreaInsets()
  const { colors } = useTheme()
  const reduced = useReducedMotion()
  const scroll = useRef<KeyboardAwareScrollViewRef>(null)
  const positions = useRef<Record<string, number>>({})
  const [gpx, setGpx] = useState(false)
  const [entry, setEntry] = useState(() => ({ ...emptyEntry, startTime: localMinute(new Date()), description: "" }))
  const [sport, setSport] = useState<ManualActivityInput["type"]>("run")
  const [units, setUnits] = useState<Units>({ distanceUnit: "metric", elevUnitGain: "meters", elevUnitLoss: "meters" })
  const [track, setTrack] = useState({ title: "", description: "" })
  const [file, setFile] = useState<TrackFile | null>(null)
  const [fileError, setFileError] = useState("")
  const [attempted, setAttempted] = useState(false)
  const [error, setError] = useState("")
  const [pending, setPending] = useState(false)
  const [saved, setSaved] = useState(false)
  const [stage, setStage] = useState(0)
  const lock = useRef(false)
  const [footerHeight, setFooterHeight] = useState(0)
  const opacity = useSharedValue(1)
  const formStyle = useAnimatedStyle(() => ({ opacity: opacity.value }))
  const { errors, start, end, ...metrics } = validateEntry(entry, units, new Date())
  const titleError = attempted ? errors.title : undefined

  useEffect(() => {
    if (!pending || !gpx) return
    const timer = setInterval(() => setStage(i => (i + 1) % messages.length), 3500)
    return () => clearInterval(timer)
  }, [pending, gpx])

  function change(isTrack: boolean, key: "title" | "description", value: string) {
    setError("")
    if (isTrack) setTrack({ ...track, [key]: value })
    else setEntry({ ...entry, [key]: value })
  }

  async function submit() {
    const userId = session?.user.id
    if (!userId || lock.current) return
    Keyboard.dismiss()
    setError("")
    if (gpx && !file) {
      setFileError(fileError || "Choose a GPX file to upload.")
      scroll.current?.scrollTo({ y: 0, animated: !reduced })
      return
    }
    if (!gpx) {
      setAttempted(true)
      const first = Object.keys(errors)[0]
      if (first) {
        const field = first === "min" || first === "sec" ? "hr" : first
        scroll.current?.scrollTo({ y: positions.current[field] ?? 0, animated: !reduced })
        return
      }
    }

    lock.current = true
    setStage(0)
    setPending(true)
    try {
      let payload: Awaited<ReturnType<typeof gpxUpload>> | { source: "manual"; data: ManualActivityInput }
      if (gpx && file) {
        try {
          payload = await gpxUpload(file, track.title, track.description)
        } catch (issue) {
          setFileError(issue instanceof Error ? issue.message : "Choose another GPX file.")
          scroll.current?.scrollTo({ y: 0, animated: !reduced })
          return
        }
      } else {
        payload = {
          source: "manual",
          data: {
            ...metrics, title: entry.title.trim(), description: entry.description.trim(), type: sport,
            startTime: start.toISOString(), endTime: entry.endTime ? end.toISOString() : undefined, metaData: units,
          },
        }
      }
      const result = await authClient.$fetch<{ success: boolean }>(`${API_URL}/api/activities`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-page-account": userId },
        body: JSON.stringify(payload),
      })
      if (!result.data?.success) {
        const fallback = "Couldn’t save your activity. Try again in a moment."
        const status = result.error?.status
        setError(status === 400 ? formatUploadError(result.error, fallback)
          : status === 413 ? "This upload is too large. Choose a smaller GPX file."
            : status === 401 || status === 403 ? "Sign back in to your account to save this activity." : fallback)
        return
      }
      invalidateActivitiesCache(userId)
      setSaved(true)
    } catch {
      setError("Couldn’t connect. Check your internet connection and try again.")
    } finally {
      lock.current = false
      setPending(false)
    }
  }

  const label = pending ? (gpx ? messages[stage] : "Saving…") : gpx ? "Upload activity" : "Save activity"
  return (
    <View className="flex-1 bg-page">
      <ThemeStatusBar translucent backgroundColor="transparent" />
      <PageHeader title="Log activity" disabled={pending} onBack={() => router.canGoBack() ? router.back() : router.replace("/(app)/dashboard")} />
      <KeyboardProvider>
        <KeyboardAwareScrollView ref={scroll} bottomOffset={Math.max(0, footerHeight - insets.bottom) + 24} keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 16, paddingBottom: 16 }}>
          <View className="w-full max-w-xl self-center gap-4" pointerEvents={pending ? "none" : "auto"}>
            <Pair tabs labels={["Manual entry", "GPX file"]} second={gpx} select={value => {
              if (value === gpx) return
              Keyboard.dismiss()
              if (!reduced) {
                opacity.value = 0.65
                opacity.value = withTiming(1, { duration: 210 })
              }
              setError("")
              setGpx(value)
            }} />
            <Animated.View style={formStyle}>
              {(["manual", "gpx"] as const).map(kind => {
                const isTrack = kind === "gpx"
                const draft = isTrack ? track : entry
                const fieldError = isTrack ? undefined : titleError
                return (
                  <View key={kind} style={{ display: isTrack === gpx ? "flex" : "none" }}
                    className="bg-surface rounded-2xl border border-line p-4 gap-4">
                    {isTrack && <FileField file={file} error={fileError} select={(next, message) => {
                      setFile(next)
                      setFileError(message)
                      setError("")
                    }} />}
                    <Field label="Title" optional={isTrack} error={fieldError}>
                      <Input accessibilityLabel="Title" invalid={!!fieldError} value={draft.title} maxLength={100}
                        placeholder={isTrack ? file ? gpxTitle(file.name) : "Defaults to file name" : "Morning run"}
                        onChangeText={text => change(isTrack, "title", text)} />
                    </Field>
                    {!isTrack && <ManualFields entry={entry} sport={sport} units={units}
                      position={(key, y) => { positions.current[key] = y }}
                      change={(key, value) => { setEntry({ ...entry, [key]: value }); setError("") }}
                      setSport={value => { setSport(value); setError("") }}
                      setUnits={value => { setUnits(value); setError("") }}
                      errors={attempted ? errors : { min: errors.min, sec: errors.sec, endTime: errors.endTime }} />}
                    <Field label="Description" optional>
                      <Input accessibilityLabel="Description" multiline textAlignVertical="top" maxLength={1000}
                        value={draft.description} placeholder="How did it go?" onChangeText={text => change(isTrack, "description", text)} />
                    </Field>
                  </View>
                )
              })}
            </Animated.View>
          </View>
        </KeyboardAwareScrollView>
        <KeyboardStickyView offset={{ opened: insets.bottom }}>
          <View onLayout={event => setFooterHeight(event.nativeEvent.layout.height)}
            className="border-t border-line bg-surface px-4 pt-3" style={{ paddingBottom: insets.bottom + 12 }}>
            {error && <Text accessibilityRole="alert" className="mb-3 rounded-xl p-3 bg-danger-soft text-danger-text">{error}</Text>}
            <Pressable accessibilityRole="button" onPress={submit} disabled={pending || saved}
              className="w-full max-w-xl self-center rounded-xl bg-accent active:bg-accent-pressed min-h-12 flex-row items-center justify-center gap-2 py-3">
              {pending && <ActivityIndicator color={colors.onAccent} />}
              <Animated.Text key={label} accessibilityLiveRegion="polite" entering={FadeIn.duration(150)}
                style={{ color: colors.onAccent, fontSize: 17, fontWeight: "700" }}>{label}</Animated.Text>
            </Pressable>
          </View>
        </KeyboardStickyView>
      </KeyboardProvider>
      <ActionModal visible={saved} title="Activity saved" description="Your activity is in your feed."
        icon="checkmark-circle" iconVariant="success" primaryText="Go to dashboard"
        onPrimaryPress={() => router.replace("/(app)/dashboard")} closeOnBackdropPress={false} />
    </View>
  )
}
