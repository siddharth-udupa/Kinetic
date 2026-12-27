import assert from "node:assert/strict"
import { createRequire } from "node:module"
import test from "node:test"

const require = createRequire(import.meta.url)
// The shared providers read the public build setting once at module load.
process.env.NEXT_PUBLIC_TILE_SERVER_URL = "  kinetic-tiles-api.vercel.app/  "
const { BASE_MAP_SOURCE_ID, getMapLibreStyle, resolveArchiveUrl } = require("@repo/maps")
const path = "/south-india.pmtiles"
const url = `https://app.example${path}`

test("a bare deployment hostname defaults to HTTPS and the PMTiles archive", () => {
  const origin = "https://kinetic-tiles-api.vercel.app"
  const sourceFor = value => getMapLibreStyle("southIndia", undefined, {
    archiveUrl: resolveArchiveUrl(value),
  }).sources[BASE_MAP_SOURCE_ID]

  assert.equal(sourceFor(undefined).url, `pmtiles://${origin}${path}`)
  assert.equal(sourceFor(path).url, `pmtiles://${origin}${path}`)

  const [template] = sourceFor("").tiles
  const tile = template.replace("{z}", "6").replace("{x}", "45").replace("{y}", "29")
  assert.equal(new Request(tile).url, `${origin}/tiles/6/45/29.pbf`)
})

test("web and native styles resolve the tile server origin and preserve raster and XYZ sources", () => {
  for (const origin of ["https://app.example", "http://192.168.1.2:3000"]) {
    const archiveUrl = resolveArchiveUrl(path, origin)
    for (const id of ["southIndia", "southIndiaDark"]) {
      const style = getMapLibreStyle(id, undefined, { archiveUrl, layers: false })
      const source = style.sources[BASE_MAP_SOURCE_ID]
      assert.equal(source.url, `pmtiles://${origin}${path}`)
      assert.ok(source.attribution)
      assert.ok(!("tileSize" in source) && !("tiles" in source))
      assert.equal(style.layers.length, 0)
    }
  }
  const source = archiveUrl => getMapLibreStyle("southIndia", undefined, { archiveUrl }).sources[BASE_MAP_SOURCE_ID]
  assert.ok(source(resolveArchiveUrl(" ", url)).tiles[0].endsWith("/tiles/{z}/{x}/{y}.pbf"))
  assert.equal(resolveArchiveUrl("https://cdn.example/a.pmtiles", url), "https://cdn.example/a.pmtiles")
  const raster = getMapLibreStyle("openstreetmap", undefined, { archiveUrl: url })
  assert.equal(raster.sources[BASE_MAP_SOURCE_ID].tileSize, 256)
})
