import { southIndiaLayers } from "./styles/southIndia"
import { southIndiaDarkLayers } from "./styles/southIndiaDark"
import { TILE_GLYPHS_URL, TILE_SERVER_URL } from "./tileServer"
import type { TileProvider } from "./types"

export const tileProviders = {
  openstreetmap: {
    id: "openstreetmap",
    name: "OpenStreetMap (Standard)",
    type: "raster",
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    tileSize: 256,
    maxZoom: 19,
  },

  esriSatellite: {
    id: "esriSatellite",
    name: "Esri World Imagery (Satellite)",
    type: "raster",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution:
      "Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community",
    tileSize: 256,
    maxZoom: 19,
  },

  southIndia: {
    id: "southIndia",
    name: "South India (Local mbtiles)",
    type: "vector",
    url: `${TILE_SERVER_URL}/tiles/{z}/{x}/{y}.pbf`,
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    glyphs: TILE_GLYPHS_URL,
    minZoom: 4,
    // The tileset has real z13/z14 detail (buildings, paths, POIs); stopping
    // the source at z12 meant MapLibre never asked for it.
    maxZoom: 14,
    // Vector tiles scale past their last zoom without going blank, so the
    // camera can keep going to the same z19 ceiling as the raster basemaps.
    cameraMaxZoom: 19,
    bounds: [73.193, 7.812, 81.638, 16.479],
    // Bangalore: the region tiles are most useful around, rather than the
    // geometric centre of the bounding box.
    center: [77.5946, 12.9716, 10],
    scheme: "light",
    layers: southIndiaLayers,
  },

  southIndiaDark: {
    id: "southIndiaDark",
    name: "South India Dark (Local mbtiles)",
    type: "vector",
    url: `${TILE_SERVER_URL}/tiles/{z}/{x}/{y}.pbf`,
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    glyphs: TILE_GLYPHS_URL,
    minZoom: 4,
    maxZoom: 14,
    cameraMaxZoom: 19,
    bounds: [73.193, 7.812, 81.638, 16.479],
    center: [77.5946, 12.9716, 10],
    scheme: "dark",
    layers: southIndiaDarkLayers,
  },
} satisfies Record<string, TileProvider>

export type TileProviderId = keyof typeof tileProviders

/** The light/dark pair, so an adapter can switch scheme without knowing ids. */
export const TILE_SCHEME_VARIANTS: Partial<Record<TileProviderId, TileProviderId>> = {
  southIndia: "southIndiaDark",
  southIndiaDark: "southIndia",
}

/** The default stays light: dark is an explicit choice, not a replacement. */
export const DEFAULT_TILE_PROVIDER: TileProviderId = "southIndia"
