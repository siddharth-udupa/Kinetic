export type ValhallaErrorCode =
  | "timeout"
  | "unreachable"
  | "http"
  | "invalid_response"

export class ValhallaError extends Error {
  readonly code: ValhallaErrorCode
  readonly requestId: string
  readonly statusCode?: number
  readonly body?: unknown

  /** Both planners distinguish an unroutable location from a service fault. */
  get rejection() {
    if (this.code !== "http" || this.statusCode !== 400 || !this.body ||
      typeof this.body !== "object" || !("error_code" in this.body)) return undefined

    switch (this.body.error_code) {
      case 171: return "no_access"
      case 154: return "too_long"
      case 170:
      case 441:
      case 442: return "disconnected"
      default: return undefined
    }
  }

  constructor(
    message: string,
    options: {
      code: ValhallaErrorCode
      requestId: string
      statusCode?: number
      body?: unknown
      cause?: unknown
    }
  ) {
    super(message)
    if (options.cause !== undefined) {
      Object.defineProperty(this, "cause", {
        value: options.cause,
        configurable: true,
        writable: true,
      })
    }
    this.name = "ValhallaError"
    this.code = options.code
    this.requestId = options.requestId
    this.statusCode = options.statusCode
    this.body = options.body
  }
}
