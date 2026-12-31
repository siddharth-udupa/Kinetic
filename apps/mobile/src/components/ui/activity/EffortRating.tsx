import { Ionicons } from "@expo/vector-icons"
import { useState } from "react"
import { Pressable, ScrollView, View } from "react-native"
import { FeedText } from "@/components/FeedText"
import { useAthlete } from "@/components/profile/AthleteProvider"
import { FormMessage, SaveButton } from "@/components/profile/FormControls"
import { ReadFailure, TextAction } from "@/components/profile/ProfileUI"
import { ActionModal } from "@/components/ui/ActionModal"
import { useProfileData, useProfileScope, useProfileWrite } from "@/hooks/useProfile"
import { useTheme } from "@/hooks/useTheme"

function intensity(score: number) {
  return ["Very easy", "Easy", "Comfortable", "Steady", "Moderate", "Challenging", "Hard", "Very hard", "Near maximum", "Maximum"][score - 1]
}

export function EffortRating({ activityId, userId }: { activityId: string, userId: string }) {
  const { colors } = useTheme()
  const scope = useProfileScope(userId, true)
  const result = useProfileData<{ rating: number | null }>(scope, `profile/effort?activityId=${encodeURIComponent(activityId)}`)
  const current = result.data?.rating
  const [draft, setDraft] = useState<number | null | undefined>()
  const { refreshProgress } = useAthlete()
  const write = useProfileWrite(userId, refreshProgress)

  async function save(rating: number | null) {
    const saved = await write.send<{ rating: number | null }>("profile/effort", { activityId, rating })
    if (saved) {
      result.replaceData(saved)
      setDraft(undefined)
    }
  }
  if (result.error && !result.data) return <ReadFailure label="effort rating" {...result} />
  if (current === undefined) return null
  return (
    <View>
      <Pressable accessibilityRole="button" onPress={() => setDraft(current)}
        className="min-h-16 flex-row items-center gap-3 rounded-2xl bg-activity-card p-4 active:opacity-60">
        <Ionicons name="pulse-outline" size={24} color={colors.accentText} />
        <View className="flex-1">
          <FeedText weight="700" className="text-base text-activity-ink">How hard did this feel?</FeedText>
          <FeedText className="mt-1 text-sm text-activity-ink-secondary">
            {current ? `${current}/10 · ${intensity(current)}` : "Rate effort · Optional and private"}
          </FeedText>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.activityInkSecondary} />
      </Pressable>
      {result.error && <ReadFailure label="effort rating" {...result} />}
      <ActionModal visible={draft !== undefined} presentation="sheet" title="How hard did this feel?"
        onClose={() => !write.pending && setDraft(undefined)}>
        <ScrollView contentContainerStyle={{ gap: 14 }}>
          <FeedText className="text-sm leading-5 text-ink-secondary">
            Rate the entire workout. We multiply your rating by the minutes logged to calculate effort points. Only you can see them.
          </FeedText>
          <View className="flex-row flex-wrap">
            {Array.from({ length: 10 }, (_, index) => index + 1).map(score => (
              <Pressable key={score} accessibilityRole="radio" accessibilityState={{ checked: score === draft }}
                accessibilityLabel={`${score} of 10, ${intensity(score)}`} disabled={write.pending}
                className="w-1/5 p-0.5 active:opacity-60" onPress={() => setDraft(score)}>
                <View className={`min-h-12 items-center justify-center rounded-xl border ${score === draft ? "border-accent bg-accent-soft" : "border-line bg-surface"}`}>
                  <FeedText weight="700" className={score === draft ? "text-lg text-accent-text" : "text-lg text-ink"}>{score}</FeedText>
                </View>
              </Pressable>
            ))}
          </View>
          <FeedText weight="600" accessibilityLiveRegion="polite" className="text-center text-base text-ink">
            {draft ? `${draft}/10 · ${intensity(draft)}` : "1 · Very easy     10 · Maximum"}
          </FeedText>
          <FormMessage message={write.error} />
          <SaveButton label="Save effort" pending={write.pending} disabled={!draft} onPress={() => draft && save(draft)} />
          {current !== null && <View className="items-center">
            <TextAction label="Remove rating" disabled={write.pending} onPress={() => save(null)} />
          </View>}
        </ScrollView>
      </ActionModal>
    </View>
  )
}
