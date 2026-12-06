import type { StyleSpecification } from "@maplibre/maplibre-gl-style-spec"

export type TileProviderType = "raster" | "vector"

/** The cartographic scheme of a basemap, independent of the surrounding UI theme. */
export type TileStyleScheme = "light" | "dark"

/** A style built by the adapter, ready for MapLibre GL JS or MapLibre Native. */
export type MapLibreStyle = StyleSpecification

type TileProviderBase = {
  id: string
  name: string
  /** Tile URL template, in the `{z}/{x}/{y}` form every map client asks for. */
  url: string
  attribution: string
  minZoom?: number
  /** Highest zoom with real tiles. This is the source's `maxzoom`, not
   *  necessarily the camera's: vector tiles overzoom cleanly past it. */
  maxZoom?: number
  /** How far the camera may go. Defaults to `maxZoom`; vector basemaps can set
   *  it higher so the last tile zoom is not an artificial stopping point. */
  cameraMaxZoom?: number
  /** Which palette the vector layers use. Raster providers have no variant. */
  scheme?: TileStyleScheme
}

export type RasterTileProvider = TileProviderBase & {
  type: "raster"
  tileSize?: number
  requiresApiKey?: boolean
}

export type VectorTileLayer = {
  id: string
  type: "background" | "raster" | "fill" | "line" | "circle" | "symbol"
  source: string
  "source-layer"?: string
  minzoom?: number
  maxzoom?: number
  filter?: unknown
  layout?: Record<string, unknown>
  paint?: Record<string, unknown>
}

export type VectorTileProvider = TileProviderBase & {
  type: "vector"
  /** Fontstack template, required by the style's symbol layers. */
  glyphs?: string
  /** left, bottom, right, top in WGS84. */
  bounds?: [number, number, number, number]
  /** lon, lat, zoom of the tileset's default view. */
  center?: [number, number, number]
  layers: VectorTileLayer[]
}

export type TileProvider = RasterTileProvider | VectorTileProvider

export type MapLibreSource = {
  type: TileProviderType
  tiles: string[]
  attribution: string
  tileSize?: number
  minzoom: number
  maxzoom: number
}
