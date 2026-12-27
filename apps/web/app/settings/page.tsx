import type { OnboardingPrefs } from "@repo/units"
import { createUserPreferences, getUserById } from "@repo/db"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import SettingsView from "@/components/settings/SettingsView"
import { auth } from "@/lib/auth"

export default async function SettingsPage() {
  const session = await auth.api.getSession({
    headers: await headers(),
    query: { disableCookieCache: true },
  })
  if (!session) redirect("/auth")

  // The preferences row is created on first sign-in, but the settings page is
  // reachable before onboarding too — so make sure there is one to edit.
  const [prefs, profile] = await Promise.all([
    createUserPreferences(session.user.id),
    getUserById(session.user.id),
  ])

  const initialPrefs: OnboardingPrefs = {
    theme: prefs.theme,
    distanceUnit: prefs.distanceUnit,
    elevationUnit: prefs.elevationUnit,
    paceUnit: prefs.paceUnit,
    speedUnit: prefs.speedUnit,
    weightUnit: prefs.weightUnit,
    timeFormat: prefs.timeFormat,
  }

  return (
    <SettingsView
      key={session.user.id}
      user={{
        id: session.user.id,
        name: session.user.name,
        email: session.user.email,
        image: session.user.image,
        username: profile?.username ?? "",
      }}
      initialPrefs={initialPrefs}
    />
  )
}
