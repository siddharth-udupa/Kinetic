import assert from "node:assert/strict"
import { createRequire } from "node:module"
import test from "node:test"
import sharp from "sharp"

const require = createRequire(import.meta.url)
const { AthleteEdit, MAX_PHOTO_BYTES } = require("@repo/validation")
const { athletePhoto } = require("../lib/athlete-photo.ts")

test("profile drafts trim names and handles and refuse control characters or ownership fields", () => {
  const draft = { name: "  Léa 👟 ", username: "Early_Run", previousUsername: null, bio: "Hill runs\nAnd swims", revision: 0 }
  assert.deepEqual(AthleteEdit.parse(draft), { ...draft, name: "Léa 👟", username: "early_run" })
  assert.equal(AthleteEdit.safeParse({ ...draft, username: null, avatar: null }).success, true)
  for (const patch of [
    { userId: "other" }, { shareId: "other" }, { name: " " }, { name: "a\nb" }, { name: "a".repeat(61) },
    { username: "bad/name" }, { username: null, previousUsername: "already_set" }, { bio: "\0test" },
    { bio: "a".repeat(161) }, { revision: -1 }, { avatar: "x".repeat(Math.ceil(MAX_PHOTO_BYTES / 3) * 4 + 1) },
  ]) assert.equal(AthleteEdit.safeParse({ ...draft, ...patch }).success, false)
})

test("avatars discard original metadata and output a bounded square JPEG", async () => {
  for (const format of ["jpeg", "png", "webp"]) {
    const source = await sharp({ create: { width: 900, height: 350, channels: 3, background: "white" } })
      .withMetadata({ orientation: 6, exif: { IFD0: { Artist: "Private reference" } } }).toFormat(format).toBuffer()
    assert.ok((await sharp(source).metadata()).exif)
    const avatar = await athletePhoto(source.toString("base64"))
    assert.match(avatar, /^data:image\/jpeg;base64,/)
    const image = Buffer.from(avatar.split(",")[1], "base64")
    const metadata = await sharp(image).metadata()
    assert.deepEqual([metadata.width, metadata.height, metadata.format], [224, 224, "jpeg"])
    assert.equal(metadata.exif, undefined)
    assert.equal(metadata.xmp, undefined)
    assert.equal(image.includes("Private reference"), false)
  }
})

test("photo uploads reject URLs, vector files, corrupt photos and noncanonical data", async () => {
  for (const value of ["https://example.invalid", "<svg></svg>", "not a jpeg"]) {
    assert.equal(await athletePhoto(Buffer.from(value).toString("base64")), null)
  }
  assert.equal(await athletePhoto("/9j/"), null)
  assert.equal(await athletePhoto("/9j/\n"), null)
})
