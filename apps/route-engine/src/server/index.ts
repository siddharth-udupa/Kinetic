import { createServer } from "node:http"
import { constants } from "node:zlib"
import compression from "compression"
import express from "express"
import { errorHandler } from "./error-handler.js"
import { health } from "./health.js"
import { loop } from "./loop.js"
import { path } from "./path.js"
import { requestIdMiddleware } from "./request-id.js"

export function buildServer() {
  const app = express()

  app.disable("x-powered-by")
  // All engine responses are no-store. Avoid hashing the encoded routes.
  app.disable("etag")

  // Set the id before body parsing, so a malformed body still has one.
  app.use(requestIdMiddleware)

  const json = express.json({ limit: "256kb" })
  // Keep small replies plain and favor fast compression for live previews.
  const compress = compression({
    threshold: 1024,
    level: 1,
    memLevel: 7,
    brotli: { params: { [constants.BROTLI_PARAM_QUALITY]: 3 } },
  })

  app.get("/health", health)
  app.post("/loop", json, compress, loop)
  app.post("/path", json, compress, path)

  app.use((_request, response) => {
    response.status(404).json({ error: "Not found" })
  })

  app.use(errorHandler)

  // Reuse connections across editor requests. Receipt limits apply to the
  // incoming request only, leaving the full search budget after upload.
  return createServer({
    keepAliveTimeout: 15_000,
    headersTimeout: 10_000,
    requestTimeout: 30_000,
    connectionsCheckingInterval: 5_000,
  }, app)
}
