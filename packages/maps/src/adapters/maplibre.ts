import type { LayerSpecification } from "@maplibre/maplibre-gl-style-spec"
import {
  BASE_MAP_LAYER_ID,
  BASE_MAP_SOURCE_ID,
} from "../constants"
import {
  DEFAULT_TILE_PROVIDER,
  TILE_SCHEME_VARIANTS,
  tileProviders,
  type TileProviderId,
} from "../providers"
import type {
  MapLibreSource,
  MapLibreStyle,
  RasterTileProvider,
  TileProvider,
  TileStyleScheme,
  VectorTileLayer,
  VectorTileProvider,
} from "../types"

/** The provider for an id, falling back to the default. */
export function getTileProvider(
  id: TileProviderId = DEFAULT_TILE_PROVIDER
): TileProvider {
  return tileProviders[id] ?? tileProviders[DEFAULT_TILE_PROVIDER]
}

/** The two schemes a themed basemap can be rendered in. */
export const TILE_STYLE_SCHEMES: readonly TileStyleScheme[] = ["light", "dark"]

/** The scheme a provider's own layers use; raster tiles have none. */
export function getTileProviderScheme(
  id: TileProviderId = DEFAULT_TILE_PROVIDER
): TileStyleScheme | undefined {
  return getTileProvider(id).scheme
}

/**
 * Resolve a provider id to the one that renders `scheme`. Raster providers are
 * scheme-agnostic and pass through; the self-hosted basemap has a light/dark pair.
 */
export function getTileProviderForScheme(
  id: TileProviderId,
  scheme: TileStyleScheme
): TileProviderId {
  const provider = getTileProvider(id)
  if (!provider.scheme || provider.scheme === scheme) return id

  const variant = TILE_SCHEME_VARIANTS[id]
  return variant && getTileProvider(variant).scheme === scheme ? variant : id
}

/**
 * The zoom range a camera may use for a provider. Rasters stop where their
 * tiles stop; vector basemaps may keep overzooming past their last tile zoom.
 * A source's `maxzoom` only ends tile requests — it never limits the camera.
 */
export function getTileProviderZoomLimits(
  id: TileProviderId = DEFAULT_TILE_PROVIDER
): { minZoom: number; maxZoom: number } {
  const provider = getTileProvider(id)
  return {
    minZoom: provider.minZoom ?? 0,
    maxZoom: provider.cameraMaxZoom ?? provider.maxZoom ?? 14,
  }
}

/** What the tileset covers, for a camera that frames it. */
export function getTileProviderView(
  id: TileProviderId = DEFAULT_TILE_PROVIDER
): Pick<VectorTileProvider, "bounds" | "center"> {
  const provider = getTileProvider(id)
  return provider.type === "vector"
    ? { bounds: provider.bounds, center: provider.center }
    : {}
}

/** One MapLibre source pointing at the provider's tiles. */
export function getTileSource(provider: TileProvider): MapLibreSource {
  const source: MapLibreSource = {
    type: provider.type,
    tiles: [provider.url.replace("{s}", "a").replace("{r}", "")],
    attribution: provider.attribution,
    minzoom: provider.minZoom ?? 0,
    maxzoom: provider.maxZoom ?? 14,
  }

  // A tileSize on a vector source makes MapLibre throw mid-load, so it stays
  // raster-only and only when the provider sets it.
  if (provider.type === "raster") source.tileSize = provider.tileSize ?? 256

  return source
}

function rasterLayers(provider: RasterTileProvider): VectorTileLayer[] {
  return [
    {
      id: BASE_MAP_LAYER_ID,
      type: "raster",
      source: BASE_MAP_SOURCE_ID,
      // A source's maxzoom is inclusive (z19 tiles are used at z19 and above),
      // but a layer's is exclusive — the layer vanishes at exactly z19 if set
      // to the same value. One past it keeps the tiles up at the last zoom the
      // camera is allowed to reach. Must match getTileSource's default too.
      maxzoom: (provider.maxZoom ?? 14) + 1,
    },
  ]
}

/** The smallest MapLibre interface needed to recolour a loaded style in place. */
export type MapPaintTarget = {
  setPaintProperty(layerId: string, property: string, value: unknown): void
}

/** True when two ids read the same tiles — the only case a palette swap can
 *  update paint in place without reloading the source. */
export function sharesTileSource(a: TileProviderId, b: TileProviderId): boolean {
  const left = getTileProvider(a)
  const right = getTileProvider(b)
  return left.type === right.type && left.url === right.url
}

/**
 * Recolours the loaded vector layers without touching the style or its source.
 * Layer ids and expressions are identical across palettes, so no tile is
 * re-parsed; the `*-color-transition` props in the style do the fading.
 */
export function applyMapLibrePaint(
  map: MapPaintTarget,
  id: TileProviderId
): void {
  const provider = getTileProvider(id)
  if (provider.type !== "vector") return

  for (const layer of provider.layers) {
    for (const [property, value] of Object.entries(layer.paint ?? {})) {
      if (property.endsWith("-transition")) continue
      map.setPaintProperty(layer.id, property, value)
    }
  }
}

/**
 * A complete MapLibre style: one source plus the layers that render it. Vector
 * providers carry their own layer list (see `styles/`). Pass `layers: false`
 * for a source-only style, e.g. when a native client renders the layers itself
 * as declarative children and keeps the style object stable across themes.
 */
export function getMapLibreStyle(
  id: TileProviderId = DEFAULT_TILE_PROVIDER,
  scheme?: TileStyleScheme,
  options?: { layers?: boolean; archiveUrl?: string }
): MapLibreStyle {
  const provider = getTileProvider(
    scheme ? getTileProviderForScheme(id, scheme) : id
  )
  const layers =
    provider.type === "vector" ? provider.layers : rasterLayers(provider)

  const source = provider.type === "vector" && options?.archiveUrl
    ? { type: provider.type, url: `pmtiles://${options.archiveUrl}`, attribution: provider.attribution }
    : getTileSource(provider)

  return {
    version: 8,
    ...(provider.type === "vector" && provider.glyphs
      ? { glyphs: provider.glyphs }
      : {}),
    sources: { [BASE_MAP_SOURCE_ID]: source },
    // `VectorTileLayer` deliberately keeps paint/layout as loose records: the
    // cartographic definitions are data, not TS literals, so the style-spec
    // union cannot describe a heterogeneous layer list without casting.
    // MapLibre validates the real values when the style is loaded.
    layers: options?.layers === false ? [] : (layers as LayerSpecification[]),
  }
}
