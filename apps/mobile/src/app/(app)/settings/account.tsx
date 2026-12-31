import { useEffect, useState } from "react"
import { Pressable, Text, TextInput, View } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { useTheme } from "@/hooks/useTheme"
import { authClient, signOut, useSession } from "@/lib/auth-client"
import { API_URL } from "@/lib/env"
import { invalidateProfile } from "@/hooks/useProfile"
import { useAthlete } from "@/components/profile/AthleteProvider"
import { Banner, PrimaryButton } from "@/components/ui/onboarding/primitives"
import { SettingsGroup, SettingsLabel, SettingsShell } from "@/components/ui/settings/SettingsUI"

function usernameError(value: string): string | null {
  if (value.length === 0) return null
  if (value.length < 3) return "At least 3 characters."
  if (value.length > 20) return "Maximum 20 characters."
  if (!/^[a-z0-9_]+$/.test(value)) return "Letters, numbers and underscores only."
  return null
}

export default function AccountSettingsScreen() {
  const { colors } = useTheme()
  const { data: session } = useSession()
  const { user } = useAthlete()
  const [username, setUsername] = useState("")
  const [baseline, setBaseline] = useState("")
  const [saving, setSaving] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  // The session's compact cookie cache has no username, so read the profile row
  // itself. The field must never start empty when an athlete already has one.
  useEffect(() => {
    let mounted = true
    authClient
      .$fetch<{ user: { username: string | null } }>(`${API_URL}/api/user`)
      .then((res) => {
        if (!mounted || res.error || !res.data?.user) return
        const current = res.data.user.username ?? ""
        setUsername(current)
        setBaseline(current)
      })
      .catch(() => {})
    return () => {
      mounted = false
    }
  }, [])

  const normalized = username.toLowerCase().replace(/\s/g, "")
  const validation = usernameError(normalized)
  const canSave = normalized.length >= 3 && !validation && normalized !== baseline

  async function handleSave() {
    if (!canSave) return
    setSaving(true)
    setError(null)
    setSaved(false)

    const res = await authClient.$fetch(`${API_URL}/api/user`, {
      method: "PATCH",
      body: JSON.stringify({ username: normalized }),
      headers: { "Content-Type": "application/json", "x-page-account": user.id },
    })
    setSaving(false)

    if (res.error) {
      setError((res.error as { message?: string })?.message ?? "Couldn't save your username.")
      return
    }
    setBaseline(normalized)
    invalidateProfile()
    setSaved(true)
  }

  async function handleSignOut() {
    setSigningOut(true)
    try {
      await signOut()
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <SettingsShell title="Account" subtitle="Your profile and session on this device.">
      <View
        className="mb-6 flex-row items-center gap-4 rounded-2xl p-5"
        style={{ backgroundColor: colors.surface, borderColor: colors.line }}
      >
        <View
          className="size-14 items-center justify-center rounded-full"
          style={{ backgroundColor: colors.accentSoft }}
        >
          <Ionicons name="person" size={26} color={colors.accent} />
        </View>
        <View className="min-w-0 flex-1">
          <Text className="text-xl font-extrabold tracking-tight" style={{ color: colors.ink }}>
            {user.name || "Athlete"}
          </Text>
          <Text className="mt-1 text-[13px]" numberOfLines={1} style={{ color: colors.inkMuted }}>
            {session?.user.email}
          </Text>
        </View>
      </View>

      <View className="mb-6">
        <SettingsLabel>Username</SettingsLabel>
        <View
          className="mb-3 h-14 flex-row items-center rounded-xl border px-3.5"
          style={{ backgroundColor: colors.surface, borderColor: validation || error ? colors.danger : colors.line }}
        >
          <Text className="mr-1 text-[15px]" style={{ color: colors.inkMuted }}>
            @
          </Text>
          <TextInput
            value={username}
            onChangeText={(text) => {
              setUsername(text.toLowerCase().replace(/\s/g, ""))
              setError(null)
              setSaved(false)
            }}
            placeholder="your_username"
            placeholderTextColor={colors.inkMuted}
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
            maxLength={20}
            className="min-w-0 flex-1 text-[15px] font-medium"
            style={{ color: colors.ink }}
          />
        </View>
        <PrimaryButton
          label="Save username"
          icon="checkmark"
          onPress={() => void handleSave()}
          disabled={!canSave}
          loading={saving}
        />
        <Text
          className="mt-2 text-[12px]"
          style={{ color: validation || error ? colors.danger : colors.inkMuted }}
        >
          {validation || (saved ? "Username saved." : "3–20 characters: letters, numbers and underscores.")}
        </Text>
        {error ? (
          <View className="mt-3">
            <Banner tone="danger" icon="alert-circle-outline">
              {error}
            </Banner>
          </View>
        ) : null}
      </View>

      <SettingsLabel>Session</SettingsLabel>
      <SettingsGroup>
        <Pressable
          onPress={() => void handleSignOut()}
          disabled={signingOut}
          accessibilityRole="button"
          accessibilityLabel="Sign out"
          accessibilityState={{ disabled: signingOut, busy: signingOut }}
          className="flex-row items-center gap-3 px-4 py-4 active:opacity-70"
        >
          <Ionicons name="log-out-outline" size={19} color={colors.danger} />
          <Text className="flex-1 text-[15px] font-medium" style={{ color: colors.danger }}>
            {signingOut ? "Signing out…" : "Sign out"}
          </Text>
        </Pressable>
      </SettingsGroup>
    </SettingsShell>
  )
}
