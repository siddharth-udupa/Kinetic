import type { GeoPoint } from "./types.js"

export class InvalidPolylineError extends Error {}

/**
 * Decodes Valhalla's native `shape` field, which is a Google-encoded polyline
 * at 1e6 precision. `@repo/gpx` encodes at 1e5, so it cannot be reused here.
 */
export function decodePolyline6(encoded: string): GeoPoint[] {
  const points: GeoPoint[] = []
  let index = 0
  let lat = 0
  let lng = 0

  function readValue(): number {
    let result = 0
    let shift = 0
    let byte: number

    do {
      if (index >= encoded.length) {
        throw new InvalidPolylineError("Truncated polyline6 string")
      }
      byte = encoded.charCodeAt(index++) - 63
      // Even a 360° longitude delta fits in six 5-bit groups. Further
      // shifts would silently wrap in JavaScript's 32-bit bitwise operators.
      if (byte < 0 || byte > 63 || shift >= 30) {
        throw new InvalidPolylineError("Invalid polyline6 value")
      }
      result |= (byte & 0x1f) << shift
      shift += 5
    } while (byte >= 0x20)

    return result & 1 ? ~(result >> 1) : result >> 1
  }

  while (index < encoded.length) {
    lat += readValue()
    lng += readValue()
    if (Math.abs(lat) > 90e6 || Math.abs(lng) > 180e6) {
      throw new InvalidPolylineError("Invalid polyline6 coordinate")
    }
    points.push({ lat: lat / 1e6, lng: lng / 1e6 })
  }

  return points
}
