declare const process: { env: Record<string, string | undefined> }

const DEFAULT_TILE_SERVER_URL = "http://localhost:4000"

/**
 * Base URL of the tile-provider service. `localhost` works only on the same machine;
 * a phone needs NEXT_PUBLIC_TILE_SERVER_URL (web) or EXPO_PUBLIC_TILE_SERVER_URL (mobile).
 * Next and Expo inline only names spelled out in full.
 */
function readTileServerUrl(): string {
  if (typeof process === "undefined") return DEFAULT_TILE_SERVER_URL
  const base = (
    process.env.NEXT_PUBLIC_TILE_SERVER_URL?.trim() ||
    process.env.EXPO_PUBLIC_TILE_SERVER_URL?.trim() ||
    DEFAULT_TILE_SERVER_URL
  ).replace(/\/+$/, "")

  // Deployment hosts can be supplied without a scheme. MapLibre needs absolute URLs.
  return /^https?:\/\//i.test(base) ? base : `https://${base.replace(/^\/\//, "")}`
}

export const TILE_SERVER_URL = readTileServerUrl()

/** MBTiles ships no fonts, so text layers need a glyph server. */
export const TILE_GLYPHS_URL = "https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf"

/** U3 serves only the archive. An explicitly blank setting opts into local XYZ tiles. */
export function resolveArchiveUrl(value = "/south-india.pmtiles", origin = TILE_SERVER_URL) {
  const path = value.trim()
  return path ? new URL(path, origin).href : undefined
}
