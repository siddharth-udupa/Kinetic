"use client"

import { usePathname } from "next/navigation"
import { useTransition } from "react"
import RecoveryPage from "@/components/RecoveryPage"

function recoveryFor(path: string) {
  if (path.startsWith("/activities/")) {
    return { title: "We couldn't open this activity", href: "/activities", linkLabel: "My activities" }
  }
  if (path.startsWith("/maps/routes/")) {
    return { title: "We couldn''t open the route editor", href: "/maps/routes", linkLabel: "My routes" }
  }
  switch (path) {
    case "/dashboard": return { title: "We couldn't load your feed" }
    case "/activities": return { title: "We couldn't load your activities" }
    case "/maps": return { title: "We couldn't load the map" }
    case "/maps/routes": return { title: "We couldn't load your routes" }
    case "/settings": return { title: "We couldn't load your settings" }
    case "/auth": return { title: "We couldn't open the sign-in page" }
    case "/onboarding": return { title: "We couldn't open account setup" }
    case "/upload": return {
      title: "We couldn't display the activity form",
      description: "If you already tried to save, check your activities before submitting again to avoid a duplicate.",
      href: "/activities",
      linkLabel: "My activities",
    }
    case "/": return { title: "We couldn't load the home page", href: "/dashboard", linkLabel: "Open my feed" }
    default: return { title: "We couldn't load this page" }
  }
}

export default function PageError({ error, unstable_retry }: {
  error: Error & { digest?: string }
  unstable_retry: () => void
}) {
  const path = usePathname()
  const [pending, startTransition] = useTransition()
  const description = error?.digest
    ? "Our server couldn't finish this request. Try again now or come back in a few minutes."
    : "Try again to reopen this page. If it still won't load, refresh your browser."

  return (
    <RecoveryPage
      description={description}
      {...recoveryFor(path)}
      retry={() => startTransition(unstable_retry)}
      pending={pending}
      digest={error?.digest}
    />
  )
}
