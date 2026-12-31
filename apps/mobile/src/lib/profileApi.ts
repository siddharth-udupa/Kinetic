import type { WeeklyStreak } from "@repo/types"
import { authClient, recheckSession } from "./auth-client"
import { API_URL } from "./env"
import { readStreak } from "./streakCache"

export class ProfileError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

export async function profileRequest<T>(userId: string, path: string, options: {
  signal?: AbortSignal
  method?: "GET" | "PATCH" | "POST" | "PUT" | "DELETE"
  body?: unknown
} = {}) {
  const controller = new AbortController()
  const cancel = () => controller.abort()
  options.signal?.addEventListener("abort", cancel)
  const timer = setTimeout(cancel, 15000)
  try {
    if (options.signal?.aborted) throw new ProfileError("Cancelled", 0)
    const { data, error } = await authClient.$fetch<T>(`${API_URL}/api/${path}`, {
      method: options.method ?? "GET",
      headers: { "x-page-account": userId, ...(options.body ? { "Content-Type": "application/json" } : {}) },
      body: options.body ? JSON.stringify(options.body) : undefined,
      // Keep calendar keys, cursor precision and ISO-looking titles intact.
      jsonParser: text => text ? JSON.parse(text) : null,
      signal: controller.signal,
    })
    if (error) {
      if (error.status === 401) recheckSession(userId)
      const detail = (error as { error?: unknown }).error
      throw new ProfileError(typeof detail === "string" && error.status < 500 ? detail : "Try again later.", error.status)
    }
    if (data == null) throw new ProfileError("No response. Try again.", 0)
    return data
  } catch (error) {
    if (error instanceof ProfileError) throw error
    throw new ProfileError("Check your connection and try again.", 0)
  } finally {
    clearTimeout(timer)
    options.signal?.removeEventListener("abort", cancel)
  }
}

export function loadStreak(userId: string, zone: string) {
  return readStreak(userId, zone, () =>
    profileRequest<WeeklyStreak>(userId, `activities/streak?timeZone=${encodeURIComponent(zone)}`))
}
