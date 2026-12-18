import { Ionicons } from "@expo/vector-icons"
import type { CameraRef } from "@maplibre/maplibre-react-native"
import { decodePolyline } from "@repo/gpx"
import { activityFor, estimatedSeconds, WaypointSchema, type PathResult } from "@repo/validation"
import { useNavigation, useRouter } from "expo-router"
import { usePreventRemove } from "expo-router/react-navigation"
import { useEffect, useMemo, useRef, useState } from "react"
import { ActivityIndicator, Alert, Pressable, Text, TextInput, View } from "react-native"
import Animated, { useReducedMotion, useAnimatedStyle, withTiming } from "react-native-reanimated"
import { SafeAreaView } from "react-native-safe-area-context"
import { useTheme } from "@/hooks/useTheme"
import { RouteError, routeRequest, type SavedRoute } from "@/lib/routes"
import MapView, { routeBounds } from "../Map"
import { useRouteSession } from "../RouteSession"
import TileProviderPicker from "../TileProviderPicker"
import { Sheet, Tool, useDistance } from "./Controls"
import PointsSheet from "./PointsSheet"
import { useDraft } from "./useDraft"

type Panel = "activity" | "points" | "save" | "coordinates"
const padding = { left: 42, right: 42, top: 86, bottom: 45 }
const action = "min-h-12 items-center justify-center rounded-2xl bg-accent active:opacity-80 disabled:opacity-40"

function boundsFor(result: PathResult) {
  return routeBounds(result.legs.flatMap(leg => decodePolyline(leg.shape)))
}

export default function Editor({ saved }: { saved?: SavedRoute }) {
  const { colors } = useTheme()
  const session = useRouteSession()
  const distance = useDistance()
  const router = useRouter()
  const navigation = useNavigation()
  const reduced = useReducedMotion()
  const camera = useRef<CameraRef>(null)
  const [initialView] = useState(() => {
    const bounds = saved && boundsFor(saved.snapshot.result)
    return bounds ? { bounds, padding } : session.camera.current ?? undefined
  })
  const [panel, open] = useState<Panel>()
  const [selected, select] = useState(-1)
  const [coordinates, setCoordinates] = useState("")
  const [name, setName] = useState(saved?.name ?? "")
  const [saving, setSaving] = useState(false)
  const submitting = useRef(false)
  const [done, setDone] = useState(false)
  const [copy, setCopy] = useState(false)
  const [tileError, setTileError] = useState(false)
  const [createId] = useState(() => globalThis.expo.uuidv4())
  const state = useDraft(saved)
  const { draft, preview, pins, activity, mode, choose, message, tell } = state
  const { closed, points } = draft
  const { previous, result, error } = preview
  const routes = useMemo(() => previous?.legs.map(({ shape }, i) => ({
    id: String(i), polyline: shape,
  })), [previous])
  const dirty = state.dirty || name !== (saved?.name ?? "")
  const placing = mode === "move" || mode === "insert"
  const pending = !result && points.length >= 2
  const full = points.length + Number(closed) >= 20
  const toolHighlight = useAnimatedStyle(() => ({
    opacity: placing ? 0 : 1,
    transform: [{ translateX: withTiming(mode === "add" ? 44 : 0, { duration: reduced ? 0 : 155 }) }],
  }))

  usePreventRemove(!done && (dirty || saving), ({ data }) => {
    if (saving) return
    Alert.alert("Discard changes?", "Your unsaved edits will be lost.", [
      { text: "Keep editing", style: "cancel" },
      { text: "Discard", style: "destructive", onPress: () => navigation.dispatch(data.action) },
    ])
  })

  useEffect(() => {
    if (done) router.dismissTo("/routes")
  }, [done, router])

  const close = () => open(undefined)
  function showPoints(index = -1) {
    select(index)
    open("points")
  }

  function fit() {
    const bounds = result ? boundsFor(result) : routeBounds(points)
    if (bounds) camera.current?.fitBounds(bounds, { padding, duration: reduced ? 0 : 280, easing: "ease" })
  }

  async function addCenter() {
    try {
      const center = await state.map.current?.getCenter()
      if (center) state.pick({ lng: center[0], lat: center[1] })
    } catch {
      tell("Tap the map to place a point.")
    }
  }

  function enterCoordinates() {
    const pair = coordinates.split(",").map(s => s.trim() ? Number(s) : Number.NaN)
    const point = WaypointSchema.safeParse({ lat: pair[0], lng: pair[1] })
    if (!point.success || pair.length !== 2) return Alert.alert("Enter a latitude and longitude separated by a comma.")
    state.pick(point.data)
    setCoordinates("")
    close()
    camera.current?.easeTo({ center: [point.data.lng, point.data.lat], duration: reduced ? 0 : 250 })
  }

  async function save() {
    if (!result || !name.trim() || submitting.current) return
    submitting.current = true
    setSaving(true)
    tell("")
    try {
      await routeRequest("", {
        method: "POST",
        body: {
          id: copy ? createId : saved?.id ?? createId,
          revision: copy ? 0 : saved?.revision ?? 0,
          name: name.trim(), snapshot: { version: 1, activity, draft, result },
        },
      })
      session.libraryVersion.current++
      setDone(true)
    } catch (err) {
      if (err instanceof RouteError && err.result) preview.accept(err.result)
      else if (err instanceof RouteError && err.status === 409) setCopy(true)
      tell((err as Error).message)
      submitting.current = false
      setSaving(false)
      close()
    }
  }

  const instruction = tileError ? "Map unavailable. Choose another map style."
    : mode === "move" ? "Tap the new position for this point."
    : mode === "insert" ? "Tap the road where the route should pass."
    : pending ? "Finding a road…"
    : closed ? "Drag the joined pin to separate the finish."
    : mode === "select" && points.length < 2 ? "Choose the pencil to add points."
    : result && activityFor(draft) !== activity
      ? `Route unchanged. The next edit uses ${activity === "run" ? "running" : "cycling"} directions.`
    : mode === "select" ? "Tap a pin to edit or a line to insert a point."
    : full ? "20 points reached. Remove a point to add another."
    : !points.length ? "Tap a road to set your start."
    : points.length === 1 ? "Tap another road to set your finish."
    : "Tap to extend. Hold and drag a pin to move it."

  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }}>
    <View className="flex-row items-center gap-2 px-2 py-1.5">
      <Tool icon="arrow-back" label="Back" onPress={() => router.canGoBack() ? router.back() : router.replace("/routes")} />
      <Text numberOfLines={1} className="flex-1 text-base font-bold text-ink">{saved?.name ?? "New route"}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`Activity, ${activity}`} onPress={() => open("activity")}
        className="min-h-11 flex-row items-center gap-1 rounded-xl px-2 active:bg-surface-muted">
        <Ionicons name={activity === "ride" ? "bicycle" : "footsteps-outline"} color={colors.ink} size={18} />
        <Text className="font-semibold text-ink">{activity === "ride" ? "Ride" : "Run"}</Text>
        <Ionicons name="chevron-down" color={colors.inkMuted} size={14} />
      </Pressable>
      <Pressable accessibilityRole="button" disabled={!result || saving} onPress={() => open("save")}
        className="min-h-11 justify-center rounded-full bg-accent px-4 active:opacity-80 disabled:opacity-40">
        <Text className="font-bold text-on-accent">{copy ? "Save copy" : "Save"}</Text>
      </Pressable>
    </View>
    <View className="flex-1 overflow-hidden">
      <MapView providerId={session.providerId} routes={routes} mapRef={state.map}
        isPicking={mode !== "select" && !tileError} onPickLocation={state.pick}
        editor={{
          camera, initialView, points: pins, closed, pending, reset: state.reset,
          onSelect: i => mode === "move" ? state.pick(pins[i]) : showPoints(i),
          onMove: state.move, onMapError: setTileError,
          onLeg: result && mode === "select" ? i => full ? showPoints(i) : choose("insert", i) : undefined,
        }} />
      <TileProviderPicker currentProviderId={session.providerId} onSelectProvider={session.selectProvider}
        triggerStyle={{ minHeight: 44 }} />
      <View className="absolute top-3 left-3 rounded-full border border-line bg-surface shadow-md">
        <Tool label="Fit route" icon="expand-outline" disabled={!points.length} onPress={fit} />
      </View>
      {mode !== "select" && !tileError && <View pointerEvents="none" className="absolute inset-0 items-center justify-center">
        <View className="size-6 items-center justify-center rounded-full bg-surface/80">
          <Ionicons name="add" size={21} color={colors.ink} />
        </View>
      </View>}
    </View>

    <View className="border-t border-line px-4 pt-2">
      <View className="flex-row items-center justify-between">
        <View className="flex-1">
          <View className="flex-row flex-wrap items-baseline gap-x-2">
            <Text className="text-xl font-bold tabular-nums text-ink">{previous ? distance(previous.distance) : "—"}</Text>
            <Text className="text-sm tabular-nums text-ink-secondary">{previous
              ? pending ? "Previous route" : `${Math.ceil(estimatedSeconds(activity, draft, previous) / 60)} min est.`
              : "Distance"}</Text>
          </View>
        </View>
        <Pressable accessibilityRole="button" onPress={() => showPoints()} className="min-h-11 flex-row items-center gap-2">
          <Text className="font-semibold text-ink">Points ({points.length})</Text>
          <Ionicons name="chevron-up" size={16} color={colors.inkSecondary} />
        </Pressable>
      </View>
      <View className="min-h-9 flex-row items-center gap-2 pb-2">
        {pending && !error && <ActivityIndicator size="small" color={colors.accent} />}
        <Text accessibilityLiveRegion="polite" className={`flex-1 text-xs leading-4 ${error || message || tileError ? "text-danger-text" : "text-ink-secondary"}`}>
          {message || error || instruction}
        </Text>
        {error && <Pressable onPress={preview.retry} hitSlop={10}><Text className="font-bold text-accent-text">Retry</Text></Pressable>}
      </View>
    </View>

    <View className="flex-row items-center gap-1 border-t border-line px-2 py-2">
      <View className="flex-row">
        <Animated.View pointerEvents="none" style={[{
          position: "absolute", width: 44, height: 44, borderRadius: 12, backgroundColor: colors.accentSoft,
        }, toolHighlight]} />
        <Tool icon="navigate-outline" label="Select" active={mode === "select"} onPress={() => choose("select")} />
        <Tool icon="pencil" label="Draw route" active={mode === "add"} onPress={() => choose("add")} />
      </View>
      <Tool icon="arrow-undo-outline" label="Undo" disabled={!state.canUndo} onPress={() => state.history(false)} />
      <Tool icon="arrow-redo-outline" label="Redo" disabled={!state.canRedo} onPress={() => state.history(true)} />
      {placing && <Tool icon="close" label="Cancel placement" onPress={() => choose("select")} />}
      <Pressable accessibilityRole="button" disabled={tileError || (mode === "add" && full && !closed)}
        className="mx-1 min-h-11 flex-1 items-center justify-center rounded-xl bg-ink active:opacity-80 disabled:opacity-30"
        onPress={() => {
          if (mode === "select" && !closed) choose("add")
          else if (closed && !placing) state.edit({ ...draft, closed: false })
          else addCenter()
        }}>
        <Text className="text-sm font-bold text-ink-inverse">
          {placing ? "Place" : closed ? "Reopen" : mode === "select" ? "Add points" : "Add point"}
        </Text>
      </Pressable>
    </View>

    {panel === "activity" && <Sheet title="Activity" close={close}>
      {(["ride", "run"] as const).map(value => <Pressable key={value} accessibilityRole="radio"
        accessibilityState={{ checked: activity === value }}
        className="min-h-14 flex-row items-center gap-3 border-t border-line"
        onPress={() => { state.setActivity(value); close() }}>
        <Ionicons name={value === "ride" ? "bicycle" : "footsteps-outline"} color={colors.ink} size={21} />
        <Text className="flex-1 font-semibold text-ink">{value === "ride" ? "Ride" : "Run"}</Text>
        {activity === value && <Ionicons name="checkmark" size={21} color={colors.accentText} />}
      </Pressable>)}
    </Sheet>}
    {panel === "points" && <PointsSheet draft={draft} result={result} initial={selected} close={close}
      edit={state.edit} position={(tool, i) => { choose(tool, i); close() }}
      coordinates={() => open("coordinates")} />}
    {panel === "coordinates" && <Sheet title="Latitude, longitude" close={close}>
      <TextInput autoFocus value={coordinates} onChangeText={setCoordinates} placeholder="12.9716, 77.5946"
        placeholderTextColor={colors.inkMuted} onSubmitEditing={enterCoordinates}
        className="mb-4 rounded-xl border border-line-strong p-3 text-base text-ink" />
      <Pressable className={action} onPress={enterCoordinates}><Text className="font-bold text-on-accent">Place point</Text></Pressable>
    </Sheet>}
    {panel === "save" && <Sheet title={copy ? "Save a copy" : "Save route"} close={() => { if (!saving) close() }}>
      <TextInput autoFocus value={name} editable={!saving} maxLength={100} onChangeText={setName}
        accessibilityLabel="Route name" placeholder={activity === "ride" ? "Morning ride" : "Morning run"}
        placeholderTextColor={colors.inkMuted} onSubmitEditing={save} returnKeyType="done"
        className="rounded-xl border border-line-strong p-3 text-base text-ink" />
      <Text className="my-4 text-sm text-ink-secondary">Only you can see this route.</Text>
      <Pressable disabled={!name.trim() || saving} className={action} onPress={save}>
        {saving ? <ActivityIndicator color={colors.onAccent} /> : <Text className="font-bold text-on-accent">{copy ? "Save a copy" : "Save route"}</Text>}
      </Pressable>
    </Sheet>}
  </SafeAreaView>
}
