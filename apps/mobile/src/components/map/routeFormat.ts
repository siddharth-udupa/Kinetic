/** Shared formatting for the loop cards and the route editor. */
export function formatDistance(meters: number): string {
  return `${(meters / 1_000).toFixed(1)} km`
}

export function formatDuration(seconds: number): string {
  const totalMinutes = Math.round(seconds / 60)
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60

  if (hours === 0) return `${minutes} min`
  return `${hours} h ${minutes} min`
}
