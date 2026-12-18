import type { RouteBatch } from "@repo/validation"
import { routeFeedRows } from "@repo/db"
import { decodePolyline, douglasPeucker, encodePolyline } from "@repo/gpx"

const batchSize = 6

// Legs have independent delta encodings. Join coordinates before encoding
// the display copy and retain the full resolution snapshot for the editor.
function previewLine(shapes: string[]) {
  const points = shapes.flatMap((shape, index) => {
    const leg = decodePolyline(shape)
    return index ? leg.slice(1) : leg
  })
  if (points.length < 2) return null
  const simplified = douglasPeucker(points, 0.00005)
  const [first, end] = simplified
  // A tiny loop can simplify to two identical endpoints.
  const collapsed = simplified.length === 2 && first.lat === end.lat && first.lng === end.lng
  return encodePolyline(collapsed ? points : simplified)
}

export async function routeFeed(userId: string, after?: NonNullable<RouteBatch["next"]>): Promise<RouteBatch> {
  const rows = await routeFeedRows(userId, batchSize + 1, after)
  const last = rows[batchSize - 1]
  return {
    routes: rows.slice(0, batchSize).map(({ id, name, distance, duration, revision, shapes }) => ({
      id, name, distance, duration, revision, line: previewLine(shapes),
    })),
    next: rows.length > batchSize ? { updated: last.updated, id: last.id } : null,
  }
}
