import { and, eq } from "drizzle-orm"
import type { MbtilesDb } from "../db.js"
import { metadata, tiles } from "../schema.js"
import { toStorageRow, type TileCoord } from "../tileId.js"

/**
 * One tile, or undefined when the file has none for that coord: outside minzoom/maxzoom, or uncovered.
 */
export function getTile(db: MbtilesDb, { z, x, y }: TileCoord) {
  return db.query.tiles.findFirst({
    where: and(
      eq(tiles.zoomLevel, z),
      eq(tiles.tileColumn, x),
      eq(tiles.tileRow, toStorageRow(y, z))
    ),
  })
}

export type MbtilesMetadata = {
  name?: string
  description?: string
  /** Tile payload format, e.g. "pbf" (gzipped MVT), "png", "webp". */
  format?: string
  minzoom: number
  maxzoom: number
  /** left, bottom, right, top in WGS84. */
  bounds?: [number, number, number, number]
  /** lon, lat, zoom of the tileset's default view. */
  center?: [number, number, number]
  attribution?: string
  /** Layers and their attribute types, straight from the `json` row. */
  vectorLayers?: unknown[]
}

function toNumbers(value: string | undefined): number[] | undefined {
  if (!value) return undefined
  const parts = value.split(",").map((part) => part.trim())
  if (parts.some((part) => part === "")) return undefined
  const numbers = parts.map(Number)
  return numbers.every(Number.isFinite) ? numbers : undefined
}

/** The file's `metadata` table, parsed into the shape a map client expects. */
export function getMbtilesMetadata(db: MbtilesDb): MbtilesMetadata {
  const rows = db.select().from(metadata).all()
  const values = Object.fromEntries(rows.map((row) => [row.name, row.value]))

  // Only vector tiles carry the `json` row, and a bad one must not take the server down.
  let vectorLayers: unknown[] | undefined
  if (values.json) {
    try {
      const parsed = JSON.parse(values.json) as { vector_layers?: unknown[] }
      vectorLayers = parsed.vector_layers
    } catch {
      vectorLayers = undefined
    }
  }

  const minzoom = Number(values.minzoom ?? 0)
  const maxzoom = Number(values.maxzoom ?? 0)
  const bounds = toNumbers(values.bounds)
  const center = toNumbers(values.center)

  return {
    name: values.name,
    description: values.description,
    format: values.format,
    minzoom: Number.isFinite(minzoom) ? minzoom : 0,
    maxzoom: Number.isFinite(maxzoom) ? maxzoom : 0,
    bounds: bounds?.length === 4 ? (bounds as MbtilesMetadata["bounds"]) : undefined,
    center: center?.length === 3 ? (center as MbtilesMetadata["center"]) : undefined,
    attribution: values.attribution,
    vectorLayers,
  }
}
