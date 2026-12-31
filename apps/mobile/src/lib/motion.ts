// A frame queued before a busy tab mount can predate the animation start.
// Bound elapsed time so the first frame never moves away from the target.
export function easeOutCubic(progress: number) {
  "worklet"
  const t = Math.max(0, Math.min(1, progress))
  return 1 - (1 - t) ** 3
}
