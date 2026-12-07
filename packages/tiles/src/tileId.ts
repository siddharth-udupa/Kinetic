import { z } from "zod"

/**
 * Accepts the numeric strings route params arrive as, but rejects the values
 * `z.coerce.number()` silently turns into tiles: `""`/`"  "` → 0, `null` → 0,
 * and `true` → 1. Only a number or a string of digits is a coordinate.
 */
const coordNumber = z.union([
  z.number().int().min(0),
  z
    .string()
    .trim()
    .regex(/^\d+$/, "must be a non-negative integer")
    .transform(Number),
])

/**
 * A tile coordinate in XYZ order, the `{z}/{x}/{y}` clients ask for. Numbers
 * and numeric strings are accepted; the file declares its own minzoom/maxzoom.
 */
export const TileCoordSchema = z
  .object({
    z: coordNumber,
    x: coordNumber,
    y: coordNumber,
  })
  .refine((coord) => coord.x < 2 ** coord.z && coord.y < 2 ** coord.z, {
    message: "x and y must be smaller than 2^z",
  })

export type TileCoord = z.infer<typeof TileCoordSchema>

/** Stable textual id of a tile, also used as its ETag. */
export function tileKey({ z, x, y }: TileCoord): string {
  return `${z}/${x}/${y}`
}

/**
 * The row MBTiles stores. MBTiles indexes in TMS, which flips Y: 11/327/791 is stored
 * as 2^11 - 1 - 791, i.e. 1256.
 */
export function toStorageRow(y: number, z: number): number {
  return 2 ** z - 1 - y
}
