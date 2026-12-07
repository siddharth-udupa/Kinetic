/** The single source every basemap style is built on, shared by the adapter
 *  (which declares the source) and the layer definitions (which reference it). */
export const BASE_MAP_SOURCE_ID = "base-map"

/** The raster fallback layer that draws that source when the client does not
 *  render vector layers itself. */
export const BASE_MAP_LAYER_ID = "base-map-layer"
