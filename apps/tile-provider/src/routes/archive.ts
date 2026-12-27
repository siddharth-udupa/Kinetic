import { open } from "node:fs/promises"
import { pipeline } from "node:stream/promises"
import type { Cpeak, Handler } from "cpeak"

export function archiveRoute(app: Cpeak, path: string) {
  const getArchive: Handler = async (request, response) => {
    const file = await open(path, "r").catch(error => {
      if (error.code === "ENOENT") return null
      throw error
    })
    if (!file) return response.status(404).end()

    try {
      const { size, mtimeMs } = await file.stat()
      response.setHeader("accept-ranges", "bytes")
      response.setHeader("etag", `"${size}-${mtimeMs}"`)
      response.setHeader("content-type", "application/vnd.pmtiles")

      // PMTiles reads one contiguous range per request, including its header.
      const range = request.headers.range
      let start = 0
      let end = size - 1
      if (range) {
        const match = /^bytes=(\d*)-(\d*)$/i.exec(range)
        if (match?.[1]) {
          start = Number(match[1])
          if (match[2]) end = Math.min(end, Number(match[2]))
        } else if (match?.[2]) {
          start = Math.max(0, size - Number(match[2]))
        } else {
          start = size
        }
        if (start > end) {
          response.setHeader("content-range", `bytes */${size}`)
          return response.status(416).end()
        }
        response.status(206)
        response.setHeader("content-range", `bytes ${start}-${end}/${size}`)
      }
      response.setHeader("content-length", end - start + 1)
      await pipeline(file.createReadStream({ start, end }), response)
    } finally {
      await file.close()
    }
  }

  app.route("get", "/south-india.pmtiles", getArchive)
}
