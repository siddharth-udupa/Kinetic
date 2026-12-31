import { routingUrl } from "@repo/validation/routing-url"
import { config } from "dotenv"

config({ path: ".env", quiet: true })

function port(value: string | undefined) {
  if (!value?.trim()) return 8003
  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 65535) throw new Error("Invalid route engine PORT")
  return parsed
}

// Only the standalone server binds a socket. Vercel supplies its own listener.
export function listenOptions() {
  return { host: process.env.HOST?.trim() || "127.0.0.1", port: port(process.env.PORT) }
}

export const valhallaUrl = routingUrl("VALHALLA_URL", process.env)
if (!valhallaUrl) {
  console.error("[route-engine] Set VALHALLA_URL to a reachable Valhalla HTTP(S) base URL.")
}
