import type { MbtilesDb, MbtilesMetadata } from "@repo/tiles"
import { ZodError } from "@repo/validation"
import cpeak, { cors, type Cpeak, type Handler } from "cpeak"
import { archiveRoute } from "./routes/archive.js"
import { systemRoutes } from "./routes/system.js"
import { tileRoutes } from "./routes/tiles.js"

export type Tileset = {
  db: MbtilesDb
  metadata: MbtilesMetadata
  /** Fingerprint of the open tileset, so ETags change when the file is replaced. */
  version: string
}

/**
 * Cpeak signals an HTTP failure with a `status` on the thrown value:
 * `throw { status: 404 }`. A plain `Error` carries no status.
 */
function statusOf(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null) return undefined
  const { status } = error as { status?: unknown }
  return typeof status === "number" ? status : undefined
}

function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message
  if (typeof error === "object" && error !== null) {
    const { message } = error as { message?: unknown }
    if (typeof message === "string") return message
  }
  return "Unknown error"
}

/**
 * Assembles the HTTP layer around an open tileset. Cpeak has no plugins, so route
 * modules are plain functions that register themselves on the app. Each annotates
 * its handler `Handler` because Cpeak types one as a union.
 */
type ServerOptions = { tileset: Tileset; archivePath: string } | { tileset?: Tileset; u3: Handler }

export function buildServer(options: ServerOptions): Cpeak {
  const app = cpeak()

  // Reuse sockets across bursts of map requests, but bound stalled reads
  // and writes. These GET endpoints have no uploads.
  app.server.keepAliveTimeout = 10_000
  app.server.headersTimeout = 10_000
  app.server.requestTimeout = 15_000
  app.server.setTimeout(30_000)

  app.beforeEach(cors({ exposedHeaders: ["ETag", "Content-Range", "Accept-Ranges"] }))

  app.handleErr((error, _request, response) => {
    // Cpeak drops the socket once bytes are out, so there is no response left.
    if (response.headersSent) return

    if (error instanceof ZodError) {
      return response
        .status(400)
        .json({ error: "Invalid tile coordinate", issues: error.issues })
    }

    console.error(error)

    const status = statusOf(error)
    if (status !== undefined && status < 500) {
      return response.status(status).json({ error: messageOf(error) })
    }
    return response.status(500).json({ error: "Internal server error" })
  })

  if ("u3" in options) app.route("get", "/south-india.pmtiles", options.u3)
  else archiveRoute(app, options.archivePath)

  if (options.tileset) {
    const { db, metadata, version } = options.tileset
    tileRoutes(app, { db, version })
    systemRoutes(app, metadata, version)
  } else {
    const health: Handler = (_request, response) => response.json({ status: "ok", source: "u3" })
    app.route("get", "/health", health)
  }

  return app
}
