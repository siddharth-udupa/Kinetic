"use client"

import type { ThemeScheme } from "@repo/shared"
import {
  ELEVATION,
  PACE,
  SPEED,
  SYSTEMS,
  THEME_LABELS,
  TIME_LABELS,
  WEIGHT,
  type OnboardingPrefs,
} from "@repo/units"
import { ChevronRight, LogOut, Palette, Ruler, UserRound } from "lucide-react"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { ICONS, type IconName } from "@/components/onboarding/icons"
import { Banner, SettingRow, ThemePreview } from "@/components/onboarding/primitives"
import { Avatar, FOCUS } from "@/components/shell/nav-primitives"
import { useTheme } from "@/hooks/useTheme"
import { signOut } from "@/lib/auth-client"

type SettingsUser = {
  name: string
  email: string
  image?: string | null
  username: string
}

type SectionId = "account" | "appearance" | "units"

const SECTIONS: { id: SectionId; label: string; detail: string; icon: typeof UserRound }[] = [
  { id: "account", label: "Account", detail: "Profile and sign in", icon: UserRound },
  { id: "appearance", label: "Appearance", detail: "Theme and time format", icon: Palette },
  { id: "units", label: "Units", detail: "Distance, pace and speed", icon: Ruler },
]

const THEMES: { value: ThemeScheme; icon: IconName }[] = [
  { value: "system", icon: "phone-portrait-outline" },
  { value: "light", icon: "sunny-outline" },
  { value: "dark", icon: "moon-outline" },
]

function usernameError(value: string): string | null {
  if (value.length === 0) return null
  if (value.length < 3) return "At least 3 characters."
  if (value.length > 20) return "Maximum 20 characters."
  if (!/^[a-z0-9_]+$/.test(value)) return "Letters, numbers and underscores only."
  return null
}

async function patch(url: string, body: unknown, fallback: string): Promise<string | null> {
  try {
    const response = await fetch(url, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
    const payload = (await response.json().catch(() => null)) as { error?: string } | null
    return response.ok ? null : (payload?.error ?? fallback)
  } catch {
    return fallback
  }
}

export default function SettingsView({
  user,
  initialPrefs,
}: {
  user: SettingsUser
  initialPrefs: OnboardingPrefs
}) {
  const { colors, scheme, setScheme } = useTheme()
  const [section, setSection] = useState<SectionId>("account")
  const [prefs, setPrefs] = useState(initialPrefs)
  const [prefsError, setPrefsError] = useState<string | null>(null)
  const [savingKey, setSavingKey] = useState<keyof OnboardingPrefs | null>(null)

  // The saved theme is the one this page edits. The cookie can be stale (or
  // absent) when the athlete arrives, so put the app on the saved choice once.
  const seeded = useRef(false)
  useEffect(() => {
    if (seeded.current) return
    seeded.current = true
    if (scheme !== initialPrefs.theme) setScheme(initialPrefs.theme)
  }, [scheme, initialPrefs.theme, setScheme])

  function updatePref<K extends keyof OnboardingPrefs>(
    key: K,
    value: OnboardingPrefs[K],
    onError?: () => void,
  ) {
    if (prefs[key] === value) return

    const previous = prefs[key]
    setPrefs((current) => ({ ...current, [key]: value }))
    setPrefsError(null)
    setSavingKey(key)

    void (async () => {
      const err = await patch("/api/preferences", { [key]: value }, "Couldn't save that change.")
      setSavingKey(null)
      if (!err) return

      setPrefs((current) => ({ ...current, [key]: previous }))
      setPrefsError(err)
      onError?.()
    })()
  }

  function handleTheme(value: ThemeScheme) {
    const previous = prefs.theme
    if (value === previous) return
    setScheme(value)
    updatePref("theme", value, () => setScheme(previous))
  }

  return (
    <div className="min-h-[calc(100dvh-var(--shell-header-h))] bg-page">
      <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-10">
        <header className="mb-6">
          <p
            className="text-[11px] font-semibold tracking-widest uppercase"
            style={{ color: colors.accentText }}
          >
            Preferences
          </p>
          <h1 className="mt-1.5 text-2xl font-bold sm:text-3xl" style={{ color: colors.ink }}>
            Settings
          </h1>
          <p className="mt-1.5 text-sm" style={{ color: colors.inkMuted }}>
            Manage your profile and how the app looks and measures.
          </p>
        </header>

        <div className="grid gap-5 md:grid-cols-[15rem_minmax(0,1fr)] md:gap-8">
          {/* Horizontal tabs on phones, a vertical menu from `md` up. One list,
              one source of truth for the active section. */}
          <nav aria-label="Settings sections">
            <div className="flex gap-2 overflow-x-auto pb-1 md:flex-col md:overflow-visible md:pb-0">
              {SECTIONS.map((item) => {
                const Icon = item.icon
                const active = item.id === section

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSection(item.id)}
                    aria-current={active ? "page" : undefined}
                    className={`flex shrink-0 cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-start transition md:w-full ${FOCUS} ${
                      active ? "bg-accent-soft" : "hover:bg-surface-muted"
                    }`}
                    style={{ borderColor: active ? colors.accent : colors.line }}
                  >
                    <Icon
                      size={17}
                      strokeWidth={2}
                      className="shrink-0"
                      style={{ color: active ? colors.accentText : colors.inkMuted }}
                      aria-hidden
                    />
                    <span className="min-w-0 flex-1">
                      <span
                        className="block text-sm font-semibold"
                        style={{ color: active ? colors.ink : colors.inkSecondary }}
                      >
                        {item.label}
                      </span>
                      <span className="hidden text-xs md:block" style={{ color: colors.inkMuted }}>
                        {item.detail}
                      </span>
                    </span>
                    {active ? (
                      <ChevronRight
                        size={15}
                        strokeWidth={2}
                        className="hidden md:block"
                        style={{ color: colors.accentText }}
                        aria-hidden
                      />
                    ) : null}
                  </button>
                )
              })}
            </div>
          </nav>

          <section
            aria-label={SECTIONS.find((item) => item.id === section)?.label}
            className="min-w-0 rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6"
          >
            {section !== "account" ? (
              <p className="mb-4 text-xs" style={{ color: colors.inkMuted }} role="status">
                {savingKey ? "Saving…" : "Changes save automatically"}
              </p>
            ) : null}

            {prefsError ? (
              <Banner tone="danger" icon="alert-circle-outline">
                {prefsError}
              </Banner>
            ) : null}

            {section === "account" ? <AccountSection user={user} /> : null}
            {section === "appearance" ? (
              <AppearanceSection prefs={prefs} onChange={updatePref} onThemeChange={handleTheme} />
            ) : null}
            {section === "units" ? <UnitsSection prefs={prefs} onChange={updatePref} /> : null}
          </section>
        </div>
      </div>
    </div>
  )
}

function SectionIntro({ title, subtitle }: { title: string; subtitle: string }) {
  const { colors } = useTheme()

  return (
    <div className="mb-5">
      <h2 className="text-lg font-bold" style={{ color: colors.ink }}>
        {title}
      </h2>
      <p className="mt-1 text-sm leading-5" style={{ color: colors.inkMuted }}>
        {subtitle}
      </p>
    </div>
  )
}

function AccountSection({ user }: { user: SettingsUser }) {
  const { colors } = useTheme()
  const router = useRouter()
  const [username, setUsername] = useState(user.username)
  const [savedUsername, setSavedUsername] = useState(user.username)
  const [saving, setSaving] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  const normalized = username.toLowerCase().replace(/\s/g, "")
  const validation = usernameError(normalized)
  const canSave = normalized.length >= 3 && !validation && normalized !== savedUsername

  async function handleSave() {
    if (!canSave) return
    setSaving(true)
    setError(null)
    setSaved(false)
    const err = await patch("/api/user", { username: normalized }, "Couldn't save your username.")
    setSaving(false)
    if (err) {
      setError(err)
      return
    }
    setSavedUsername(normalized)
    setSaved(true)
  }

  async function handleSignOut() {
    setSigningOut(true)
    await signOut()
    router.push("/auth")
  }

  return (
    <>
      <SectionIntro title="Account" subtitle="Your profile and session on this device." />

      <div className="flex items-center gap-3.5 rounded-xl bg-surface-muted px-4 py-4">
        <Avatar src={user.image} name={user.name} size={48} />
        <div className="min-w-0">
          <p className="truncate font-semibold" style={{ color: colors.ink }}>
            {user.name || "Athlete"}
          </p>
          <p className="mt-0.5 truncate text-sm" style={{ color: colors.inkMuted }}>
            {user.email}
          </p>
        </div>
      </div>

      <div className="mt-6">
        <label
          htmlFor="settings-username"
          className="mb-2 block text-xs font-semibold tracking-widest uppercase"
          style={{ color: colors.inkMuted }}
        >
          Username
        </label>
        <div className="flex flex-col gap-3 sm:flex-row">
          <div
            className="flex h-11 min-w-0 flex-1 items-center rounded-xl border px-3.5 transition focus-within:border-accent"
            style={{ backgroundColor: colors.surface, borderColor: colors.line }}
          >
            <span className="mr-1 text-[15px]" style={{ color: colors.inkMuted }}>
              @
            </span>
            <input
              id="settings-username"
              className="min-w-0 flex-1 bg-transparent text-sm font-medium outline-none placeholder:text-ink-muted"
              value={username}
              onChange={(event) => {
                setUsername(event.target.value.toLowerCase().replace(/\s/g, ""))
                setError(null)
                setSaved(false)
              }}
              placeholder="your_username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              maxLength={20}
              style={{ color: colors.ink }}
            />
          </div>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={!canSave || saving}
            className={`h-11 shrink-0 cursor-pointer rounded-xl px-5 text-sm font-semibold transition active:opacity-80 disabled:cursor-not-allowed ${FOCUS}`}
            style={{
              backgroundColor: !canSave || saving ? colors.surfaceMuted : colors.accent,
              color: !canSave || saving ? colors.inkMuted : colors.onAccent,
            }}
          >
            {saving ? "Saving…" : "Save username"}
          </button>
        </div>

        <p className="mt-2 text-xs" style={{ color: validation || error ? colors.danger : colors.inkMuted }}>
          {validation || (saved ? "Username saved." : "3–20 characters: letters, numbers and underscores.")}
        </p>
        {error ? (
          <div className="mt-3">
            <Banner tone="danger" icon="alert-circle-outline">
              {error}
            </Banner>
          </div>
        ) : null}
      </div>

      <div className="mt-6 h-px" style={{ backgroundColor: colors.line }} />
      <button
        type="button"
        onClick={() => void handleSignOut()}
        disabled={signingOut}
        className={`mt-2 flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-3 text-start transition hover:bg-surface-muted disabled:opacity-60 ${FOCUS}`}
        style={{ color: colors.danger }}
      >
        <LogOut size={17} strokeWidth={2} aria-hidden />
        <span className="text-sm font-semibold">{signingOut ? "Signing out…" : "Sign out"}</span>
      </button>
    </>
  )
}

function AppearanceSection({
  prefs,
  onChange,
  onThemeChange,
}: {
  prefs: OnboardingPrefs
  onChange: <K extends keyof OnboardingPrefs>(key: K, value: OnboardingPrefs[K]) => void
  onThemeChange: (value: ThemeScheme) => void
}) {
  const { colors } = useTheme()

  return (
    <>
      <SectionIntro title="Appearance" subtitle="Pick a look and a clock format. Changes apply right away." />

      <h3
        className="mb-3 text-xs font-semibold tracking-widest uppercase"
        style={{ color: colors.inkMuted }}
      >
        Theme
      </h3>
      <fieldset className="m-0 border-0 p-0">
        <legend className="sr-only">Theme</legend>
        <div className="grid gap-2.5 sm:grid-cols-3">
          {THEMES.map((option) => {
            const selected = prefs.theme === option.value
            const Icon = ICONS[option.icon]

            return (
              <label
                key={option.value}
                className={`min-w-0 cursor-pointer rounded-2xl border-2 p-2.5 transition active:opacity-80 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent ${
                  selected ? "bg-accent-soft" : "hover:bg-surface-hover"
                }`}
                style={{ borderColor: selected ? colors.accent : colors.line }}
              >
                <input
                  type="radio"
                  name="settings-theme"
                  value={option.value}
                  checked={selected}
                  onChange={() => onThemeChange(option.value)}
                  className="sr-only"
                />
                <ThemePreview scheme={option.value} />
                <span className="mt-2.5 flex items-center gap-1.5">
                  <Icon
                    size={14}
                    strokeWidth={2}
                    className="shrink-0"
                    style={{ color: selected ? colors.accent : colors.inkMuted }}
                    aria-hidden
                  />
                  <span
                    className="truncate text-[13px] font-semibold"
                    style={{ color: selected ? colors.accentText : colors.inkSecondary }}
                  >
                    {THEME_LABELS[option.value]}
                  </span>
                </span>
              </label>
            )
          })}
        </div>
      </fieldset>

      <div className="mt-5 rounded-xl border border-line px-4 py-4">
        <SettingRow<"timeFormat">
          label="Time format"
          icon="time-outline"
          value={prefs.timeFormat}
          onChange={(value) => onChange("timeFormat", value)}
          options={[
            { label: TIME_LABELS["24h"], value: "24h" },
            { label: TIME_LABELS["12h"], value: "12h" },
          ]}
        />
      </div>
    </>
  )
}

function UnitsSection({
  prefs,
  onChange,
}: {
  prefs: OnboardingPrefs
  onChange: <K extends keyof OnboardingPrefs>(key: K, value: OnboardingPrefs[K]) => void
}) {
  return (
    <>
      <SectionIntro title="Units" subtitle="How distance, elevation and pace are shown across the app." />

      <div className="rounded-xl border border-line px-4 py-4">
        <SettingRow<"distanceUnit">
          label="Measurement system"
          icon="speedometer-outline"
          value={prefs.distanceUnit}
          onChange={(value) => onChange("distanceUnit", value)}
          options={SYSTEMS.map((system) => ({ label: system.label, value: system.value }))}
        />
        <SettingRow<"elevationUnit">
          label={ELEVATION.label}
          icon={ELEVATION.icon}
          value={prefs.elevationUnit}
          onChange={(value) => onChange("elevationUnit", value)}
          options={ELEVATION.options}
        />
        <SettingRow<"paceUnit">
          label={PACE.label}
          icon={PACE.icon}
          value={prefs.paceUnit}
          onChange={(value) => onChange("paceUnit", value)}
          options={PACE.options}
        />
        <SettingRow<"speedUnit">
          label={SPEED.label}
          icon={SPEED.icon}
          value={prefs.speedUnit}
          onChange={(value) => onChange("speedUnit", value)}
          options={SPEED.options}
        />
        <SettingRow<"weightUnit">
          label={WEIGHT.label}
          icon={WEIGHT.icon}
          value={prefs.weightUnit}
          onChange={(value) => onChange("weightUnit", value)}
          options={WEIGHT.options}
        />
      </div>
    </>
  )
}
