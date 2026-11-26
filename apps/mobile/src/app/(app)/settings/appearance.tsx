import { Pressable, Text, View } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { THEME_LABELS, TIME_LABELS } from "@repo/units"
import type { OnboardingPrefs } from "@repo/units"
import { useTheme } from "@/hooks/useTheme"
import { Banner, SettingRow, ThemePreview, type IconName } from "@/components/ui/onboarding/primitives"
import { useSettings } from "@/components/ui/settings/SettingsProvider"
import { SettingsLabel, SettingsShell } from "@/components/ui/settings/SettingsUI"

const THEMES: { value: OnboardingPrefs["theme"]; icon: IconName }[] = [
  { value: "system", icon: "phone-portrait-outline" },
  { value: "light", icon: "sunny-outline" },
  { value: "dark", icon: "moon-outline" },
]

export default function AppearanceSettingsScreen() {
  const { colors } = useTheme()
  const { prefs, updatePref, error, saving } = useSettings()

  return (
    <SettingsShell title="Appearance" subtitle="Pick a look and a clock format. Changes apply right away.">
      {error ? (
        <Banner tone="danger" icon="alert-circle-outline">
          {error}
        </Banner>
      ) : null}

      <SettingsLabel>Theme</SettingsLabel>
      <View className="mb-6 flex-row gap-2.5">
        {THEMES.map((option) => {
          const selected = prefs.theme === option.value

          return (
            <Pressable
              key={option.value}
              onPress={() => updatePref("theme", option.value)}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={THEME_LABELS[option.value]}
              className="flex-1 rounded-2xl border-2 p-2.5 active:opacity-80"
              style={{
                borderColor: selected ? colors.accent : colors.line,
                backgroundColor: selected ? colors.accentSoft : colors.surface,
              }}
            >
              <ThemePreview scheme={option.value} />
              <View className="mt-2.5 flex-row items-center gap-1.5">
                <Ionicons
                  name={option.icon}
                  size={14}
                  color={selected ? colors.accent : colors.inkMuted}
                />
                <Text
                  className="text-[13px] font-semibold"
                  style={{ color: selected ? colors.accentText : colors.inkSecondary }}
                >
                  {THEME_LABELS[option.value]}
                </Text>
              </View>
            </Pressable>
          )
        })}
      </View>

      <SettingsLabel>Time format</SettingsLabel>
      <View
        className="mb-4 rounded-2xl border px-4 py-4"
        style={{ borderColor: colors.line, backgroundColor: colors.surface }}
      >
        <SettingRow<"timeFormat">
          label="Clock"
          icon="time-outline"
          value={prefs.timeFormat}
          onChange={(value) => updatePref("timeFormat", value)}
          options={[
            { label: TIME_LABELS["24h"], value: "24h" },
            { label: TIME_LABELS["12h"], value: "12h" },
          ]}
        />
      </View>

      {saving ? <Text style={{ color: colors.inkMuted }}>Saving…</Text> : null}
    </SettingsShell>
  )
}
