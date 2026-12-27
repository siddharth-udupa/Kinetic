import { constants } from "node:zlib"
import compression from "compression"
import express from "express"
import { errorHandler } from "./server/error-handler.js"
import { health } from "./server/health.js"
import { loop } from "./server/loop.js"
import { path } from "./server/path.js"
import { requestIdMiddleware } from "./server/request-id.js"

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

// Vercel's Express preset requires an entrypoint that imports `express`
// directly and default-exports the app. Local development boots through
// `src/index.ts` and wraps this app in an http server.
export default app
