function formatIssue(issue: unknown): string[] {
  if (!issue || typeof issue !== "object" || !("message" in issue) ||
      typeof issue.message !== "string" || !issue.message.trim()) return []

  const field = "path" in issue && Array.isArray(issue.path)
    ? issue.path
        .filter((part: unknown) => typeof part === "string" || typeof part === "number")
        .join(" > ")
    : ""

  return [field ? `${field} — ${issue.message}` : issue.message]
}

export function formatUploadError(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== "object") return fallback

  if ("detailedError" in payload) {
    const details = payload.detailedError
    if (typeof details === "string" && details.trim()) return details
    if (Array.isArray(details)) {
      const messages = details.flatMap(formatIssue)
      if (messages.length > 0) return messages.join("\n")
    }
  }

  if (!("error" in payload) || typeof payload.error !== "string" || !payload.error.trim()) return fallback
  if (payload.error.startsWith("Invalid GPX file:")) {
    return "We couldn’t read a GPS track from this file. Export the activity as GPX and try again."
  }
  return payload.error
}
