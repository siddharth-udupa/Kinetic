---
name: review
description: Review Kinetic changes for regressions, data integrity, cross-platform behavior and repository conventions. Use for a diff, branch or named scope, before committing or before opening a PR.
---

# Review

## Establish the baseline

- Honor the requested base, paths and exclusions. For a branch review, use
  `git diff --name-status --find-renames main...HEAD` and inspect the patch.
  Check `git status --short`, `git diff --cached`, `git diff` and relevant
  untracked files for local work. Distinguish committed and pending changes.
- For changed packages only, select the `packages/<name>` directories touched
  in that scope, including removals. Follow exports to actual consumers in
  `apps/web` and `apps/mobile`. Read adjacent code as needed to verify impact.
- Read applicable `AGENTS.md`, `ARCHITECTURE.md` §20 (invariants), §23 (file
  index) and the relevant subsystem sections. Compare delivered scope with
  `ROADMAP.md`. Use the code to resolve doc drift. Distinguish proposals
  from requirements and existing bugs from regressions. Keep a review
  read-only unless the user also requests edits.

## Run checks

From the repository root, record the outcome of each command.

```sh
pnpm lint
pnpm --filter web exec tsc --noEmit
pnpm --filter mobile exec tsc --noEmit
pnpm test
```

Biome runs lint only. The root test script uses the route engine's `tsx`
loader for its own suites, shared route edits and web navigation. Check
package scripts and test files for coverage outside that command. For changes
to route editing, routing or their shared contracts, also typecheck the engine.

```sh
pnpm --filter route-engine typecheck
```

Keep failed checks, unavailable tooling and placeholders distinct. Prefer
isolated fixtures for reproductions. Follow the local database instructions
in `AGENTS.md` for any authorized database work.

## Trace the affected behavior

- **Shared data** — Compare schemas, coercions, inferred types, consumers,
  migration SQL and stored records. Check existing data still decodes and
  packages still ship raw TypeScript. Store integer metres and seconds.
- **Activities and maps** — Verify `NormalizedActivityData` uses the `to*`
  helpers, valid dates and finite numbers. Convert coordinates once. Compute
  stats and streams from raw points, simplify only display geometry and
  write activities with streams atomically. Check Google polyline v1 at
  1e-5, absent vector `tileSize` and XYZ to TMS via `toStorageRow(y, z)`.
- **Web and persistence** — Scope reads and writes to the session. Reject
  any use of a body or query parameter as the source of write-time `userId`.
  Check input and upstream response validation, private caching, retries,
  competing revisions and cursor ordering. Preserve unexpected server errors
  as 500. Only `ZodError` and `NormalizationError` should map to 400.
- **Interactive flows** — Compare both clients through edit, undo, save,
  reopen and delete. Try delayed responses, failures, navigation and account
  changes. Check that displayed data and writes refer to the same revision.
  Check keyboard, touch, focus and gesture cancellation where relevant.
- **Mobile** — Verify platform assumptions against the installed versions
  and [Expo SDK 57](https://docs.expo.dev/versions/v57.0.0/). Check
  `ActionModal`, safe areas, Android Back and unmount/background behavior.
  Recorder fixes must commit to active session storage before notifying
  listeners. Keep distance calculations out of the hook.
- **Conventions and drift** — Check named tokens from `packages/shared/theme.css`,
  their native counterparts in `packages/shared/src/colors.ts` and shared
  branding. Flag new raw palette classes or color literals in components.
  Look for unused exports, dead branches, superseded paths, commented-out
  code and architecture or roadmap claims that drifted.

## Report

Lead with actionable findings ordered by **blocker**, **should-fix**, then
**nit**. Anchor each in a changed `file:line`, give the trigger, observed or
deduced impact, and a focused correction or regression check. Group both
clients under one finding when they share a cause. Separate open questions
from confirmed defects. If there are no findings, say so.

Summarize scope, checks and meaningful untested cases. End with **ready**,
**ready with nits** or **not ready**, based on the actual findings and checks.
