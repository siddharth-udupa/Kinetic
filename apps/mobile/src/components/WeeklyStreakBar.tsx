import { Ionicons } from "@expo/vector-icons"
import type { WeeklyStreak } from "@repo/types"
import { useRouter } from "expo-router"
import { useCallback, useEffect, useRef, useState } from "react"
import { Loading } from "./ui/loading/Skeleton"
import { StreakSkeleton, streakContainer } from "./ui/loading/FeedSkeleton"
import { AppState, Pressable, Text, View } from "react-native"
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
            <Text className="text-center text-sm text-accent-text">Couldn't load weekly streak. Tap to retry.</Text>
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
      <View className="flex-row items-center">
        <View accessible accessibilityLabel={`Weekly streak, ${streak.weeks} ${unit}`} className="items-center border-r border-line pr-3 mr-1">
          <View className="flex-row items-center gap-1">
            <Ionicons name="flame" size={17} color={colors.accent} />
            <Text className="text-xl font-black text-ink">{streak.weeks}</Text>
          </View>
          <Text className="text-xs font-medium text-ink-secondary">{unit}</Text>
        </View>
        {weekdays.map((label, index) => {
          const date = new Date(now)
          date.setDate(now.getDate() + index - today)
          const count = streak.workouts.filter(workout => workout.day === index).length
          return (
            <Pressable
              key={label}
              disabled={!count}
              accessibilityRole={count ? "button" : "text"}
              accessibilityState={count ? { expanded: selected === index } : undefined}
              accessibilityLabel={`${index === today ? "Today, " : ""}${label} ${date.getDate()}, ${count} ${count === 1 ? "workout" : "workouts"}`}
              onPress={() => setSelected(selected === index ? null : index)}
              className="flex-1 items-center gap-1 py-1"
            >
              <Text className="text-[11px] font-medium text-ink-secondary">{label}</Text>
              <View
                className="size-7 items-center justify-center rounded-full"
                style={{
                  backgroundColor: count ? colors.accentSoft : colors.surface,
                  borderWidth: index === today || selected === index ? 1 : 0,
                  borderColor: colors.accent,
                }}
              >
                <Text className={count ? "text-sm font-bold text-accent-text" : "text-sm text-ink"}>
                  {date.getDate()}
                </Text>
                {count > 0 && (
                  <View className="absolute -bottom-1 -right-1 rounded-full bg-surface">
                    <Ionicons name="checkmark-circle" size={14} color={colors.accentText} />
                  </View>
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
          <Text className="text-sm text-ink-secondary">{weekdays[selected]}</Text>
          <Text numberOfLines={1} className="flex-1 text-sm font-semibold text-ink">{workout.title}</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.inkMuted} />
        </Pressable>
      ))}
    </View>
  )
}
