import { Ionicons } from "@expo/vector-icons"
import type { ActivityTypes } from "@repo/types"
import { distanceUnitLabel, formatDurationShort, metersToDistance, metersToElevation, mpsToSpeed } from "@repo/units"
import { useIsFocused, useRouter } from "expo-router"
import { useMemo, useState } from "react"
import { Text, useWindowDimensions, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { FeedFonts } from "@/components/FeedText"
import { RecorderControlsSkeleton } from "@/components/ui/loading/RecordingSkeletons"
import ActivityTypeModal from "@/components/ui/recorder/ActivityTypeModal"
import BottomControlPanel from "@/components/ui/recorder/BottomControlPanel"
import { RecorderMap } from "@/components/ui/recorder/FloatingMapControls"
import LiveMetricsCard from "@/components/ui/recorder/LiveMetricsCard"
import { HeaderIconButton } from "@/components/ui/shell/Navigation"
import { ThemeStatusBar } from "@/components/ui/shell/ThemeStatusBar"
import { useActivityRecorder } from "@/hooks/useActivityRecorder"
import { useStablePace } from "@/hooks/useStablePace"
import { useTheme } from "@/hooks/useTheme"
import { useSession } from "@/lib/auth-client"
import { DEFAULT_PREFERENCES, usePreferences } from "@/lib/preferencesStore"
import { computeElevationGainMeters } from "@/lib/recorderStats"

export default function RecorderScreen() {
  const router = useRouter()
  const focused = useIsFocused()
  const insets = useSafeAreaInsets()
  const { colors } = useTheme()
  const { height } = useWindowDimensions()
  const [sheetHeight, setSheetHeight] = useState(height - 92 - insets.bottom)
  const [selectedSport, setSelectedSport] = useState<ActivityTypes>("run")
  const [choosingSport, setChoosingSport] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const { data: session } = useSession()
  const { preferences } = usePreferences()
  const { distanceUnit, elevationUnit, speedUnit, paceUnit } = preferences ?? DEFAULT_PREFERENCES
  const recorder = useActivityRecorder(session?.user.id, selectedSport, focused)
  const { activityType, points, distanceMeters, elapsedSeconds, status, errorMsg, requestLocationPermissions } = recorder
  const ride = activityType === "ride"
  const pace = useStablePace(elapsedSeconds, distanceMeters, paceUnit, !ride && status !== "idle")
  const gain = useMemo(() => computeElevationGainMeters(points), [points])
  const metrics = {
    seconds: elapsedSeconds,
    time: { label: "Time", value: formatDurationShort(elapsedSeconds).padStart(5, "0") },
    distance: { label: `Distance (${distanceUnitLabel(distanceUnit)})`, value: metersToDistance(distanceMeters, distanceUnit).toFixed(2) },
    motion: ride
      ? { label: `Speed (${speedUnit})`, value: mpsToSpeed(recorder.currentSpeedMps, speedUnit).toFixed(1) }
      : { label: `Avg pace ${paceUnit === "min/mi" ? "/mi" : "/km"}`, value: pace },
    elevation: { label: `Gain (${elevationUnit === "feet" ? "ft" : "m"})`, value: String(metersToElevation(gain, elevationUnit)) },
  }

  function close() {
    if (router.canGoBack()) router.back()
    else router.replace("/(app)/dashboard")
  }

  async function finish() {
    if (await recorder.finishRecordingSession()) router.push("/(app)/recorder/save")
  }

  return (
    <FeedFonts>
      <View className="flex-1 bg-surface">
        <ThemeStatusBar translucent backgroundColor="transparent" />
        <View className="flex-1 overflow-hidden" onLayout={event => setSheetHeight(event.nativeEvent.layout.height)}>
          {recorder.isReady && <RecorderMap points={points} currentPoint={recorder.currentPoint} permitted={focused && recorder.hasPermission}
            hidden={expanded} onRetry={requestLocationPermissions} />}
          <View aria-hidden={expanded} className="absolute rounded-full bg-surface shadow-md"
            style={{ top: insets.top + 8, left: insets.left + 16 }}>
            <HeaderIconButton icon="chevron-down" label="Close recorder" onPress={close} />
          </View>
          {recorder.isReady && (
            <LiveMetricsCard {...{ status, activityType, expanded, metrics, focused }}
              height={sheetHeight} onExpandedChange={setExpanded}
              locationStatus={recorder.locationStatus} isBackgroundActive={recorder.isBackgroundActive}
              onChangeSport={() => setChoosingSport(true)} onRetry={requestLocationPermissions} />
          )}
        </View>
        {errorMsg && (
          <View accessibilityRole="alert" className="flex-row items-center gap-2 bg-danger-soft px-5 py-3">
            <Ionicons name="alert-circle" size={18} color={colors.dangerText} />
            <Text className="flex-1 text-sm font-semibold text-danger-text">{errorMsg}</Text>
          </View>
        )}
        {recorder.isReady ? (
          <BottomControlPanel {...{ status, activityType }} busy={recorder.isTransitioning}
            onStart={recorder.startRecording} onPause={recorder.pauseRecording}
            onResume={recorder.resumeRecording} onFinish={finish} />
        ) : <RecorderControlsSkeleton />}
        <ActivityTypeModal visible={choosingSport} activityType={activityType}
          onSelectActivity={setSelectedSport} onClose={() => setChoosingSport(false)} />
      </View>
    </FeedFonts>
  )
}
