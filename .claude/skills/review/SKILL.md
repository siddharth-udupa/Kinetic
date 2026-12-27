---
name: review
description: Review Kinetic code for bugs, regressions, data integrity, security, wasteful API calls, caching opportunities, database and runtime performance, dead code, duplicated logic, maintainability, cross-platform behavior and repository conventions. Use for a diff, branch, commit, package, directory, subsystem or full repository audit, before committing or opening a PR.
---

# Review

Conduct an evidence-driven engineering review. Prioritize correctness,
security, data integrity, performance, operational cost and maintainability
over stylistic preferences.

Treat passing lint, type checking and tests as necessary but insufficient
evidence of correctness.

## 1. Establish the baseline

- Honor the requested base, paths, scope and exclusions.
- For a branch review, use `git diff --name-status --find-renames main...HEAD`
  and inspect the patch.
- For local work, inspect `git status --short`, `git diff --cached`,
  `git diff` and relevant untracked files.
- Distinguish committed changes from pending changes.
- For a directory, package or repository audit, inspect existing code
  within the requested scope, not only recently changed files.
- For changed packages, identify the `packages/<name>` directories
  touched by the changes, including removals. Follow exports to actual
  consumers in `apps/web` and `apps/mobile`.
- Read applicable `AGENTS.md`, `docs/ARCHITECTURE.md` §20 (invariants),
  §23 (file index) and relevant subsystem sections.
- Compare delivered scope with `docs/ROADMAP.md`. Use the code to resolve
  documentation drift.
- Distinguish proposals from requirements, existing defects from
  regressions, and intentional tradeoffs from accidental complexity.
- Keep the review read-only unless the user also requests edits.

## 2. Run checks

From the repository root, record the outcome of each applicable command.

```sh
pnpm lint
pnpm --filter web exec tsc --noEmit
pnpm --filter mobile exec tsc --noEmit
pnpm test
```

Biome runs lint only. The root test script uses the route engine's `tsx`
loader for its own suites, shared route edits and web navigation.

Check package scripts and test files for coverage outside that command.

For changes to route editing, routing or their shared contracts,
also typecheck the engine.

```sh
pnpm --filter route-engine typecheck
```

- Distinguish passed, failed, skipped and unavailable checks.
- Investigate failures relevant to the reviewed scope.
- Prefer isolated fixtures for reproductions.
- Follow local database instructions in `AGENTS.md` for authorized
  database work.
- Do not claim runtime behavior was verified when only static analysis
  was performed.
- Avoid expensive, destructive or production-facing checks without
  explicit authorization.

## 3. Trace affected behavior

Follow important operations end to end whenever applicable:

- User interaction or scheduled task.
- Component, hook or service.
- State management and data fetching.
- API handler and authentication.
- Database queries or external services.
- Response transformation.
- Cache and state updates.
- Rendering and persistence.

Inspect callers, consumers, shared utilities and adjacent code.
Do not review isolated functions without understanding their usage.

Consider normal execution, repeated execution, concurrent execution,
failure, cancellation, navigation and account changes.

## 4. Review correctness and reliability

Look for:

- Incorrect business logic and violated invariants.
- Missing null, undefined, empty or malformed input handling.
- Off-by-one errors, incorrect ordering and boundary conditions.
- Incorrect units, conversions, timestamps and coordinate systems.
- Type assertions that hide unsafe assumptions.
- Race conditions, stale closures and outdated asynchronous responses.
- Lost updates, competing revisions and non-idempotent writes.
- Partial writes, missing transactions and inconsistent stored data.
- Unhandled promise rejections and swallowed errors.
- Incorrect fallback behavior or misleading success states.
- Missing timeouts, cancellation and cleanup.
- Memory leaks from subscriptions, timers, listeners or background tasks.
- Retries that amplify failures or duplicate side effects.
- Inconsistent behavior between web and mobile.

Trace a realistic trigger to its consequence before reporting a defect.

## 5. Review API and network efficiency

Inventory network calls along affected execution paths.

For significant endpoints, identify:

- What triggers the request.
- How frequently it executes.
- Whether equivalent requests are already in flight.
- Whether the required data is already available.
- Payload size and computational cost.
- What happens when the operation scales.

Look specifically for:

- Duplicate requests across components, hooks and services.
- Repeated fetching on mount, remount, navigation or re-render.
- Unstable effect dependencies that trigger unnecessary requests.
- N+1 requests and requests inside loops.
- Sequential request waterfalls that could safely run concurrently.
- Over-fetching fields, records or entire resources.
- Fetching entire collections when pagination or filtering is sufficient.
- Excessive polling and unnecessary background refetching.
- API calls on every keystroke, gesture or map movement.
- Missing debounce, throttle or request cancellation where appropriate.
- Multiple clients independently fetching identical data.
- Unnecessary network calls after successful mutations.
- Redundant serialization, compression, parsing or transformation.
- Excessive retry attempts and retry storms.
- Unnecessary calls to third-party, metered or rate-limited services.

Distinguish necessary fresh requests from genuinely redundant requests.

For each significant finding, explain the trigger, request count or
scaling behavior, and a focused alternative. Quantify savings only
when supported by code, profiling or explicit assumptions.

## 6. Review caching and request deduplication

Inspect existing caching before proposing new caching infrastructure.

Identify repeated reads or computations where results can safely
be reused:

- Client-side query and entity caches.
- Server-side application caches.
- HTTP caching and conditional requests.
- Request-scoped memoization.
- In-flight request deduplication.
- Derived statistics and expensive computations.
- External API responses.
- Static and rarely changing resources.

For each meaningful caching opportunity, determine:

- What should be cached.
- Which layer should own the cache.
- The cache key and relevant parameters.
- Whether data must be scoped to a user, session or tenant.
- Expected freshness and acceptable staleness.
- Expiration, invalidation and eviction strategy.
- Behavior after writes, deletes and account changes.
- Memory or storage overhead.
- Expected benefit compared with implementation complexity.

Check existing caches for:

- Incomplete or inconsistent cache keys.
- Cross-user data leakage.
- Stale data after mutations.
- Unbounded cache growth.
- Duplicate cache layers without meaningful benefit.
- Redundant refetching despite valid cached data.
- Cache stampedes and concurrent cache misses.
- Incorrect caching of errors or incomplete results.

Do not recommend caching everything. Do not introduce Redis or another
dependency when existing mechanisms are sufficient.

Never sacrifice correctness, authorization or required freshness merely
to reduce API calls.

## 7. Review database and persistence efficiency

Look for:

- N+1 database queries.
- Repeated reads of identical records.
- Unnecessary round trips.
- Missing pagination or unbounded queries.
- Selecting entire records when only a few fields are required.
- Unnecessary joins, queries and transactions.
- Filters and sorting that may require indexes.
- Large offsets or unstable cursor pagination.
- Repeated writes of unchanged data.
- Inefficient batch operations.
- Excessive database connections or poor connection lifecycle management.
- Unnecessary storage of duplicated or easily reusable data.
- Large records or payloads that increase database and network costs.
- Inconsistent schemas, migrations and existing stored records.

Inspect existing schema definitions, indexes and query patterns before
recommending changes.

Distinguish proven query problems from suspected bottlenecks requiring
query plans or profiling.

## 8. Review runtime performance and resource usage

Look for:

### Frontend and mobile

- Unnecessary component re-renders.
- Expensive computations during rendering.
- Unstable references that cause repeated work.
- State that is duplicated or unnecessarily synchronized.
- Excessive context updates or subscriptions.
- Large lists without appropriate virtualization.
- Unnecessary component remounts.
- Expensive synchronous operations blocking the main thread.
- Excessive bundle size or unnecessarily loaded dependencies.
- Repeated parsing or processing of activity data and map geometry.

### Backend and shared packages

- Repeated expensive computations.
- Avoidable nested loops or poor algorithmic complexity.
- Excessive memory allocation and copying.
- Loading large files or datasets fully into memory unnecessarily.
- Unbounded concurrency or background tasks.
- Blocking operations in latency-sensitive paths.
- Expensive work performed before validation or authorization.
- Work repeatedly performed that could be precomputed or reused.

Prioritize hot paths and realistic workloads. Do not recommend
memoization, parallelism or optimization without a credible benefit.

## 9. Review dead code and redundant implementations

Search for:

- Unused imports, variables, functions and components.
- Unused exports, types, utilities and hooks.
- Unreachable code and impossible branches.
- Unused API routes and services.
- Abandoned features and superseded implementations.
- Obsolete compatibility layers and feature flags.
- Commented-out code and temporary debugging logic.
- Unused dependencies, assets and configuration.
- Redundant wrappers and intermediary abstractions.

Before marking code as dead, verify references across relevant packages,
including:

- Dynamic imports.
- Framework file-based routing.
- Native platform entry points.
- Configuration and build scripts.
- Public package exports.
- Test utilities and generated references.

Do not treat a lack of direct text references as proof that code is unused.

## 10. Review duplication and maintainability

Look for duplicated behavior across files, packages and clients:

- Business logic and validation rules.
- API request handling.
- Authentication and authorization checks.
- Data normalization and unit conversions.
- State management and cache updates.
- Error handling.
- UI components and hooks.
- Database access patterns.
- Constants, types and schemas.

Check whether a suitable shared implementation already exists before
suggesting another abstraction.

Recommend consolidation when duplicated logic:

- Represents the same responsibility or invariant.
- Is likely to change together.
- Has already diverged between consumers.
- Causes inconsistent behavior or repeated maintenance.

Also look for:

- Overly complex functions and excessive nesting.
- Unnecessary abstraction layers.
- Poor separation of responsibilities.
- Circular dependencies.
- Inappropriate coupling across packages.
- Misleading names and inconsistent interfaces.
- Hardcoded values that should follow shared configuration.
- Unnecessary dependencies or architectural complexity.

Do not enforce DRY mechanically. Preserve intentional duplication
when abstraction would increase coupling or complexity.

## 11. Review security and privacy

Check:

- Authentication and authorization on every protected operation.
- Ownership validation for resource access and mutations.
- Cross-user and cross-account data isolation.
- Input and upstream response validation.
- Injection vulnerabilities and unsafe URL handling.
- Exposure of secrets, credentials and sensitive environment variables.
- Sensitive data in logs, error messages and client responses.
- Incorrect public caching of private data.
- Unsafe file handling and resource consumption.
- Missing limits on expensive or abuse-prone operations.
- Dependency and configuration risks relevant to the reviewed scope.

Do not assume that client-side validation or hidden UI controls provide
server-side security.

## 12. Verify Kinetic-specific invariants

### Shared data

- Compare schemas, coercions, inferred types, consumers, migration SQL
  and stored records.
- Check that existing data still decodes.
- Ensure packages still ship raw TypeScript.
- Store integer metres and seconds.

### Activities and maps

- Verify `NormalizedActivityData` uses the `to*` helpers, valid dates
  and finite numbers.
- Convert coordinates once.
- Compute stats and streams from raw points.
- Simplify only display geometry.
- Write activities with streams atomically.
- Check Google polyline v1 at 1e-5 precision.
- Check absent vector `tileSize`.
- Verify XYZ to TMS conversion through `toStorageRow(y, z)`.

### Web and persistence

- Scope reads and writes to the authenticated session.
- Reject any use of a body or query parameter as the source of
  write-time `userId`.
- Check input and upstream response validation, private caching,
  retries, competing revisions and cursor ordering.
- Preserve unexpected server errors as 500.
- Only `ZodError` and `NormalizationError` should map to 400.

### Interactive flows

- Compare both clients through edit, undo, save, reopen and delete.
- Consider delayed responses, failures, navigation and account changes.
- Verify that displayed data and writes refer to the same revision.
- Check keyboard, touch, focus and gesture cancellation where relevant.

### Mobile

- Verify platform assumptions against installed versions and
  [Expo SDK 57](https://docs.expo.dev/versions/v57.0.0/).
- Check `ActionModal`, safe areas, Android Back and unmount/background
  behavior.
- Recorder fixes must commit to active session storage before
  notifying listeners.
- Keep distance calculations out of the hook.

### Conventions and documentation

- Check named tokens from `packages/shared/theme.css`, their native
  counterparts in `packages/shared/src/colors.ts` and shared branding.
- Flag new raw palette classes or color literals in components.
- Check architecture and roadmap claims against actual implementation.

## 13. Review testing and observability

Check whether tests cover:

- Changed behavior and previously reported regressions.
- Invalid inputs and boundary conditions.
- Authentication, authorization and data isolation.
- Concurrent operations and stale responses.
- Network failures, retries and partial failures.
- Cache invalidation and duplicate request prevention.
- Persistence failures and migration compatibility.
- Cross-platform differences.

Identify tests that pass without meaningfully verifying behavior,
including excessive mocking and missing assertions.

Check whether important failures are observable through useful logs,
metrics or error reporting without exposing sensitive data.

Do not treat high coverage or passing tests as proof of correctness.

## 14. Validate findings

Before reporting each finding:

1. Identify the relevant file and line.
2. Verify the actual execution path and consumers.
3. Check existing safeguards, caches, utilities and tests.
4. Identify a realistic trigger.
5. Explain the user-facing, operational or maintenance impact.
6. Propose the smallest reasonable correction or verification step.

Classify findings as:

- Confirmed: demonstrated by code or reproduction.
- Likely: supported by a concrete execution path but not reproduced.
- Needs measurement: performance or cost concern requiring profiling.

Do not report speculative issues as confirmed defects.

Do not invent problems to increase the number of findings.

Group findings that share a root cause, including those affecting
both web and mobile.

## 15. Report

Lead with actionable findings ordered by severity:

- **Blocker**: Security vulnerability, data loss, significant correctness
  failure or regression that prevents safe release.
- **Should-fix**: Meaningful bug, reliability concern, performance
  bottleneck, resource waste or maintainability problem.
- **Nit**: Minor, actionable issue with limited impact.

For each finding include:

- Severity and category.
- Relevant `file:line` references.
- Evidence and confidence.
- Trigger and impact.
- Focused correction or regression check.

For performance and caching findings, include the affected operation,
current behavior, proposed behavior and expected benefit when supported.

For duplication and dead code findings, identify consumers and explain
why consolidation or removal is safe.

Separate pre-existing defects from regressions introduced by the
reviewed changes. Keep open questions and measurement opportunities
separate from confirmed defects.

Summarize:

- Reviewed scope.
- Findings by severity.
- Checks and their outcomes.
- Meaningful untested cases.
- Remaining risks.

If there are no actionable findings, say so.

End with one of the following, based on actual findings and checks:

- **Ready**
- **Ready with nits**
- **Not ready**