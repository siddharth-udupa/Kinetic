import assert from "node:assert/strict"
import { test } from "node:test"
import { easeOutCubic } from "../src/lib/motion.ts"

test("an early frame cannot pull the tab indicator backwards or outside the row", () => {
  for (const [start, end] of [[0, 3], [3, 0], [1.4, 2]]) {
    const at = time => start + (end - start) * easeOutCubic(time)
    assert.equal(at(-0.2), start)
    assert.equal(at(0), start)
    assert.equal(at(1), end)
    assert.equal(at(1.1), end)
    let distance = Math.abs(end - start)
    for (let frame = 1; frame <= 16; frame++) {
      const next = Math.abs(end - at(frame / 16))
      assert.ok(next < distance)
      distance = next
    }
  }
})
