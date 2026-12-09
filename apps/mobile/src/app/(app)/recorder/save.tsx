import { type ComponentProps, useState, useEffect, useRef } from "react"
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
} from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { useRouter } from "expo-router"
import { Ionicons } from "@expo/vector-icons"
import {
  distanceUnitLabel,
  formatDurationShort,
  formatPace,
  metersToDistance,
  mpsToSpeed,
} from "@repo/units"
import MapView from "@/components/map/Map"
import ActionModal from "@/components/ui/ActionModal"
import { invalidateActivitiesCache } from "@/hooks/useActivities"
import { publishRecordedActivity } from "@/lib/activityStorage"
import { useSession } from "@/lib/auth-client"
import { DEFAULT_PREFERENCES, usePreferences } from "@/lib/preferencesStore"
import { useTheme } from "@/hooks/useTheme"
import { ThemeStatusBar } from "@/components/ui/shell/ThemeStatusBar"
import {
  clearActiveSession,
  getActiveSession,
  computeElapsedSeconds,
  type ActiveSession,
} from "@/lib/activeSessionStorage"
import type { ActivityTypes } from "@repo/types"

const SPORTS: { type: ActivityTypes; label: string; icon: ComponentProps<typeof Ionicons>["name"] }[] = [
  { type: "run", label: "Run", icon: "walk" },
  { type: "ride", label: "Ride", icon: "bicycle" },
  { type: "walk", label: "Walk", icon: "footsteps" },
  { type: "hike", label: "Hike", icon: "trail-sign" },
]

function getDefaultTitle(sport: string, startedAt?: number): string {
  const date = startedAt ? new Date(startedAt) : new Date()
  const hour = date.getHours()

  let timeOfDay = "Morning"
  if (hour >= 12 && hour < 17) {
    timeOfDay = "Afternoon"
  } else if (hour >= 17 && hour < 20) {
    timeOfDay = "Evening"
  } else if (hour >= 20 || hour < 5) {
    timeOfDay = "Night"
  }

  const sportName = sport.charAt(0).toUpperCase() + sport.slice(1)
  return `${timeOfDay} ${sportName}`
}

export default function SaveActivityScreen() {
  const router = useRouter()
  const insets = useSafeAreaInsets()

  const { data: authSession } = useSession()
  const userId = authSession?.user.id
  const { preferences } = usePreferences()
  const { distanceUnit, paceUnit, speedUnit } = preferences ?? DEFAULT_PREFERENCES

  const [session, setSession] = useState<ActiveSession | null>(null)
  const [loadingSession, setLoadingSession] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const busy = useRef(false)
  const [error, setError] = useState<string | null>(null)
  const { colors } = useTheme()

  const [sportType, setSportType] = useState<ActivityTypes>("run")
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")

  const [isSuccessModalVisible, setIsSuccessModalVisible] = useState(false)
  const [isDiscardModalVisible, setIsDiscardModalVisible] = useState(false)

  useEffect(() => {
    if (!userId) return
    let active = true
    getActiveSession(userId).then((stored) => {
      if (!active) return
      if (stored?.status === "paused") {
        setSession(stored)
        setSportType(stored.type)
        setTitle(getDefaultTitle(stored.type, stored.startedAt))
      }
    }).catch((err) => {
      console.warn("Could not read recording for review:", err)
      if (active) setError("Could not load the recording. Reopen the recorder to retry.")
    }).finally(() => {
      if (active) setLoadingSession(false)
    })
    return () => { active = false }
  }, [userId])

  const handleSelectSport = (type: ActivityTypes) => {
    setSportType(type)
    setTitle(getDefaultTitle(type, session?.startedAt))
  }

  const distanceMeters = session?.distanceMeters || 0
  const elapsedSeconds = session ? computeElapsedSeconds(session) : 0
  const points = session?.points || []
  const maxSpeedMps = session?.maxSpeedMps || 0

  const formattedDistance = metersToDistance(distanceMeters, distanceUnit).toFixed(2)
  const formattedTime = formatDurationShort(elapsedSeconds)
  const formattedPace = formatPace(elapsedSeconds, distanceMeters, paceUnit)
  const formattedMaxSpeed = mpsToSpeed(maxSpeedMps, speedUnit).toFixed(1)

  const handleBack = () => {
    if (router.canGoBack()) router.back()
    else router.replace("/(app)/recorder/recorder")
  }

  const handleSave = async () => {
    if (busy.current || !session || !title.trim()) return
    busy.current = true
    setIsSaving(true)
    setError(null)
    try {
      await publishRecordedActivity({ userId: session.userId, id: session.id }, {
        title: title.trim(),
        description: description.trim() || undefined,
        type: sportType,
      })
      invalidateActivitiesCache(session.userId)
      setIsSuccessModalVisible(true)
    } catch (err) {
      busy.current = false
      console.warn("Could not publish recording:", err)
      setError("Could not save your activity. The recording is still on this device. Please try again.")
    } finally {
      setIsSaving(false)
    }
  }

  const handleDiscard = async () => {
    if (busy.current || !session) return
    busy.current = true
    setIsDiscardModalVisible(false)
    try {
      await clearActiveSession(session)
      router.replace("/(app)/dashboard")
    } catch (err) {
      console.warn("Could not discard recording:", err)
      setError("Could not discard your recording. Please try again.")
    } finally {
      busy.current = false
    }
  }

  if (loadingSession) {
    return (
      <View className="flex-1 bg-surface justify-center items-center">
        <ActivityIndicator size="large" color={colors.accent} />
        <Text className="text-ink-disabled text-xs font-semibold mt-3">Loading recorded data...</Text>
      </View>
    )
  }

  if (!session) {
    return (
      <View className="flex-1 items-center justify-center bg-page p-6">
        <Text className="text-ink text-center">{error ?? "There is no finished recording to review."}</Text>
        <TouchableOpacity onPress={handleBack} accessibilityRole="button" className="mt-3 p-3">
          <Text className="font-semibold text-accent-text">Back to recorder</Text>
        </TouchableOpacity>
      </View>
    )
  }

  return (
    <View className="flex-1 bg-page">
      <ThemeStatusBar />

      <View
        style={{ paddingTop: Math.max(insets.top, 35) }}
        className="bg-surface border-b border-line px-4 pb-3 justify-center items-center"
      >
        <TouchableOpacity
          onPress={handleBack}
          disabled={isSaving}
          accessibilityRole="button"
          accessibilityLabel="Back to recorder"
          className="absolute left-4 bottom-3 h-9 w-9 items-center justify-center rounded-full bg-surface-muted"
        >
          <Ionicons name="chevron-back" size={20} color={colors.inkMuted} />
        </TouchableOpacity>
        <Text className="text-ink font-bold text-lg">Save Activity</Text>
        <Text className="text-ink-muted text-[11px] font-medium">Review & publish</Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom + 16, 28) + 90 }}
        className="flex-1"
      >
        <View className="pt-3">
          <View className="bg-surface rounded-2xl mx-4 mb-3 p-4 border border-line-muted shadow-xs">
            <Text className="text-xs font-bold text-ink-disabled uppercase tracking-widest mb-2">
              Title <Text className="text-accent">*</Text>
            </Text>
            <View className="bg-surface-muted-hover border border-line-strong rounded-xl px-3 h-11 flex-row items-center">
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder="Name your activity..."
                placeholderTextColor={colors.inkDisabled}
                className="flex-1 text-base text-ink font-medium"
                style={{ paddingVertical: 0 }}
                maxLength={100}
              />
            </View>
          </View>

          <View className="bg-surface rounded-2xl mx-4 mb-3 p-4 border border-line-muted shadow-xs">
            <Text className="text-xs font-bold text-ink-disabled uppercase tracking-widest mb-2">
              Description
            </Text>
            <View className="bg-surface-muted-hover border border-line-strong rounded-xl px-3 py-2.5">
              <TextInput
                value={description}
                onChangeText={setDescription}
                placeholder="How'd it go? Share details about your workout..."
                placeholderTextColor={colors.inkDisabled}
                className="text-sm text-ink"
                multiline
                numberOfLines={4}
                textAlignVertical="top"
                style={{ minHeight: 90 }}
                maxLength={1000}
              />
            </View>
            {description.length > 800 && (
              <Text className="text-right text-[10px] text-ink-disabled mt-1">
                {description.length}/1000
              </Text>
            )}
          </View>

          <View className="bg-surface rounded-2xl mx-4 mb-3 p-4 border border-line-muted shadow-xs">
            <Text className="text-xs font-bold text-ink-disabled uppercase tracking-widest mb-2">
              Sport Type
            </Text>
            <View className="flex-row flex-wrap gap-2">
              {SPORTS.map((sport) => {
                const isActive = sport.type === sportType
                return (
                  <TouchableOpacity
                    key={sport.type}
                    onPress={() => handleSelectSport(sport.type)}
                    activeOpacity={0.75}
                    className={`flex-row items-center gap-1.5 px-3.5 py-2.5 rounded-xl border ${
                      isActive
                        ? "bg-accent border-accent"
                        : "bg-surface-muted-hover border-line-strong"
                    }`}
                  >
                    <Ionicons
                      name={sport.icon}
                      size={16}
                      color={isActive ? colors.onAccent : colors.inkDisabled}
                    />
                    <Text
                      className={`text-xs font-semibold ${
                        isActive ? "text-on-accent" : "text-ink"
                      }`}
                    >
                      {sport.label}
                    </Text>
                  </TouchableOpacity>
                )
              })}
            </View>
          </View>

          <View className="bg-surface rounded-2xl mx-4 mb-3 p-4 border border-line-muted shadow-xs">
            <Text className="text-xs font-bold text-ink-disabled uppercase tracking-widest mb-3">
              Overview
            </Text>

            <View className="flex-row items-center justify-around py-1">
              <View className="items-center flex-1 border-r border-line-muted">
                <Text className="text-2xl font-black text-ink">
                  {formattedDistance}
                </Text>
                <Text className="text-[11px] font-semibold text-ink-disabled mt-0.5">
                  Distance ({distanceUnitLabel(distanceUnit)})
                </Text>
              </View>

              <View className="items-center flex-1 border-r border-line-muted">
                <Text className="text-2xl font-black text-ink">
                  {formattedTime}
                </Text>
                <Text className="text-[11px] font-semibold text-ink-disabled mt-0.5">
                  Time
                </Text>
              </View>

              <View className="items-center flex-1">
                <Text className="text-2xl font-black text-ink">
                  {formattedPace}
                </Text>
                <Text className="text-[11px] font-semibold text-ink-disabled mt-0.5">
                  Avg Pace
                </Text>
              </View>
            </View>

            {maxSpeedMps > 0 && (
              <View className="mt-3 pt-3 border-t border-line-muted flex-row justify-between items-center px-2">
                <Text className="text-xs text-ink-muted font-medium">
                  Max Speed
                </Text>
                <Text className="text-xs font-bold text-ink">
                  {formattedMaxSpeed} {speedUnit}
                </Text>
              </View>
            )}
          </View>

          <View className="mx-4 mb-3 rounded-2xl overflow-hidden bg-ink border border-line shadow-xs h-48 relative">
            <MapView isStatic={true} livePoints={points} />
            <View className="absolute bottom-2 left-2 bg-ink/80 px-2.5 py-1 rounded-md border border-line-strong/50 flex-row items-center">
              <Ionicons name="location-sharp" size={12} color={colors.accent} />
              <Text className="text-ink-inverse text-[11px] font-bold ml-1">
                {points.length} GPS Points Recorded
              </Text>
            </View>
          </View>

          <View className="mx-4 mb-4">
            <TouchableOpacity
              onPress={() => setIsDiscardModalVisible(true)}
              disabled={isSaving}
              activeOpacity={0.8}
              className="w-full py-3.5 px-4 rounded-2xl bg-danger-soft border border-danger/30 items-center justify-center flex-row gap-2 active:opacity-80"
            >
              <Ionicons name="trash-outline" size={18} color={colors.danger} />
              <Text className="text-danger-text font-bold text-sm">
                Discard Activity
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>

      {/* Sits high so it clears the device nav bar. */}
      <View
        style={{ paddingBottom: Math.max(insets.bottom + 16, 28) }}
        className="absolute bottom-0 left-0 right-0 bg-surface border-t border-line px-4 pt-3 shadow-xl"
      >
        {error && (
          <Text accessibilityRole="alert" className="mb-2 text-center text-sm text-danger-text">{error}</Text>
        )}
        <TouchableOpacity
          onPress={handleSave}
          disabled={isSaving || isSuccessModalVisible || !title.trim()}
          activeOpacity={0.85}
          style={
            title.trim() && !isSaving
              ? {
                  shadowColor: colors.accent,
                  shadowOffset: { width: 0, height: 4 },
                  shadowOpacity: 0.3,
                  shadowRadius: 8,
                  elevation: 4,
                }
              : undefined
          }
          className={`h-12 rounded-2xl items-center justify-center flex-row gap-2 ${
            title.trim() && !isSaving
              ? "bg-accent"
              : "bg-disabled opacity-60"
          }`}
        >
          {isSaving ? (
            <>
              <ActivityIndicator size="small" color={colors.onAccent} />
              <Text className="text-on-accent font-bold text-sm">Saving Activity...</Text>
            </>
          ) : (
            <>
              <Ionicons
                name="checkmark-circle"
                size={20}
                color={title.trim() ? colors.onAccent : colors.inkDisabled}
              />
              <Text
                className={`font-bold text-sm ${
                  title.trim() ? "text-on-accent" : "text-ink-disabled"
                }`}
              >
                Save Activity
              </Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      <ActionModal
        visible={isSuccessModalVisible}
        title="Activity Saved!"
        description="Your activity has been logged successfully and published to your feed."
        icon="checkmark-circle"
        iconVariant="success"
        primaryText="Go to Dashboard"
        onPrimaryPress={() => router.replace("/(app)/dashboard")}
        closeOnBackdropPress={false}
      />

      <ActionModal
        visible={isDiscardModalVisible}
        title="Discard Activity?"
        description="Are you sure you want to discard this recorded activity? This action cannot be undone."
        icon="trash-outline"
        iconVariant="danger"
        primaryText="Discard"
        primaryVariant="destructive"
        onPrimaryPress={handleDiscard}
        secondaryText="Cancel"
        onSecondaryPress={() => setIsDiscardModalVisible(false)}
        onClose={() => setIsDiscardModalVisible(false)}
      />
    </View>
  )
}
