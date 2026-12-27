import { Ionicons } from "@expo/vector-icons"
import type { LoopRequest, LoopResponse, RouteProfile } from "@repo/validation"
import { useRouter } from "expo-router"
import { useEffect, useRef, useState } from "react"
import { ActivityIndicator, Pressable, Text, TextInput, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import ActionModal from "@/components/ui/ActionModal"
import { useTheme } from "@/hooks/useTheme"
import { isApproximateFix, type useUserLocation } from "@/hooks/useUserLocation"
import { authClient } from "@/lib/auth-client"
import { API_URL } from "@/lib/env"
import DistanceSlider from "./DistanceSlider"
import { useRouteSession } from "./RouteSession"
import TileProviderPicker from "./TileProviderPicker"

// Handle, action row and breathing room above the tab bar.
export const PLANNER_PEEK = 24 + 44 + 14
const MAX_SEED = 4_294_967_295

function readError(error: unknown): string {
  if (typeof error === "string") return error
  if (error && typeof error === "object") {
    const value = error as { error?: unknown; status?: unknown }
    if (typeof value.error === "string") return value.error
    if (value.status === 401) return "Your session expired. Sign in again."
  }
  return "Couldn’t find routes. Check your connection and try again."
}

type Props = {
  visible: boolean
  expanded: boolean
  onExpandedChange: (expanded: boolean) => void
  location: ReturnType<typeof useUserLocation>
  onPickLocation: () => void
  result: LoopResponse | null
  onRouteChange: (result: LoopResponse | null) => void
}

export default function RoutePlannerSheet({
  visible, expanded, onExpandedChange, location, onPickLocation, result, onRouteChange,
}: Props) {
  const { colors } = useTheme()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const session = useRouteSession()
  const { location: origin, status, isManual, setManualLocation, request } = location
  const [distanceKm, setDistanceKm] = useState(10)
  const [profile, setProfile] = useState<RouteProfile>("bike")
  const [seed, setSeed] = useState("")
  const [seedInput, setSeedInput] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])

  const approximate = !isManual && isApproximateFix(origin)
  const locationText = isManual ? "Selected map point"
    : status === "requesting" ? "Finding location…"
      : approximate ? "Approximate location"
        : origin ? "Current location"
          : status === "denied" ? "Location access off"
            : "Choose a start point"

  async function generate() {
    if (pending.current) return
    const controller = new AbortController()
    pending.current = controller
    setBusy(true)
    setError("")
    onRouteChange(null)
    try {
      const start = origin ?? await request()
      if (controller.signal.aborted) return
      if (!start) {
        setError("Set a start point on the map or allow location access and try again.")
        return
      }
      const payload: LoopRequest = {
        origin: { lat: start.latitude, lon: start.longitude },
        distanceMeters: distanceKm * 1_000,
        profile,
        ...(seed ? { seed: Number(seed) } : {}),
      }
      const res = await authClient.$fetch<LoopResponse>(`${API_URL}/api/routes/loop`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller.signal,
      })
      if (controller.signal.aborted) return
      if (res.error) throw res.error
      if (!res.data?.routes.length) throw new Error("Empty loop response")
      onRouteChange(res.data)
    } catch (err) {
      if (!controller.signal.aborted) setError(readError(err))
    } finally {
      pending.current = null
      if (!controller.signal.aborted) setBusy(false)
    }
  }

  const invalidSeed = seedInput && (!/^\d+$/.test(seedInput) || Number(seedInput) > MAX_SEED)
  return <>
    <ActionModal presentation="docked" visible={visible} collapsedHeight={PLANNER_PEEK}
      topInset={insets.top + 66} expanded={expanded} onExpandedChange={onExpandedChange}>
      <View className="h-11 flex-row items-center gap-2">
        <Pressable accessibilityRole="button" accessibilityLabel="Plan a loop" accessibilityState={{ expanded }}
          onPress={() => onExpandedChange(!expanded)} className="h-11 flex-1 flex-row items-center gap-1">
          <Text numberOfLines={1} adjustsFontSizeToFit className="shrink text-xl font-bold tracking-tight text-ink">
            Plan a loop
          </Text>
          {busy ? <ActivityIndicator size="small" color={colors.accent} />
            : <Ionicons name={expanded ? "chevron-down" : "chevron-up"} size={17}
              color={error ? colors.dangerText : colors.inkSecondary} />}
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => router.push("/routes/new")}
          className="h-11 flex-row items-center gap-1.5 rounded-full bg-surface-muted px-3 active:opacity-70">
          <Ionicons name="create-outline" size={18} color={colors.ink} />
          <Text maxFontSizeMultiplier={1.15} className="text-sm font-semibold text-ink">Create route</Text>
        </Pressable>
        <TileProviderPicker compact currentProviderId={session.providerId} onSelectProvider={session.selectProvider} />
      </View>

      <View accessibilityElementsHidden={!expanded} importantForAccessibility={expanded ? "auto" : "no-hide-descendants"}
        className="gap-3 pb-4 pt-4">
        <View className="flex-row rounded-xl bg-surface-muted p-1">
          {(["bike", "foot"] as const).map(value => {
            const selected = profile === value
            return <Pressable key={value} onPress={() => setProfile(value)} disabled={busy}
              accessibilityRole="radio" accessibilityState={{ checked: selected }}
              className={`h-11 flex-1 flex-row items-center justify-center gap-2 rounded-lg ${selected ? "bg-surface shadow-sm" : ""}`}>
              <Ionicons name={value === "bike" ? "bicycle" : "walk-outline"} size={21}
                color={selected ? colors.ink : colors.inkSecondary} />
              <Text className={`text-sm font-semibold ${selected ? "text-ink" : "text-ink-secondary"}`}>
                {value === "bike" ? "Ride" : "Walk"}
              </Text>
            </Pressable>
          })}
        </View>

        <View>
          <View className="flex-row items-center justify-between">
            <Text className="text-sm font-medium text-ink-secondary">Start &amp; finish</Text>
            <Pressable accessibilityRole="button" disabled={busy || status === "requesting"}
              className="min-h-11 flex-row items-center gap-1.5" onPress={() => {
                setError("")
                onRouteChange(null)
                if (isManual) setManualLocation(null)
                else void request()
              }}>
              <Ionicons name="locate-outline" size={16} color={colors.accentText} />
              <Text className="text-sm font-semibold text-accent-text">Use my location</Text>
            </Pressable>
          </View>
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => { setError(""); onPickLocation() }}
            className="min-h-14 flex-row items-center gap-2 rounded-xl border border-line-strong px-3 active:bg-surface-muted">
            <Ionicons name="location-outline" size={20} color={colors.inkSecondary} />
            <View className="flex-1">
              <Text className="text-sm font-medium text-ink">{locationText}</Text>
              {isManual && origin && <Text className="text-xs tabular-nums text-ink-secondary">
                {origin.latitude.toFixed(5)}, {origin.longitude.toFixed(5)}
              </Text>}
            </View>
            <Text className="text-sm font-semibold text-accent-text">{origin ? "Change" : "Set on map"}</Text>
          </Pressable>
          {approximate && <Text className="mt-2 text-xs text-warning-text">Set a point on the map for a precise start.</Text>}
        </View>

        <View>
          <View className="flex-row items-center justify-between">
            <Text className="text-sm font-medium text-ink-secondary">Target distance</Text>
            <Text className="text-3xl font-bold tabular-nums tracking-tight text-ink">{distanceKm}
              <Text className="text-sm font-medium text-ink-secondary"> km</Text>
            </Text>
          </View>
          <DistanceSlider value={distanceKm} onChange={setDistanceKm} disabled={busy} />
        </View>

        <View className="flex-row items-center gap-3">
          <Pressable accessibilityRole="button" accessibilityLabel="Route seed" disabled={busy}
            onPress={() => setSeedInput(seed)}
            className="size-12 items-center justify-center rounded-full border border-line-strong">
            <Ionicons name="dice-outline" size={21} color={seed ? colors.accentText : colors.inkSecondary} />
          </Pressable>
          <Pressable accessibilityRole="button" disabled={busy} accessibilityState={{ busy }}
            onPress={generate} className="h-12 flex-1 items-center justify-center rounded-full bg-ink active:opacity-80">
            <Text className="font-bold text-ink-inverse">{busy ? "Finding routes…" : result ? "Find new routes" : "Generate routes"}</Text>
          </Pressable>
        </View>
        {!!error && <Text accessibilityRole="alert" className="text-sm text-danger-text">{error}</Text>}
        {result?.warnings.map(warning => <Text key={warning} className="text-sm text-warning-text">{warning}</Text>)}
      </View>
    </ActionModal>

    {seedInput !== undefined && <ActionModal visible title="Route seed" onClose={() => setSeedInput(undefined)}
      description={<>
        <Text className="mb-3 text-sm text-ink-secondary">
          Use the same seed, start and settings to repeat a loop. Leave blank for a new route each time.
        </Text>
        {result && <Text className="mb-2 text-sm text-ink">Last seed {result.seed}</Text>}
        <TextInput value={seedInput} onChangeText={setSeedInput} keyboardType="number-pad" accessibilityLabel="Route seed"
          placeholder="Automatic" placeholderTextColor={colors.inkMuted} className="rounded-xl border border-line p-3 text-base text-ink" />
        {!!invalidSeed && <Text className="mt-2 text-sm text-danger-text">Enter a whole number from 0 to {MAX_SEED}.</Text>}
      </>}
      secondaryText="Randomize" onSecondaryPress={() => setSeedInput(String(Math.floor(Math.random() * (MAX_SEED + 1))))}
      primaryButton={{ label: "Done", disabled: !!invalidSeed, onPress: () => { setSeed(seedInput); setSeedInput(undefined) } }} />}
  </>
}
