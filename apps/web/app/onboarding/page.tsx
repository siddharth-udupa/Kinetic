import { auth } from "@/lib/auth"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { createUserPreferences } from "@repo/db"
import OnboardingFlow from "@/components/onboarding/OnboardingFlow"
import { getAuthDestination } from "@/lib/auth-destination"

export default async function OnBoarding({ searchParams }: {
  searchParams: Promise<{ callbackUrl?: string | string[] }>
}) {
  const { callbackUrl } = await searchParams
  const destination = getAuthDestination(typeof callbackUrl === "string" ? callbackUrl : null)
  const session = await auth.api.getSession({
    headers: await headers()
  })
  if (!session) redirect(`/auth?${new URLSearchParams({ callbackUrl: destination })}`)

  const userPreferences = await createUserPreferences(session.user.id)

  if (userPreferences.onBoarded) redirect(destination)

  return (
    <OnboardingFlow
      key={session.user.id}
      accountId={session.user.id}
      destination={destination}
      userName={(session.user.name ?? "").trim()}
      userImage={session.user.image}
      initialPrefs={{
        theme: userPreferences.theme,
        distanceUnit: userPreferences.distanceUnit,
        elevationUnit: userPreferences.elevationUnit,
        paceUnit: userPreferences.paceUnit,
        speedUnit: userPreferences.speedUnit,
        weightUnit: userPreferences.weightUnit,
        timeFormat: userPreferences.timeFormat,
      }}
    />
  )
}
