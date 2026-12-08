const DEFAULT_DESTINATION = "/dashboard"
const LOCAL_ORIGIN = "https://local.invalid"

export function getAuthDestination(callback: string | null | undefined): string {
  if (!callback?.startsWith("/") || callback.startsWith("//") || callback[1] === "\\") {
    return DEFAULT_DESTINATION
  }

  try {
    const url = new URL(callback, LOCAL_ORIGIN)
    if (url.origin !== LOCAL_ORIGIN || url.pathname.startsWith("//")) {
      return DEFAULT_DESTINATION
    }

    const route = decodeURIComponent(url.pathname.split("/")[1])
    if (route === "auth" || route === "onboarding") return DEFAULT_DESTINATION

    return `${url.pathname}${url.search}${url.hash}`
  } catch {
    return DEFAULT_DESTINATION
  }
}
