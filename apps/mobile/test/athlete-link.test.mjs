import assert from "node:assert/strict"
import test from "node:test"
import { randomUUID } from "node:crypto"
import { findAthlete, rememberAthlete, shareMessage, takeAthlete } from "../src/lib/athleteLink.ts"
import { AthleteLookup, FollowInput, ProfileSharing } from "../../../packages/validation/src/profile.ts"

test("share text contains a working app link with an optional handle", () => {
  const id = randomUUID()
  const message = shareMessage(id, "trail_runner")
  const [byline, link] = message.split("\n")
  assert.match(byline, /@trail_runner$/)
  assert.equal(shareMessage(id, null).includes("@"), false)
  assert.equal(new URL(link).host, "athlete")
  rememberAthlete(new URL(link).searchParams.get("id"))
  assert.equal(takeAthlete(), id)
  assert.deepEqual(findAthlete(link), { id })
  assert.deepEqual(findAthlete(" @TRAIL_runner "), { username: "trail_runner" })
  for (const input of [link, "@trail_runner", "trail_runner"]) {
    assert.deepEqual(AthleteLookup.parse(findAthlete(input)), findAthlete(input))
  }
  for (const value of ["", "@@", "a", "a b c", "@runner?", "user@example.com", "https://example.invalid",
    `${link}&userId=a`, `${link}/../`, "mobile://athlete?id=bad"]) {
    assert.equal(findAthlete(value), undefined)
  }
})

test("an athlete link survives a sign-in redirect once, expires and cannot redirect elsewhere", t => {
  const id = randomUUID()
  t.mock.timers.enable({ apis: ["Date"], now: 1000 })
  rememberAthlete(id)
  assert.equal(takeAthlete(), id)
  assert.equal(takeAthlete(), undefined)
  rememberAthlete(id)
  t.mock.timers.tick(900_001)
  assert.equal(takeAthlete(), undefined)
  rememberAthlete("https://example.invalid")
  assert.equal(takeAthlete(), undefined)
  rememberAthlete(id)
  const newer = randomUUID()
  rememberAthlete(newer)
  assert.equal(takeAthlete(), newer)
  assert.equal(takeAthlete(), undefined)
  rememberAthlete([id])
  assert.equal(takeAthlete(), undefined)
})

test("sharing and follows accept only explicit actions on a single shared identity", () => {
  const id = randomUUID()
  const preview = { enabled: true, name: "Athlete", username: null, revision: 0 }
  assert.equal(ProfileSharing.safeParse(preview).success, true)
  for (const input of [{ enabled: true }, { ...preview, userId: id }, { ...preview, revision: -1 },
    { ...preview, avatar: "unreviewed" }, { enabled: false }, { enabled: false, shareId: id, name: "other" }]) {
    assert.equal(ProfileSharing.safeParse(input).success, false)
  }
  for (const action of ["follow", "unfollow", "remove"]) assert.deepEqual(FollowInput.parse({ action, id }), { action, id })
  assert.equal(FollowInput.safeParse({ action: "follow", id, userId: id }).success, false)
  assert.equal(AthleteLookup.safeParse({ id, username: "runner" }).success, false)
})
