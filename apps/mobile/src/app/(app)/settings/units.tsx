import { Text, View } from "react-native"
import {
  ELEVATION,
  PACE,
  SPEED,
  SYSTEMS,
  WEIGHT,
} from "@repo/units"
import { useTheme } from "@/hooks/useTheme"
import { Banner, SettingRow } from "@/components/ui/onboarding/primitives"
import { useSettings } from "@/components/ui/settings/SettingsProvider"
import { SettingsLabel, SettingsShell } from "@/components/ui/settings/SettingsUI"

export default function UnitsSettingsScreen() {
  const { colors } = useTheme()
  const { prefs, updatePref, error, saving } = useSettings()

  return (
    <SettingsShell title="Units" subtitle="How distance, elevation and pace are shown across the app.">
      {error ? (
        <Banner tone="danger" icon="alert-circle-outline">
          {error}
        </Banner>
      ) : null}

      <SettingsLabel>Measurements</SettingsLabel>
      <View
        className="mb-4 rounded-2xl border px-4 py-4"
        style={{ borderColor: colors.line, backgroundColor: colors.surface }}
      >
        <SettingRow<"distanceUnit">
          label="System"
          icon="speedometer-outline"
          value={prefs.distanceUnit}
          onChange={(value) => updatePref("distanceUnit", value)}
          options={SYSTEMS.map((system) => ({ label: system.label, value: system.value }))}
        />
        <SettingRow<"elevationUnit">
          label={ELEVATION.label}
          icon={ELEVATION.icon}
          value={prefs.elevationUnit}
          onChange={(value) => updatePref("elevationUnit", value)}
          options={ELEVATION.options}
        />
        <SettingRow<"paceUnit">
          label={PACE.label}
          icon={PACE.icon}
          value={prefs.paceUnit}
          onChange={(value) => updatePref("paceUnit", value)}
          options={PACE.options}
        />
        <SettingRow<"speedUnit">
          label={SPEED.label}
          icon={SPEED.icon}
          value={prefs.speedUnit}
          onChange={(value) => updatePref("speedUnit", value)}
          options={SPEED.options}
        />
        <SettingRow<"weightUnit">
          label={WEIGHT.label}
          icon={WEIGHT.icon}
          value={prefs.weightUnit}
          onChange={(value) => updatePref("weightUnit", value)}
          options={WEIGHT.options}
        />
      </View>

      {saving ? <Text style={{ color: colors.inkMuted }}>Saving…</Text> : null}
    </SettingsShell>
  )
}
