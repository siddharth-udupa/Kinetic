import { Ionicons } from "@expo/vector-icons"
import type { ActivityThumbnail } from "@repo/types"
import { Image } from "expo-image"
import { useState } from "react"
import { ActivityIndicator, Pressable, ScrollView, useWindowDimensions, View } from "react-native"
import { FeedText } from "@/components/FeedText"
import { useAthlete } from "@/components/profile/AthleteProvider"
import { FormMessage, SaveButton } from "@/components/profile/FormControls"
import { PhotoRow, photoRows } from "@/components/profile/Gallery"
import { ReadFailure, TextAction } from "@/components/profile/ProfileUI"
import { ActionModal } from "@/components/ui/ActionModal"
import { useProfilePages, useProfileWrite } from "@/hooks/useProfile"
import { useTheme } from "@/hooks/useTheme"
import { choosePhoto, type SelectedPhoto } from "@/lib/choosePhoto"

export function ActivityPhotos({ activityId, open }: { activityId: string, open: (id: string) => void }) {
  const { colors } = useTheme()
  const { height } = useWindowDimensions()
  const { photoScope, refreshPhotos } = useAthlete()
  const photos = useProfilePages<ActivityThumbnail>(photoScope, `profile/photos?activityId=${activityId}`)
  const write = useProfileWrite(photoScope.userId, refreshPhotos)
  const [draft, setDraft] = useState<SelectedPhoto>()
  const [choosing, setChoosing] = useState(false)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const ready = !photos.loading && !photos.error ? photos.data : undefined

  async function pick() {
    if (choosing || write.pending) return
    setError("")
    setNotice("")
    write.clearError()
    setChoosing(true)
    try {
      const selected = await choosePhoto()
      if (selected) setDraft(selected)
    } catch (error) {
      setError(error instanceof Error ? error.message : "Couldn’t open the photo. Try again.")
    } finally {
      setChoosing(false)
    }
  }

  async function save() {
    if (!draft) return
    const result = await write.send<{ added: boolean }>("profile/photos", { activityId, photo: draft.base64 }, "POST")
    if (!result) return
    setDraft(undefined)
    setNotice(result.added ? "Photo added to your gallery." : "This photo is already attached.")
  }

  return (
    <View>
      <View className="flex-row flex-wrap items-center justify-between gap-x-2">
        <View className="flex-row items-center gap-2">
          <FeedText weight="700" className="text-base text-activity-ink">
            Photos{ready?.total ? ` · ${ready.total}` : ""}
          </FeedText>
          <Ionicons name="lock-closed-outline" size={14} color={colors.activityInkSecondary} />
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Add photo" disabled={choosing || write.pending}
          onPress={pick} className="min-h-11 flex-row items-center gap-1.5 active:opacity-60">
          {choosing ? <ActivityIndicator size="small" color={colors.accent} /> :
            <Ionicons name="image-outline" size={18} color={colors.accentText} />}
          <FeedText weight="700" className="text-sm text-accent-text">Add photo</FeedText>
        </Pressable>
      </View>
      <FormMessage message={error} />
      {!!notice && <FeedText accessibilityLiveRegion="polite" className="pb-2 text-sm text-activity-ink-secondary">{notice}</FeedText>}
      {photos.error && <ReadFailure label="photos" retry={photos.retry} />}
      {ready && photoRows(ready.items).map((row, index) => (
        <PhotoRow key={row[0].id} row={row} offset={index * 3} open={item => { setNotice(""); open(item.id) }} compact />
      ))}
      {ready?.next && (photos.loadingMore ? <ActivityIndicator color={colors.accent} /> :
        <TextAction label={photos.moreError ? "Retry loading photos" : "Load more photos"} onPress={photos.loadMore} />)}
      {draft && (
        <ActionModal visible presentation="sheet" title="Add photo" onClose={() => { if (!write.pending) setDraft(undefined) }}>
          <ScrollView contentContainerStyle={{ gap: 12 }}>
            <Image cachePolicy="none" source={draft.uri} style={{ height: height * 0.38, width: "100%", borderRadius: 14 }}
              contentFit="contain" accessibilityLabel="Selected photo" />
            <FeedText className="text-sm leading-5 text-ink-secondary">
              Only you can see this photo in the activity and your gallery. We remove embedded location data before saving.
            </FeedText>
          </ScrollView>
          <View className="gap-2 pt-3">
            <FormMessage message={write.error} />
            <SaveButton label="Save photo" pending={write.pending} onPress={save} />
          </View>
        </ActionModal>
      )}
    </View>
  )
}
