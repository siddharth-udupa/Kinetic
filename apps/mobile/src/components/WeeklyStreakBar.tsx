import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons"
import type { WeeklyStreak } from "@repo/types"
import Svg, { Path } from "react-native-svg"
import { useRouter } from "expo-router"
import { useCallback, useEffect, useRef, useState } from "react"
import { FeedText } from "./FeedText"
import { feedSport } from "./feedSport"
import { Loading } from "./ui/loading/Skeleton"
import { StreakSkeleton, streakContainer } from "./ui/loading/FeedSkeleton"
import { AppState, Pressable, View } from "react-native"
import { useTheme } from "@/hooks/useTheme"
import { authClient } from "@/lib/auth-client"
import { readStreak } from "@/lib/streakCache"
import { API_URL } from "@/lib/env"

const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]

export default function WeeklyStreakBar({ userId, active }: { userId: string, active: boolean }) {
  const { colors } = useTheme()
  const router = useRouter()
  const [streak, setStreak] = useState<WeeklyStreak | null>()
  const [selected, setSelected] = useState<number | null>(null)
  const request = useRef(0)

  const load = useCallback(async () => {
    const id = ++request.current
    try {
      const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
      const data = await readStreak(userId, zone, async () => {
        const result = await authClient.$fetch<WeeklyStreak>(
          `${API_URL}/api/activities/streak?timeZone=${encodeURIComponent(zone)}`,
        )
        if (result.error || !result.data) throw new Error("Could not load weekly streak.")
        return result.data
      })
      if (id !== request.current) return
      setSelected(null)
      setStreak(data)
    } catch {
      if (id === request.current) setStreak(null)
    }
  }, [userId])

  useEffect(() => {
    if (!active) return
    void load()
    const subscription = AppState.addEventListener("change", state => {
      if (state === "active") void load()
    })
    return () => {
      request.current++
      subscription.remove()
    }
  }, [active, load])

  useEffect(() => {
    if (!active || !streak) return
    const midnight = new Date(streak.now)
    midnight.setHours(24, 0, 0, 0)
    const timer = setTimeout(load, Math.max(1000, midnight.getTime() - Date.now()))
    return () => clearTimeout(timer)
  }, [active, streak, load])

  if (!active && !streak) return <View className={streakContainer} />
  if (!streak) {
    return (
      <View className={streakContainer}>
        {streak === null ? (
          <Pressable accessibilityRole="button" onPress={load} className="py-3">
            <FeedText className="text-center text-sm text-accent-text">Couldn't load weekly streak. Tap to retry.</FeedText>
          </Pressable>
        ) : <Loading label="Loading weekly streak"><StreakSkeleton /></Loading>}
      </View>
    )
  }

  const now = new Date(streak.now)
  const today = (now.getDay() + 6) % 7
  const unit = streak.weeks === 1 ? "week" : "weeks"
  return (
    <View className={streakContainer}>
      <FeedText weight="700" className="mb-4 px-1 text-base tracking-tight text-ink">Your streak</FeedText>
      <View className="flex-row items-center">
        <View accessible accessibilityLabel={`Weekly streak, ${streak.weeks} ${unit}`} className="mr-2 items-center">
          <View className="size-14 items-center justify-end">
            <Svg width={56} height={56} viewBox="0 0 56 56">
              <Path
                fill={colors.accent}
                d="M28 54C15 54 6 46 6 34C6 23 20 15 21 2Q21 0 23 1C30 6 32 14 34 22Q38 18 39 12Q40 10 42 12C46 19 50 26 50 34C50 46 41 54 28 54Z"
              />
            </Svg>
            <FeedText weight="800" numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.1}
              className="absolute bottom-2 w-8 text-center text-base text-on-accent">
              {streak.weeks}
            </FeedText>
          </View>
          <FeedText weight="700" className="text-xs text-accent-text">{streak.weeks === 1 ? "Week" : "Weeks"}</FeedText>
        </View>
        {weekdays.map((label, index) => {
          const date = new Date(now)
          date.setDate(now.getDate() + index - today)
          const workouts = streak.workouts.filter(workout => workout.day === index)
          const count = workouts.length
          const sport = count ? feedSport(workouts[0].type) : null
          return (
            <Pressable
              key={label}
              disabled={!count}
              accessibilityRole={count ? "button" : "text"}
              accessibilityState={count ? { expanded: selected === index } : undefined}
              accessibilityLabel={`${index === today ? "Today, " : ""}${label} ${date.getDate()}, ${count} ${count === 1 ? "workout" : "workouts"}${sport ? `, ${sport.label}` : ""}`}
              onPress={() => setSelected(selected === index ? null : index)}
              className="flex-1 items-center gap-2 py-2"
            >
              <FeedText weight="500" className="text-sm text-ink-secondary">{label[0]}</FeedText>
              <View
                className="aspect-square w-[90%] max-w-9 items-center justify-center rounded-full"
                style={{
                  backgroundColor: sport ? colors.ink : index < today ? colors.surfaceMuted : colors.surface,
                  borderWidth: selected === index ? 2 : index >= today ? 1 : 0,
                  borderColor: selected === index ? colors.accent : sport || index === today ? colors.ink : colors.lineStrong,
                }}
              >
                {sport ? (
                  <MaterialCommunityIcons name={sport.icon} size={20} color={colors.inkInverse} />
                ) : (
                  <FeedText numberOfLines={1} adjustsFontSizeToFit className="text-[15px] text-ink">{date.getDate()}</FeedText>
                )}
              </View>
            </Pressable>
          )
        })}
      </View>
      {selected !== null && streak.workouts.filter(workout => workout.day === selected).map(workout => (
        <Pressable
          key={workout.id}
          accessibilityRole="link"
          onPress={() => router.push(`/activities/${workout.id}`)}
          className="mt-1 flex-row items-center gap-3 border-t border-line px-2 py-3 active:opacity-70"
        >
          <MaterialCommunityIcons name={feedSport(workout.type).icon} size={20} color={colors.accent} />
          <FeedText weight="600" numberOfLines={1} className="flex-1 text-sm text-ink">{workout.title}</FeedText>
          <Ionicons name="chevron-forward" size={16} color={colors.inkMuted} />
        </Pressable>
      ))}
    </View>
  )
}
