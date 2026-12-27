import { pipeline } from "node:stream/promises"
import { AwsClient } from "aws4fetch"
import type { Handler } from "cpeak"

export function u3Archive(config: NodeJS.ProcessEnv): Handler {
  const { Endpoint, Region, Access_Key_ID, Secret_Access_Key, U3_BUCKET } = config
  if (!Endpoint || !Region || !Access_Key_ID || !Secret_Access_Key || !U3_BUCKET) {
    throw new Error("Missing U3 configuration in the tile provider environment")
  }
  const url = new URL(`/${encodeURIComponent(U3_BUCKET)}/south-india.pmtiles`, Endpoint)
  if (url.protocol !== "https:") throw new Error("U3 requires HTTPS")
  const client = new AwsClient({
    service: "s3",
    region: Region,
    accessKeyId: Access_Key_ID,
    secretAccessKey: Secret_Access_Key,
    retries: 0,
  })

  return async (request, response) => {
    // Only sign bounded reads of the fixed archive. Never forward client credentials.
    const range = request.headers.range ?? ""
    const match = /^bytes=(\d+)-(\d+)$/.exec(range)
    const start = Number(match?.[1])
    const end = Number(match?.[2])
    if (!Number.isSafeInteger(end) || start > end || end - start >= 4 * 1024 * 1024) {
      return response.status(416).end()
    }

    const controller = new AbortController()
    response.once("close", () => controller.abort())
    const deadline = AbortSignal.timeout(20_000)
    try {
      const upstream = await client.fetch(url, {
        headers: { range },
        redirect: "error",
        signal: AbortSignal.any([controller.signal, deadline]),
      })
      const contentRange = upstream.headers.get("content-range")
      if (upstream.status !== 206 || !contentRange || !upstream.body) {
        await upstream.body?.cancel()
        if (upstream.status === 416 && contentRange) response.setHeader("content-range", contentRange)
        return response.status(upstream.status === 416 ? 416 : 502).end()
      }
      response.status(206)
      response.setHeader("accept-ranges", "bytes")
      response.setHeader("content-type", "application/vnd.pmtiles")
      response.setHeader("content-range", contentRange)
      response.setHeader("cache-control", "private, no-cache, no-transform")
      for (const key of ["content-length", "etag"]) {
        const value = upstream.headers.get(key)
        if (value) response.setHeader(key, value)
      }
      await pipeline(upstream.body, response)
    } catch {
      if (!response.destroyed && !response.headersSent) response.status(deadline.aborted ? 504 : 502).end()
    }
  }
}
