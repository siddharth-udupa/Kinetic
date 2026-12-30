const local = {
  ROUTE_ENGINE_URL: "http://localhost:8003",
  VALHALLA_URL: "http://localhost:8002",
}

/** The two routing clients append endpoint paths to a server-only base URL. */
export function routingUrl(key: keyof typeof local, env: Record<string, string | undefined>) {
  const deployed = env.VERCEL_ENV ? env.VERCEL_ENV !== "development" : env.VERCEL === "1"
  const value = env[key]?.trim()
  if (!value) return deployed ? undefined : local[key]

  // Vercel supplies bare hostnames. Keep explicit schemes and proxy path prefixes.
  const base = value.replace(/^\/\//, "")
  if (!base || base.startsWith("/") || /[?#\\\s]/.test(base)) return undefined
  try {
    const url = new URL(base.includes("://") ? base : `https://${base}`)
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return undefined
    if (deployed && /^(localhost\.?|127(\.\d+){3}|0\.0\.0\.0|\[::1\])$/i.test(url.hostname)) return undefined
    return url.href.replace(/\/+$/, "")
  } catch {
    return undefined
  }
}
