import type { NextFunction, Request, Response } from "express"
import { LoopError } from "../loop/index.js"
import { ValhallaError } from "../valhalla/index.js"
import { requestIdOf } from "./request-id.js"

export function errorHandler(
  error: unknown,
  _request: Request,
  response: Response,
  next: NextFunction
): void {
  if (response.destroyed) return
  if (response.headersSent) {
    next(error)
    return
  }

  // Request schema errors are handled at the endpoints. Only classify
  // express.json failures here, never an unrelated SyntaxError from our code.
  if (error instanceof Error && "type" in error) {
    switch (error.type) {
      case "entity.parse.failed":
      case "request.size.invalid":
        response.status(400).json({ error: "Invalid JSON body" })
        return
      case "entity.too.large":
        response.status(413).json({ error: "Request body too large" })
        return
      case "charset.unsupported":
      case "encoding.unsupported":
        response.status(415).json({ error: "Unsupported request encoding" })
        return
    }
  }

  if (error instanceof LoopError) {
    const requestId = requestIdOf(response)
    console.error(
      `[route-engine] ${requestId} ${error.code}: ${error.message}`
    )
    response.status(422).json({
      error: error.message,
      code: error.code,
      requestId,
    })
    return
  }

  if (error instanceof ValhallaError) {
    console.error(
      `[route-engine] ${error.requestId} ${error.code}: ${error.message}`
    )
    response.status(502).json({
      error: "Routing unavailable. Try again.",
      code: error.code,
      requestId: error.requestId,
    })
    return
  }

  console.error(`[route-engine] ${requestIdOf(response)} unexpected failure`, error)
  response.status(500).json({ error: "Internal server error" })
}
