# Create a route

Route planning for ROADMAP §8 · Web and native app

## What a successful first minute looks like

A rider looking at a familiar neighbourhood opens Maps, chooses **Create a route** and taps the road outside the park. A start pin appears immediately. They tap the far side of a canal. The line follows the streets over a bridge and the distance appears. They prefer the next crossing, so they drag the line onto that bridge. A new point appears between the first two and the distance updates. Undo restores the first crossing instantly. The rider names the route, saves it privately and can open it again from Maps.

The primary test is whether someone can do this without a tutorial. Use Strava as a reference for the point-to-point workflow. Keep Kinetic's existing map, shell, typography, units and controls.

**Proposed first release.** Support Ride and Run, ordered points, automatic road routing, reshaping, undo/redo, return to start, private save and reopening. Saving is a proposed addition so a planned route survives the session. Keep the editor independently testable before adding storage. Defer freehand tracing, off-road straight lines, popularity data, elevation profiles, export, public sharing, navigation and recording. A pencil places points. Drawing a continuous stroke would require a separate map-matching interaction.

## Entry and layout

The existing web page at /maps delegates to MapsScreen. Add **Create a route** with a pencil icon beside **Plan a loop** in the closed top-left launcher. Use one surface with a divider and stack the actions when space is tight. Supporting text on wide screens reads “Choose points along the way”. Keep the existing loop panel, map picking and /maps?planner=1 unchanged. Hide the launcher during loop picking. Put **My routes** in the editor's back/menu area and expose it from Maps once saving ships.

Open /maps/routes/new in the same tab, carrying the current camera and map style in navigation state. Back returns to the previous map view. On direct entry fall back to the normal map defaults. Never require location permission. Use /maps/routes for the private list and /maps/routes/[id] to reopen a saved plan.

### Wide web

    Existing application header
    ┌────────────────────────────┬───────────────────────────────────────────┐
    │ ‹ Maps       Untitled route│  [↖ Select   ✎ Add point] [Undo Redo]    │
    │ [ Ride      ▾ ]            │                                    [+]    │
    │                            │              2 ━━━━━┓              [−]    │
    │ 8.42 km       32 min est.  │              ┃      ┗━━━━ Finish   [Fit]  │
    │                            │       ┏━━━━━━┛                            │
    │ ● Start             0 km   │       ┃                                   │
    │ ② Point 2        3.10 km   │     Start                                 │
    │ ⚑ Finish         8.42 km   │                                           │
    │ + Return to start          │                                           │
    │                            │                                           │
    │ [       Save route       ] │             Map attribution               │
    └────────────────────────────┴───────────────────────────────────────────┘

- Fill the remaining viewport below the shell. Reserve about 320 px for a left rail and give all remaining width to the map. Scroll only the point list. Keep Save reachable and the active tool visible. Anchor map controls opposite the editing tools. Reserve clear space for attribution.
- Make the ordered list double as the map legend. Each row mirrors its pin, shows cumulative distance and highlights its corresponding section on focus. Selecting a row reveals the point if obscured. Avoid automatic camera changes after every edit. Fit is explicit.
- Use Geist Sans, left-aligned 14–16 px labels, 24 px tabular distance and a quieter time estimate. Use existing shared surface, line, ink, ink-secondary, accent, on-accent, focus-ring and danger-text tokens. Give the route a contrasting casing and sparse directional arrows. Distinguish start, intermediate and finish by shape and text. Test both map styles independently of shell theme.
- The map is the editing surface. Keep one compact tool strip, one summary and one save action. A floating stats card would cover the very roads people need to select. Avoid persistent instruction overlays, success toasts on each point and duplicate controls.

### Narrow web

Switch to a sheet when the rail would leave less than 560 px of map. Place Back, the route title and Save in a compact header. Keep Select, Add point and history controls above the sheet. Collapse to a distance/time row and current instruction, expand halfway for the list, expand fully for naming and errors. Provide a labelled expand button alongside dragging. Respect safe areas, the on-screen keyboard and attribution. Recalculate visible map padding on resize. Test at 320 px wide and in landscape. Move secondary actions into a menu before shrinking tap targets.

## Editing contract

| Intent | Behaviour and feedback |
| --- | --- |
| Begin | Default to Add point and show “Tap a road to start”. Show dashes for unknown totals. With one provisional pin say “Choose the next point”. Resolve both pins together on the second tap. |
| Extend | A deliberate click or tap on empty map space appends a point. The old finish becomes numbered. A pan, pinch, double-click zoom or tap on a control never appends. Suppress the release click following a drag. |
| Inspect | The pointer selects without appending. Blank space clears selection. In either tool, pins take precedence over the route, then the map. Show a plus handle on line hover or tap. |
| Reshape | Drag the plus handle to insert between that leg's endpoints. A click opens “Insert point” for a drag-free alternative. At overlapping legs offer the matching point pairs in order. A selection alone never changes the route. |
| Move | Drag a pin with a visible target under the pointer, or choose Move and tap a destination. Suspend map pan only while dragging a handle. Escape, pointer cancellation or lost capture restores the original position and gestures. |
| Remove or reorder | A row menu offers Move up, Move down and Remove. Reconnect neighbours, relabel and recompute. With one point left return to the starting state. Prevent consecutive duplicates, including points snapped to the same place. |
| Close | Return to start appends a linked endpoint and requests a real return path. Moving the start moves both ends. Use a combined start/finish symbol. Disable repeat closure and offer Reopen to remove the link before extending. |
| Change activity | Select Ride or Run without replacing the route. Keep the routing profile with the geometry. Apply the selected activity on the next waypoint edit. |
| Recover | Undo and Redo cover one complete gesture each, including closure and Clear. Bound history initially to 50 edits and share immutable geometry. New edits clear redo. Confirm Clear when multiple points exist. |
| Finish | Enable Save only for a current, connected result with positive distance. Explain disabled states beside the action. Ask for a trimmed name on first save, allow rename later and keep the draft on failure. |

Provide keyboard-accessible tools with visible focus, descriptive names and 44 px minimum touch areas. Arrow keys pan the focused map beneath a centre target. Enter places or moves a point there. Provide Insert after from the list, plus editable coordinate fields as a nonvisual alternative. Support Escape and platform Undo/Redo outside text inputs. Announce completed totals and actionable failures through a polite status region. Respect reduced motion. Keep focus on the edited row after list changes.

## What counts as connected

The self-hosted Valhalla graph determines which roads and paths the selected sport can use. Visible tile features are only a visual guide. A line crossing another road at a different level is not an intersection. The result depends on graph coverage and freshness and cannot guarantee current conditions.

1. Retain ordered point IDs and requested coordinates separately from snapped coordinates. Validate finite ranges and reject adjacent duplicates. Allow revisiting a previous point after a detour.
2. Use the existing route-engine Valhalla /route client with bicycle or pedestrian costing. Send the ordered points together, with leg boundaries at each stop. Verify the deployed graph's location limits, snapping controls, access restrictions and turn behaviour before fixing the contract. Specifically test whether intermediate stops introduce unintended reversals. Evaluate through points for shaping if needed, with a reliable way to associate geometry back to each point.
3. Begin with a proposed 30 m maximum displacement. Enforce it against the returned geometry even when the engine finds a more distant candidate. Mark the actual snapped position and show a short offset indicator for noticeable moves. On parallel roads let users zoom, reposition or add a shaping point. Never guess a bridge from screen proximity.
4. Validate expected leg count, finite summaries, nonempty decoded shapes and alignment of consecutive endpoints within precision tolerance. Reject gaps, invalid geometry and unsupported crossings such as ferries for this road-only release. Never bridge a gap with a straight segment. Deduplicate shared vertices when joining legs.
5. Decode native precision 1e-6 inside the engine and return Google encoded polylines at 1e-5. Keep full geometry for editing. Derive totals from engine summaries, convert to integer metres and seconds once and format via shared unit preferences. Check per-leg summary availability in the integration spike. Label time as an estimate.

### Feedback while routing

Show new pins immediately as hollow pending markers. Keep the last confirmed shape faint and label its figures “Previous route” until replaced. On a new route with no confirmed shape, show only pins. After 250 ms show “Finding a road…”. Replace pins, geometry and totals together. Save always refers to the current revision.

| Condition | Recovery |
| --- | --- |
| Snap too far | Highlight the affected point. “Move point 3 closer to a road.” Offer Move and Undo. |
| No connected path | “These points don't connect for Ride.” Identify the pair only if known. Offer Move, Remove or change activity. Keep all other points. |
| Outside graph | Show coverage guidance only when confirmed. A tile provider switch cannot extend routing coverage. |
| Offline, busy or timeout | Keep the draft editable and show Retry. Reconnect using only the latest revision. Honour retry delays. |
| Tiles fail | Preserve the list and totals. Offer map reload and prevent blind placement until the map is usable. |
| Session expires | Keep the in-memory draft through reauthentication where possible. Resume only for the same account. |
| Save conflict | Keep local edits. Offer reload with confirmation or save a copy. Never overwrite a newer revision silently. |

## Service boundaries and data

- **Client** owns ordered intent, selection, history, viewport and request revision. Separate these from confirmed geometry and save status. Share platform-neutral edit rules, validation and fixtures across web and native. Keep MapLibre event handling and rendering platform-specific.
- **Next.js** authenticates previews at POST /api/routes/preview and validates both directions with shared schemas. Follow the existing loop proxy's request ID pattern. Pass cancellation and a short deadline downstream. Keep the engine internal. Avoid public routing fallbacks.
- **Route engine** adds POST /path alongside /loop. Reuse the Valhalla client, guards and geometry helpers. Skip loop candidate generation, repair and scoring. Input includes ordered IDs and coordinates, profile and closure intent. Output includes corresponding snapped points, ordered leg shapes and summaries, totals, graph version when available and a request ID. Keep revision checks local to the caller.
- **Limits** start at 20 points including closure and a 100 km route, subject to the lower deployed profile limits. Verify both before rollout. Bound body size, coordinate count, response size and concurrent requests. Show limits before accepting an extra point. Reject overlong routes with guidance to shorten them.
- **Errors** distinguish invalid input (400), unauthenticated (401), missing or inaccessible plan (404), stale version (409), unroutable input (422), throttling (429), engine failure (502) and deadline (504). Preserve unexpected server bugs as 500. Return stable reasons and affected IDs where available. Exclude coordinates and names from telemetry.

### Proposed private storage milestone

Create a separate planned-route record in the shared database package. Store ID, session-derived owner, name, profile, ordered requested and snapped points, closure, validated geometry and summaries, routing version, revision and timestamps. Keep points and geometry in one atomic snapshot with a versioned schema. Index owner and last update. A plan contributes nothing to activity history, streams or achievements.

Use authenticated create/list, read/update and delete operations under /api/routes. Scope every query by session owner. Paginate summaries without full geometry. Confirm deletion by name. Use a per-create idempotency key and revision checks on updates. Persist only server-verified results. Recompute on save from intent, comparing to the reviewed preview. If the path changes, show the revised line and require confirmation. Reopen the saved snapshot without rerouting until an edit occurs.

Keep unsaved drafts in memory initially. Warn on dirty in-app navigation and use browser unload protection where available. Explain that a tab crash can lose edits. Avoid persisting sensitive locations on shared devices by default. Evaluate account-scoped recovery separately if testing shows frequent loss.

## Latency and bottlenecks

These are acceptance targets for measurement, not current benchmarks.

| Measure | Initial target | How to keep interaction responsive |
| --- | --- | --- |
| Input to pin feedback | p95 under 50 ms | Update locally, isolate the map from list rerenders and update the dragged marker once per animation frame. |
| Warm two-point edit to visible route | p50 under 300 ms, p95 under 900 ms on regional broadband | One request after a committed edit. No routing on hover or pointer movement. Coalesce rapid taps for up to 120 ms. |
| Warm 20-point edit | p95 under 2 s | Measure full-route cost first. Keep a bounded session cache of exact ordered drafts for Undo and Redo. |
| Slow network or overload | End waiting within 5 s for preview | Start with 3 s engine, 4 s proxy and 5 s client deadlines. Bound queues, propagate disconnects where supported and offer explicit retry. |
| Pan and drag | Aim for 60 fps on desktop and at least 30 fps on representative phones | Reuse one map instance. Update route sources without reloading tiles or styles. Separate visible and hit-test line widths. |

- Increase the revision on every edit, undo, clear and profile change. Cancel superseded calls, keep at most one active preview per editor and queue only the newest intent. Ignore stale successes, failures and timeout handlers, even when cancellation fails. Never let an older result re-enable Save.
- Cache only successful results in memory by exact ordered coordinates, profile, closure, options and graph version. Clear on sign-out or graph change. Bound by bytes as well as entry count. Avoid shared caches of private locations.
- Full rerouting preserves context at junctions. If long drafts miss budget, profile Valhalla before introducing leg reuse. Trial adjacent-leg previews only if join continuity, turn restrictions and parity with the full result are proven. Always confirm the complete path before saving.
- Measure cold map startup, style changes, tile downloads, authentication, queue wait, engine time, payload transfer, decoding and first painted line separately. Keep route overlays through style reloads. Move decoding to a worker only if traces show main-thread stalls. Defer elevation queries entirely.
- Load-test simultaneous loop searches and interactive previews. Separate concurrency budgets so long searches cannot consume every slot. Check whether cancelled requests still occupy Valhalla workers. Track p50/p95, failed snaps, stale discards, timeouts, queue depth and save mismatches by point-count bucket and profile. Use synthetic routes for traces.

## Delivery and verification

1. **Prove routing first.** Run representative local graph fixtures for a bridge, divided road, one-way street, pedestrian shortcut, restricted road, disconnected area, close parallel roads and an out-and-back. Confirm snapping, shape precision, leg boundaries, limits and warm/cold timings. Resolve any invalid joins before building on the response.
2. **Define contracts and backend.** Add shared schemas, fixtures, engine path and authenticated preview. Test malformed inputs, invalid upstream shapes, cancellation, rate limits, missing graph and deadlines. Retain existing loop regression coverage.
3. **Build the web interaction.** Deliver entry, editor layout and the two-point journey first. Add insertion, dragging, list alternatives, closure, history, error recovery and responsive layouts. Test delayed responses in reverse order, quick undo during routing, style switching, denied location and no accidental points while panning.
4. **Complete private saving.** Add storage, owner checks, list, reopen, edit and delete. Test duplicate submits, stale tabs, cross-account access, changed graph and interrupted saves. Verify no activity records are created.
5. **Polish and release web.** Test at 320, 390, 768 and 1440 px in both themes, keyboard only, touch, reduced motion and screen reader. Ask five first-time users to plan a crossing, change it and undo. Target four completing unaided within a minute before saving. Measure under throttled mobile data and concurrent loop load. Gate entry and deep links together for rollback. Run lint, both typechecks, focused tests and the repository review before commit. Update architecture and roadmap only when delivered.
6. **Native editor and library.** Open **Create route** or **My routes** from Maps. Choose **Add** and tap a road to place each point. The start pin appears on the first tap. The bottom panel keeps **My routes** and **Save** below the editing tools. In **Edit**, tap a pin for options, hold and drag it to move it, or tap a line and then its new destination to reshape the route. Tapping empty space in Edit leaves the route unchanged. Use **Points** in either mode to move, insert, reorder and remove stops. The library and editor use the same private saves as web. Test sheet gestures against map pans, Android Back, iOS safe areas, background/resume during requests, connectivity loss and reopening a web-created plan on both platforms. Keep recording controls and location tracking independent.

**Web release gate.** A person can create, correct, save and reopen a route with a keyboard or touch. Every solid segment comes from a validated current route. Failed edits never destroy the last good result. Existing loop generation remains available.
