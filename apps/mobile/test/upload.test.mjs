import assert from "node:assert/strict"
import { test } from "node:test"
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)
const { gpxUpload } = require("../src/lib/gpxUpload.ts")
const { normalizeGpxActivity } = require("../../web/lib/normalization/gpx.ts")
const { formatUploadError, gpxTitle } = require("@repo/validation/upload")

const xml = `<?xml version="1.0"?>
<gpx version="1.1" creator="Kinetic"><trk><trkseg>
<trkpt lat="12.97" lon="77.59"><ele>900</ele><time>2026-05-01T06:00:00Z</time></trkpt>
<trkpt lat="12.971" lon="77.59"><ele>904</ele><time>2026-05-01T06:01:00Z</time></trkpt>
<trkpt lat="12.972" lon="77.59"><ele>910</ele><time>2026-05-01T06:02:00Z</time></trkpt>
</trkseg></trk></gpx>`

test("mobile GPX payload goes through the server normalizer with raw streams", async () => {
  const file = new File([xml], "Lake loop.GPX")
  const payload = await gpxUpload(file, " ", "")
  assert.deepEqual(payload, { source: "gpx", data: { title: "Lake loop", description: null, xmlContent: xml } })
  const activity = normalizeGpxActivity(payload.data)
  assert.equal(activity.duration, 120)
  assert.equal(activity.distance, 222)
  assert.ok(activity.encodedPolyline)
  assert.equal(activity.streams.timeData.length, 3)
  const custom = await gpxUpload(file, " Morning ", " Easy ")
  assert.equal(custom.data.title, "Morning")
  assert.equal(custom.data.description, "Easy")
  assert.equal(gpxTitle(".gpx"), "GPX activity")
  assert.equal(gpxTitle(`${"a".repeat(110)}.gpx`).length, 100)
})

test("bad filenames, empty files, read failures and oversized GPX files give actionable errors", async () => {
  await assert.rejects(gpxUpload(new File([xml], "run.txt"), "", ""), /ending in .gpx/)
  await assert.rejects(gpxUpload(new File([], "run.gpx"), "", ""), /empty/)
  await assert.rejects(gpxUpload(new File(["  "], "run.gpx"), "", ""), /empty/)
  const file = { name: "run.gpx", size: 10000001, text: async () => { throw Error("unavailable") } }
  await assert.rejects(gpxUpload(file, "", ""), /10 MB/)
  await assert.rejects(gpxUpload({ ...file, size: 10000000 }, "", ""), /read this file/)
  const malformed = await gpxUpload(new File(["<gpx/>"], "run.gpx"), "", "")
  assert.throws(() => normalizeGpxActivity(malformed.data), /Invalid GPX file/)
  assert.match(formatUploadError({ error: "Invalid GPX file: missing points" }, ""), /GPS track/)
})
