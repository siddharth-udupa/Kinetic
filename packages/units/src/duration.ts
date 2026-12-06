export function durationToSeconds(duration: { hr: number, min: number, sec: number }): number {
  return duration.hr * 3600 + duration.min * 60 + duration.sec
}

export function formatDurationShort(totalSeconds: number): string {
  const wholeSeconds = Math.floor(totalSeconds)
  const hrs = Math.floor(wholeSeconds / 3600)
  const mins = Math.floor((wholeSeconds % 3600) / 60)
  const secs = wholeSeconds % 60

  if (hrs > 0) {
    return `${hrs}:${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`
  }
  return `${mins}:${secs.toString().padStart(2, "0")}`
}
