/** Returns null only for oversized input. Count actual bytes, including for chunked requests. */
export async function readLimitedBody(input: Request | Response, limit: number): Promise<string | null> {
  if (input instanceof Request && Number(input.headers.get("content-length")) > limit) return null
  if (!input.body) return ""
  const reader = input.body.getReader()
  const decoder = new TextDecoder()
  let text = ""
  let remaining = limit
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      remaining -= value.byteLength
      if (remaining < 0) {
        void reader.cancel().catch(() => {})
        return null
      }
      text += decoder.decode(value, { stream: true })
    }
  } finally {
    reader.releaseLock()
  }
  return text + decoder.decode()
}

/** Invalid or oversized input fails schema validation. Transport errors propagate. */
export async function readJson(input: Request | Response, limit = 16_384): Promise<unknown> {
  const text = await readLimitedBody(input, limit)
  if (text === null) return null
  try {
    return JSON.parse(text)
  } catch (error) {
    if (error instanceof SyntaxError) return null
    throw error
  }
}
