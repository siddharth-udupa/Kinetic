export type Costing = "bicycle" | "pedestrian"

export type ValhallaLocation = {
  lat: number
  lon: number
  type?: "through" | "break"
  /** Snap search radius in metres. */
  radius?: number
  /** Give up rather than snap further than this, in metres. */
  search_cutoff?: number
  /** Maximum distance in metres for merging a snap with a junction. */
  node_snap_tolerance?: number
  minimum_reachability?: number
  search_filter?: { max_road_class: "trunk" }
}

export type ValhallaRouteRequest = {
  locations: ValhallaLocation[]
  costing: Costing
  costing_options?: {
    /** Willingness to ride alongside motor traffic, from 0 to 1. */
    bicycle: { use_roads: number }
  }
  units?: "kilometers" | "miles"
  directions_type?: "none" | "maneuvers" | "instructions"
  /** Return elevation samples at this interval, in metres. */
  elevation_interval?: number
  /** Free-form identifier echoed in Valhalla's logs. */
  id?: string
}

export type CallOptions = {
  signal?: AbortSignal
  /** Correlates the engine log line with the Valhalla call. */
  requestId?: string
  timeoutMs?: number
}
