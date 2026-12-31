import { Ionicons } from "@expo/vector-icons"
import type { ProfileHeader, WeeklyStreak } from "@repo/types"
import { useRouter } from "expo-router"
import { Pressable, ScrollView, View } from "react-native"
import { FeedText } from "@/components/FeedText"
import { ActionModal } from "@/components/ui/ActionModal"
import { FeedbackButton } from "@/components/ui/PressFeedback"
import { Skeleton } from "@/components/ui/loading/Skeleton"
import { useTheme } from "@/hooks/useTheme"
import type { User } from "@/lib/auth-client"
import { countLabel, weekdays } from "@/lib/progress"
import { AthleteBadge } from "./AthleteBadge"
import type { ConnectionView } from "./Connections"
import { ReadFailure } from "./ProfileUI"

export function Identity({ user, profile, streak, openActivities, openStreak, edit, connect }: {
  user: User
  profile: { data?: ProfileHeader, error?: boolean, updated?: number, retry: () => void }
  streak: { data?: WeeklyStreak, error?: boolean, updated?: number, retry: () => void }
  openActivities: () => void
  openStreak: () => void
  edit: () => void
  connect: (view: ConnectionView) => void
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
      <View className="flex-row flex-wrap items-center gap-x-4 px-4">
        {profile.data ? (["followers", "following"] as const).map(list => {
          const count = profile.data?.[list]
          return (
            <Pressable key={list} accessibilityRole="button" onPress={() => connect(list)}
              className="min-h-11 flex-row items-center gap-1 active:opacity-60">
              <FeedText weight="700" className="text-sm text-ink">{count}</FeedText>
              <FeedText className="text-sm text-ink-secondary">{list === "followers" && count === 1 ? "follower" : list}</FeedText>
            </Pressable>
          )
        }) : !profile.error && <Skeleton className="h-4 w-40 rounded" />}
        <Pressable accessibilityRole="button" accessibilityLabel="Find an athlete" onPress={() => connect("find")}
          className="ml-auto min-h-11 min-w-11 flex-row items-center justify-end gap-1 active:opacity-60">
          <Ionicons name="person-add-outline" size={17} color={colors.accentText} />
          <FeedText weight="600" className="text-sm text-accent-text">Find</FeedText>
        </Pressable>
      </View>
      <View className="flex-row gap-2 px-4 pb-2 pt-1">
        {([
          ["Edit profile", "pencil-outline", edit],
          ["Share profile", "share-outline", () => connect("share")],
        ] as const).map(([label, icon, onPress]) => (
          <FeedbackButton key={label} accessibilityLabel={label} disabled={!profile.data}
            onPress={onPress} className="flex-1 rounded-full active:bg-surface-muted"
            contentClassName="min-h-11 flex-row items-center justify-center gap-1.5 rounded-full border border-line-strong px-2">
            <Ionicons name={icon} size={16} color={colors.ink} />
            <FeedText weight="600" className="shrink text-center text-sm text-ink">{label}</FeedText>
          </FeedbackButton>
        ))}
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
