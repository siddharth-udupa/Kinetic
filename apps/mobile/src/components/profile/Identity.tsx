import { Ionicons } from "@expo/vector-icons"
import type { ProfileHeader, WeeklyStreak } from "@repo/types"
import { useRouter } from "expo-router"
import { Pressable, ScrollView, View } from "react-native"
import { FeedText } from "@/components/FeedText"
import { ActionModal } from "@/components/ui/ActionModal"
import { Skeleton } from "@/components/ui/loading/Skeleton"
import { useTheme } from "@/hooks/useTheme"
import type { User } from "@/lib/auth-client"
import { countLabel, weekdays } from "@/lib/progress"
import { AthleteBadge } from "./AthleteBadge"
import { ReadFailure } from "./ProfileUI"

export function Identity({ user, profile, streak, openActivities, openStreak, edit }: {
  user: User
  profile: { data?: ProfileHeader, error?: boolean, updated?: number, retry: () => void }
  streak: { data?: WeeklyStreak, error?: boolean, updated?: number, retry: () => void }
  openActivities: () => void
  openStreak: () => void
  edit: () => void
}) {
  const { colors } = useTheme()
  const weeks = streak.data?.weeks
  return (
    <View className="bg-surface pt-4">
      <View className="px-4">
        <AthleteBadge name={user.name || "Athlete"} image={user.image} username={profile.data?.username} />
        {!!profile.data?.bio && <FeedText className="mt-3 text-[15px] leading-[21px] text-ink">{profile.data.bio}</FeedText>}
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
      <View className="flex-row gap-2 px-4 pb-2 pt-1">
        <Pressable accessibilityRole="button" disabled={!profile.data} onPress={edit}
          className="min-h-11 flex-1 flex-row items-center justify-center gap-2 rounded-full border border-line-strong px-2 active:bg-surface-muted">
          <Ionicons name="pencil-outline" size={16} color={colors.ink} />
          <FeedText weight="600" className="shrink text-center text-sm text-ink">Edit profile</FeedText>
        </Pressable>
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
