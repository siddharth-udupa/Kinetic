---
name: review
description: Reviews code changes in this repository for correctness, invariants, dead code, and convention compliance. Use before committing, before opening a PR, or when asked to review a diff.
---

# Review

You are reviewing code in the Strava clone monorepo. Work through this
checklist against the current diff or the named scope.

## 1. Establish scope

- Get the changed files: `git diff --name-only main...HEAD` for committed work, or
  `git status` / `git diff` for uncommitted changes.
- Read `ARCHITECTURE.md` §23 (file index) to find the relevant sections for the
  touched area, and the section the change lives in (§5–§16 as needed).

## 2. Run the gates

```bash
pnpm lint                                  # biome lint — the real linter; must pass
pnpm --filter web exec tsc --noEmit       # typecheck web
pnpm --filter mobile exec tsc --noEmit    # typecheck mobile
```

- `pnpm lint` runs biome **lint only** (no format pass; 2-space, no trailing
  semicolons, double quotes). There is also an unused `eslint.config.mjs` in
  `apps/web` — biome is the gate, not eslint.
- There is no test suite (`pnpm test` exits 1). Do not demand new tests for a
  review, but flag any changed logic that clearly warrants one.

## 3. Review checklist

### Invariants (`ARCHITECTURE.md` §20 — highest-value section)

- [ ] Integer metres/seconds storage; conversions for display only.
- [ ] Write-time `userId` from session, never from body/query.
- [ ] Normalizers return `NormalizedActivityData` via the `to*` coercion helpers;
      no `NaN`/`Invalid Date` reaches Postgres.
- [ ] Only `ZodError`/`NormalizationError` → 400; anything else rethrow → 500.
- [ ] Stats/streams from raw points; only the polyline simplified.
- [ ] Activity + streams in one transaction.
- [ ] Polyline is Google Encoded Polyline v1, precision 1e-5.
- [ ] Vector sources: `tileSize` absent; MBTiles rows TMS, clients ask XYZ.

### Dead code and drift

- [ ] No newly unused exports, dead branches, or commented-out code left behind.
- [ ] No leftover legacy/duplicate paths (old query helpers, duplicated normalizers,
      superseded code paths).

### Conventions

- [ ] No hex/`rgb()`/`hsl()`/`color-mix()` literals, no raw Tailwind palette
      classes in components — named tokens from `packages/shared/theme.css`.
- [ ] Mobile code follows Expo SDK 57 exact-version docs before use.
- [ ] `packages/*` still ship raw TypeScript (no build step added).

### Docs sync

- [ ] `ARCHITECTURE.md` updated when structure or invariants changed; `ROADMAP.md`
      when scope changed.

## 4. Report

Summarise findings by severity (blocker / should-fix / nit), each with
`file:line`, and end with a verdict: **ready**, **ready with nits**, or **not
ready**.

---

Usage: invoke with the diff or scope (`/review`, "review my changes", "review the packages/ fixes").
