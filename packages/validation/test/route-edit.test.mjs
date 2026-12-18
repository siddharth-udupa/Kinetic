import assert from "node:assert/strict"
import test from "node:test"
import { activityFor, estimatedSeconds, forActivity, movePoint } from "../src/route-edit.ts"

const a = { lat: 12, lng: 77 }
const b = { lat: 12.1, lng: 77 }
const c = { lat: 12, lng: 77.1 }
const ride = { profile: "bike", points: [a, b, c], closed: false }
const id = () => "new"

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
  assert.deepEqual(movePoint(joined, 0, b, false, id).points, [a, { ...b, id: "new" }])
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
