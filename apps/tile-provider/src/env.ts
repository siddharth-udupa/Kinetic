import path from "node:path"
import { config } from "dotenv"

config({ path: ".env", quiet: true })

function parsePort(value: string | undefined) {
  if (!value?.trim()) return 4000
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed >= 0 && parsed <= 65535 ? parsed : 4000
}

export const env = {
  host: process.env.HOST ?? "0.0.0.0",
  port: parsePort(process.env.PORT),
  /** The read-only .mbtiles file to serve. */
  dbPath: process.env.TILES_DB_PATH ?? path.resolve("data/south-india.mbtiles"),
}
