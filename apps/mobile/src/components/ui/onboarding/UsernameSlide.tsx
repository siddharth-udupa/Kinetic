import { useEffect, useState } from "react"
import { Image, Pressable, TextInput, View } from "react-native"
import { UserRound } from "lucide-react-native"
import { authClient } from "@/lib/auth-client"
import { API_URL } from "@/lib/env"
import { useTheme } from "@/hooks/useTheme"
import { Label, SlideHeading, SlideShell } from "./Slide"

type Props = {
  name: string
  image?: string | null
  username: string
  onChange: (value: string) => void
  onSave: (username: string) => Promise<string | null>
  onBack: () => void
  onNext: () => void
  isSaving: boolean
}

type Availability = "checking" | "available" | "taken" | "failed"

function validationError(value: string) {
  if (!value) return null
  if (!/^[a-z0-9_]+$/.test(value)) return "Use letters, numbers and underscores only."
  if (value.length < 3) return "Use at least 3 characters."
  return null
}

export default function UsernameSlide({
  name, image, username, onChange, onSave, onBack, onNext, isSaving,
}: Props) {
  const { colors } = useTheme()
  const [failedImage, setFailedImage] = useState<string>()
  const [focused, setFocused] = useState(false)
  const [status, setStatus] = useState<Availability>("checking")
  const [saveError, setSaveError] = useState<string | null>(null)
  const error = validationError(username)
  const valid = !!username && !error
  const canContinue = valid && status === "available" && !saveError

  // Wait for a pause in typing. A late response must never approve a newer draft.
  useEffect(() => {
    if (!valid || status !== "checking") return
    const controller = new AbortController()
    const { signal } = controller
    const timer = setTimeout(async () => {
      try {
        const { data, error } = await authClient.$fetch<{ available: boolean }>(
          `${API_URL}/api/user?checkUsername=${encodeURIComponent(username)}`, { signal, cache: "no-store" },
        )
        if (error || typeof data?.available !== "boolean") throw new Error()
        if (!signal.aborted) setStatus(data.available ? "available" : "taken")
      } catch {
        if (!signal.aborted) setStatus("failed")
      }
    }, 350)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [username, valid, status])

  async function handleContinue() {
    if (!canContinue || isSaving) return
    const message = await onSave(username)
    if (message) setSaveError(message)
    else onNext()
  }

  const availabilityError = status === "taken"
    ? "That username is taken."
    : status === "failed" ? "Couldn’t check availability." : null
  const issue = saveError ?? error ?? availabilityError

  return (
    <SlideShell onBack={onBack} onNext={handleContinue} loading={isSaving} disabled={!canContinue}>
      <SlideHeading title="Choose a username" />
      <View className="rounded-2xl p-1 -m-1" style={{ backgroundColor: focused ? colors.focusRing : undefined }}>
        <View className="flex-row items-center gap-2 rounded-xl border-2 bg-surface px-4"
          style={{ borderColor: issue ? colors.danger : focused ? colors.accent : colors.lineStrong }}>
          <Label className="text-[20px] text-ink-secondary">@</Label>
          <TextInput
            accessibilityLabel="Public handle"
            accessibilityHint="3–20 characters. Letters, numbers and underscores."
            className="min-h-[56px] flex-1 text-[18px] text-ink"
            style={{ fontFamily: username ? "Geist_500Medium" : "Geist_400Regular" }}
            placeholderTextColor={colors.inkMuted}
            selectionColor={colors.accent}
            placeholder="your_handle"
            value={username}
            editable={!isSaving}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onChangeText={(value) => {
              const next = value.toLowerCase().replace(/\s/g, "")
              if (next === username) return
              setStatus("checking")
              setSaveError(null)
              onChange(next)
            }}
            autoFocus
            autoCapitalize="none"
            autoComplete="off"
            autoCorrect={false}
            spellCheck={false}
            maxLength={20}
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={handleContinue}
          />
        </View>
      </View>
      <Label className="mt-3 text-[14px] leading-[20px] text-ink-secondary">
        3–20 characters. Letters, numbers and underscores.
      </Label>
      <View className="mt-2 min-h-[20px] flex-row flex-wrap gap-2">
        <Label accessibilityLiveRegion="polite" weight="medium" className="text-[14px] leading-[20px]"
          style={{ color: issue ? colors.dangerText : canContinue ? colors.successText : colors.inkSecondary }}>
          {issue ?? (valid ? (canContinue ? "Username available" : "Checking availability…") : "")}
        </Label>
        {(status === "failed" || saveError) && (
          <Pressable accessibilityRole="button" hitSlop={10} onPress={() => {
            setSaveError(null)
            setStatus("checking")
          }}>
            <Label weight="medium" className="text-[14px] text-ink underline">Check again</Label>
          </Pressable>
        )}
      </View>
      <View className="mt-6 border-t border-line pt-5">
        <Label weight="medium" className="mb-3 text-[14px] text-ink-secondary">Profile preview</Label>
        <View className="flex-row items-center gap-3">
          <View className="size-[48px] overflow-hidden items-center justify-center rounded-full border border-line bg-surface-muted">
            {image && failedImage !== image
              ? <Image source={{ uri: image }} className="size-full" onError={() => setFailedImage(image)} />
              : <UserRound size={26} color={colors.inkMuted} />}
          </View>
          <View className="flex-1">
            {!!name && <Label numberOfLines={1} weight="semibold" className="text-[16px] text-ink">{name}</Label>}
            <Label className="text-[16px] text-ink-secondary">@{username || "your_handle"}</Label>
          </View>
        </View>
      </View>
    </SlideShell>
  )
}
