import { BASE_MAP_SOURCE_ID as SOURCE } from "../constants"
import type { VectorTileLayer } from "../types"

const classOf = ["get", "class"]
const nameField = ["coalesce", ["get", "name:latin"], ["get", "name"]]
const rankKey = ["coalesce", ["get", "rank"], 100]

const inClass = (classes: string[]) => [
  "in",
  classOf,
  ["literal", classes],
]

/**
 * A basemap keeps its cartographic palette when the UI switches to dark mode,
 * so these live here rather than in the shared UI theme. Grouping them gives
 * every layer one name to read, the same way theme tokens do for components.
 *
 * Light and dark styles share the whole layer stack and differ only by this
 * palette — one place to tune the cartography without touching the geometry.
 */
export type SouthIndiaPalette = {
  land: string
  water: string
  wood: string
  grass: string
  farmland: string
  sand: string
  residential: string
  commercial: string
  industrial: string
  park: string
  school: string
  hospital: string
  cemetery: string
  building: string
  buildingOutline: string
  road: string
  motorway: string
  roadCasing: string
  motorwayCasing: string
  path: string
  label: string
  labelStrong: string
  roadLabel: string
  halo: string
}

export const southIndiaLightPalette: SouthIndiaPalette = {
  land: "#f7f5f1",
  water: "#aad3e5",
  wood: "#cfe3c0",
  grass: "#e3edcd",
  farmland: "#eeebd8",
  sand: "#f2e9cf",
  residential: "#f4f0ea",
  commercial: "#f1ece4",
  industrial: "#ece8e2",
  park: "#d9e8c8",
  school: "#f0e9dd",
  hospital: "#f4e4e2",
  cemetery: "#e3ead8",
  building: "#e8e1d6",
  buildingOutline: "#dcd3c5",
  road: "#ffffff",
  motorway: "#fff3dd",
  roadCasing: "#dcd6cd",
  motorwayCasing: "#e7cd9f",
  path: "#d3cec5",
  label: "#4a4741",
  labelStrong: "#2b2926",
  roadLabel: "#6a665f",
  halo: "rgba(255,255,255,0.9)",
}

const majorWidth = [
  "interpolate",
  ["linear"],
  ["zoom"],
  4,
  ["match", classOf, "motorway", 1.4, "trunk", 1.2, "primary", 0.9, "secondary", 0.7, 0.5],
  7,
  ["match", classOf, "motorway", 2.8, "trunk", 2.4, "primary", 2, "secondary", 1.6, "tertiary", 1.2, 0.8],
  10,
  ["match", classOf, "motorway", 4.2, "trunk", 3.8, "primary", 3.4, "secondary", 2.8, "tertiary", 2.3, 1.4],
  12,
  ["match", classOf, "motorway", 6, "trunk", 5.4, "primary", 4.8, "secondary", 4.1, "tertiary", 3.4, 2.2],
  14,
  ["match", classOf, "motorway", 8.5, "trunk", 7.6, "primary", 6.6, "secondary", 5.7, "tertiary", 4.8, 3.2],
  16,
  ["match", classOf, "motorway", 12, "trunk", 11, "primary", 9.5, "secondary", 8, "tertiary", 7, 5],
]

const majorCasingWidth = [
  "interpolate",
  ["linear"],
  ["zoom"],
  4,
  ["match", classOf, "motorway", 2.4, "trunk", 2.2, "primary", 1.8, "secondary", 1.5, 1.2],
  7,
  ["match", classOf, "motorway", 4, "trunk", 3.6, "primary", 3.2, "secondary", 2.8, "tertiary", 2.4, 1.7],
  10,
  ["match", classOf, "motorway", 5.8, "trunk", 5.4, "primary", 4.9, "secondary", 4.3, "tertiary", 3.7, 2.6],
  12,
  ["match", classOf, "motorway", 7.8, "trunk", 7.2, "primary", 6.5, "secondary", 5.8, "tertiary", 5, 3.6],
  14,
  ["match", classOf, "motorway", 10.2, "trunk", 9.4, "primary", 8.4, "secondary", 7.5, "tertiary", 6.5, 4.8],
  16,
  ["match", classOf, "motorway", 14, "trunk", 13, "primary", 11.5, "secondary", 10, "tertiary", 9, 7],
]

const minorWidth = [
  "interpolate",
  ["linear"],
  ["zoom"],
  11, 1.1,
  13, 1.9,
  14, 2.6,
  16, 4,
  18, 5.5,
]

const minorCasingWidth = [
  "interpolate",
  ["linear"],
  ["zoom"],
  11, 2,
  13, 3,
  14, 3.8,
  16, 5.2,
  18, 6.8,
]

const pathWidth = [
  "interpolate",
  ["linear"],
  ["zoom"],
  13, 0.9,
  14, 1.3,
  16, 2.2,
  18, 3.2,
]

/** The shared layer stack, recoloured by the palette passed in. */
export function createSouthIndiaLayers(
  palette: SouthIndiaPalette
): VectorTileLayer[] {
  const labelHalo = {
    "text-halo-color": palette.halo,
    "text-halo-width": 1.4,
    "text-halo-blur": 0.5,
  }

  const majorRoadColor = [
    "match",
    classOf,
    "motorway", palette.motorway,
    "trunk", palette.motorway,
    palette.road,
  ]

  const majorCasingColor = [
    "match",
    classOf,
    "motorway", palette.motorwayCasing,
    "trunk", palette.motorwayCasing,
    palette.roadCasing,
  ]

  const layers: VectorTileLayer[] = [
    {
      id: "background",
      type: "background",
      source: SOURCE,
      paint: {
        "background-color": palette.land,
      },
    },

    {
      id: "landcover",
      type: "fill",
      source: SOURCE,
      "source-layer": "landcover",
      minzoom: 5,
      paint: {
        "fill-antialias": true,
        "fill-color": [
          "match",
          classOf,
          "wood", palette.wood,
          "grass", palette.grass,
          "farmland", palette.farmland,
          palette.sand,
        ],
        "fill-opacity": [
          "match",
          classOf,
          "farmland", 0.55,
          "grass", 0.75,
          0.9,
        ],
      },
    },

    {
      id: "landuse",
      type: "fill",
      source: SOURCE,
      "source-layer": "landuse",
      minzoom: 8,
      paint: {
        "fill-antialias": true,
        "fill-color": [
          "match",
          classOf,
          "residential", palette.residential,
          "commercial", palette.commercial,
          "industrial", palette.industrial,
          "railway", palette.industrial,
          "park", palette.park,
          "school", palette.school,
          "hospital", palette.hospital,
          "cemetery", palette.cemetery,
          palette.residential,
        ],
        "fill-opacity": 0.75,
      },
    },

    {
      id: "water",
      type: "fill",
      source: SOURCE,
      "source-layer": "water",
      paint: {
        "fill-antialias": true,
        "fill-color": palette.water,
      },
    },

    {
      id: "waterway",
      type: "line",
      source: SOURCE,
      "source-layer": "waterway",
      paint: {
        "line-color": palette.water,
        "line-width": [
          "interpolate",
          ["linear"],
          ["zoom"],
          6, 0.8,
          10, 1.4,
          14, 3,
          18, 6,
        ],
      },
      layout: {
        "line-cap": "round",
        "line-join": "round",
      },
    },

    {
      id: "building",
      type: "fill",
      source: SOURCE,
      "source-layer": "building",
      minzoom: 13,
      paint: {
        "fill-antialias": true,
        "fill-color": palette.building,
        "fill-outline-color": palette.buildingOutline,
        "fill-opacity": [
          "interpolate",
          ["linear"],
          ["zoom"],
          13, 0,
          14, 0.7,
          15, 1,
        ],
      },
    },

    // Tunnels sit under everything else and keep a dashed hint of the route.
    {
      id: "road-tunnel",
      type: "line",
      source: SOURCE,
      "source-layer": "transportation",
      minzoom: 13,
      filter: ["==", ["get", "brunnel"], "tunnel"],
      layout: {
        "line-cap": "round",
        "line-join": "round",
      },
      paint: {
        "line-color": palette.roadCasing,
        "line-dasharray": [1.5, 1.5],
        "line-width": minorWidth,
      },
    },

    {
      id: "road-minor-casing",
      type: "line",
      source: SOURCE,
      "source-layer": "transportation",
      minzoom: 11,
      filter: inClass(["minor", "service"]),
      layout: {
        "line-cap": "round",
        "line-join": "round",
      },
      paint: {
        "line-color": palette.roadCasing,
        "line-width": minorCasingWidth,
      },
    },

    {
      id: "road-minor",
      type: "line",
      source: SOURCE,
      "source-layer": "transportation",
      minzoom: 11,
      filter: inClass(["minor", "service"]),
      layout: {
        "line-cap": "round",
        "line-join": "round",
      },
      paint: {
        "line-color": palette.road,
        "line-width": minorWidth,
      },
    },

    {
      id: "road-path",
      type: "line",
      source: SOURCE,
      "source-layer": "transportation",
      minzoom: 13,
      filter: inClass(["path"]),
      layout: {
        "line-cap": "round",
        "line-join": "round",
      },
      paint: {
        "line-color": palette.path,
        "line-width": pathWidth,
        "line-dasharray": [2, 2],
      },
    },

    {
      id: "road-major-casing",
      type: "line",
      source: SOURCE,
      "source-layer": "transportation",
      filter: inClass(["motorway", "trunk", "primary", "secondary", "tertiary"]),
      layout: {
        "line-cap": "round",
        "line-join": "round",
      },
      paint: {
        "line-color": majorCasingColor,
        "line-width": majorCasingWidth,
      },
    },

    {
      id: "road-major",
      type: "line",
      source: SOURCE,
      "source-layer": "transportation",
      filter: inClass(["motorway", "trunk", "primary", "secondary", "tertiary"]),
      layout: {
        "line-cap": "round",
        "line-join": "round",
      },
      paint: {
        "line-color": majorRoadColor,
        "line-width": majorWidth,
      },
    },

    {
      id: "road-labels",
      type: "symbol",
      source: SOURCE,
      "source-layer": "transportation_name",
      minzoom: 9,
      layout: {
        "symbol-placement": "line",
        "symbol-spacing": 350,
        "text-field": nameField,
        "text-font": ["Noto Sans Regular"],
        "text-size": [
          "interpolate",
          ["linear"],
          ["zoom"],
          9, 8.5,
          12, 10,
          16, 12,
        ],
        "text-max-width": 6,
        "text-padding": 4,
        "text-allow-overlap": false,
        "text-ignore-placement": false,
        "symbol-sort-key": rankKey,
      },
      paint: {
        "text-color": palette.roadLabel,
        ...labelHalo,
      },
    },

    {
      id: "city-labels",
      type: "symbol",
      source: SOURCE,
      "source-layer": "place",
      filter: inClass(["city"]),
      minzoom: 4,
      layout: {
        "text-field": nameField,
        "text-font": ["Noto Sans Bold"],
        "text-size": [
          "interpolate",
          ["linear"],
          ["zoom"],
          4, 12,
          7, 14,
          10, 17,
          14, 20,
        ],
        "text-max-width": 10,
        "text-padding": 6,
        "text-allow-overlap": false,
        "text-ignore-placement": false,
        "symbol-sort-key": rankKey,
      },
      paint: {
        "text-color": palette.labelStrong,
        ...labelHalo,
      },
    },

    {
      id: "town-labels",
      type: "symbol",
      source: SOURCE,
      "source-layer": "place",
      filter: inClass(["town"]),
      minzoom: 7,
      layout: {
        "text-field": nameField,
        "text-font": ["Noto Sans Bold"],
        "text-size": [
          "interpolate",
          ["linear"],
          ["zoom"],
          7, 9,
          10, 11,
          14, 13,
        ],
        "text-max-width": 8,
        "text-padding": 5,
        "text-allow-overlap": false,
        "text-ignore-placement": false,
        "symbol-sort-key": rankKey,
      },
      paint: {
        "text-color": palette.label,
        ...labelHalo,
      },
    },

    {
      id: "village-labels",
      type: "symbol",
      source: SOURCE,
      "source-layer": "place",
      filter: inClass(["village"]),
      minzoom: 11,
      layout: {
        "text-field": nameField,
        "text-font": ["Noto Sans Regular"],
        "text-size": [
          "interpolate",
          ["linear"],
          ["zoom"],
          11, 8,
          14, 10,
        ],
        "text-max-width": 7,
        "text-padding": 4,
        "text-allow-overlap": false,
        "text-ignore-placement": false,
        "symbol-sort-key": rankKey,
      },
      paint: {
        "text-color": palette.label,
        ...labelHalo,
      },
    },

    {
      id: "neighbourhood-labels",
      type: "symbol",
      source: SOURCE,
      "source-layer": "place",
      filter: inClass(["suburb", "neighbourhood"]),
      minzoom: 13,
      layout: {
        "text-field": nameField,
        "text-font": ["Noto Sans Regular"],
        "text-size": [
          "interpolate",
          ["linear"],
          ["zoom"],
          13, 9,
          16, 11,
        ],
        "text-transform": "uppercase",
        "text-letter-spacing": 0.12,
        "text-max-width": 8,
        "text-padding": 4,
        "text-allow-overlap": false,
        "text-ignore-placement": false,
        "symbol-sort-key": rankKey,
      },
      paint: {
        "text-color": palette.label,
        ...labelHalo,
      },
    },

    {
      id: "poi-labels",
      type: "symbol",
      source: SOURCE,
      "source-layer": "poi",
      minzoom: 14,
      layout: {
        "text-field": nameField,
        "text-font": ["Noto Sans Regular"],
        "text-size": [
          "interpolate",
          ["linear"],
          ["zoom"],
          14, 8.5,
          16, 10.5,
        ],
        "text-anchor": "top",
        "text-offset": [0, 0.6],
        "text-max-width": 7,
        "text-padding": 3,
        "text-allow-overlap": false,
        "text-ignore-placement": false,
        "symbol-sort-key": rankKey,
      },
      paint: {
        "text-color": palette.label,
        ...labelHalo,
      },
    },
  ]

  /* Colours animate when only the palette changes. Both variants share these
     transition props, so switching light <-> dark can update paint properties
     in place instead of rebuilding the style (which reloads every tile). */
  const colorTransition = { duration: 400, delay: 0 }
  for (const layer of layers) {
    if (!layer.paint) continue
    for (const property of Object.keys(layer.paint)) {
      if (property.endsWith("-color")) {
        layer.paint[`${property}-transition`] = colorTransition
      }
    }
  }

  return layers
}

/** The original light cartography, unchanged. */
export const southIndiaLayers = createSouthIndiaLayers(southIndiaLightPalette)
