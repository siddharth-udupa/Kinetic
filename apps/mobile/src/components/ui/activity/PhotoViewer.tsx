import { Ionicons } from "@expo/vector-icons"
import { Image } from "expo-image"
import { useState } from "react"
import { ActivityIndicator, Pressable, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { FeedText } from "@/components/FeedText"
import { useAthlete } from "@/components/profile/AthleteProvider"
import { FormMessage } from "@/components/profile/FormControls"
import { ReadFailure, TextAction } from "@/components/profile/ProfileUI"
import { ActionModal } from "@/components/ui/ActionModal"
import { HeaderIconButton } from "@/components/ui/shell/Navigation"
import { useProfileData, useProfileWrite } from "@/hooks/useProfile"
import { useTheme } from "@/hooks/useTheme"
import { ProfileError, profileRequest } from "@/lib/profileApi"

async function loadPhoto(userId: string, path: string, signal: AbortSignal) {
  try {
    return await profileRequest<{ image: string }>(userId, path, { signal })
  } catch (error) {
    if (error instanceof ProfileError && error.status === 404) return null
    throw error
  }
}

export function PhotoViewer({ title, activityId, id, close }: {
  title: string, activityId: string, id: string, close: () => void
}) {
  const { scope, refreshPhotos } = useAthlete()
  const { colors } = useTheme()
  const insets = useSafeAreaInsets()
  const [confirm, setConfirm] = useState(false)
  const result = useProfileData(scope, `profile/photo?activityId=${activityId}&id=${id}`, loadPhoto)
  const write = useProfileWrite(scope.userId, refreshPhotos)
  const image = !result.loading && !result.error && result.data?.image

  function dismiss() {
    if (write.pending) return
    if (result.data === null) refreshPhotos()
    close()
  }

  async function remove() {
    if (await write.send("profile/photos", { id, activityId }, "DELETE")) close()
    else result.retry()
  }

  return (
    <ActionModal visible presentation="fullscreen" onClose={() => confirm && !write.pending ? setConfirm(false) : dismiss()}>
      <View className="flex-1 bg-surface" style={{ paddingTop: insets.top + 6, paddingBottom: insets.bottom + 16,
        paddingLeft: insets.left, paddingRight: insets.right }}>
        <View className="min-h-14 flex-row items-center gap-2 px-2">
          <HeaderIconButton icon="close" label="Close photo" onPress={dismiss} />
          <FeedText accessibilityRole="header" weight="700" numberOfLines={2} className="flex-1 text-center text-base text-ink">
            {title || "Activity photo"}
          </FeedText>
          {image ? <HeaderIconButton icon="trash-outline" label="Remove photo" onPress={() => setConfirm(true)} /> :
            <View className="size-11" />}
        </View>
        <View className="flex-1 justify-center bg-page">
          {image ? <Image key={id} source={image} cachePolicy="none" contentFit="contain"
            style={{ flex: 1 }} accessibilityLabel={`Photo from ${title}`} />
            : result.loading ? <ActivityIndicator color={colors.accent} />
            : result.error ? <ReadFailure label="this photo" retry={result.retry} />
            : <FeedText className="text-center text-base text-ink-secondary">This photo is no longer available.</FeedText>}
        </View>
        <View className="gap-1 px-5 pt-4">
          {image && confirm ? (
            <>
              <FeedText weight="700" className="text-base text-ink">Remove this photo?</FeedText>
              <FeedText className="text-sm leading-5 text-ink-secondary">
                It will disappear from this activity and your gallery. The workout will stay.
              </FeedText>
              <FormMessage message={write.error} />
              <View className="mt-2 flex-row items-center justify-between gap-3">
                <TextAction label="Cancel" disabled={write.pending} onPress={() => setConfirm(false)} />
                <Pressable accessibilityRole="button" accessibilityLabel="Delete photo" disabled={write.pending} onPress={remove}
                  className="min-h-12 flex-row items-center justify-center gap-2 rounded-full bg-danger-solid px-5 active:opacity-70">
                  {write.pending && <ActivityIndicator color={colors.onAccent} />}
                  <FeedText weight="700" className="text-base text-on-accent">Delete photo</FeedText>
                </Pressable>
              </View>
            </>
          ) : (
            <View className="flex-row flex-wrap items-center justify-between gap-x-3">
              <View className="flex-row items-center gap-1.5">
                <Ionicons name="lock-closed-outline" size={16} color={colors.inkSecondary} />
                <FeedText className="text-sm text-ink-secondary">Only you</FeedText>
              </View>
              <TextAction label="View activity" onPress={dismiss} chevron />
            </View>
          )}
        </View>
      </View>
    </ActionModal>
  )
}
