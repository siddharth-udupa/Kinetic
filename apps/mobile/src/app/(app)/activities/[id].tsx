import { useState, useRef } from "react"
import { View, useWindowDimensions } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { Redirect, useLocalSearchParams, useRouter } from "expo-router"
import { Gesture, GestureDetector } from "react-native-gesture-handler"
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
} from "react-native-reanimated"
import MapView from "@/components/map/Map"
import ActionModal from "@/components/ui/ActionModal"
import TileProviderPicker from "@/components/map/TileProviderPicker"
import { metersToDistance, metersToElevation, formatDurationShort, formatPace } from "@repo/units"
import type { ActivityDetailsType } from "@repo/types"
import { authClient, useSession } from "@/lib/auth-client"
import { API_URL } from "@/lib/env"
import { removeActivityFromCache } from "@/hooks/useActivities"
import DetailLoader from "@/components/ui/DetailLoader"
import { useMapProvider } from "@/hooks/useMapProvider"
import {
  ActivityHeaderOverlay,
  ActivityAthleteHeader,
  ActivityTabNavigation,
  ActivityOverviewTab,
  ActivityTabViews,
  type TabType,
} from "@/components/ui/activity"
import { ThemeStatusBar } from "@/components/ui/shell/ThemeStatusBar"

const EXPANDED_Y = 0.08
const HALF_Y = 0.5
const COLLAPSED_Y = 0.78

function formatSpeed(metersPerSecond: number | null | undefined, unit: string) {
  if (metersPerSecond == null) return "—"

  if (unit === "m/s") return metersPerSecond.toFixed(2)
  if (unit === "mph") return (metersPerSecond * 2.23694).toFixed(1)
  return (metersPerSecond * 3.6).toFixed(1)
}

async function loadActivity(id: string, signal: AbortSignal) {
  const response = await authClient.$fetch<{ data: ActivityDetailsType }>(
    `${API_URL}/api/activities/${id}`, { signal }
  )
  if (response.error) throw response.error
  return response.data.data
}

export default function ActivityDetailScreen() {
  const { data: session } = useSession()
  const { id } = useLocalSearchParams<{ id: string }>()
  if (!session) return <Redirect href="/(auth)/auth" />

  return (
    <DetailLoader key={id} kind="activity" id={id} load={loadActivity}>
      {data => <ActivityDetail id={id} userId={session.user.id} data={data} />}
    </DetailLoader>
  )
}

function ActivityDetail({ id, userId, data }: { id: string, userId: string, data: ActivityDetailsType }) {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const [isDeleting, setIsDeleting] = useState(false)
  const [showDeleteConfirmation, setShowDeleteConfirmation] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const deleting = useRef(false)
  const { height: windowHeight } = useWindowDimensions()
  const [measuredHeight, setMeasuredHeight] = useState(0)
  const sheetHeight = measuredHeight || windowHeight
  const [activeTab, setActiveTab] = useState<TabType>("overview")
  const { providerId: currentProviderId, selectProvider } = useMapProvider()

  const sheetOffset = useSharedValue(HALF_Y)
  const dragStartOffset = useSharedValue(HALF_Y)

  const handlePanGesture = Gesture.Pan()
    .activeOffsetY([-8, 8])
    .failOffsetX([-16, 16])
    .onStart(() => {
      dragStartOffset.value = sheetOffset.value
    })
    .onUpdate((event) => {
      let nextY = dragStartOffset.value + event.translationY / sheetHeight
      if (nextY < EXPANDED_Y) {
        nextY = EXPANDED_Y + (nextY - EXPANDED_Y) * 0.2
      } else if (nextY > COLLAPSED_Y) {
        nextY = COLLAPSED_Y + (nextY - COLLAPSED_Y) * 0.2
      }
      sheetOffset.value = nextY
    })
    .onEnd((event) => {
      const velocityY = event.velocityY
      const currentY = sheetOffset.value

      let targetY = HALF_Y

      if (velocityY < -400) {
        targetY = currentY > HALF_Y ? HALF_Y : EXPANDED_Y
      } else if (velocityY > 400) {
        targetY = currentY < HALF_Y ? HALF_Y : COLLAPSED_Y
      } else {
        const distToExpanded = Math.abs(currentY - EXPANDED_Y)
        const distToHalf = Math.abs(currentY - HALF_Y)
        const distToCollapsed = Math.abs(currentY - COLLAPSED_Y)

        if (distToExpanded <= distToHalf && distToExpanded <= distToCollapsed) {
          targetY = EXPANDED_Y
        } else if (distToCollapsed <= distToHalf && distToCollapsed <= distToExpanded) {
          targetY = COLLAPSED_Y
        } else {
          targetY = HALF_Y
        }
      }

      sheetOffset.value = withSpring(targetY, {
        damping: 25,
        stiffness: 220,
        mass: 0.8,
      })
    })

  const animatedSheetStyle = useAnimatedStyle(() => {
    return {
      top: sheetOffset.value * sheetHeight,
    }
  })

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back()
    } else {
      router.replace("/(app)/dashboard")
    }
  }

  const handleDeleteActivity = async () => {
    if (deleting.current) return
    deleting.current = true
    setIsDeleting(true)
    setDeleteError(null)

    try {
      const response = await authClient.$fetch(`${API_URL}/api/activities/${id}`, { method: "DELETE" })
      if (response.error) throw response.error

      removeActivityFromCache(userId, id)
      setShowDeleteConfirmation(false)
      handleBack()
    } catch {
      setDeleteError("We couldn't confirm the deletion. Check your feed before trying again.")
    } finally {
      deleting.current = false
      setIsDeleting(false)
    }
  }

  const distanceUnit = data.user?.preferences?.distanceUnit ?? "metric"
  const elevationUnit = data.user?.preferences?.elevationUnit ?? "meters"
  const paceUnit = data.user?.preferences?.paceUnit ?? "min/km"
  const speedUnit = data.user?.preferences?.speedUnit ?? "km/h"
  const distance = metersToDistance(data.distance, distanceUnit)
  const elevGain = metersToElevation(data.elevationGain, elevationUnit)
  const elevLoss = metersToElevation(data.elevationLoss, elevationUnit)
  const duration = formatDurationShort(data.duration)
  const pace = formatPace(data.duration, data.distance, paceUnit)
  const averageSpeed = data.duration > 0 ? data.distance / data.duration : null

  return (
    <View className="flex-1 bg-page" onLayout={(event) => setMeasuredHeight(event.nativeEvent.layout.height)}>
      <ThemeStatusBar translucent backgroundColor="transparent" />

      <View className="flex-1">
        <MapView
          encodedPolyline={data.encodedPolyline || undefined}
          isStatic={false}
          providerId={currentProviderId}
          style={{ width: "100%", height: "100%" }}
          boundsPadding={{
            top: Math.max(insets.top, 16) + 60,
            bottom: HALF_Y * sheetHeight + 24,
            left: 28,
            right: 28,
          }}
        />

        <ActivityHeaderOverlay
          topInset={insets.top}
          onBack={handleBack}
          onDeleteActivity={() => {
            setDeleteError(null)
            setShowDeleteConfirmation(true)
          }}
          isDeleting={isDeleting}
        />

        <TileProviderPicker
          currentProviderId={currentProviderId}
          onSelectProvider={selectProvider}
          triggerStyle={{ top: Math.max(insets.top, 16) + 52, right: 16 }}
        />
      </View>

      <Animated.View
        style={[
          {
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
          },
          animatedSheetStyle,
        ]}
        className="bg-activity-page border-t border-activity-line rounded-t-3xl shadow-card z-30 overflow-hidden"
      >
        <GestureDetector gesture={handlePanGesture}>
          <View
            className="w-full items-center bg-activity-page py-3.5 active:opacity-70 web:cursor-grab"
            hitSlop={{ top: 12, bottom: 12, left: 24, right: 24 }}
          >
            <View className="w-12 h-1.5 rounded-full bg-activity-handle" />
          </View>
        </GestureDetector>

        <Animated.ScrollView
          showsVerticalScrollIndicator={false}
          bounces={false}
          overScrollMode="never"
          stickyHeaderHiddenOnScroll={false}
          stickyHeaderIndices={[1]}
          className="flex-1 bg-activity-page"
          contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        >
          <View className="px-5 pb-2">
            <ActivityAthleteHeader
              userName={data.user.name}
              createdAt={data.createdAt}
              activityType={data.type}
              title={data.title}
              description={data.description}
              avatarUrl={data.user.image ?? undefined}
              location={data.location}
              startTime={data.startTime}
              endTime={data.endTime}
            />
          </View>

          <View className="z-10 bg-activity-page">
            <ActivityTabNavigation activeTab={activeTab} onSelectTab={setActiveTab} />
          </View>

          <View className="px-5">
            {activeTab === "overview" ? (
              <ActivityOverviewTab
                distance={distance}
                duration={duration}
                pace={pace}
                elevGain={elevGain}
                elevLoss={elevLoss}
                averageSpeed={formatSpeed(averageSpeed, speedUnit)}
                maxSpeed={formatSpeed(data.maxSpeedMps, speedUnit)}
                distanceUnit={distanceUnit}
                elevationUnit={elevationUnit}
                speedUnit={speedUnit}
                location={data.location}
                startTime={data.startTime}
                endTime={data.endTime}
              />
            ) : (
              <ActivityTabViews
                activeTab={activeTab}
                streams={data.streams}
                preferences={data.user?.preferences}
              />
            )}
          </View>
        </Animated.ScrollView>
      </Animated.View>
      <ActionModal
        visible={showDeleteConfirmation}
        title="Delete activity?"
        description={deleteError ?? "This will permanently delete the activity."}
        icon="trash-outline"
        iconVariant="danger"
        primaryText="Delete"
        primaryVariant="destructive"
        isPrimaryLoading={isDeleting}
        onPrimaryPress={handleDeleteActivity}
        secondaryButton={{
          label: "Cancel",
          onPress: () => setShowDeleteConfirmation(false),
          disabled: isDeleting,
          variant: "outline",
        }}
        onClose={isDeleting ? undefined : () => setShowDeleteConfirmation(false)}
      />
    </View>
  )
}
