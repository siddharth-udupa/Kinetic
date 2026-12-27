export function matchesIfNoneMatch(header: string | undefined, etag: string): boolean {
  if (!header) return false
  if (header === etag || header.trim() === "*") return true

  // Entity tags are quoted and can themselves contain commas.
  const tags = header.match(/(?:W\/)?"[^"]*"/g)
  return tags?.some((tag) => tag === etag || tag === `W/${etag}`) ?? false
}
