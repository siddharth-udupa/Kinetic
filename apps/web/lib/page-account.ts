// The header can veto a stale tab's request. Only the session identifies the owner.
// Native clients share these endpoints and can omit the header.
export const PAGE_ACCOUNT = "x-page-account"
export const ACCOUNT_CHANGED = "Account changed. Sign back in to the original account to continue."

export function checkPageAccount(request: Request, sessionUserId: string) {
  const expected = request.headers.get(PAGE_ACCOUNT)
  if (expected !== null && expected !== sessionUserId) {
    return Response.json({ error: ACCOUNT_CHANGED }, { status: 403 })
  }
}

export async function patchAccount(
  accountId: string,
  url: "/api/preferences" | "/api/user",
  body: unknown,
  fallback: string,
): Promise<string | null> {
  try {
    const response = await fetch(url, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", [PAGE_ACCOUNT]: accountId },
      body: JSON.stringify(body),
    })
    if (response.ok) return null
    const payload = await response.json().catch(() => null)
    return typeof payload?.error === "string" ? payload.error : fallback
  } catch {
    return fallback
  }
}
