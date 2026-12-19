import type { PathResult, PlanSchema, z } from "@repo/validation"
import { authClient } from "./auth-client"
import { API_URL } from "./env"

export type SavedRoute = {
  id: string
  name: string
  revision: number
  snapshot: z.infer<typeof PlanSchema>
}

export class RouteError extends Error {
  constructor(message: string, readonly status: number, readonly result?: PathResult) {
    super(message)
  }
}

export async function routeRequest<T>(path: string, options: {
  method?: "GET" | "POST" | "DELETE"
  body?: unknown
  signal?: AbortSignal
} = {}) {
  const controller = new AbortController()
  const cancel = () => controller.abort()
  const timer = setTimeout(cancel, path === "/preview" ? 5000 : 10000)
  options.signal?.addEventListener("abort", cancel)
  try {
    const { data, error } = await authClient.$fetch<T>(`${API_URL}/api/routes${path}`, {
      method: options.method ?? "GET",
      // Better Auth's default parser revives ISO-shaped strings as Date objects,
      // including free-form route names. A successful DELETE has no body.
      jsonParser: text => text ? JSON.parse(text) : null,
      signal: controller.signal,
      ...(options.body ? {
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(options.body),
      } : {}),
    })
    if (error) {
      const details = error as { error?: string, result?: PathResult }
      throw new RouteError(details.error || "Could not load route. Try again.", error.status, details.result)
    }
    return data
  } catch (error) {
    if (error instanceof RouteError) throw error
    throw new RouteError("Check your connection and try again.", 0)
  } finally {
    clearTimeout(timer)
    options.signal?.removeEventListener("abort", cancel)
  }
}
