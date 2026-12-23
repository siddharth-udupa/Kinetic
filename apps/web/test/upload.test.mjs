import assert from "node:assert/strict"
import { createRequire } from "node:module"
import test from "node:test"

const { emptyEntry, numericInput, validateEntry } = createRequire(import.meta.url)("../components/upload/manualEntry.ts")
const now = new Date(2026, 5, 1, 10, 30)
const units = { distanceUnit: "metric", elevUnitGain: "meters", elevUnitLoss: "feet" }
const entry = { ...emptyEntry, title: "Run", startTime: "2026-06-01T10:00", distance: "5.2", min: "30" }
const validate = changes => validateEntry({ ...entry, ...changes }, units, now)

test("measurements accept decimal edits, duration accepts only whole digits", () => {
  for (const text of ["", "0", "05", "123"]) assert.equal(numericInput(text, false), text)
  for (const text of ["5.", ".5", "1.25"]) {
    assert.equal(numericInput(text, true), text)
    assert.equal(numericInput(text, false), null)
  }
  assert.equal(numericInput("1,25", true), "1.25")
  for (const text of ["1e2", "2km", "-1", "+2", "1.2.3", "1 2"]) {
    assert.equal(numericInput(text, true), null)
    assert.equal(numericInput(text, false), null)
  }
})

test("start must be valid and no later than now, and an optional stop must follow it", () => {
  assert.deepEqual(validate({ startTime: "2026-06-01T10:30" }).errors, {})
  for (const startTime of ["", "invalid", "2026-06-01T10:31", "2026-06-02T08:00"]) {
    assert.ok(validate({ startTime }).errors.startTime)
  }
  for (const endTime of ["2026-06-01T09:59", entry.startTime]) {
    assert.ok(validate({ endTime }).errors.endTime)
  }
  assert.deepEqual(validate({ endTime: "2026-06-01T10:01" }).errors, {})
})

test("fields are flagged in focus order and values are numeric when submitted", () => {
  assert.deepEqual(Object.keys(validate(emptyEntry).errors), ["title", "startTime", "distance", "hr"])
  assert.ok(validate({ title: "   " }).errors.title)
  assert.ok(validate({ distance: "0" }).errors.distance)
  assert.ok(validate({ min: "60" }).errors.min)
  assert.ok(validate({ sec: "60" }).errors.sec)
  assert.ok(validate({ elevationLoss: "." }).errors.elevationLoss)
  const result = validate({ elevationGain: "4.5", sec: "59" })
  assert.deepEqual(result.errors, {})
  assert.equal(result.distance, 5.2)
  assert.deepEqual(result.duration, { hr: 0, min: 30, sec: 59 })
  assert.equal(result.elevationGain, 4.5)
  assert.equal(result.elevationLoss, 0)
})

test("an incomplete browser stop time is distinct from an omitted stop time", () => {
  assert.deepEqual(validateEntry(entry, units, now, false).errors, {})
  assert.equal(validateEntry(entry, units, now, true).errors.endTime, "Enter a valid stop time.")
  const result = validateEntry({ ...entry, distance: "" }, units, now, true)
  assert.deepEqual(Object.keys(result.errors), ["endTime", "distance"])
})
