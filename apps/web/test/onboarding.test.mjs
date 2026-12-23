import assert from "node:assert/strict"
import { createRequire } from "node:module"
import test from "node:test"

const { initialUnitChoice, resolveOnboarding } = createRequire(import.meta.url)("../components/onboarding/steps.ts")

const appearance = { theme: "dark", timeFormat: "12h" }
const draft = Object.freeze({
  ...appearance,
  distanceUnit: "metric",
  elevationUnit: "feet",
  paceUnit: "min/km",
  speedUnit: "m/s",
  weightUnit: "lb",
})

test("both preset paths go directly from units to appearance and apply all five defaults", () => {
  const metric = resolveOnboarding("metric", draft)
  const imperial = resolveOnboarding("imperial", draft)
  assert.deepEqual(metric.steps, ["welcome", "username", "units", "appearance", "review"])
  assert.deepEqual(imperial.steps, metric.steps)
  assert.deepEqual(metric.prefs, {
    ...appearance,
    distanceUnit: "metric",
    elevationUnit: "meters",
    paceUnit: "min/km",
    speedUnit: "km/h",
    weightUnit: "kg",
  })
  assert.deepEqual(imperial.prefs, {
    ...appearance,
    distanceUnit: "imperial",
    elevationUnit: "feet",
    paceUnit: "min/mi",
    speedUnit: "mph",
    weightUnit: "lb",
  })
})

test("Custom adds one step and preserves mixed units after visiting a preset", () => {
  resolveOnboarding("imperial", draft)
  const { steps, prefs } = resolveOnboarding("custom", draft)
  assert.deepEqual(steps, ["welcome", "username", "units", "details", "appearance", "review"])
  assert.deepEqual(prefs, draft)
})

test("continuing with saved units preserves every mixed combination and recognizes exact presets", () => {
  assert.deepEqual(resolveOnboarding(initialUnitChoice(draft), draft).prefs, draft)
  for (const choice of ["metric", "imperial"]) {
    const preset = resolveOnboarding(choice, draft).prefs
    const other = resolveOnboarding(choice === "metric" ? "imperial" : "metric", draft).prefs
    assert.equal(initialUnitChoice(preset), choice)
    for (const key of ["distanceUnit", "elevationUnit", "paceUnit", "speedUnit", "weightUnit"]) {
      const mixed = { ...preset, [key]: other[key] }
      assert.equal(initialUnitChoice(mixed), "custom")
      assert.deepEqual(resolveOnboarding(initialUnitChoice(mixed), mixed).prefs, mixed)
    }
  }
})
