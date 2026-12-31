import { Ionicons } from "@expo/vector-icons"
import type { FollowListItem, SharedAthlete } from "@repo/types"
import { useCallback, useRef, useState } from "react"
import { ActivityIndicator, FlatList, Keyboard, Pressable, ScrollView, TextInput, View } from "react-native"
import { FeedText } from "@/components/FeedText"
import { ActionModal } from "@/components/ui/ActionModal"
import { useProfileData, useProfilePages, useProfileWrite } from "@/hooks/useProfile"
import { useTheme } from "@/hooks/useTheme"
import { findAthlete } from "@/lib/athleteLink"
import { ProfileError, profileRequest } from "@/lib/profileApi"
import { AthleteBadge, AthleteCard } from "./AthleteBadge"
import { useAthlete } from "./AthleteProvider"
import { ChoiceRow, FormMessage, SaveButton } from "./FormControls"
import { ReadFailure, TextAction } from "./ProfileUI"
import { ShareProfile } from "./ShareProfile"

const views = [
  { value: "followers", label: "Followers" },
  { value: "following", label: "Following" },
  { value: "find", label: "Find" },
] as const
type List = typeof views[number]["value"]
export type ConnectionView = List | "share"
type Lookup = { id: string } | { username: string }

export function Connections({ initial, sharedId, close }: {
  initial: ConnectionView, sharedId?: string, close: () => void
}) {
  const { profile, scope } = useAthlete()
  const [view, setView] = useState<List>(initial === "share" ? "find" : initial)
  const [draft, setDraft] = useState("")
  const [selected, setSelected] = useState<Lookup | undefined>(sharedId ? { id: sharedId } : undefined)
  const [sharing, setSharing] = useState(!sharedId && initial === "share")
  const write = useProfileWrite(scope.userId, profile.retry, sharing ? profile.retry : undefined)
  function back() {
    if (write.pending) return
    write.clearError()
    if (sharing && selected) setSharing(false)
    else if (selected && !sharedId) setSelected(undefined)
    else close()
  }
  return (
    <ActionModal visible presentation="sheet" title={sharing ? "Share profile" : selected ? "Athlete" : "Connections"}
      onClose={back}>
      {sharing ? (
        <ShareProfile write={write} back={selected ? back : undefined} />
      ) : selected ? (
        <Athlete lookup={selected} write={write} share={id => { write.clearError(); setSelected({ id }); setSharing(true) }}
          back={sharedId ? undefined : back} />
      ) : (
        <>
          <ChoiceRow options={views} selected={view} onChange={setView} />
          {view === "find" ? <Find draft={draft} change={setDraft} open={setSelected} />
            : <FollowList key={view} list={view} open={setSelected} />}
        </>
      )}
    </ActionModal>
  )
}

function Find({ draft, change, open }: { draft: string, change: (text: string) => void, open: (lookup: Lookup) => void }) {
  const { colors } = useTheme()
  const lookup = findAthlete(draft)
  function search() {
    if (!lookup) return
    Keyboard.dismiss()
    open(lookup)
  }
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 14, paddingTop: 18 }}>
      <View className="min-h-12 flex-row items-center gap-2 rounded-xl border border-line-strong px-3">
        <Ionicons name="search-outline" size={19} color={colors.inkSecondary} />
        <TextInput accessibilityLabel="Username or profile link" value={draft} onChangeText={change}
          autoCapitalize="none" autoCorrect={false} maxLength={100} placeholder="@username or profile link"
          placeholderTextColor={colors.inkMuted} returnKeyType="search" onSubmitEditing={search}
          className="min-h-12 flex-1 text-base text-ink" />
      </View>
      <FeedText className="text-sm leading-5 text-ink-secondary">
        Enter an exact username or paste a profile link. Only athletes who turn on sharing can be found.
      </FeedText>
      <SaveButton label="View profile" disabled={!lookup} onPress={search} />
    </ScrollView>
  )
}

function FollowList({ list, open }: { list: Exclude<List, "find">, open: (lookup: Lookup) => void }) {
  const { scope } = useAthlete()
  const { colors } = useTheme()
  const result = useProfilePages<FollowListItem>(scope, `profile/follows?list=${list}`)
  if (result.error) return <ReadFailure label={list === "followers" ? "your followers" : "who you follow"} retry={result.retry} />
  if (result.loading || !result.data) return <ActivityIndicator color={colors.accent} style={{ margin: 32 }} />
  return (
    <FlatList data={result.data.items} keyExtractor={item => item.id} contentContainerStyle={{ paddingTop: 8 }}
      renderItem={({ item }) => (
        <Pressable accessibilityRole="button" accessibilityLabel={`View ${item.username ? `@${item.username}` : item.name}`}
          onPress={() => open({ id: item.id })} className="flex-row items-center gap-2 border-b border-line py-3 active:opacity-60">
          <View className="flex-1"><AthleteBadge {...item} size={44} /></View>
          <Ionicons name="chevron-forward" size={18} color={colors.inkMuted} />
        </Pressable>
      )}
      ListEmptyComponent={(
        <View className="items-center gap-2 px-3 py-8">
          <Ionicons name="people-outline" size={29} color={colors.inkSecondary} />
          <FeedText weight="700" className="text-center text-base text-ink">
            {list === "followers" ? "No followers to show" : "No athletes to show"}
          </FeedText>
          <FeedText className="text-center text-sm leading-5 text-ink-secondary">
            {list === "followers" ? "Share your profile to let other athletes follow you." : "Use Find to look up an athlete."}
          </FeedText>
        </View>
      )}
      ListFooterComponent={result.data.next ? (
        <View className="items-center pt-2">
          {result.loadingMore ? <ActivityIndicator color={colors.accent} /> :
            <TextAction label={result.moreError ? "Try loading more again" : "Load more"} onPress={result.loadMore} />}
        </View>
      ) : null}
    />
  )
}

async function loadAthlete(userId: string, path: string, signal: AbortSignal) {
  try {
    return await profileRequest<SharedAthlete>(userId, path, { signal })
  } catch (error) {
    if (error instanceof ProfileError && error.status === 404) return null
    throw error
  }
}

function Athlete({ lookup, write, share, back }: {
  lookup: Lookup, write: ReturnType<typeof useProfileWrite>, share: (id: string) => void, back?: () => void
}) {
  const { scope, profile } = useAthlete()
  const { colors } = useTheme()
  const [confirm, setConfirm] = useState(false)
  const query = "id" in lookup ? `id=${lookup.id}` : `username=${lookup.username}`
  // After an exact-name lookup, refresh the same card even if the handle
  // changes hands while this sheet is open.
  const resolved = useRef<string | null>(null)
  const read = useCallback(async (userId: string, path: string, signal: AbortSignal) => {
    const card = await loadAthlete(userId, resolved.current ?? path, signal)
    if (card && !signal.aborted) resolved.current = `profile/athlete?id=${card.id}`
    return card
  }, [])
  const result = useProfileData(scope, `profile/athlete?${query}`, read)
  const athlete = result.data

  async function update(action: "follow" | "unfollow" | "remove") {
    if (!athlete) return
    const response = await write.send("profile/follows", { id: athlete.id, action })
    setConfirm(false)
    if (!response) profile.retry()
    result.retry()
  }

  return (
    <ScrollView contentContainerStyle={{ gap: 12 }}>
      {result.loading ? <ActivityIndicator color={colors.accent} style={{ margin: 32 }} />
        : result.error ? <ReadFailure label="the athlete" retry={result.retry} />
        : !athlete ? (
          <FeedText className="py-4 text-base leading-[22px] text-ink-secondary">
            Profile unavailable. Check the username or ask for a new link.
          </FeedText>
        ) : (
          <>
            <AthleteCard {...athlete} />
            {athlete.isSelf ? (
              <FeedText className="text-sm text-ink-secondary">This is how other athletes see your profile.</FeedText>
            ) : (
              <>
                {athlete.followsYou && (
                  <View className="flex-row flex-wrap items-center justify-between gap-x-2">
                    <FeedText className="text-sm text-ink-secondary">Follows you</FeedText>
                    <TextAction label={confirm ? "Cancel" : "Remove follower"} disabled={write.pending}
                      onPress={() => setConfirm(!confirm)} />
                  </View>
                )}
                {confirm && athlete.followsYou ? (
                  <SaveButton label="Confirm removal" pending={write.pending} onPress={() => update("remove")} />
                ) : athlete.following ? (
                  <SaveButton label="Unfollow" pending={write.pending} onPress={() => update("unfollow")} />
                ) : profile.error ? (
                  <ReadFailure label="your sharing settings" retry={profile.retry} />
                ) : profile.data?.shareId ? (
                  <SaveButton label="Follow" pending={write.pending} onPress={() => update("follow")} />
                ) : (
                  <>
                    <FeedText className="text-sm leading-5 text-ink-secondary">
                      Turn on sharing so athletes you follow can see your profile card.
                    </FeedText>
                    <SaveButton label="Review sharing" onPress={() => share(athlete.id)} disabled={profile.loading} />
                  </>
                )}
              </>
            )}
          </>
        )}
      <FormMessage message={write.error} />
      {back && <TextAction label="Back to connections" disabled={write.pending} onPress={back} />}
    </ScrollView>
  )
}
