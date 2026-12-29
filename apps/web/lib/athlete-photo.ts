import { MAX_PHOTO_BYTES } from "@repo/validation"
import sharp from "sharp"

// An upload is always decoded locally and re-encoded, never used as a URL.
// Restrict the decoder before handing it untrusted input, especially SVG.
function isRaster(data: Buffer) {
  return (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff)
    || data.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))
    || (data.toString("latin1", 0, 4) === "RIFF" && data.toString("latin1", 8, 12) === "WEBP")
}

export async function athletePhoto(encoded: string) {
  const data = Buffer.from(encoded, "base64")
  if (data.length > MAX_PHOTO_BYTES || !isRaster(data) || data.toString("base64") !== encoded) return null
  const image = sharp(data, { limitInputPixels: 25_000_000, failOn: "warning" })
  try {
    const metadata = await image.metadata()
    if ((metadata.pages ?? 1) !== 1 || !["jpeg", "png", "webp"].includes(metadata.format)) return null
    // Auto-orient before the square crop. Sharp strips EXIF, XMP and GPS by
    // default. Don't use keepMetadata or return the original bytes.
    const buffer = await image.autoOrient().resize(224, 224, { fit: "cover" })
      .jpeg({ quality: 82 }).toBuffer()
    return `data:image/jpeg;base64,${buffer.toString("base64")}`
  } catch (error) {
    // Input decoding failures are expected. Let infrastructure errors propagate.
    if (error instanceof Error && /input (?:buffer|image)|corrupt|invalid (?:image|jpeg)|premature end|truncated|read error|VipsJpeg|libspng|pngload|webpload/i.test(error.message)) return null
    throw error
  }
}
