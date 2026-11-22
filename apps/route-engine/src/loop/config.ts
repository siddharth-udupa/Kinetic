export const MIN_DISTANCE_METERS = 1_000
export const MAX_DISTANCE_METERS = 80_000
export const MIN_ROUTE_LENGTH_RATIO = 0.5
/** A route this far past the target cannot be rescued by ranking. */
export const MAX_ROUTE_LENGTH_RATIO = 2

/**
 * How many independent loop shapes are routed before ranking. Sixteen keeps
 * every topology represented while cutting the request load by a third; going
 * below ~12 makes it much more likely that no three clean loops survive.
 */
export const CANDIDATE_COUNT = 16
/** Valhalla requests in flight at once. Keeps a local instance responsive. */
export const CANDIDATE_CONCURRENCY = 8

/**
 * Out-and-back routes are only requested when clean loops cannot fill the
 * response. They are cheap: one one-way route is mirrored into a full return.
 */
export const LINE_CANDIDATE_COUNT = 8
export const LINE_DETOUR_FACTOR_MIN = 1.05
export const LINE_DETOUR_FACTOR_MAX = 1.9
/** Below this compactness a route is an out-and-back rather than a loop. */
export const LINE_MAX_LOOPINESS = 0.06
/** An out-and-back retraces roughly half its length. */
export const LINE_MIN_REPEATED_ROAD_FRACTION = 0.3

/**
 * If the requested start routes nowhere, try the same shapes from a handful
 * of nearby points. This is what rescues a start inside a building or a gated
 * complex where the nearest usable road is around the corner.
 */
export const ALTERNATIVE_START_COUNT = 8
export const ALTERNATIVE_START_SEEDS = 2
export const ALTERNATIVE_START_DISTANCE_MIN_METERS = 150
export const ALTERNATIVE_START_DISTANCE_MAX_METERS = 1_000
export const ALTERNATIVE_START_DISTANCE_RATIO = 0.05
/** Warn when the returned route starts this far from the requested point. */
export const START_OFFSET_WARNING_METERS = 150

/**
 * Hard ceiling for one `/loop` request, including refinements. The planned
 * worst case is 16 initial + 16 alternative-start + 8 line + 8 refinement
 * seeds, plus a retry for each seed whose via fails to snap.
 */
export const LOOP_BUDGET_MS = 25_000
export const MAX_VALHALLA_CALLS = 64
export const DEFAULT_ATTEMPT_TIMEOUT_MS = 10_000
/** Under this much remaining time there is no useful route left to start. */
export const MIN_ATTEMPT_TIMEOUT_MS = 250

/** One distance-refinement pass for the most promising shapes. */
export const MAX_CORRECTIONS = 4
export const CORRECTION_RADIUS_MIN = 0.6
export const CORRECTION_RADIUS_MAX = 1.6
/**
 * A candidate further off than this cannot be pulled back by scaling its seed
 * inside the radius clamp, so re-routing it only spends a call.
 */
export const MAX_REFINE_DISTANCE_ERROR = 0.7

/** Inside this band a loop is considered to have met the requested distance. */
export const TARGET_TOLERANCE = 0.08
export const ACCURACY_WARNING_THRESHOLD = 0.15

/**
 * Quality gates. A candidate must pass all of these to be returned as a clean
 * loop. The ranking only orders candidates that already cleared the bar.
 */
export const MAX_DISTANCE_ERROR = 0.2
export const MAX_REPEATED_ROAD_FRACTION = 0.12
/** A closed loop with any real crossing is two lobes, not one loop. */
export const MAX_SELF_INTERSECTIONS = 0
export const MIN_COMPACTNESS = 0.18
export const MAX_U_TURNS_PER_10KM = 5
export const MAX_SHARP_TURNS_PER_10KM = 20
/** A short loop gets a small absolute allowance before the rate applies. */
export const MIN_U_TURNS = 2
export const MIN_SHARP_TURNS = 8

/**
 * Imperfect loops that are still worth showing. They are tried before an
 * out-and-back, which is the last resort before a genuinely odd route.
 */
export const FALLBACK_MAX_DISTANCE_ERROR = 0.3
export const FALLBACK_MAX_REPEATED_ROAD_FRACTION = 0.25
export const FALLBACK_MIN_COMPACTNESS = 0.1
export const FALLBACK_MAX_SELF_INTERSECTIONS = 3
export const FALLBACK_MAX_U_TURNS_PER_10KM = 10
export const FALLBACK_MIN_U_TURNS = 3

/** Warning thresholds for the loop that is actually returned. */
export const REPEATED_ROAD_WARNING_THRESHOLD = 0.06
export const COMPACTNESS_WARNING_THRESHOLD = 0.25

/**
 * Control-point generation. The straight-line perimeter of a loop is shorter
 * than the routed one, so the radius is divided by a sampled detour factor.
 * The sampled range is wide on purpose: candidates span several road networks,
 * and distance refinement fixes the survivors that overshoot.
 */
export const DETOUR_FACTOR_MIN = 1.1
export const DETOUR_FACTOR_MAX = 2.2
export const SHAPE_STRETCH = 0.22
export const SHAPE_WOBBLE = 0.05
export const MIN_VIA_RADIUS_METERS = 80

/**
 * `through` vias are snapped to the nearest road. A generous radius keeps a
 * control point from failing when it lands inside a building, while the cutoff
 * still refuses a point that is genuinely nowhere near a road.
 */
export const THROUGH_RADIUS_MIN_METERS = 150
export const THROUGH_RADIUS_MAX_METERS = 500
export const THROUGH_RADIUS_RATIO = 0.15
export const SEARCH_CUTOFF_RATIO = 3
export const SEARCH_CUTOFF_MIN_METERS = 800
export const SEARCH_CUTOFF_MAX_METERS = 2_500
/** A via further than this from the returned shape was snapped somewhere else. */
export const MAX_VIA_DISTANCE_METERS = 500
export const MAX_CLOSURE_METERS = 50

/**
 * A second attempt with a much wider snap rescues a control point that fell
 * inside a building or a park. The route is then validated against the wider
 * radius rather than the original one.
 */
export const THROUGH_RETRY_RADIUS_METERS = 1_000
export const THROUGH_RETRY_SEARCH_CUTOFF_METERS = 5_000
export const MAX_RETRY_VIA_DISTANCE_METERS = 1_200

/**
 * The start itself may snap to a road this far from the reported location.
 * Valhalla's default 35 km cutoff is deliberately kept, so a remote start is
 * not rejected just because it is outside a town.
 */
export const ORIGIN_RADIUS_METERS = 1_000
export const ORIGIN_SEARCH_CUTOFF_METERS = 35_000

/** Geometry analysis for repeated roads, self-crossings and sharp turns. */
export const OVERLAP_SAMPLE_STEP_METERS = 10
export const OVERLAP_PROXIMITY_METERS = 14
export const OVERLAP_MIN_SEPARATION_METERS = 40
export const OVERLAP_MAX_ANGLE_DEGREES = 35

export const INTERSECTION_GRID_METERS = 100
/** Legs this close that meet at an angle are a self-touch, e.g. a shared junction. */
export const INTERSECTION_TOUCH_METERS = 2
/** Parallel legs that merely pass close are not a crossing. */
export const INTERSECTION_TOUCH_ANGLE_DEGREES = 25
/** A touch closer than this along the route is a jog through one junction. */
export const INTERSECTION_TOUCH_SEPARATION_METERS = 150
export const INTERSECTION_CLUSTER_METERS = 20
export const INTERSECTION_CLOSURE_EXCLUSION_METERS = 50

export const TURN_SAMPLE_STEP_METERS = 5
export const TURN_LOOKAHEADS_METERS = [15, 30, 60]
export const SHARP_TURN_DEGREES = 120
export const U_TURN_DEGREES = 150
export const TURN_COOLDOWN_METERS = 40

/** Two returned loops this similar are treated as the same route. */
export const DUPLICATE_SIMILARITY = 0.65
export const DUPLICATE_CELL_METERS = 25

/** Shape term saturates at a rounded loop rather than an out-and-back. */
export const COMPACTNESS_SCORE_TARGET = 0.45
export const ELEVATION_NOISE_THRESHOLD = 2

export function clampDistance(distanceMeters: number): number {
  return Math.max(
    MIN_DISTANCE_METERS,
    Math.min(MAX_DISTANCE_METERS, distanceMeters)
  )
}
