import { config } from "dotenv"

config({ path: ".env", quiet: true })

function port(value: string | undefined) {
  if (!value?.trim()) return 8003
  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 65535) throw new Error("Invalid route engine PORT")
  return parsed
}

export const env = {
  host: process.env.HOST?.trim() || "127.0.0.1",
  port: port(process.env.PORT),
  /** No trailing slash, so callers can append `/route` directly. */
  valhallaUrl: (process.env.VALHALLA_URL?.trim() || "http://localhost:8002").replace(/\/+$/, ""),
}
