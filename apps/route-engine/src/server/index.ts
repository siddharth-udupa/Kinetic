import { createServer } from "node:http"
import app from "../app.js"

export function buildServer() {
  // Reuse connections across editor requests. Receipt limits apply to the
  // incoming request only, leaving the full search budget after upload.
  return createServer({
    keepAliveTimeout: 15_000,
    headersTimeout: 10_000,
    requestTimeout: 30_000,
    connectionsCheckingInterval: 5_000,
  }, app)
}
