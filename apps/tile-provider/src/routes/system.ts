import { brotliCompressSync, constants, gzipSync } from "node:zlib"
import type { MbtilesMetadata } from "@repo/tiles"
import type { Cpeak, Handler } from "cpeak"
import Negotiator from "negotiator"
import { matchesIfNoneMatch } from "../cache.js"

export function systemRoutes(app: Cpeak, metadata: MbtilesMetadata, version: string) {
  // The open tileset is immutable until restart. Do all serialization and
  // compression once before listen, with no tile buffers retained here.
  const { format, minzoom, maxzoom } = metadata
  const status = Buffer.from(JSON.stringify({ status: "ok", format, minzoom, maxzoom }))
  const identity = Buffer.from(JSON.stringify(metadata))
  // All encodings represent the same JSON, so share a weak validator.
  const etag = `"${version}-metadata"`
  const compressed = identity.length >= 1024 && {
    br: brotliCompressSync(identity, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } }),
    gzip: gzipSync(identity),
  }

  const health: Handler = (_request, response) => {
    response.setHeader("cache-control", "no-store")
    response.setHeader("content-type", "application/json")
    response.end(status)
  }

  const serveMetadata: Handler = (request, response) => {
    response.setHeader("cache-control", "public, no-cache")
    response.setHeader("etag", `W/${etag}`)
    if (compressed) response.setHeader("vary", "Accept-Encoding")
    if (matchesIfNoneMatch(request.headers["if-none-match"], etag)) {
      response.status(304).end()
      return
    }

    response.setHeader("content-type", "application/json")
    if (compressed && request.headers["accept-encoding"]) {
      const encoding = new Negotiator(request).encoding(["br", "gzip", "identity"])
      if (encoding === "br" || encoding === "gzip") {
        response.setHeader("content-encoding", encoding)
        response.end(compressed[encoding])
        return
      }
    }
    response.end(identity)
  }

  app.route("get", "/health", health)
  app.route("get", "/metadata", serveMetadata)
}
