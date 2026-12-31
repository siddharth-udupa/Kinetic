import { Ionicons } from "@expo/vector-icons"
import { ProfileSharing } from "@repo/validation"
import { useEffect, useState } from "react"
import { Pressable, ScrollView, Share, View } from "react-native"
import { FeedText } from "@/components/FeedText"
import type { useProfileWrite } from "@/hooks/useProfile"
import { useTheme } from "@/hooks/useTheme"
import { shareMessage } from "@/lib/athleteLink"
import { AthleteCard } from "./AthleteBadge"
import { useAthlete } from "./AthleteProvider"
import { FormMessage, SaveButton } from "./FormControls"
import { ReadFailure, TextAction } from "./ProfileUI"

export function ShareProfile({ write, back }: { write: ReturnType<typeof useProfileWrite>, back?: () => void }) {
  const { colors } = useTheme()
  const { profile } = useAthlete()
  const [revoking, setRevoking] = useState<string>()
  const [shareError, setShareError] = useState("")
  const [checking, setChecking] = useState(true)
  const retry = profile.retry
  useEffect(() => {
    retry()
    setChecking(false)
  }, [retry])
  if (checking || profile.loading) {
    return <FeedText className="py-4 text-ink-secondary">Checking sharing status…</FeedText>
  }
  if (profile.error) return <ReadFailure label="the preview" retry={profile.retry} />
  if (!profile.data) return <FeedText className="py-4 text-ink-secondary">Loading preview…</FeedText>
  const { shareId, name, username, image, hasAvatar, bio, revision } = profile.data
  const confirming = !!shareId && shareId === revoking
  const preview = ProfileSharing.safeParse({ enabled: true, name, username, revision })
  const busy = write.pending
  const message = shareId ? shareMessage(shareId, username) : ""

  async function share() {
    setShareError("")
    try {
      await Share.share({ message })
    } catch {
      setShareError("Couldn’t open sharing. Select the link above to copy it.")
    }
  }

  async function disable() {
    if (confirming && await write.send("profile/sharing", { enabled: false, shareId: revoking })) {
      setRevoking(undefined)
      setShareError("")
    }
  }

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
      <View className="flex-row items-center gap-2">
        <Ionicons name={shareId ? "people-outline" : "lock-closed-outline"} size={17} color={colors.inkSecondary} />
        <FeedText weight="600" className="flex-1 text-sm text-ink-secondary">
          {shareId ? "Sharing is on" : "Only you can see this preview"}
        </FeedText>
      </View>
      <AthleteCard name={name} image={hasAvatar ? image : null} username={username} bio={bio} />
      <FeedText className="text-[15px] leading-[21px] text-ink-secondary">
        {shareId ? "Signed-in athletes can" : "Turn on sharing so signed-in athletes can"} see this card
        {username ? " by link or exact username" : " by link"} and follow you. Your workouts and sign-in photo stay private.
      </FeedText>
      {!!message && !confirming && (
        <FeedText selectable className="rounded-xl bg-surface-muted p-3 text-sm leading-5 text-ink">{message}</FeedText>
      )}
      <FormMessage message={shareError} />
      {!!write.error && (
        <View>
          <FormMessage message={write.error} />
          <TextAction label="Refresh preview" onPress={() => { write.clearError(); profile.retry(); setRevoking(undefined) }} />
        </View>
      )}
      {shareId ? confirming ? (
        <>
          <FeedText className="text-sm leading-5 text-ink">
            This link will stop working and your card will disappear from search and lists.
            Your connections will reappear if you turn sharing back on.
          </FeedText>
          <SaveButton label="Turn off sharing" disabled={busy} pending={write.pending} onPress={disable} />
          <TextAction label="Keep sharing" disabled={busy} onPress={() => setRevoking(undefined)} />
        </>
      ) : (
        <>
          <SaveButton label="Share link" disabled={busy} onPress={share} />
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => setRevoking(shareId)}
            className="min-h-11 items-center justify-center active:opacity-60">
            <FeedText weight="600" className="text-sm text-danger-text">Stop sharing</FeedText>
          </Pressable>
        </>
      ) : (
        <>
          {!preview.success && <FormMessage message="Update your display name or username in Edit profile first." />}
          <SaveButton label="Turn on sharing" disabled={!preview.success || busy} pending={write.pending}
            onPress={() => { if (preview.success) void write.send("profile/sharing", preview.data) }} />
        </>
      )}
      {back && <TextAction label="Back to athlete" onPress={back} disabled={busy} />}
    </ScrollView>
  )
}
