import type { ProfileHeader } from "@repo/types"
import { AthleteEdit, AthleteUsername } from "@repo/validation"
import { useState } from "react"
import { ScrollView, TextInput, View } from "react-native"
import { FeedText } from "@/components/FeedText"
import { ActionModal } from "@/components/ui/ActionModal"
import { useProfileWrite } from "@/hooks/useProfile"
import { useTheme } from "@/hooks/useTheme"
import { choosePhoto, type SelectedPhoto } from "@/lib/choosePhoto"
import { AthleteBadge } from "./AthleteBadge"
import { FormMessage, SaveButton } from "./FormControls"
import { TextAction } from "./ProfileUI"

export function EditProfile({ initial, close }: { initial: ProfileHeader, close: (retry?: boolean) => void }) {
  const { colors } = useTheme()
  const [name, setName] = useState(initial.name)
  const [username, setUsername] = useState(initial.username ?? "")
  const [bio, setBio] = useState(initial.bio)
  const [photo, setPhoto] = useState<SelectedPhoto | null>()
  const [choosing, setChoosing] = useState(false)
  const [photoError, setPhotoError] = useState("")
  const write = useProfileWrite(initial.id)
  const image = photo === undefined ? initial.image : photo?.uri
  const busy = write.pending || choosing
  const draft = {
    name: name.trim(), username: username || null, previousUsername: initial.username, bio: bio.trim(),
    revision: initial.revision,
  }
  const changed = draft.name !== initial.name || draft.username !== initial.username || draft.bio !== initial.bio || photo !== undefined
  const problem = !draft.name ? "Add a display name." :
    (username || initial.username) && !AthleteUsername.safeParse(username).success
      ? "Use 3–20 letters, numbers or underscores for your username."
      : !AthleteEdit.safeParse(draft).success ? "Check your name and bio for unsupported characters." : ""

  async function pick() {
    setPhotoError("")
    setChoosing(true)
    try {
      const selected = await choosePhoto()
      if (selected) setPhoto(selected)
    } catch (error) {
      setPhotoError(error instanceof Error ? error.message : "Couldn’t open that photo. Try again.")
    } finally {
      setChoosing(false)
    }
  }

  async function save() {
    if (problem || busy || !changed) return
    const result = await write.send("profile", { ...draft, avatar: photo === null ? null : photo?.base64 })
    if (result) close()
  }

  return (
    <ActionModal visible presentation="sheet" title="Edit profile" onClose={() => { if (!busy) close(!!write.error) }}>
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
        contentContainerStyle={{ gap: 14, paddingBottom: 6 }}>
        <View className="rounded-2xl bg-surface-muted px-4 py-3">
          <AthleteBadge name={draft.name || "Athlete"} image={image} username={username} />
          {!!draft.bio && <FeedText className="mt-2 text-sm leading-5 text-ink-secondary">{draft.bio}</FeedText>}
          <View className="mt-1 flex-row flex-wrap items-center gap-x-6">
            <TextAction label={image ? "Change photo" : "Add photo"} onPress={pick} disabled={busy} />
            {!!image && <TextAction label="Remove photo" disabled={busy}
              onPress={() => { setPhoto(initial.image ? null : undefined); setPhotoError("") }} />}
          </View>
          <FormMessage message={photoError} />
        </View>
        {initial.shareId && (
          <FeedText className="text-sm leading-5 text-ink-secondary">
            Sharing is on. Your saved name, username, bio and uploaded photo will be visible to other athletes.
          </FeedText>
        )}
        <View className="gap-1.5">
          <FeedText weight="600" className="text-sm text-ink">Display name</FeedText>
          <TextInput accessibilityLabel="Display name" value={name} onChangeText={setName} maxLength={60}
            editable={!busy} autoCapitalize="words" className="min-h-12 rounded-xl border border-line-strong px-3 text-base text-ink" />
        </View>
        <View className="gap-1.5">
          <FeedText weight="600" className="text-sm text-ink">Username</FeedText>
          <View className="min-h-12 flex-row items-center gap-1 rounded-xl border border-line-strong px-3">
            <FeedText className="text-base text-ink-muted">@</FeedText>
            <TextInput accessibilityLabel="Username" value={username} editable={!busy} autoCapitalize="none"
              autoCorrect={false} maxLength={20} onChangeText={value => setUsername(value.toLowerCase().replace(/\s/g, ""))}
              placeholder="your_username" placeholderTextColor={colors.inkMuted} className="min-h-11 flex-1 text-base text-ink" />
          </View>
        </View>
        <View className="gap-1.5">
          <View className="flex-row items-center justify-between">
            <FeedText weight="600" className="text-sm text-ink">Bio</FeedText>
            <FeedText className="text-xs text-ink-secondary">{bio.length}/160</FeedText>
          </View>
          <TextInput accessibilityLabel="Bio" value={bio} onChangeText={setBio} editable={!busy} multiline maxLength={160}
            textAlignVertical="top" placeholder="What do you train for?" placeholderTextColor={colors.inkMuted}
            className="min-h-20 rounded-xl border border-line-strong px-3 py-3 text-base text-ink" />
        </View>
      </ScrollView>
      <View className="gap-2 pt-2">
        <FormMessage message={problem || write.error} />
        <SaveButton label="Save changes" disabled={!changed || !!problem || choosing} pending={write.pending} onPress={save} />
      </View>
    </ActionModal>
  )
}
