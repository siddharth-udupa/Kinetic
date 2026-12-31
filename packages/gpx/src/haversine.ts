const EARTH_RADIUS_METERS = 6_371_000

export function haversineDistance(
  lat1: number, lng1: number,
  lat2: number, lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180

  const dLat = toRad(lat2 - lat1)
  const dlng = toRad(lng2 - lng1)

  const a = 
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dlng / 2) ** 2

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))

  return EARTH_RADIUS_METERS * c
}

// Ignore sub-metre GPS jitter consistently across recording, streams and awards.
export function recordedDistance(lat1: number, lng1: number, lat2: number, lng2: number) {
  const distance = haversineDistance(lat1, lng1, lat2, lng2)
  return distance <= 0.5 ? 0 : distance
}
