import type { VectorTileLayer } from "../types"
import {
  createSouthIndiaLayers,
  type SouthIndiaPalette,
} from "./southIndia"

/**
 * The dark counterpart of the South India basemap. These are cartographic
 * colours, not UI tokens — they encode geography (water, vegetation, roads)
 * and deliberately live outside the shared theme, like the light palette.
 *
 * It is a *variant*, not a replacement: `southIndia.ts` still produces the
 * original light layers. Both call the same `createSouthIndiaLayers`, so every
 * class filter, zoom stop, width and label placement is identical and only the
 * colours below differ.
 */
export const southIndiaDarkPalette: SouthIndiaPalette = {
  // Soft charcoal rather than black: a map fills the whole screen, and pure
  // black makes the thin road casings and label halos look like cut-outs.
  land: "#1b1d21",
  // Water sits a clear step above the charcoal land in both value and hue —
  // the first dark palette was too close to the land to read as a shoreline.
  water: "#24394a",
  wood: "#1c2a23",
  grass: "#232d25",
  farmland: "#272a25",
  sand: "#2a2925",
  // Built-up land lifts only a step above the background, so roads stay the
  // brightest thing on the map at city zoom levels.
  residential: "#222429",
  commercial: "#262830",
  industrial: "#282a30",
  park: "#1e2b22",
  school: "#2a2730",
  hospital: "#302528",
  cemetery: "#222b24",
  building: "#2d3036",
  buildingOutline: "#393d44",
  // Roads are the primary contrast in a dark basemap: lighter than their
  // casing, but well below the label text so names stay legible over them.
  road: "#34373e",
  motorway: "#5a4c39",
  roadCasing: "#24272c",
  motorwayCasing: "#403624",
  path: "#2b2e33",
  label: "#b4bac5",
  labelStrong: "#e8ebf0",
  roadLabel: "#989fa9",
  // A dark halo keeps light text readable over the light motorway fill.
  halo: "rgba(12,14,17,0.9)",
}

export const southIndiaDarkLayers: VectorTileLayer[] = createSouthIndiaLayers(
  southIndiaDarkPalette
)
