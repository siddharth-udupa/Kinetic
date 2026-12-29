import { Ionicons } from "@expo/vector-icons"
import type { ProfileHeader, WeeklyStreak } from "@repo/types"
import { Image } from "expo-image"
import { useRouter } from "expo-router"
import { Pressable, ScrollView, View } from "react-native"
import { FeedText } from "@/components/FeedText"
import { ActionModal } from "@/components/ui/ActionModal"
import { Skeleton } from "@/components/ui/loading/Skeleton"
import { useTheme } from "@/hooks/useTheme"
import type { User } from "@/lib/auth-client"
import { countLabel, weekdays } from "@/lib/progress"
import { ReadFailure } from "./ProfileUI"

export function Identity({ user, profile, streak, openActivities, openStreak }: {
  user: User
  profile: { data?: ProfileHeader, error?: boolean, updated?: number, retry: () => void }
  streak: { data?: WeeklyStreak, error?: boolean, updated?: number, retry: () => void }
  openActivities: () => void
  openStreak: () => void
}) {
  const router = useRouter()
  const { colors } = useTheme()
  const name = profile.data?.name || user.name || "Athlete"
  const photo = profile.data ? profile.data.image : user.image
  const initials = name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase()
  const weeks = streak.data?.weeks
  return (
    <View className="bg-surface pt-4">
      <View className="flex-row items-center gap-3 px-4">
        <View className="size-16 items-center justify-center overflow-hidden rounded-full bg-accent-soft">
          <FeedText weight="800" className="text-xl text-accent-text">{initials}</FeedText>
          {photo && <Image source={photo} style={{ position: "absolute", width: 64, height: 64 }} />}
        </View>
        <View className="flex-1">
          <FeedText accessibilityRole="header" weight="800" className="text-[23px] tracking-tight text-ink">{name}</FeedText>
          {!!profile.data?.username && <FeedText className="mt-0.5 text-sm text-ink-secondary">@{profile.data.username}</FeedText>}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Edit username"
          onPress={() => router.push("/(app)/settings/account")}
          className="size-11 items-center justify-center rounded-full border border-line active:bg-surface-muted">
          <Ionicons name="pencil-outline" size={19} color={colors.ink} />
        </Pressable>
      </View>
      <View className="mt-2 flex-row flex-wrap items-center gap-x-6 px-4">
        <Pressable accessibilityRole="button" onPress={openActivities} className="min-h-11 flex-row items-center gap-1 active:opacity-60">
          {profile.data ? <FeedText weight="600" className="text-sm text-ink">{countLabel(profile.data.activityCount)}</FeedText>
            : profile.error ? <FeedText className="text-sm text-ink">Activities</FeedText> : <Skeleton className="h-4 w-24 rounded" />}
          <Ionicons name="chevron-forward" size={14} color={colors.inkMuted} />
        </Pressable>
        {weeks !== undefined ? (
          <Pressable accessibilityRole="button" onPress={openStreak} className="min-h-11 flex-row items-center gap-1 active:opacity-60">
            <Ionicons name={weeks ? "flame" : "flame-outline"} size={19} color={weeks ? colors.accent : colors.inkSecondary} />
            <FeedText weight="600" className="text-sm text-ink">{weeks ? `${weeks} week streak` : "Start a streak"}</FeedText>
          </Pressable>
        ) : !streak.error && <Skeleton className="h-4 w-24 rounded" />}
      </View>
      {profile.error && <ReadFailure label="your profile" {...profile} />}
      {streak.error && <ReadFailure label="your streak" {...streak} />}
    </View>
  )
}

export function StreakSheet({ streak, close }: { streak?: WeeklyStreak, close: () => void }) {
  const router = useRouter()
  const { colors } = useTheme()
  return (
    <ActionModal visible={!!streak} presentation="sheet" title="Weekly streak" onClose={close}>
      <ScrollView>
        <FeedText className="pb-3 text-base text-ink-secondary">
          Log at least one activity each week, Monday through Sunday. All sports count.
          {!streak?.workouts.length && " You have through Sunday to log this week’s first activity."}
        </FeedText>
        {streak?.workouts.map(item => (
          <Pressable key={item.id} accessibilityRole="link" onPress={() => { close(); router.push(`/activities/${item.id}`) }}
            className="min-h-14 flex-row items-center gap-3 border-t border-line py-3 active:opacity-60">
            <View className="flex-1">
              <FeedText className="text-sm text-ink-secondary">{weekdays[item.day]}</FeedText>
              <FeedText weight="600" className="text-base text-ink">{item.title}</FeedText>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.inkMuted} />
          </Pressable>
        ))}
      </ScrollView>
    </ActionModal>
  )
}
