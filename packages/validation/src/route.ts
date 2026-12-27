import { z } from "zod"
import { routeEditError } from "./route-edit"

/** The two profiles the v1 loop engine supports. */
export const RouteProfileSchema = z.enum(["bike", "foot"])
export type RouteProfile = z.infer<typeof RouteProfileSchema>
const loopSeed = z.number().int().min(0).max(4_294_967_295)

export const LoopRequestSchema = z.object({
  origin: z.object({
    lat: z.number().min(-90).max(90),
    lon: z.number().min(-180).max(180),
  }),
  /** Target loop length in metres, validated before starting the search. */
  distanceMeters: z.number().int().min(1_000).max(80_000),
  profile: RouteProfileSchema,
  /** 32-bit seed. Omit it and the engine picks one and echoes it back. */
  seed: loopSeed.optional(),
})
export type LoopRequest = z.infer<typeof LoopRequestSchema>

export const MAX_LOOP_ROUTES = 6

export const LoopRouteSchema = z.object({
  /** 1 is the best route in the response. */
  rank: z.number().int().min(1).max(MAX_LOOP_ROUTES),
  distanceMeters: z.number().int().positive(),
  durationSeconds: z.number().int().nonnegative(),
  elevationGainMeters: z.number().int().nonnegative(),
  /** |actual − requested| / requested. 0 is perfect. */
  accuracy: z.number().nonnegative(),
  /** Polsby-Popper compactness: 1 is a circle, 0 is an out-and-back. */
  loopiness: z.number().nonnegative(),
  /** Share of the route that retraces a road it already used. */
  repeatedRoadPercent: z.number().min(0).max(100),
  repeatedRoadMeters: z.number().int().nonnegative(),
  /** Two-dimensional crossings of the route with itself. */
  selfIntersections: z.number().int().nonnegative(),
  /** Reversals and very sharp corners, not ordinary road curvature. */
  sharpTurns: z.number().int().nonnegative(),
  uTurns: z.number().int().nonnegative(),
  /** Lower is better; the engine ranks on this. */
  score: z.number().nonnegative(),
  /** Google polyline at 1e-5 precision, ready for the map components. */
  polyline: z.string().min(4).regex(/^[?-~]+$/),
})
export type LoopRoute = z.infer<typeof LoopRouteSchema>

export const LoopResponseSchema = z.object({
  seed: loopSeed,
  profile: RouteProfileSchema,
  requestedDistanceMeters: LoopRequestSchema.shape.distanceMeters,
  /** Clean, distinct loops ordered from best to worst. */
  routes: z.array(LoopRouteSchema).min(1).max(MAX_LOOP_ROUTES).refine(routes =>
    routes.every((route, i) => route.rank === i + 1 && (!i || route.score >= routes[i - 1].score))
  ),
  warnings: z.array(z.string()),
})
export type LoopResponse = z.infer<typeof LoopResponseSchema>

export const WaypointSchema = z.object({
  id: z.string().uuid().optional(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
})
export const PathSchema = z.object({
  profile: RouteProfileSchema,
  points: z.array(WaypointSchema).min(2).max(20),
  closed: z.boolean(),
}).refine(draft => !routeEditError(draft))
export type PathDraft = z.infer<typeof PathSchema>
export type Waypoint = z.infer<typeof WaypointSchema>

// Only previews can opt into a proposed edit. A saved plan always requires a real path.
export const PathPreviewSchema = PathSchema.safeExtend({ suggestNearby: z.boolean().optional() })
export type PathPreview = z.infer<typeof PathPreviewSchema>
export const MAX_NEARBY_METRES = 75
export const NearbyPointsSchema = z.object({
  nearby: z.array(WaypointSchema.omit({ id: true }).extend({
    index: z.number().int().min(0).max(19),
  })).min(1).max(20),
  maxMove: z.number().int().positive().max(MAX_NEARBY_METRES),
})
export type NearbyPoints = z.infer<typeof NearbyPointsSchema>

export const PathResultSchema = z.object({
  distance: z.number().int().positive().max(100000),
  duration: z.number().int().nonnegative(),
  snapped: z.array(WaypointSchema).min(2).max(20),
  legs: z.array(z.object({
    shape: z.string().min(2).max(500000),
    distance: z.number().int().positive(),
  })).min(1).max(19),
})
export type PathResult = z.infer<typeof PathResultSchema>
export const PlanSchema = z.object({
  version: z.literal(1),
  activity: z.enum(["ride", "run"]).optional(),
  draft: PathSchema,
  result: PathResultSchema,
})

export type RouteBatch = {
  routes: {
    id: string
    name: string
    distance: number
    duration: number
    revision: number
    line: string | null
  }[]
  next: { updated: string, id: string } | null
}
