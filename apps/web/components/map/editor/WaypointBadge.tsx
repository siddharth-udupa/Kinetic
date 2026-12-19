import { Flag, Play } from "lucide-react"

export function WaypointBadge({ index, count, closed, pending, selected, compact }: {
  index: number
  count: number
  closed: boolean
  pending?: boolean
  selected?: boolean
  compact?: boolean
}) {
  const start = index === 0
  const joined = start && closed
  const finish = joined || (!closed && !start && index === count - 1)
  const size = compact ? 13 : 16
  const dimensions = compact ? joined ? "h-6 w-9" : "size-6" : joined ? "h-8 w-11" : "size-8"
  const fill = pending ? "border-accent bg-surface text-accent-text"
    : start ? "border-surface bg-accent text-on-accent" : "border-surface bg-ink text-surface"
  return <span aria-hidden="true" className={`pointer-events-none flex items-center justify-center rounded-full border-2 text-xs font-bold shadow-card ${dimensions} ${fill} ${selected ? "ring-4 ring-accent" : ""}`}>
    {start && <Play size={size} fill="currentColor" />}
    {finish && <Flag size={size} strokeWidth={2.5} />}
    {!start && !finish && index + 1}
  </span>
}
