import type { ActivityTypes } from "@repo/types"

export const RECORDING_SPORTS = ["run", "ride", "walk", "hike"] as const satisfies readonly ActivityTypes[]

export function feedSport(type: string) {
  const sport = type?.toLowerCase() ?? ""
  if (sport.includes("walk")) return { label: "Walk", icon: "walk" } as const
  if (sport.includes("run")) return { label: "Run", icon: "run" } as const
  if (sport.includes("ride") || sport.includes("cycle") || sport.includes("bike")) {
    return { label: "Ride", icon: "bike" } as const
  }
  if (sport.includes("hike")) return { label: "Hike", icon: "hiking" } as const
  if (sport.includes("swim")) return { label: "Swim", icon: "swim" } as const
  return { label: "Activity", icon: "lightning-bolt" } as const
}
