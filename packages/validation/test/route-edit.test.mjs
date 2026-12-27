import assert from "node:assert/strict"
import test from "node:test"
import { activityFor, applyNearby, estimatedSeconds, forActivity, hitLegs, movePoint, nearbyPrompt, routeEditError, toggleReturn } from "../src/route-edit.ts"
import { PathPreviewSchema, PathSchema } from "../src/route.ts"
import { readJson } from "../src/read-json.ts"

test("route JSON is bounded by bytes across chunks and releases a cancelled stream", async () => {
  const bytes = new TextEncoder().encode('{"label":"🚲"}')
  let cancelled = false
  const response = (close) => new Response(new ReadableStream({
    start(stream) {
      for (const byte of bytes) stream.enqueue(Uint8Array.of(byte))
      if (close) stream.close()
    },
    cancel() { cancelled = true },
  }))
  assert.deepEqual(await readJson(response(true), bytes.length), { label: "🚲" })
  const large = response(false)
  assert.equal(await readJson(large, bytes.length - 1), null)
  assert.ok(cancelled)
  assert.equal(large.body.locked, false)
  assert.equal(await readJson(new Response("{")), null)
})

const a = { lat: 12, lng: 77 }
const b = { lat: 12.1, lng: 77 }
const c = { lat: 12, lng: 77.1 }
const ride = { profile: "bike", points: [a, b, c], closed: false }
const id = () => "new"

test("nearby points require a preview opt-in and preserve the original draft for undo", () => {
  const draft = { ...ride, closed: true, points: [{ ...a, id: "838a2429-6211-4896-9053-bfa8eed78420" }, b, c] }
  const preview = { ...draft, suggestNearby: true }
  assert.deepEqual(PathPreviewSchema.parse(preview), preview)
  assert.deepEqual(PathSchema.parse(preview), draft)
  assert.equal(PathPreviewSchema.safeParse({ ...preview, points: [b, b] }).success, false)
  const suggestion = { nearby: [{ index: 0, lat: 12.0004, lng: 77 }], maxMove: 45 }
  const moved = applyNearby(draft, suggestion)
  assert.equal(moved.closed, true)
  assert.deepEqual(moved.points[0], { ...draft.points[0], lat: 12.0004 })
  assert.equal(moved.points[1], b)
  assert.equal(draft.points[0].lat, 12)
  assert.match(nearbyPrompt(draft, suggestion, false), /45 m/)
  assert.match(nearbyPrompt(draft, suggestion, true), /148 ft/)
})

test("overlapping road layers resolve to distinct legs in travel order", () => {
  assert.deepEqual(hitLegs(["1", 1, "0", "1", 0, null, "2"], 2), [0, 1])
  assert.deepEqual(hitLegs([0, "0", "0"], 1), [0])
  assert.deepEqual(hitLegs([null, undefined, "", "1", -1], 1), [])
})

test("merge either end, preserve stops, and pull the finish free", () => {
  for (const [index, anchor] of [[0, c], [2, a]]) {
    const loop = movePoint(ride, index, anchor, true, id)
    assert.deepEqual(loop, { ...ride, points: [anchor, b], closed: true })
    assert.equal(movePoint(loop, 0, anchor, true, id), loop)
    assert.deepEqual(movePoint(loop, 0, c, false, id), {
      ...ride, points: [anchor, b, { ...c, id: "new" }],
    })
  }
})

test("two overlapping ends can still be separated", () => {
  const joined = movePoint({ ...ride, points: [a, b] }, 1, a, true, id)
  assert.deepEqual(joined.points, [a])
  assert.equal(routeEditError(joined), undefined)
  assert.equal(PathSchema.safeParse(joined).success, false)
  assert.deepEqual(movePoint(joined, 0, b, false, id).points, [a, { ...b, id: "new" }])
})

test("return to start reuses an explicit finish, even at the stop limit", () => {
  const full = [a, ...Array.from({ length: 18 }, (_, i) => i % 2 ? b : c), { ...a }]
  for (const points of [[a, b, { ...a }], full]) {
    const open = { ...ride, points }
    const closed = toggleReturn(open)
    assert.deepEqual(closed, { ...ride, closed: true, points: points.slice(0, -1) })
    assert.ok(PathSchema.safeParse(closed).success)
    assert.equal(open.points.length, points.length)
    assert.equal(toggleReturn(closed).closed, false)
  }
})

test("reject zero length legs including implicit closure, but allow revisits", () => {
  const revisit = { ...ride, points: [a, b, { ...a }] }
  assert.ok(PathSchema.safeParse(revisit).success)
  assert.ok(PathSchema.safeParse({ ...revisit, points: [a, b, a, c], closed: true }).success)
  for (const draft of [
    { ...ride, points: [a, { ...a }, b] },
    { ...revisit, closed: true },
    toggleReturn({ ...ride, points: Array.from({ length: 20 }, (_, i) => i % 2 ? b : a) }),
  ]) {
    assert.ok(routeEditError(draft))
    assert.equal(PathSchema.safeParse(draft).success, false)
  }
})

test("changing the estimate leaves the draft intact until the next edit", () => {
  const result = { distance: 1000, duration: 190 }
  assert.equal(estimatedSeconds("run", ride, result), 360)
  assert.equal(activityFor(ride), "ride")
  assert.equal(forActivity(ride, "ride"), ride)
  const run = forActivity(ride, "run")
  assert.equal(run.profile, "foot")
  assert.equal(run.points, ride.points)
  assert.equal(estimatedSeconds("ride", run, result), 200)
  assert.equal(estimatedSeconds("ride", ride, result), 190)
})
