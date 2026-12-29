import type BottomSheet from "@gorhom/bottom-sheet"
import {
  BottomSheetScrollView,
  type BottomSheetScrollViewMethods,
  useBottomSheetSpringConfigs,
} from "@gorhom/bottom-sheet"
import type { ActivityDetailsType } from "@repo/types"
import { ActivityPhotoQuery } from "@repo/validation"
import { Redirect, useLocalSearchParams, useRouter } from "expo-router"
import { useRef, useState } from "react"
import { StyleSheet, View, useWindowDimensions } from "react-native"
import Animated, {
  Extrapolation,
  Easing,
  interpolate,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { scheduleOnRN } from "react-native-worklets"
import { FeedFonts } from "@/components/FeedText"
import { feedSport } from "@/components/feedSport"
import MapView, { hasNativeMap } from "@/components/map/Map"
import { MapStyleModal } from "@/components/map/TileProviderPicker"
import { useAthlete } from "@/components/profile/AthleteProvider"
import ActionModal from "@/components/ui/ActionModal"
import DetailLoader from "@/components/ui/DetailLoader"
import {
  ActivityHeaderOverlay,
  ActivitySummary,
  ActivityTabNavigation,
  ActivityOverviewTab,
  ActivityTabViews,
  type TabType,
} from "@/components/ui/activity"
import { NAV_HEIGHT } from "@/components/ui/activity/HeaderOverlay"
import { PhotoViewer } from "@/components/ui/activity/PhotoViewer"
import { HeaderIconButton } from "@/components/ui/shell/Navigation"
import { ThemeStatusBar } from "@/components/ui/shell/ThemeStatusBar"
import { removeActivityFromCache } from "@/hooks/useActivities"
import { useMapProvider } from "@/hooks/useMapProvider"
import { useTheme } from "@/hooks/useTheme"
import { activityMetrics } from "@/lib/activityMetrics"
import { authClient, useSession } from "@/lib/auth-client"
import { API_URL } from "@/lib/env"

const SNAP_POINTS = ["22%", "50%", "100%"]
const DETAILS_ONLY = ["100%"]
const HANDLE_HEIGHT = 24

function ActivityHandle() {
  return (
    <View style={{ height: HANDLE_HEIGHT }} className="items-center justify-center">
      <View className="h-1 w-10 rounded-full bg-activity-handle" />
    </View>
  )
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
  const { id, tab, photo } = useLocalSearchParams<{ id: string, tab?: string, photo?: string }>()
  if (!session) return <Redirect href="/(auth)/auth" />
  const initialPhoto = photo ? ActivityPhotoQuery.safeParse({ id: photo, activityId: id }).data?.id : undefined

  return (
    <FeedFonts>
      <DetailLoader key={`${session.user.id}/${id}`} kind="activity" id={id} load={loadActivity}>
        {data => <ActivityDetail id={id} userId={session.user.id} data={data}
          initialPhoto={initialPhoto} initialTab={tab === "best_efforts" || tab === "segments" ? tab : "overview"} />}
      </DetailLoader>
    </FeedFonts>
  )
}

function ActivityDetail({ id, userId, data, initialTab, initialPhoto }: {
  id: string, userId: string, data: ActivityDetailsType, initialTab: TabType, initialPhoto?: string
}) {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const [isDeleting, setIsDeleting] = useState(false)
  const [showDeleteConfirmation, setShowDeleteConfirmation] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const deleting = useRef(false)
  const { colors } = useTheme()
  const reduced = useReducedMotion()
  const { height: windowHeight } = useWindowDimensions()
  const [height, setHeight] = useState(windowHeight)
  const [activeTab, setActiveTab] = useState<TabType>(initialTab)
  const { gearScope } = useAthlete()
  const [initialGearRevision] = useState(gearScope.revision)
  const [photoId, setPhotoId] = useState(initialPhoto)
  const { providerId, selectProvider } = useMapProvider()
  const hasMap = !!data.encodedPolyline
  const metrics = activityMetrics(data)
  const [pickerOpen, setPickerOpen] = useState(false)
  const initialIndex = hasMap && initialTab === "overview" && !initialPhoto ? 1 : 2
  const [index, setIndex] = useState(initialIndex)
  const full = index === 2
  const sheet = useRef<BottomSheet>(null)
  const scroll = useRef<BottomSheetScrollViewMethods>(null)
  const sheetTop = useSharedValue(initialIndex === 1 ? height / 2 : 0)
  const sheetIndex = useSharedValue(hasMap ? initialIndex : 0)
  const spring = useBottomSheetSpringConfigs({
    damping: 30, stiffness: 280, mass: 0.85, overshootClamping: true,
  })

  // A drag can reach a stop exactly, without a settling animation or onChange.
  // Only update the button labels and accessibility tree at the stops.
  useAnimatedReaction(
    () => hasMap ? sheetIndex.value : 2,
    (stop, previous) => {
      if (stop >= 0 && Number.isInteger(stop) && stop !== previous) scheduleOnRN(setIndex, stop)
    },
  )

  // The handle gives way to the bar over the last few pixels of travel.
  // Reserve space outside the scroll view so sticky tabs also clear the bar.
  const barHeight = insets.top + NAV_HEIGHT
  const progress = useDerivedValue(() =>
    hasMap ? interpolate(sheetTop.value, [0, barHeight + 24], [1, 0], Extrapolation.CLAMP) : 1
  )
  const sheetStyle = useAnimatedStyle(() => ({
    borderTopLeftRadius: 28 * (1 - progress.value),
    borderTopRightRadius: 28 * (1 - progress.value),
  }))
  const barSpace = useAnimatedStyle(() => ({
    height: hasMap ? Math.max(0, barHeight - HANDLE_HEIGHT - sheetTop.value) : barHeight,
  }))

  // Move the map by half the extra space revealed between 50% and 22%.
  // The camera stays untouched, including any pan or zoom made by the athlete.
  const shift = reduced ? 0 : height * 0.14
  const mapStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: interpolate(sheetIndex.value, [0, 1], [0, -shift], Extrapolation.CLAMP) }],
  }))

  const reveal = useSharedValue(1)
  const tabStyle = useAnimatedStyle(() => ({
    opacity: reveal.value,
    transform: [{ translateY: 6 * (1 - reveal.value) }],
  }))

  function resizeSheet(next: number) {
    if (next < 2) scroll.current?.scrollTo({ y: 0, animated: false })
    sheet.current?.snapToIndex(next)
  }

  function selectTab(tab: TabType) {
    if (activeTab !== tab) {
      setActiveTab(tab)
      if (!reduced) {
        reveal.value = 0
        reveal.value = withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic) })
      }
      scroll.current?.scrollTo({ y: 0, animated: !reduced })
    }
    if (hasMap) sheet.current?.expand()
  }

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

  const contentInsets = { paddingLeft: insets.left + 20, paddingRight: insets.right + 20 }

  return (
    <View className="flex-1 overflow-hidden bg-activity-page"
      onLayout={event => setHeight(event.nativeEvent.layout.height)}>
      <ThemeStatusBar translucent backgroundColor="transparent" />

      {data.encodedPolyline ? (
        <View style={StyleSheet.absoluteFill} aria-hidden={full} pointerEvents={full ? "none" : "auto"}>
          <Animated.View style={[StyleSheet.absoluteFill, mapStyle]}>
            <MapView
              encodedPolyline={data.encodedPolyline}
              showEndpoints
              providerId={providerId}
              androidView="texture"
              boundsPadding={{
                top: shift + barHeight + 12,
                bottom: height / 2 - shift + 28,
                left: insets.left + 36,
                right: insets.right + (hasNativeMap ? 68 : 36),
              }}
            />
          </Animated.View>
          <View className="absolute items-center gap-2" style={{ top: barHeight + 2, right: insets.right + 12 }}>
            {hasNativeMap && (
              <View className="rounded-full bg-surface shadow-md">
                <HeaderIconButton icon="layers-outline" label="Map style" onPress={() => setPickerOpen(true)} />
              </View>
            )}
            <View className="rounded-full bg-surface shadow-md">
              <HeaderIconButton icon={index === 0 ? "contract-outline" : "expand-outline"}
                label={index === 0 ? "Restore split view" : "Expand map"}
                onPress={() => resizeSheet(index === 0 ? 1 : 0)} />
            </View>
          </View>
        </View>
      ) : null}

      <MapStyleModal visible={pickerOpen} currentProviderId={providerId}
        onSelectProvider={selectProvider} onClose={() => setPickerOpen(false)} />

      <ActionModal visible presentation="docked" sheetRef={sheet} index={hasMap ? initialIndex : 0}
        snapPoints={hasMap ? SNAP_POINTS : DETAILS_ONLY}
        handleComponent={hasMap ? ActivityHandle : null}
        animatedIndex={sheetIndex}
        animatedPosition={sheetTop}
        animationConfigs={spring}
        style={[{
          backgroundColor: colors.activityPanel,
          shadowColor: colors.ink,
          shadowOpacity: 0.13,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: -3 },
          elevation: 8,
        }, sheetStyle]}
      >
        <Animated.View pointerEvents="none" style={barSpace} />
        <BottomSheetScrollView
          ref={scroll}
          showsVerticalScrollIndicator={false}
          bounces={false}
          contentInsetAdjustmentBehavior="never"
          stickyHeaderIndices={[1]}
          contentContainerStyle={{ flexGrow: 1, paddingBottom: insets.bottom + 24 }}
        >
          <View style={contentInsets}>
            <ActivitySummary data={data} metrics={metrics} expanded={full} collapsed={index === 0}
              peekHeight={height * 0.22 - insets.bottom} showFullTitle={activeTab === "overview"}
              onToggle={hasMap ? () => resizeSheet(full ? 1 : 2) : undefined} />
          </View>
          <View className="z-10 bg-activity-panel"
            style={{ paddingLeft: insets.left, paddingRight: insets.right }}>
            <ActivityTabNavigation activeTab={activeTab} onSelectTab={selectTab} />
          </View>
          <Animated.View style={[{ ...contentInsets, flexGrow: 1 }, tabStyle]}>
            {activeTab === "overview" ? (
              <ActivityOverviewTab data={data} metrics={metrics} userId={userId} openPhoto={setPhotoId}
                initialGearRevision={initialGearRevision} />
            ) : (
              <ActivityTabViews key={activeTab} activeTab={activeTab} data={data} userId={userId} />
            )}
          </Animated.View>
        </BottomSheetScrollView>
      </ActionModal>

      <ActivityHeaderOverlay
        progress={progress}
        title={`${feedSport(data.type).label} details`}
        onBack={handleBack}
        onDeleteActivity={() => {
          setDeleteError(null)
          setShowDeleteConfirmation(true)
        }}
        isDeleting={isDeleting}
      />
      <ActionModal
        visible={showDeleteConfirmation}
        title="Delete activity?"
        description={deleteError ?? "This permanently deletes the activity, its photos and any segments created from it."}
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
      {photoId && <PhotoViewer activityId={id} id={photoId} title={data.title} close={() => setPhotoId(undefined)} />}
    </View>
  )
}
