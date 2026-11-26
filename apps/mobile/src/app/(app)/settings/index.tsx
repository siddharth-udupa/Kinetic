import { useRouter } from "expo-router"
import { Text, View } from "react-native"
import { SYSTEM_LABELS, THEME_LABELS } from "@repo/units"
import { useTheme } from "@/hooks/useTheme"
import { useSettings } from "@/components/ui/settings/SettingsProvider"
import {
  SettingsDivider,
  SettingsGroup,
  SettingsLabel,
  SettingsMenuRow,
  SettingsShell,
} from "@/components/ui/settings/SettingsUI"
import { useSession } from "@/lib/auth-client"

export default function SettingsScreen() {
  const router = useRouter()
  const { data: session } = useSession()
  const { prefs, error } = useSettings()
  const { colors } = useTheme()

  return (
    <SettingsShell title="Settings" subtitle="Manage your profile and how the app looks and measures.">
      {error ? (
        <Text className="mb-4 text-[13px]" style={{ color: colors.danger }}>
          {error}
        </Text>
      ) : null}

      <View className="mb-6">
        <SettingsLabel>Preferences</SettingsLabel>
        <SettingsGroup>
          <SettingsMenuRow
            icon="person-outline"
            label="Account"
            value={session?.user.email ?? "Profile details"}
            onPress={() => router.push("/(app)/settings/account" as any)}
          />
          <SettingsDivider />
          <SettingsMenuRow
            icon="color-palette-outline"
            label="Appearance"
            value={`${THEME_LABELS[prefs.theme]} theme`}
            onPress={() => router.push("/(app)/settings/appearance" as any)}
          />
          <SettingsDivider />
          <SettingsMenuRow
            icon="options-outline"
            label="Units"
            value={`${SYSTEM_LABELS[prefs.distanceUnit]} units`}
            onPress={() => router.push("/(app)/settings/units" as any)}
          />
        </SettingsGroup>
      </View>

      <Text className="text-[12px] leading-5" style={{ color: colors.inkMuted }}>
        Preferences are saved to your account as you change them.
      </Text>
    </SettingsShell>
  )
}
