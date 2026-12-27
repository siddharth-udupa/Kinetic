/** Read a bounded JSON body, including streamed or compressed responses.
 * Invalid or oversized input fails schema validation. Transport errors propagate.
 */
export async function readJson(input: Request | Response, limit = 16_384): Promise<unknown> {
  if (!input.body) return null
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
        await reader.cancel()
        return null
      }
      text += decoder.decode(value, { stream: true })
    }
  } finally {
    reader.releaseLock()
  }
  try {
    return JSON.parse(text + decoder.decode())
  } catch (error) {
    if (error instanceof SyntaxError) return null
    throw error
  }
}
