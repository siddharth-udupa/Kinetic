---
title: Strava Clone — System Map
aliases:
  - Architecture
  - System Map
  - How the project works
  - Codebase Tour
tags:
  - project/strava-clone
  - type/reference
  - area/architecture
status: living-document
created: 2026-09-29
updated: 2026-09-29
---

# Strava Clone — System Map

> [!abstract] What this file is
> A **complete mental model of this repository** — written so you can answer almost any
> "how does X work / where does X live / why is X like that" question **without opening a source file**.
>
> It is a *map*, not a spec. It captures intent, invariants, and gotchas. When code and this
> document disagree, **the code is truth** — update this file.
>
> Companion docs: [[ROADMAP]] (what to build next) · [[PersonalNotes]] (scratch list)

---

## Table of Contents

- [[#1. The one-paragraph version]]
- [[#2. Repository layout]]
- [[#3. Monorepo mechanics — the thing that surprises everyone]]
- [[#4. Package dependency graph]]
- [[#5. The database]]
- [[#6. The core idea — one activity shape, three sources]]
- [[#7. Path A — GPX upload (web + mobile)]]
- [[#8. Path B — Manual entry (web + mobile)]]
- [[#9. Path C — GPS recording (mobile)]]
- [[#10. `@repo/gpx` — the GPS math library]]
- [[#11. `@repo/units` — conversions & formatting]]
- [[#12. `@repo/validation` — Zod schemas]]
- [[#13. Auth & sessions, end to end]]
- [[#14. `apps/web` — routes, data fetching, components]]
- [[#15. `apps/mobile` — routes, recorder, storage]]
- [[#16. `apps/tile-provider` + `@repo/maps` — self-hosted tiles]]
- [[#17. Environment variables]]
- [[#18. Commands & tooling]]
- [[#19. Deployment]]
- [[#20. Invariants — do not break these]]
- [[#21. Known gaps, bugs & sharp edges]]
- [[#22. Glossary]]
- [[#23. File index — "where do I look?"]]

---

## 1. The one-paragraph version

This **pnpm monorepo** contains four apps. The **Next.js 16 web app** (`apps/web`) hosts the public API and authentication. The **Expo/React Native app** (`apps/mobile`) shares that API. The vector-tile server (`apps/tile-provider`) serves maps, and the private **route engine** (`apps/route-engine`) uses a local Valhalla graph for planning. Shared workspace packages (`packages/*`) supply database access, GPS math, units, validation, types, theming and map utilities. A user records or uploads an activity, the client posts it to **`POST /api/activities`**, a **source-specific normalizer** converts it into one canonical shape, and it is written to **Postgres in a single transaction** alongside a row of `jsonb` chart streams. Everything displayed — maps, elevation profiles, pace — is derived from a **Google-encoded polyline** and those four numeric arrays. The server owns all derived metrics; the mobile app is a thin sensor client.

> [!tip] The three sentences that explain 90% of the codebase
> 1. **All three activity sources converge on `NormalizedActivityData`** before touching the database. (`apps/web/lib/normalization/`)
> 2. **Stats and chart streams are always computed from RAW points; only the drawn polyline is simplified.** This is why the chart is high-resolution and the route is cheap.
> 3. **Distance, duration and elevation are always stored in integer metres / integer seconds.** Everything else converts for display.

---

## 2. Repository layout

```text
Strava-clone/
├── apps/
│   ├── web/                  Next.js 16 — web UI + ALL backend (API + auth)
│   │   ├── app/              App Router: pages, layouts, API route handlers
│   │   ├── components/       Navbar, ActivityFeed/Card, map/, charts/, onboarding/
│   │   ├── lib/              auth.ts, auth-client.ts, normalization/
│   │   ├── proxy.ts          Next 16 middleware (route gating)
│   │   ├── http/             Nginx config and Docker build for public assets
│   │   └── next.config.ts    output: standalone, transpilePackages
│   │
│   ├── mobile/               Expo SDK 57 — iOS/Android client
│   │   ├── src/app/          expo-router file routes (groups: (auth) (onboarding) (app))
│   │   ├── src/components/   Map, charts/, ui/ (recorder, activity, onboarding), ui/
│   │   ├── src/hooks/        useActivityRecorder, useActivities, useOnboarding
│   │   ├── src/lib/          locationTask, activeSessionStorage, activityStorage, auth-client
│   │   └── android/          Prebuild output (committed); no ios/ directory
│   │
│   ├── route-engine/         Private Express service for custom routes and loops
│   │   └── src/              server, valhalla, geo, loop and graph checks
│   └── tile-provider/        Cpeak HTTP server over one .mbtiles file
│       ├── src/              index (boot), server, env, routes/{tiles,system}
│       └── data/             Tilemaker config/process.lua + local tileset files
│
├── packages/                 8 shared libraries — raw TypeScript, no build step
│   ├── db/                   Drizzle schema, pg pool, query functions, migrations
│   ├── gpx/                  GPX parse, haversine, polyline codec, Douglas-Peucker, stats, streams
│   ├── shared/               Theme tokens and brand constants
│   ├── units/                distance/elevation/speed/pace/duration/date conversions
│   ├── validation/           Zod schemas (activity types derived from the DB enum)
│   ├── types/                shared DTO types derived from Drizzle
│   ├── maps/                 tile provider registry + MapLibre style adapters
│   └── tiles/                read-only MBTiles (SQLite) reader for the tile server
│
├── Dockerfile                3-stage: deps → build → standalone runner
├── biome.json                formatter (tabs, double quotes) + linter  ← the real linter
├── pnpm-workspace.yaml       apps/*, packages/*, allowBuilds for native modules
└── docs/
    ├── README.md             local development and Docker
    ├── ARCHITECTURE.md       system map and invariants
    ├── ROADMAP.md            what to build next
    └── COLOR-RENAME.md       colour token rename
```

---

## 3. Monorepo mechanics — the thing that surprises everyone

> [!warning] There is no build step for any package
> Every `packages/*/package.json` points `main`, `types` and `exports` at **raw TypeScript source**:
> ```json
> { "main": "./src/index.ts", "types": "./src/index.ts", "exports": { ".": "./src/index.ts" } }
> ```
> There is no `tsc -b`, no `dist/`, no `turbo`, no `nx`. **Next.js and Metro compile the `.ts` files directly.**

**What this means in practice:**

| Concern | Reality |
|---|---|
| Editing a package | Change is hot — no rebuild, no restart |
| `transpilePackages` | `apps/web/next.config.ts` lists `@repo/db`, `@repo/gpx`, `@repo/maps`, `@repo/shared`, `@repo/types`, `@repo/validation`, `@repo/units`. |
| Path aliases | `apps/web/tsconfig.json` aliases only `@repo/db` and `@repo/validation`. Everything else resolves through pnpm's `node_modules` symlinks. |
| `tsconfig` inheritance | `tsconfig.base.json` (strict) → `tsconfig.package.json` (Bundler) for packages, → `tsconfig.node.json` (NodeNext) for the Node services, → `tsconfig.react.json` (Bundler, ES2017) for web. Packages use Bundler because they ship raw TS into Next and Metro, where extensionless relative imports are the norm. |
| Linting | Root and web package lint commands both run `biome lint`. |
| Tests | `pnpm test` runs the tile provider and route engine suites plus shared, web and mobile tests with Node's `tsx` loader. |
| Build/Docker | The `web` Docker target runs Next standalone. Compose uses this image for `web-next` and builds the public `web` proxy from its static files. The `tiles` target runs a production deployment through `tsx`. The `mobile` target runs Metro (`expo start --web`). |

### TypeScript config chain

```mermaid
graph TD
  B["tsconfig.base.json<br/>strict, skipLibCheck, isolatedModules"]
  N["tsconfig.node.json<br/>target ES2022, module NodeNext"]
  P["tsconfig.package.json<br/>target ES2022, Bundler"]
  R["tsconfig.react.json<br/>target ES2017, moduleResolution Bundler"]
  P1["packages/{db,gpx,units,validation,types,tiles}<br/>outDir dist, declaration true"]
  P2["packages/maps<br/>no outDir"]
  N1["apps/tile-provider<br/>apps/route-engine<br/>NodeNext + Bundler override"]
  W["apps/web<br/>extends react, noEmit, incremental"]
  M["apps/mobile<br/>extends expo/tsconfig.base"]
  B --> N --> N1
  B --> P --> P1
  B --> P --> P2
  B --> R --> W
  M
```

---

## 4. Package dependency graph

```mermaid
graph LR
  subgraph Apps
    WEB["apps/web<br/>Next 16 + API"]
    MOB["apps/mobile<br/>Expo 57"]
    TP["apps/tile-provider<br/>Cpeak"]
    ENGINE["apps/route-engine<br/>Express"]
  end

  subgraph Packages
    DB["@repo/db<br/>drizzle + pg"]
    GPX["@repo/gpx<br/>geometry"]
    UNITS["@repo/units<br/>conversions"]
    VAL["@repo/validation<br/>zod"]
    TYPES["@repo/types<br/>DTO types"]
    MAPS["@repo/maps<br/>styles/providers"]
    TILES["@repo/tiles<br/>MBTiles reader"]
  end

  WEB --> DB
  WEB --> GPX
  WEB --> UNITS
  WEB --> VAL
  WEB --> MAPS
  WEB -.type-only.-> TYPES
  MOB --> GPX
  MOB --> UNITS
  MOB --> VAL
  MOB --> MAPS
  MOB -.type-only.-> TYPES
  TP --> TILES
  TP --> VAL
  ENGINE --> GPX
  ENGINE --> VAL

  TYPES -.type-only.-> DB
  GPX --> TYPES
  VAL --> TYPES
  MAPS --> TYPES
  DB -.dev, circular with types.-> TYPES
```

> [!note] The circular `@repo/db` ⇄ `@repo/types` dev-dependency
> `@repo/db` devDepends on `@repo/types`; `@repo/types` devDepends on `@repo/db`. Every import across
> that edge is `import type`, so nothing from `pg`/`drizzle-orm` ever reaches a client bundle.
> This is how `@repo/types` can derive its types **from the Drizzle schema** without pulling in Postgres.

### Who owns what

| Package | Owns | Never does |
|---|---|---|
| `@repo/db` | Schema, migrations, pg pool, owner-scoped queries | Validation, HTTP |
| `@repo/gpx` | All geometry & time-series math | DB, HTTP, units display |
| `@repo/units` | Pure conversion + formatting | IO, DB, React |
| `@repo/validation` | Zod schemas, route edits and bounded JSON parsing | Normalization, DB |
| `@repo/types` | Type aliases only (zero runtime) | Any logic |
| `@repo/maps` | Provider registry, style builders, tile-server URL | Network calls, DB |
| `@repo/tiles` | Read-only MBTiles access + XYZ↔TMS math | Serving HTTP, writing tiles |

---

## 5. The database

**Engine:** PostgreSQL (Neon, pooled `DATABASE_URL` at runtime; unpooled `DATABASE_URL_DIRECT` for Drizzle Kit migrations).
**Access:** `pg` `Pool` → `drizzle-orm/node-postgres`.
**Location:** `packages/db/src/{db,schema,index}.ts`, `packages/db/src/queries/*.ts`.

```ts
// packages/db/src/db.ts — the entire connection layer
const pool = new Pool({ connectionString: process.env.DATABASE_URL })
export const db = drizzle(pool, { schema })   // `schema` unlocks db.query.* relations
```

### Table map

```mermaid
erDiagram
  user ||--o{ activities : "has"
  user ||--|| user_preferences : "has (shared PK)"
  user ||--o{ session : "has"
  user ||--o{ account : "has"
  activities ||--o| activity_streams : "has (cascade)"
  activities ||--o{ activity_efforts : "has (cascade)"
  activities ||--o| activity_tracks : "keeps private timed GPS"
  activity_tracks ||--o{ personal_segments : "defines"
  activity_tracks ||--o{ segment_attempts : "matches"
  personal_segments ||--|{ segment_attempts : "ranks"
  user ||--o{ athlete_gear : "owns"
  athlete_gear ||--o{ activity_gear : "used on"
  activities ||--o| activity_gear : "assigns"
  activities ||--o| activity_ratings : "has (cascade)"
  user ||--o{ weekly_goals : "sets"
  activities }o--|| user_preferences : "read for display units"

  user {
    text id PK
    text name
    text username UK "custom, nullable"
    text email UK
    boolean emailVerified
    text image
    timestamp createdAt
    timestamp updatedAt
  }
  activities {
    uuid activityId PK "gen_random_uuid()"
    text userId FK "cascade"
    activity_type type "run / walk / ride / hike / swim"
    text title
    text description "nullable"
    text location "nullable, always NULL today"
    integer distance "METRES"
    integer duration "SECONDS"
    text encodedPolyline "Google polyline, nullable"
    real maxSpeedMps
    integer elevationGain "METRES"
    integer elevationLoss "METRES"
    timestamp startTime "nullable"
    timestamp endTime "nullable"
    timestamp createdAt
  }
  activity_streams {
    uuid id PK
    uuid activityId FK "cascade"
    jsonb timeData "number[]"
    jsonb distanceData "number[]"
    jsonb altitudeData "number[]"
    jsonb speedData "number[]"
    timestamp createdAt
  }
  user_preferences {
    text userId PK "shared with user.id"
    boolean onBoarded "nullable, default false"
    theme theme
    distance_unit distanceUnit
    elevation_unit elevationUnit
    pace_unit paceUnit
    speed_unit speedUnit
    weight_unit weightUnit
    time_format timeFormat
    timestamp updatedAt
  }
```

> [!important] Design decisions encoded in the schema
> - **`activity_streams` has no coordinates.** The route geometry lives *only* in `activities.encodedPolyline`. Four `jsonb` arrays hold the chart series. Chosen deliberately: *"efficient for bulk reads, no joins needed"*.
> - **No latitude/longitude columns at all.** The polyline is the geometry.
> - **`user_preferences.userId` is the primary key**, not a surrogate + unique — the standard Drizzle one-to-one pattern.
> - Activities have a user index. Planned routes have an owner and update time index.
> - **All timestamps are `timestamp` (no time zone)** — i.e. naive. Formatters that use `toISOString()` therefore display UTC.

### Migration history

| # | File | What it did |
|---|---|---|
| 0000 | `0000_dry_gamora.sql` | 5 enums + 7 tables + 5 FKs. `activities.type` was plain `text`. |
| 0001 | `0001_high_stepford_cuckoos.sql` | Added `pace_unit` and `speed_unit` enums + columns. |
| 0002 | `0002_legal_mongoose.sql` | Added nullable `on_boarding boolean default false`. |
| 0003 | `0003_empty_sir_ram.sql` | Added `user.username` (nullable) + `UNIQUE`. |
| 0004 | `0004_past_lady_ursula.sql` | Created the `activity_type` enum; `ALTER COLUMN type SET DATA TYPE activity_type USING type::activity_type`; renamed `on_boarding` → `on_boarded`. |
| 0005 | `0005_weekly_streak.sql` | Indexed activities by owner. |
| 0006 | `0006_planned_routes.sql` | Added private route snapshots. |
| 0007 | `0007_damp_quentin_quire.sql` | Required a creation date for streams. |
| 0008 | `0008_personal_records.sql` | Stores one fastest timed section per activity and distance. |
| 0009 | `0009_weekly_training.sql` | Adds private workout ratings and weekly goal changes. |

> [!warning] Migration 0004 is not backfill-safe
> The `text → enum` cast throws if any pre-existing row has a `type` outside the five labels
> (e.g. a legacy `"Other"`). Clean the data first or the whole migration aborts.

### The query layer

`queries/profile.ts` reads the signed-in owner's identity and lifetime count, groups up to 84 local dates by sport and pages history by workout start and ID. `queries/workoutTime.ts` shares the streak's UTC start and database-local creation fallback. Each read excludes future starts. The profile pages omit GPS samples and route lines. Search treats punctuation literally.

**`queries/activities.ts`**
- `getActivitiesByUser(userId, limit = 5, offset = 0)` reads the owner's feed ordered by creation date and activity ID. The API adds the display name from the session.
- `getActivityDetails(activityId, userId)` reads an activity by ID and owner, including its streams and the owner's preferences.
- `CreateActivity(data, streams?, efforts?, track?)` writes the activity, optional streams, efforts, timed GPS and segment matches in one transaction. A duplicate recorder ID returns the saved workout without repeating those writes.
- `DeleteActivity(activityId, userId?)` — ⭐ **`userId` is the entire authorization model.** Pass it → `WHERE activity_id = $1 AND user_id = $2`. Omit it → anyone can delete anything. Returns `{ id } | null`. Stream row is removed by FK cascade.

**`queries/records.ts`** ranks each owner's longest activity, most climbing and fastest sections by sport. It filters an individual activity after ranking and returns the top three per event otherwise. Earlier workouts win ties. Deleting a workout cascades to its efforts and promotes the next result on the next read.

**`queries/preferences.ts`**
- `createUserPreferences(userId)` — `INSERT ... ON CONFLICT DO NOTHING RETURNING *`; if zero rows came back (conflict), fall through to a `SELECT`. **Idempotent**, so it is safe to call on every dashboard load. Returns `preferences | undefined`.
- `getUserPreferences(userId)` — `preferences | undefined`.
- `updateUserPreference(userId, patch)` updates the supplied fields and sets `updatedAt` in a single statement. It returns the updated preferences row or `undefined`.

**`queries/users.ts`**
- `getUserByUsername(username)` — `user | null`.
- `updateUserUsername(userId, username)` — returns the updated row or `undefined`; throws (23505) on a unique violation.

---

## 6. The core idea — one activity shape, three sources

> [!tip] This is the single most important section in this document
> A GPX file, a typed-in form, and a phone recording are wildly different inputs.
> The **entire backend** exists to flatten them into one shape so the database doesn't care where
> a row came from.

### The canonical shape

```ts
// apps/web/lib/normalization/shared.ts
export type NormalizedActivityData = {
  type: ActivityTypes          // "run" | "walk" | "ride" | "hike" | "swim"
  title: string
  description: string | null
  location: string | null      // always null — no geocoder exists
  distance: number             // METRES, integer (column is `integer`)
  duration: number             // SECONDS, integer
  elevationGain: number        // METRES, integer
  elevationLoss: number        // METRES, integer
  encodedPolyline: string | null
  maxSpeedMps: number | null
  startTime: Date | null
  endTime: Date | null
  streams: ActivityStreams | null   // { timeData, distanceData, altitudeData, speedData }
  efforts: ActivityEffortInput[]
  sections: TimedSection[]
}
```

> [!note] Why `null` and not `undefined` here
> `null` means *"genuinely absent"*. The route handler then collapses `null → undefined` so Drizzle
> **omits the column** (letting `DEFAULT now()` apply) rather than writing an explicit SQL `NULL`.

### The 12-step server pipeline

```mermaid
flowchart TD
  A["HTTP POST /api/activities"] --> B{"session?"}
  B -- no --> B1["401 Unauthorized"]
  B -- yes --> C{"Content-Length or streamed bytes exceed 12 MB?"}
  C -- yes --> C1["413"]
  C -- no --> D["Parse JSON — 400 on malformed"]
  D --> E{"source is mobile, gpx, or manual?"}
  E -- no --> E1["400"]
  E -- yes --> F{"data present?"}
  F -- no --> F1["400"]
  F -- yes --> G{"ZodError?"}
  G -- yes --> G1["400 + detailedError: issues"]
  G -- no --> H{"NormalizationError?"}
  H -- yes --> H1["400 + human message"]
  H -- no --> I["anything else → rethrow → 500"]
  G --> K["CreateActivity(payload, streams, efforts, track)"]
  H --> K
  I --> K
  K --> L["201 { success: true, data: created }"]
```

The three-way error taxonomy (`apps/web/app/api/activities/route.ts`) is the most deliberate design in the codebase:

| Error class | Meaning | Response |
|---|---|---|
| `ZodError` | The client sent bad data | `400 { error, detailedError: err.issues }` — field-level, consumed by the web forms' `formatUploadError` |
| `NormalizationError` | Well-formed but semantically unusable (e.g. GPX with no points) | `400 { error: err.message }` |
| Anything else | **Our bug** | Rethrown → outer catch → generic `500` |

> [!important] Activity ownership
> The list, detail, create and delete endpoints scope activity access to the signed-in user.

### Where each field comes from, per source

| Field | GPX (web + mobile) | Manual (web + mobile) | Mobile recorder |
|---|---|---|---|
| `distance` | `computeStats().totalDistanceMeters` (haversine sum) | `distanceToMeters(input, unit)` | **client-sent** `distanceMeters` |
| `duration` | last.timestamp − first.timestamp | `durationToSeconds({hr,min,sec})` | **client-sent** `durationSeconds` |
| `elevationGain/Loss` | `computeStats()` w/ **2 m noise threshold** | `elevationToMeters(input, unit)` | **server-recomputed** from points |
| `maxSpeedMps` | `computeStats().maxSpeedMps` | `null` | client value, else recomputed |
| `encodedPolyline` | `encodePolyline(douglasPeucker(pts, 0.0001))` | `null` | same, from `points[]` |
| `streams` | `buildStreams(rawPoints)` | `null` | `buildStreams(rawPoints, recordedDistance)` |
| `efforts` | Continuous raw GPS | Empty | Continuous raw GPS |
| `sections` | Continuous timed fixes | Empty | Original clocks split at pauses |
| `startTime`/`endTime` | from the file — **may be null** | `startTime ?? new Date()` | `new Date(startedAt/endedAt)` |

`packages/gpx/src/efforts.ts` considers every sampled start and finish and interpolates the opposite boundary. Stationary time within a section counts. GPX track breaks, recorder pauses, unusable fixes, missing or non-increasing timestamps, gaps over 30 seconds and implausible speeds split a track. The distance offset refers to the original cumulative series. The algorithm never derives time from chart indices or pairs them with simplified map vertices. Manual and older entries are eligible for whole-activity records only.

For private segments, an edge longer than 60 m also splits the recording.
`activity_tracks` keeps sections of at least 200 m with integer distance from
the workout start, seconds from the section start and coordinates at 1e-5°
precision. Earlier activities cannot be backfilled from the display line.
`packages/gpx/src/segments.ts` projects crossings within 12 m of each gate.
The path must follow ordered checkpoints spaced at most 15 m apart, within
22 m at each checkpoint and 6% of the total distance (at most 100 m).

`queries/segmentMatching.ts` serializes segment creation and timed saves for
the same owner. Creating a segment checks earlier same-sport tracks in
batches. New tracks check existing segments. Each workout contributes its
fastest pass. Ties share rank. Deleting the source removes the segment and
its comparisons. Deleting another workout removes only its own results.

> [!tip] The asymmetry is intentional
> **GPX derives everything from the file. Mobile trusts the recorder's own totals and only *adds*
> derived geometry. Manual converts units and invents nothing.** Each normalizer's doc comment says so.

### The shared coercion helpers

`apps/web/lib/normalization/shared.ts` exists so nothing can ever write `NaN` or `Invalid Date` into Postgres:

| Helper | Guarantee |
|---|---|
| `toNonNegativeInt(v)` | finite, > 0 → `Math.round(v)`; anything else → `0` |
| `toNullableNumber(v)` | finite, ≥ 0 → `v`; anything else → `null` |
| `toNullableText(v, max)` | trim → empty becomes `null` → `slice(0, max)` |
| `toValidDate(v)` | `new Date(v)`, or `null` if `NaN`-timestamped |
| `MAX_TITLE_LENGTH` | `100` |
| `MAX_DESCRIPTION_LENGTH` | `1000` |

---

## 7. Path A — GPX upload (web + mobile)

**Web:** `apps/web/components/upload/GpxFileForm.tsx` (client, the "GPX file" tab of `/upload`) → `POST /api/activities`.

**Mobile:** The dashboard plus button opens `/(app)/upload/manual`. Its GPX tab uses Expo DocumentPicker and FileSystem to read a cached copy. Both tabs keep independent drafts while the screen is open.

> [!important] The file is read **on the client** and sent as a JSON string
> `const xmlContent = await file.text()` — it is **not** `multipart/form-data`.
> The picker and GPX schema limit the file and its UTF-8 XML to 10 MB. The route also caps the
> full JSON body at 12 MB and counts the bytes as it reads them.

**Wire format:**
```json
{ "source": "gpx", "data": { "title": "…", "description": null, "xmlContent": "<?xml …" } }
```
Note `type` is **never sent** — `GpxActivitySchema` has `.default("run")`, so **every web and mobile GPX upload is typed `run`**.

### The pipeline, step by step

```mermaid
flowchart TD
  A["xmlContent string"] --> B["GpxActivitySchema.parse<br/>title 1..100, xml ≤ 10 MB, type default run"]
  B --> C["verifyGpx — O(1) structural checks"]
  C -->|fail| C1["NormalizationError → 400"]
  C -->|ok| D["parserGPX — fast-xml-parser<br/>gpx→trk→trkseg→trkpt, flattened"]
  D --> E["usablePoints — drop NaN / out-of-range"]
  E --> F{"0 points?"} -- yes --> F1["NormalizationError → 400"]
  F -- no --> G{"more than 100 000?"} -- yes --> G1["NormalizationError → 400"]
  G -- no --> T{"Invalid track point timestamp?"}
  T -- yes --> T1["NormalizationError → 400"]
  T -- no --> H["computeStats(rawPoints)<br/>distance, duration, elev±2m, maxSpeed, times"]
  H --> I{"duration < 0?"} -- yes --> I1["'not in chronological order' → 400"]
  I -- no --> J["douglasPeucker(rawPoints, 0.0001)"]
  J --> K["encodePolyline(simplified) → encoded_polyline"]
  J --> L["buildStreams(rawPoints) → activity_streams"]
  H --> L
  K --> M["CreateActivity in ONE transaction"]
  L --> M
```

### `verifyGpx` — the cheap pre-parse gate

Runs **before** `fast-xml-parser` so a junk 10 MB file is rejected without allocating an object graph. O(1) with respect to file size:

1. `xmlString.length > 10_000_000` → fail
2. `xmlString.slice(0, 1024)` must contain `"<gpx"`
3. `xmlString.indexOf("<trkpt")` must be `!== -1`
4. A 200-char window around the first `<trkpt` must match `/lat\s*=\s*["']([^"']+)["']/` and the `lon` equivalent, both parse-finite and in range

Returns a discriminated union — **not** a throw:
```ts
type GpxVerificationResult = { ok: true } | { ok: false; reason: string }
```
The caller re-throws as `NormalizationError`, so `reason` becomes the user-facing text.

> [!warning] These are substring checks, not XML parsing
> - A namespaced file (`<ns:gpx>`, `<ns:trkpt>`) **fails checks 2 and 3**.
> - A `<gpx` inside an XML comment in the head **passes** check 2.
> - Only the *first* `<trkpt>` is coordinate-validated; the rest are `parserGPX`'s problem.
> - There is **no well-formedness check** — a file that passes all four can still make `parserGPX` throw.

### `parserGPX` configuration that matters

```ts
new XMLParser({
  ignoreAttributes: false,                        // lat/lon live in XML *attributes*
  attributeNamePrefix: "@_",                      // why the code reads pt["@_lat"]
  isArray: (name) => ["trkpt", "trk", "trkseg"].includes(name),  // force arrays
})
```

> [!tip] Why `isArray` is load-bearing
> Without it `fast-xml-parser` returns a **bare object** for a single-element list, and `for…of`
> over it throws. This one line is what makes single-point GPX files parse.

Only tracks are read. Each new track or segment sets `segmentStart` on the next point. `usablePoints()` skips invalid coordinates and starts another segment after the gap. The title comes from the request body.

---

## 8. Path B — Manual entry (web + mobile)

**Web:** `apps/web/components/upload/ManualForm.tsx` (client, the "Manual entry" tab of `/upload`) → `POST /api/activities`.
**Mobile:** `apps/mobile/src/app/(app)/upload/manual.tsx` → same endpoint.

**Wire format:**
```json
{
  "source": "manual",
  "data": {
    "title": "…", "description": "…", "type": "run",
    "distance": 5.2, "duration": { "hr": 0, "min": 30, "sec": 0 },
    "elevationGain": 40, "elevationLoss": 20,
    "startTime": "2026-09-25T02:00:00.000Z",
    "metaData": { "distanceUnit": "metric", "elevUnitGain": "meters", "elevUnitLoss": "meters" }
  }
}
```

Both forms use `@repo/validation/upload` and require a start time no later than now. An optional stop time must be strictly later than the start. Both times are converted from local time to ISO instants before submission.

### `normalizeManualActivity` — conversion only

```ts
const distanceMeters = distanceToMeters(parsed.distance, distanceUnit)
const durationSeconds = typeof parsed.duration === "number"
  ? parsed.duration
  : durationToSeconds(parsed.duration)
const elevationGain = elevationToMeters(parsed.elevationGain, elevUnitGain)
const elevationLoss = elevationToMeters(parsed.elevationLoss, elevUnitLoss)
const startTime = toValidDate(parsed.startTime) ?? new Date()   // logging it now → "now" is honest
const endTime = parsedEndTime && parsedEndTime.getTime() >= startTime.getTime()
  ? parsedEndTime : null
```

Returns `encodedPolyline: null, maxSpeedMps: null, streams: null, location: null` — *"There is no track, so no polyline, no streams and no derived speed."*

**Notes:**
- `duration` is a **union**: `number` (seconds) **or** `{hr,min,sec}`. Mobile sends the object, the web form sends the object, a hypothetical numeric client would work.
- `elevUnitGain` and `elevUnitLoss` are **independent**, so gain and loss can be entered in different units in one form.
- The Zod schema *also* `.refine`s `endTime >= startTime`; the normalizer re-checks it. Belt and braces.
- Manual entry does **not** write to mobile local storage — it goes straight to the server.

---

## 9. Path C — GPS recording (mobile)

`lib/activeSessionStorage.ts` owns the recording, including raw fixes, elapsed time, and
incremental distance. `hooks/useActivityRecorder.ts` subscribes to committed changes and
projects that state into the recorder UI. Its timer computes elapsed seconds from the
last stored session and refreshes once a second.

### Recorder screen

A docked `ActionModal` uses two Gorhom snap points. Dragging the status row or
tapping the stats switches between the map and full-size readings. The controls
sit below the sheet and stay available at both stops. Rides show speed. Run,
walk and hike show average pace. The recorder and review share the sport list.

MapLibre tracks device heading natively. The location control switches to
north-up or restores heading after a pan. The camera keeps the athlete centered
without fitting the route on each GPS update. The preview watcher checks signal
quality before Start while the recorder is focused. Preview fixes never enter
storage. Starting or resuming waits for a new fix before reporting a lock.
The signal indicator warns after 30 seconds without an accepted recording fix.
Mobile distance, streams, efforts and segment positions all ignore movements
of 0.5 metres or less. Starting requires
location permission and can start the timer while GPS is still searching.

### Session ownership and GPS collection

- Each account has its own active session key. The native background task uses a separate
  binding with the account and recording ID so a headless callback can find the right session.
- Storage serializes appends, pause, resume, and removal. It checks the recording ID and
  status before accepting a fix and rejects fixes older than the current recording segment.
- The native task uses BestForNavigation with 2-second and 2-metre intervals and can receive
  batches from the OS. The foreground watcher is used when background tracking is unavailable.
  Both share the GPS converter, which represents an unavailable speed as `null`.
- Startup stops the stale native task. The recorder waits for cleanup before restoring the
  session, and checks the native task again on foregrounding. A paused session restarts the
  task or uses the foreground watcher when the athlete resumes.
- Pause, Finish, and sign-out pause the stored recording and release the native task. The
  review screen reads the paused snapshot. The athlete can return to resume or review it again.

### Pauses and derived metrics

The pause timestamp freezes elapsed time and each resume accumulates the paused duration.
The first accepted fix after resume carries the cumulative pause duration in
`pausedDurationMs`. The live distance and server statistics skip the edge into that fix,
and the stream timeline subtracts the paused duration. Raw coordinates, timestamps, and
altitudes remain available. The recorder and its review draw separate line segments at
pauses. Published activities still use the existing single encoded polyline format.

### Publishing and the feed

`lib/activityStorage.ts` posts the paused session and the athlete's review edits. An HTTP
or network failure leaves the recording available for retry. The POST includes the recording
ID and its originating account so the server can reject a request after an account switch.
The server derives ownership from the authenticated session and assigns a stable activity ID
for the recording. Concurrent or repeated requests return the existing activity if it already
committed. Activity and streams still commit in one transaction. Mobile clears the session and
archives it locally after the API confirms the save.

The feed cache responds to confirmed manual saves, recording publishes, and deletes.
It refetches the first page after those mutations and asks for further pages as the athlete
scrolls. The cache and pending responses are checked against the current account.

---

## 10. `@repo/gpx` — the GPS math library

Pure computation. One runtime dependency: `fast-xml-parser`. Used by **both** web (server) and mobile.

### The internal point shape

```ts
// Deliberately uses GPX's own abbreviated field names so a parsed point is
// a drop-in for a hand-built one.
type RawTrackpoint = { lat: number; lng: number; ele: number | null; time: Date | null }
```

> [!note] Name inversion to watch for
> `ActivityPoint` (client-facing, `@repo/types`) uses `latitude`/`longitude`/`altitude`/`timestamp`.
> `RawTrackpoint` (internal) uses `lat`/`lng`/`ele`/`time`.
> `apps/web/lib/normalization/mobile.ts` is where the conversion happens.

### `haversineDistance(lat1, lng1, lat2, lng2)` — metres

```ts
const EARTH_RADIUS_METERS = 6_371_000        // IUGG mean radius
a = sin²(Δφ/2) + cosφ₁·cosφ₂·sin²(Δλ/2)
c = 2 · atan2(√a, √(1−a))                    // atan2 → no domain error at a = 1
return EARTH_RADIUS_METERS * c
```
Worst-case error vs. WGS-84 authalic radius ≈ **0.3%**. Full float precision; **rounding happens in the callers**.

### `encodePolyline` / `decodePolyline` — Google Encoded Polyline Format 1.0

Implemented from scratch, **precision 1e-5** (≈ 1.1 m of latitude):

1. `Math.round(coord * 1e5)`
2. delta from the previous rounded value (starting from `0,0`)
3. zigzag: `v < 0 ? ~(v << 1) : v << 1` (negatives → odd, non-negatives → even)
4. split into 5-bit chunks, set continuation bit `0x20` on all but the last
5. add ASCII offset 63, arithmetic `>>= 5`

> [!important] The polyline is **the only geometry stored in Postgres**
> `encode → encoded_polyline text → decode` is the entire round-trip. `activity_streams` has no
> coordinates. This is why `encodedPolyline` is nullable: manual entries have no route.

**Edge cases:** empty array → `""` (both normalizers guard with `|| null`). `decodePolyline("")` → `[]`. A truncated polyline silently decodes a garbage trailing coordinate rather than throwing.

### `douglasPeucker(points, epsilon = 0.0001)` — route simplification

- **Epsilon is in raw degrees.** `0.00001` ≈ 1 m · `0.0001` ≈ 10 m *(the project default)* · `0.001` ≈ 100 m.
- Uses a **true perpendicular point-to-segment distance** (the `t` parameter is clamped to `[0,1]`), which is the correct modern formulation.
- `length <= 2` returns the input **by reference**. Strict `>` against epsilon. Recursion splits at `maxIndex` and merges with `left.slice(0,-1)` to drop the duplicate pivot.
- **Planar** — operates in lat/lng degree space, not on the sphere. Fine for GPS tracks.
- Worst-case stack depth is O(n) — pathological inputs can recurse deeply. Inputs are capped at 100 000 points upstream, but stack depth is not.

> [!tip] The single most important invariant about simplification
> **Stats and streams come from `rawPoints`. Only the polyline comes from `simplified`.**
> That is why your charts are full-resolution and your route line is cheap to draw.

### `computeStats(points)` — the statistics contract

```ts
type ActivityStats = {
  totalDistanceMeters, totalDurationSeconds,
  elevationGainMeters, elevationLossMeters,
  maxSpeedMps, startTime: Date | null, endTime: Date | null
}
```

| Function | Algorithm |
|---|---|
| `computeTotalDistance` | Sum of consecutive haversine segments, `Math.round` at the end. **No smoothing, no outlier rejection** — a stationary phone still inflates distance (callers filter upstream with the 0.5 m rule). |
| `computeElevation` | Per-step dead-band: count as gain only if `diff > 2 m`, as loss only if `diff < -2 m`, **discard anything in between**. Pairs where either `ele` is `null` are skipped. |
| `computeMaxSpeed` | Max of per-segment `d / Δt`. Skips `Δt <= 0`. Rounded to 3 dp. **No outlier rejection** — one GPS spike is stored verbatim. |
| `computeTimeRange` | `points[0].time` and `points[last].time` — **file order, not min/max**. Out-of-order files produce `endTime < startTime`. |
| `computeDuration` | `round((end - start) / 1000)`, or `0` if either endpoint is missing. |

> [!warning] The 2 m elevation dead-band has a real consequence
> Because the reference elevation **resets** every iteration (no carry-forward), a 3 m staircase
> climbed in 1.5 m steps counts as **0 m**. Gentle gradients are systematically under-counted.

> [!note] There is **no moving-time detection anywhere in the codebase**
> `ActivitySummary.movingTimeSeconds` exists as a field, and the recorder sets it `= durationSeconds`.
> `stats.totalDurationSeconds` is pure elapsed wall-clock.

### `buildStreams(points)` — the chart arrays

```ts
{ timeData, distanceData, altitudeData, speedData }   // all number[], all length n
```

| Array | Value |
|---|---|
| `timeData[i]` | seconds since `points[0].time`. **Fallback when the point has no timestamp: `i` (the index) treated as a second count.** |
| `distanceData[i]` | cumulative haversine, rounded. `distanceData[0] === 0`. Last element `=== totalDistanceMeters`. |
| `altitudeData[i]` | `p.ele ?? 0` — ⚠️ **a missing elevation plots at sea level** (inconsistent with `computeElevation`, which correctly skips nulls) |
| `speedData[i]` | per-segment `d / Δt`, 3 dp, `0` at `i=0`, `1` second fallback when a timestamp is missing |

> [!warning] Two known defects in this file
> 1. `lat[]` and `lng[]` arrays are **built and then thrown away** — `activity_streams` has no coordinate columns. Two array allocations and `2n` pushes wasted on every call.
> 2. The comment says *"3-point rolling window to smooth GPS noise"* but the code is a **2-point, unsmoothed** calculation. The comment is stale.

---

## 11. `@repo/units` — conversions & formatting

Zero dependencies, zero IO. The single place unit knowledge lives.

| Function | Formulas |
|---|---|
| `distanceToMeters(v, unit)` | `metric` → `round(v × 1000)` · `imperial` → `round(v × 1609.344)` |
| `metersToDistance(m, unit)` | `metric` → `Number((m/1000).toFixed(2))` · `imperial` → `Number((m/1609.344).toFixed(2))` |
| `elevationToMeters(v, unit)` | `meters` → `round(v)` · `feet` → `round(v × 0.3048)` |
| `metersToElevation(m, unit)` | `meters` → `round(m)` · `feet` → `round(m / 0.3048)` |
| `speedToMps(v, unit)` | `km/h` → `v / 3.6` · `mph` → `v × 0.44704` (exact) · `m/s` → `v` (lossless) |
| `mpsToSpeed(mps, unit)` | `km/h` → `(mps × 3.6).toFixed(2)` · `mph` → `(mps / 0.44704).toFixed(2)` · `m/s` → `toFixed(2)` |
| `computePace(sec, m, unit)` | `if (m <= 0) return 0`; else `Number(((sec/60) / (m/metresPerUnit)).toFixed(2))` — a **decimal number of minutes** |
| `formatPace(sec, m, unit)` | Rounds seconds per kilometre or mile before formatting `M:SS /km` or `M:SS /mi`. |
| `durationToSeconds({hr,min,sec})` | `hr×3600 + min×60 + sec` — no clamping |
| `formatDuration(sec)` | `"1h 5m 3s"` / `"5m 3s"` / `"3s"` — **not** zero-padded |
| `formatDurationShort(sec)` | `"1:05:03"` / `"1:05"` — zero-padded `M:SS` / `H:MM:SS` |
| `toTimestamp(date, time)` | `new Date(`${date}T${time}:00`)` — **no timezone ⇒ parsed as local** |
| `toDateAndTime(ts)` | `toISOString().split('T')` → **`YYYY-MM-DD HH:MM` in UTC** |
| `formatDateAndTime(ts, timeFormat)` | `{ date: "DD-MM-YYYY", time }` via **local** time methods + `toLocaleTimeString('en-US')` |

> [!note] `toDateAndTime` uses UTC and `formatDateAndTime` uses local time. The feed uses `formatDateAndTime`.

> [!note] The unit string unions are **hand-declared**, not derived from the DB enums
> `packages/units/src/types.ts` re-declares `"km/h" | "mph" | "m/s"` etc. independently. Only
> `ActivityTypes` has a genuine single source of truth (see below). The other six can drift silently.

---

## 12. `@repo/validation` — Zod schemas

Zod **v4**. Re-exports `ZodError` as a value so consumers can branch without depending on zod directly.

### The activity-type pipeline — the one true derived type

```ts
// packages/types/src/activity.ts
export type ActivityTypes = (typeof ActivityType.enumValues)[number]   // from the Drizzle pgEnum
export const ACTIVITY_TYPES = ["run","walk","ride","hike","swim"] as const satisfies readonly ActivityTypes[]
```

```ts
// packages/validation/src/zodSchema.ts
export const ActivityTypeSchema = z.string().trim()
  .transform(v => v.toLowerCase())            // "Run", " RUN " → "run"
  .pipe(z.enum(ACTIVITY_TYPES, { error: `Must be one of: ${ACTIVITY_TYPES.join(", ")}` }))
```

> [!tip] Why this chain exists
> The Postgres `activity_type` enum only accepts lowercase. The `.transform().pipe()` chain
> normalises casing at the edge so `"Run"` is accepted, while the **output type is narrowed** to the
> enum union — so the value handed to the pgEnum is provably one of five. The deprecated `"Other"`
> option was deliberately removed: it can never be persisted, so it is rejected at the edge instead
> of blowing up on INSERT.

### Schema reference

| Schema | Purpose | Key rules |
|---|---|---|
| `TitleSchema` | title | trim → `min(1,"Title is required")` → `max(100)` |
| `DescriptionSchema` | description | trim → `max(1000)` → `.nullable().optional()` (no min — `""` is valid) |
| `DateStringSchema` | dates | Stays a **`string`**, `.refine(!isNaN(new Date(v)))` so `"not-a-date"` dies at the edge instead of becoming `Invalid Date` and crashing the INSERT |
| `DurationObjectSchema` | duration | `{ hr: int ≥ 0, min: int 0..59, sec: int 0..59 }` — `hr` unbounded |
| `MobileActivityPointSchema` | one GPS point | `lat −90..90`, `lon −180..180`, `timestamp: int ≥ 0` (**epoch ms**), `altitude` nullable, `speed`/`accuracy` nullable |
| `MobileActivitySchema` | recorder payload | epoch-ms times; `points` `.max(100_000).default([])`; `.refine(endedAt >= startedAt)` |
| `GpxActivitySchema` | GPX payload | `xmlContent` `1..10_000_000` chars; `type` **`.default("run")`** |
| `ManualActivitySchema` | manual payload | `duration: number \| DurationObject`; `elevationGain/Loss` `.default(0)`; `metaData` **defaulted at two levels**; `.refine(endTime >= startTime)` |
| `MetaDataSchema` | units | ⚠️ **dead code** — exported but never imported anywhere |
| `CreateActivitySchema` | legacy | Stricter: `duration` object-only, `z.iso.datetime({local:true})` (rejects naive datetimes), no ordering refine |
| `UploadFileSchema` | legacy | `z.file()` — browser `File` only, no call sites |

> [!note] The limits are asserted in **two independent layers**
> `MAX_TITLE_LENGTH`, `MAX_DESCRIPTION_LENGTH`, `MAX_TRACK_POINTS`, `MAX_GPX_BYTES` are declared in
> **both** `packages/validation` and `apps/web/lib/normalization/*`. The `.slice()` calls in the
> normalizers are defence-in-depth, not redundancy to remove.

### Client-side error rendering

Web and mobile upload forms use `formatUploadError` to display the server's validation messages with their
field paths. It also displays top-level errors, including the upload size limit.

---

## 13. Auth & sessions, end to end

**Library:** Better Auth `1.6.21` + `@better-auth/expo` plugin.
**Server config:** `apps/web/lib/auth.ts` (44 lines, the whole config).
**Mount:** `app/api/auth/[...all]/route.ts` → `export const { GET, POST } = toNextJsHandler(auth)`.

```ts
betterAuth({
  database: drizzleAdapter(db, { provider: "pg", schema: { user, session, account, verification } }),
  emailAndPassword: { enabled: true },
  session: { cookieCache: { enabled: true, maxAge: 5 * 60, strategy: "compact" } },
  plugins: [expo()],
  trustedOrigins: ["mobile://", "exp://", process.env.EXPO_PUBLIC_API_URL].filter(Boolean),
  socialProviders: { google: { clientId: CLIENT_ID, clientSecret: CLIENT_SECRET } },
})
```

### The web sign-in flow

```mermaid
sequenceDiagram
  participant B as Browser (app/auth/page.tsx)
  participant BA as /api/auth/* (Better Auth)
  participant W as /onboarding (server page)
  participant DB as Postgres
  B->>BA: POST /api/auth/sign-up/email {name,email,password}
  BA->>DB: hash → account.password; insert user + session
  BA-->>B: Set-Cookie: better-auth.session_token
  B->>W: GET /onboarding with validated destination
  W->>DB: Read or initialize onboarding preferences
  W-->>B: Show onboarding or redirect to the destination
```

Google sign-in uses the same onboarding URL as its OAuth callback. The destination must be an
app-relative path. The fallback is `/dashboard`.

### Route protection

> [!important] Only layer 1 is not a real security boundary
>
> | Layer | Mechanism | Coverage | Strength |
> |---|---|---|---|
> | 1. `apps/web/proxy.ts` | **cookie presence only** | `/dashboard`, `/maps`, `/upload`, `/settings` | ⚠️ UX affordance |
> | 2. Server pages | `auth.api.getSession({ headers: await headers() })` → `redirect("/auth")` | `/dashboard`, `/activities/[id]`, `/onboarding`, `/upload`, `/settings` | ✅ real |
> | 3. API routes | same call → `401` | Protected activity, preference, user and route endpoints | ✅ real |

`proxy.ts` is the **Next 16 successor to `middleware.ts`** (same file, function renamed to `proxy`):
```ts
const sessionCookie = req.cookies.get("better-auth.session_token")
  ?? req.cookies.get("__Secure-better-auth.session_token")   // the HTTPS variant
if (isProtectedRoute && !sessionCookie?.value) {
  const loginUrl = new URL("/auth", req.url)
  loginUrl.searchParams.set("callbackUrl", req.nextUrl.pathname + req.nextUrl.search)
  return NextResponse.redirect(loginUrl)
}
```
Note `/activities/[id]` and `/onboarding` are **not** in the matcher — they do their own `redirect`.

### Mobile auth

- `createAuthClient({ baseURL: EXPO_PUBLIC_API_URL, plugins: [expoClient({ scheme: "mobile", storagePrefix: "strava-clone", storage: SecureStore })] })`
- Tokens live in **expo-secure-store** (Keychain / EncryptedSharedPreferences), not AsyncStorage.
- **Staleness-gated revalidation:** `refetchOnWindowFocus: false` (native apps foreground constantly), plus a hand-rolled `AppState` listener that only refetches if `Date.now() - lastVerifiedAt > 5 min`. The 5 minutes is **deliberately matched** to the server's `session.cookieCache.maxAge`, so a client refetch can never outrun the server's own cache.
- `lastVerifiedAt` advances **only on a successful check** — a transient network error does not suppress the next revalidation.

---

## 14. `apps/web` — routes, data fetching, components

Next.js `16.2.9`, React `19.2.4`, Tailwind **v4** (CSS-first), Recharts `3.10.1`, MapLibre GL `5.24.0`.
Web development uses Turbopack by default. Run `pnpm --filter web dev:webpack` to troubleshoot bundler-specific issues.

### Config

`next.config.ts` selects standalone output, transpiles the shared packages,
allows Google avatar images and disables the `X-Powered-By` header.
Both `pnpm --filter web start` and the standalone Docker image use a 15-second
HTTP keep-alive timeout. Next keeps its streaming compression, ETags and
per-response cache policy. Compose offloads public assets as described in §19.

### Route map

| Route | File | Type | Data source |
|---|---|---|---|
| `/` | `app/page.tsx` | Server | none — **placeholder text** |
| `/auth` | `app/auth/page.tsx` | Client | Better Auth client |
| `/dashboard` | `app/dashboard/page.tsx` | **Server RSC** | ⭐ **direct DB** |
| `/onboarding` | `app/onboarding/page.tsx` | **Server RSC** | Reads preferences in Drizzle. The client saves through API handlers. |
| `/maps` | `app/maps/page.tsx` | Server | Session-scoped map and planner |
| `/maps/routes` | `app/maps/routes/page.tsx` | Server | Private, paginated route library |
| `/maps/routes/new`, `/maps/routes/[id]` | `app/maps/routes/[id]/page.tsx` | Server + client editor | Owner-scoped plan and distance preference |
| `/upload` | `app/upload/page.tsx` | Server + client forms | The server binds the forms to the session. Both manual and GPX modes post to `/api/activities`. |
| `/activities` | `app/activities/page.tsx` | Server | Owner-only activity log with a featured latest entry and paginated route previews. |
| `/activities/[id]` | `app/activities/[id]/page.tsx` | **Server RSC** | ⭐ direct DB |
| `/activities/[id]/analysis\|segments\|best-efforts` | … | Server | Redirect to the consolidated activity detail page. |

### Routing service

Both planners call authenticated web handlers. `app/api/routes/engine.ts`
forwards each request to the private route engine with a request ID, the
client's cancellation signal and a deadline covering the response body.
The web API and Valhalla client share the bounded reader at
`@repo/validation/read-json`. The engine validates Valhalla responses and
decodes polyline6 once per leg. Clients receive precision-5 geometry.
Express skips ETags for its `no-store` responses. On `/loop` and `/path`, the
engine negotiates gzip, Brotli or deflate for JSON of at least 1 KiB. The web
API checks the size of the decompressed body.

`POST /api/routes/loop` calls `POST /loop`. A search can spend 25 seconds
and 64 Valhalla requests, with up to eight in flight. Only a missing road
match gets a wider snap retry. Each search skips duplicate repairs and scales
up to four distinct circuits. When no loop passes at the pin, a shared approach
road can supply a nearby junction for a new Valhalla trip before other starts
are tried. Both endpoints must stay within 1 km of the pin and within 2 m
of each other. The summary and decoded distance must both be within 20% of
the target. Isolated timeouts and 5xx replies can be recovered during search.
A failed search with upstream errors returns `502`, and a search with only
unusable routes returns `422`. Each process admits two searches and eight independent
custom path requests. A full pool returns `429` with `Retry-After`.
See [route engine](../apps/route-engine/README.md) for selection and live tests.

### Manual route planning

The editor in `components/map/editor` keeps drafts and undo history in memory.
The Maps layout passes the current camera and basemap to a new draft once,
for the same account. Unsaved edits prompt before links, browser history
navigation, sign-out and page unload. While routing or retrying, the previous
line is dimmed and only a result for the current draft enables Save.
Authenticated `POST /api/routes/preview` forwards ordered points to the engine's
`POST /path`. Valhalla resolves each leg for bicycle or pedestrian travel.
Custom rides use `bicycle.use_roads = 1` to reduce detours off busy roads
while respecting bicycle access and one-way restrictions. Runs keep pedestrian defaults.
The engine verifies joins and snap distances and converts polyline6 to precision 1e-5.
This flow is independent of the loop generator.

Both editors request `suggestNearby` on previews. Normal snaps remain limited to
30 m. When Valhalla finds no accessible road for a pin (171), the engine checks
the original locations and nearby alternatives in one `/locate` call. It verifies
the proposed route under the same activity, deadline and distance limits. A
proposal contains only the affected pin positions and maximum move (up to 75 m).
Accepting it is an undoable edit and triggers a new preview. Save stays disabled
until the edited draft has a route. Saved drafts omit the preview flag.

`/api/routes` handles GET (list or id), POST (create at revision zero or update)
and DELETE. New or edited geometry is routed again on save and requires review if the preview changed.
Web clients send the page's account in `x-route-account`. A mismatch rejects
the request before storage or routing. The session supplies the owner.
Retries reuse a create ID. A revision or ID conflict offers a copy with a fresh ID.
The shared route rules in `packages/validation/src/route-edit.ts` handle endpoint joins, splits and time estimates.
Returning to an explicitly placed start reuses the final leg. Validation checks
adjacent stops including the implicit closing leg, allowing later revisits.
The Ride/Run selection is stored separately from the routing profile. Activity-only
changes reuse the verified geometry. The next waypoint edit applies the new profile.
`packages/db/src/queries/plans.ts` scopes reads and writes to the session owner
and checks revisions on mutations. Migration 0006 adds `planned_routes`.
A saved plan is a versioned JSON snapshot with integer metre and second totals.
It never contributes to activity history or streaks.

### Data fetching

1. **RSC → Drizzle directly.** `dashboard`, `activities`, `activities/[id]`, `onboarding` call `getActivitiesByUser` / `getActivityDetails` in-process. No HTTP hop. **Also no cache layer** — no `revalidate`, `unstable_cache`, or `cache()`. Every render is a fresh DB round-trip.
   When the sidebar card is visible at desktop widths, the dashboard loads the weekly streak through an authenticated server action after the browser supplies its time zone. The query groups workouts by Monday–Sunday using start time (creation time if missing). Each active week counts once. Only a completed empty week breaks the streak.
   Mobile uses authenticated `GET /api/activities/streak?timeZone=…` with the same query. The streak returns workouts newest first with their sport. Mobile shows the latest sport for each active day and expands the day to list all its workouts. The home feed and streak load concurrently. Tab returns and foreground events share one pending or fresh streak read per account, device time zone and local day for up to five minutes. Pull-to-refresh, confirmed writes and local midnight refresh the streak. Sign-out drops both in-memory caches. Feed cards mount native maps only while viewable.
2. **Client component → route handler `fetch`.** Uploads, feed pagination, onboarding, settings and route planning.

The upload, settings and onboarding pages key their forms by the session user ID.
They send that ID in `x-page-account` on activity, username and preference writes.
A mismatch with the current session returns 403 before the server reads the body.
Mobile can omit this header. The session always supplies the owner.

Settings saves each preference in order and combines rapid edits into the latest
pending choice. A failed final write restores the last confirmed value for that field.

### Page errors

`app/error.tsx` keeps the shared navigation available and retries the failed page
with fresh server data. If the root layout itself fails, `app/global-error.tsx`
provides an independent document with a full reload. Both use `RecoveryPage`
and show only a numeric error reference when available. Next.js still handles
developer diagnostics.

`app/not-found.tsx` handles unknown URLs. Activity and route detail pages have
their own `not-found.tsx` files linking back to the corresponding list. Invalid
IDs, missing records and records outside the signed-in account all use the
same response for each type.

### API surface

| Method · Path | Auth | Validation | Notes |
|---|---|---|---|
| `GET /api/activities` | ✅ 401 | Integer page and limit | Returns the signed-in user's activities as a bare array. Defaults to page 0 and limit 5. Limit is 1–100. Legacy clients can still send `userId`. |
| `GET /api/activities/streak` | ✅ 401 | Time zone | Full-history weekly streak and current workouts. |
| `GET /api/profile` | ✅ 401 | No parameters | Owner's athlete identity, revision, sharing status, visible connections and lifetime activity count. |
| `PUT /api/profile` | ✅ 401 | Name, username, previous username, bio, revision and optional avatar | Update the owner's profile. A stale edit or duplicate username returns 409. |
| `PUT /api/profile/sharing` | ✅ 401 | Preview name, username and revision to enable, current share UUID to disable | Generate or revoke an app link. A stale preview or link returns 409. |
| `GET /api/profile/athlete` | ✅ 401 | Exact username or share UUID | Shared card and the viewer’s relationship to the athlete. Hidden or unknown profiles return 404. |
| `GET`, `PUT /api/profile/follows` | ✅ 401 | List and optional cursor for reads, share UUID and action for writes | Page through the owner's connections, follow, unfollow or remove a follower. |
| `GET /api/profile/photos` | ✅ 401 | Optional activity UUID and cursor | Twelve private thumbnails per page, ordered by workout date, upload time and photo ID. |
| `POST /api/profile/photos` | ✅ 401 | Activity UUID and encoded photo | Re-encode and attach to the signed-in athlete's workout. Duplicate uploads return `added: false`. |
| `GET /api/profile/photo`, `DELETE /api/profile/photos` | ✅ 401 | Activity and photo UUIDs | View or remove one image. A missing or mismatched pair returns 404. |
| `GET /api/profile/progress` | ✅ 401 | Time zone | Twelve-week calendar bounds, dated sport totals and timing coverage. |
| `GET /api/profile/activities` | ✅ 401 | Time zone, optional sport, Monday, day or month, keyword, `segmentReady=1` and cursor | Twelve summaries per page. The first page includes the total. The cursor retains microseconds and the activity UUID. |
| `GET /api/profile/statistics` | ✅ 401 | Time zone and optional four-digit year | Monthly and lifetime totals, adjacent years, route and segment counts and recent gear. |
| `GET`, `POST`, `PUT`, `DELETE /api/profile/gear` | ✅ 401 | Active or retired page, new item or revision-checked edit or deletion | Owner-only gear. Creation may include a workout assignment in the same transaction. |
| `GET /api/profile/gear/item` | ✅ 401 | Gear UUID | Distance and activity count from linked workouts. |
| `GET`, `PUT /api/profile/gear/activity` | ✅ 401 | Workout UUID, previous and next gear UUIDs for writes | Read, replace or clear an assignment. Stale changes and new links to retired items return 409. |
| `GET /api/profile/segments` | ✅ 401 | Optional workout and cursor | Private segments, records, relative outlines and optional workout ranks. |
| `POST`, `DELETE /api/profile/segments` | ✅ 401 | Source workout, name and start/end metres to create, segment UUID to remove | Define a 200 m to 10 km segment or remove it without deleting workouts. |
| `GET /api/profile/segments/track` | ✅ 401 | Workout and zero-based part | One relative route preview with distance markers. |
| `GET /api/profile/segments/attempts` | ✅ 401 | Segment UUID, time zone and optional cursor | Twelve ranked workout times per page. |
| `GET /api/profile/records` | ✅ 401 | Time zone, optional activity UUID | Private personal records and ranks. |
| `GET /api/profile/runs` | ✅ 401 | Time zone | Fastest daily 5K and 10K efforts from dated runs, up to 12 days per event in the last 90 days. |
| `PUT /api/profile/goals` | ✅ 401 | Sport, metric, integer target, time zone, local Monday | Set or stop a weekly recurrence for this week or next. |
| `GET`, `PUT /api/profile/effort` | ✅ 401 | Activity UUID and, on write, a rating of 1–10 or null | Read, update or clear a private rating for a timed workout. |
| `POST /api/activities` | ✅ 401 | ✅ Zod ×3 sources | 12 MB streamed body cap. Owner comes from the session. `201 {success, data}` |
| `GET /api/activities/[activityId]` | ✅ 401 | — | Looks up the activity by ID and session owner. Returns `{ data: activity }` or 404. |
| `DELETE /api/activities/[activityId]` | ✅ 401 | — | Deletes the activity by ID and session owner. Returns 404 on no match. |
| `GET /api/preferences` | ✅ 401 | — | calls `createUserPreferences` → always returns a row |
| `PATCH /api/preferences` | ✅ 401 | Strict partial Zod schema for display preferences and `onBoarded` | Updates only supplied fields for the session user, with a server-generated timestamp. Returns the updated row or 404. |
| `GET /api/user` | ✅ 401 | Optional `checkUsername` uses the same rules as PATCH | Returns the session profile by default. A lookup returns only `{ available }` and treats the user's own handle as available. |
| `PATCH /api/user` | ✅ 401 | hand-rolled regex | `/^[a-z0-9_]{3,20}$/`, `409` if taken, `422` if malformed |
| `POST /api/routes/loop` | ✅ 401 | Loop request and response Zod schemas | Returns up to six distinct loops from the route engine, best first. |
| `* /api/auth/[...all]` | — | library | Better Auth owns it |

### Component map

```text
components/
├── shell/Navbar.tsx        Session-aware header with dropdowns and mobile menu
├── ActivityFeed.tsx        infinite scroll via IntersectionObserver on a 1-px sentinel
├── ActivityCard.tsx        308 lines, tab-indented. Lazy map + lazy card. Sport-adaptive stats
├── upload/UploadScreen.tsx  Manual and GPX forms with URL-selected mode
├── map/
│   ├── Map.tsx             SSR boundary — dynamic(() => import, { ssr: false })
│   ├── MapClient.tsx       MapLibre instance and route/location overlays
│   └── TileLayers.tsx      layer switcher (returns null when isChangeable is false)
├── charts/
│   ├── ActivityChartWrapper.tsx   dynamic(..., { ssr: false }) so Recharts never runs on the server
│   └── ActivityChart.tsx          Altitude vs distance with grade in the tooltip
├── SegmentedControl.tsx    Radio group for authentication and preferences
├── PreferenceFields.tsx    Units and appearance controls for onboarding and settings
└── onboarding/             OnboardingFlow and its five or six slides
```

**The lazy-loading pattern** is load-bearing: a 20-card feed would otherwise mount 20 WebGL contexts.
`ActivityCard` observes itself with `IntersectionObserver` (threshold 0.1) and only mounts the map
when it scrolls into view; `ActivityFeed` wraps each card in `<Suspense>` with a `React.lazy` placeholder.

### Onboarding (web)

`app/onboarding/page.tsx` requires a session and ensures the account has a preferences row. Accounts
that have completed onboarding go directly to the validated destination. Other accounts see Welcome,
Username, Units, Appearance and Review. Choosing Custom adds Unit Details between Units and Appearance.
`resolveOnboarding` derives the visible steps and saved values from the current choice. Metric and
Imperial apply all five defaults from `@repo/units`. If the saved units do not exactly match either preset,
onboarding starts with Custom and preserves the individual choices.

The username field checks availability after a pause in typing. The check is read-only and reserves
nothing. Next saves the handle through `PATCH /api/user`, which checks ownership again. Only Finish
on the review screen sets `onBoarded` through `PATCH /api/preferences` and opens the destination.

### Styling

Tailwind v4 reads the shared palette from `@repo/shared/theme.css` through `app/globals.css`.
The app shell applies the saved theme using `ThemeProvider`. The system setting follows
`prefers-color-scheme`, while explicit light and dark choices override the palette on the shell.
Onboarding previews theme changes immediately and restores the saved theme if the user leaves
before finishing. Step and selection animations respect `prefers-reduced-motion`.

---

## 15. `apps/mobile` — routes, recorder, storage

Expo SDK **57**, expo-router **57**, React Native `0.86.3`, NativeWind `5.0.0-rc.0`, MapLibre Native `11.3.6`.
`main: "expo-router/entry"`. `typedRoutes: true` and `reactCompiler: true` are both enabled.

> [!important] There is **no top-level `app/` directory**
> Routes live under **`src/app/`** — expo-router in SDK 53+ auto-detects it.

### Route map (route groups flatten away)

| URL | File | Purpose |
|---|---|---|
| `/` | `src/app/index.tsx` | ⭐ **the gate** — 3-way redirect |
| `/(auth)/auth` | `src/app/(auth)/auth.tsx` | Combined sign-in / sign-up + Google OAuth |
| `/(onboarding)` | `src/app/(onboarding)/index.tsx` | Five steps, or six with Custom units. Shares step order and preset resolution with web. |
| `/(app)/dashboard` | `src/app/(app)/dashboard.tsx` | Feed + hand-rolled tab bar + FABs |
| `/(app)/routes` | `…/routes/index.tsx` | Private saved routes with lazy map cards |
| `/(app)/routes/new`, `/(app)/routes/[id]` | `…/routes/[id].tsx` | Create or edit a road route |
| `/(app)/recorder/recorder` | `…/recorder/recorder.tsx` | Fullscreen GPS recording |
| `/(app)/recorder/save` | `…/recorder/save.tsx` | Post-recording review + save |
| `/(app)/upload/manual` | `…/upload/manual.tsx` | Manual entry and GPX upload |
| `/(app)/activities/[id]` | `…/activities/[id].tsx` | Detail with a gesture-driven bottom sheet |

**Layouts:** `_layout.tsx` (root — `GestureHandlerRootView` + `Slot` + stale-task cleanup),
`(auth)/_layout.tsx`, `(onboarding)/_layout.tsx`, `(app)/_layout.tsx` (the auth and onboarding gate), `(app)/upload/_layout.tsx`.
There is **no** `recorder/_layout.tsx` — recorder screens inherit the `(app)` Stack.

### The routing gate

```mermaid
flowchart TD
  A["/ (src/app/index.tsx)"] --> B{"useSession pending?"} -- yes --> LOAD["App opening screen"]
  B -- no --> C{"session?"}
  C -- no --> AUTH["/(auth)"]
  C -- yes --> D{"GET /api/preferences .onBoarded?"}
  D -- false --> ONB["/(onboarding)"]
  D -- true --> DASH["/(app)/dashboard"]
  D -- network error --> RETRY["Retry preferences"]
```

Email and Google sign-ins both return to this gate. The theme provider applies the
hydrated preference before the protected stack is displayed. The onboarding screen can
preview a theme until the athlete leaves or commits it.

The branded opening screen stays visible during the session check and, at the root,
while signed-in preferences load. Protected deep links use
the destination skeleton only after the session is confirmed. The feed, weekly
streak, routes, activity details, map, analysis and recording views replace their
own placeholders as each becomes ready. The shared pulse respects reduced motion.

### Mobile dashboard tabs

Home, Maps, Groups and You mount on first visit and retain their layout and
scroll position. Only the selected panel receives touches and accessibility
focus. Record pushes its own stack screen. The tab indicator animates a
translation without moving the layout. Maps alone extends to the top of the
screen with the dashboard actions floating over the map. The bottom tabs stay
available while planning.

The signed-in stack shares one owner header through `AthleteProvider`. Home,
You, Account and workout details use the same display name. Athlete names,
bios and photos live in `athlete_profiles` outside auth cookies. Settings
and Edit profile share the account username. The editor checks its revision
and the last known handle under an account row lock. It preserves the draft
after errors. An omitted photo keeps the previous image, null hides it and
a new upload replaces it. The API accepts still JPEG, PNG and WebP up to
8 MiB and 25 megapixels, re-encoding a 224-pixel square without metadata.

Sharing starts off. `app/athlete.tsx` accepts a validated link ID through
the usual sign-in and onboarding gates. The app keeps that ID in memory
for at most 15 minutes. The viewer query in `queries/social.ts` returns a
separate card with the athlete name, handle, bio and uploaded avatar.
Workouts, counts, streaks, records, email and sign-in images stay private.
Only athletes with sharing enabled can start a follow. Revoking a link
hides that athlete from searches, lists and their corresponding counts.
Relationships persist so the athlete can still unfollow someone or remove
a follower. Re-enabling sharing always creates a fresh UUID. See
`apps/web/test/social.integration.mjs` for the two-account privacy checks.

Gallery links each thumbnail to the workout's Overview and full-screen
photo viewer. Add photo uses the same picker and input limits as the avatar
editor. The server stores an oriented JPEG up to 1440 pixels on the long
edge and a separate 288 × 384 thumbnail in `activity_photos`. Neither keeps
the original metadata. The unique workout and image digest pair handles
upload retries. Visibility follows the owning activity, and deleting the
activity cascades to both image sizes. Profile sharing never grants access.
The opt-in `apps/web/test/photos.integration.mjs` checks these boundaries.

The You tab mounts `components/profile/ProfileTab.tsx` on first visit. Each
profile tab keeps its own scroll position. The sticky headers share a single
Reanimated position so the underline can move between independently mounted
lists. `components/ui/PressFeedback.tsx` scales button content inside a stable
touch area. Reduced motion skips the slide and press animations.
Each list uses `useProfileRefresh` to show its native spinner only during a
pull on that list. Saving in a sheet can invalidate the summary while the
request is deferred until the sheet closes. In Gear and Segments, Android
Back steps through the sheet history and × dismisses the entire sheet.

Progress uses the server's first Monday and sparse day groups to build
twelve complete weeks in
`lib/progress.ts`. The SVG plot, totals and seven-day log change sport and week
locally. Tapping a week or day opens the virtualized Activities list with those
filters. The app stack keeps one detail screen per workout ID. Effort ratings
and weekly goals invalidate the progress summary separately so that history
pagination and photo and gear queries survive a rating change.

More opens Statistics, the existing My routes library, Segments and Gear. The first visit
loads one private summary. Selecting a past year loads that year only,
and sport changes use the same data. The month list includes gaps through
the current local month. Selecting a populated month opens Activities with
the sport and month applied. Back restores the year and sport. Saving or
deleting a planned route advances the route library version so returning
to More refreshes the count without fetching route previews.

The Segments library and the workout's Segments tab share the editor and
personal times sheet. Dragging or typing selects a range on one continuous
part. The server verifies both endpoints against the private timed fixes.
Selecting a result opens the workout on Segments. The opt-in
`apps/web/test/segments.integration.mjs` covers matching, ownership,
concurrent saves, paging, rollback and deletion in testdb.

Each activity can link to one private gear item. The workout detail includes
the assignment. Gear uses the activity history filter `gearId` with the item
UUID or `none` for unassigned workouts. Mileage sums linked workouts through
the current instant. More prefers the most recently used active item. Retiring
an item preserves the links. Deleting an item removes its links and leaves the
workouts intact. `apps/web/test/gear.integration.mjs` verifies owner isolation,
competing assignments, retries, retirement, totals and deletion.

Best efforts opens the winning workout directly on its ranked sections, with
the start and finish shown in the athlete's preferred distance units.
`apps/web/test/records.integration.mjs` checks independent interpolation,
transactions, isolation and deletion in testdb with generated or supplied GPX.

Progress includes the current goal and next scheduled change per sport,
including All sports. Distances are in metres, time in seconds and counts in
activities. A zero target stops recurrence from its effective Monday. Goals
use the open week's totals regardless of the selected historical chart point.
The activity overview offers a private 1–10 rating. Weekly relative effort sums
duration in seconds times rating before converting to whole points per minute.
The card compares the last two complete weeks and shows coverage. Without
ratings in those weeks it compares time logged. The history includes this week.

Run estimates require five qualifying days in 90 days, including one in
the last 28 days. The estimated time is the median of the latest three.
The displayed range uses the mean absolute error when predicting each
later result from its preceding three. The pace calculator works separately.

`useProfile.ts` scopes in-memory results by account and query, cancels stale
reads and observes the feed revision after activity writes. A foreground
event, local midnight, change of zone or pull to refresh also refreshes the
visible data. Home and You share the same streak request. Tests in
`packages/db/test/profile.integration.mjs` and
`apps/web/test/profile.integration.mjs` are opt-in local testdb checks. They
use temporary accounts and remove their own fixtures.

`useTabMaps` delays cold map creation by 100 ms. Rapid switches keep the
same MapLibre views attached, including visible Home previews. The Android
dashboard uses textures so hiding a panel also hides the map. After 20 seconds
away from a tab, or a memory warning while hidden, its native maps are released.
The selected loop stays in React state. Leaving the dashboard also starts
the idle timeout.

### Mobile error recovery

The root `Slot` uses Expo Router's `unstable_screenErrorBoundary` to retry a failed
screen while keeping the navigation stack mounted. The root layout also exports
an `ErrorBoundary` that works without the app's theme or navigation providers.
`src/app/+not-found.tsx` sends unknown links back through the routing gate.
Expo's development diagnostics remain enabled.

Activity and saved route details use `DetailLoader` to validate IDs and distinguish
unavailable items from retryable request failures. Retries repeat the read only.
The shared `RecoveryScreen` shows guidance without exposing exception messages.

### Mobile dialogs

`src/components/ui/ActionModal.tsx` hosts native modals. Cards handle confirmations
and short forms, sheets handle lists and pickers, and the fullscreen presentation
allows custom overlays. The docked presentation uses
`@gorhom/bottom-sheet` inside the screen so the map remains interactive. Both
the handle and scrollable content drive the sheet.

### Native route planning

The Maps sheet keeps **Create route** and map styles beside **Plan a loop**.
Expanding it exposes activity, start and finish, target distance and optional
seed. Choosing a point on the map returns to the expanded planner. Generating
routes collapses it for comparison. **My routes** opens the private library.

`RouteSession` carries the basemap choice and camera in memory for the signed-in
stack. A saved plan opens with its full route in view. Edits leave the camera
alone until the user taps Fit. In `components/map/editor`, pins stay mounted
when switching between Add and Edit. Android uses live MapLibre markers,
offsets the dragged marker and converts its drop back to map coordinates.
iOS uses native draggable view annotations. Edit ignores empty map taps.
Undo and redo follow the draggable route summary, which shows distance, time,
waypoints and relative leg lengths. The waypoint sheet works in both modes.
Select a leg and tap a new location to insert a stop. If several legs share
the tapped road, a sheet offers each leg once in travel order. Drag either endpoint
onto the other to join them and pull the joined marker away to split it.

`lib/routes.ts` uses the authenticated client for the same endpoints as web.
`usePreview` coalesces edits for 110 ms, cancels stale requests and retains up
to 20 results within a two-million-character encoded shape budget. Pending
routes are dimmed and cannot be saved. Activity selection preserves geometry.
The library uses cursor pages of six, pull-to-refresh and FlatList viewability
to defer map creation for 200 ms. Leaving the screen releases card maps.
Saving invalidates the list on return. Recording state is independent.

### The activity detail bottom sheet

Activity details use a docked `ActionModal` with fixed Gorhom snap points. The sheet
opens at 50% of the screen height, collapses to 22% for the map and expands to 100%
for details. Activities without a recorded route open directly at 100%.

The handle and `BottomSheetScrollView` share the drag. The summary leads with distance
and duration, followed by the sport's pace or speed and elevation gain. The tab row
sticks below the safe-area navigation bar. Its back and menu controls stay mounted as
their floating backgrounds fade into the bar. The map moves with the space revealed by
the sheet and keeps the athlete's zoom and pan.

### Native configuration (`app.json`)

```json
{ "scheme": "mobile", "userInterfaceStyle": "automatic" }
```
- **iOS** `UIBackgroundModes: ["location", "fetch"]` + three location usage strings
- **Android** permissions: `ACCESS_COARSE/FINE/BACKGROUND_LOCATION`, `FOREGROUND_SERVICE(_LOCATION)`, `POST_NOTIFICATIONS`, `RECEIVE_BOOT_COMPLETED`
- `expo-location` plugin with `isAndroidBackgroundLocationEnabled: true` and a foreground-service notification

> [!note] A **dev client** is required
> `android/` is committed prebuild output (no `ios/`). MapLibre Native and background location do not
> work in Expo Go. `apps/mobile/AGENTS.md` is three lines: *"Expo HAS CHANGED. Read the exact versioned
> docs at https://docs.expo.dev/versions/v57.0.0/ before writing any code."*

### Mobile recording storage

| AsyncStorage key | Contents |
|---|---|
| `@strava_clone_active_session_v2:<userId>` | In-progress or paused recording for one account |
| `@strava_clone_background_recording_v1` | Account and recording ID bound to the native GPS task |
| `@strava_clone_activities_v2:<userId>` | Local archive of published activity summaries |

Legacy unowned recordings remain on disk because their originating account cannot be
verified. The current recorder reads only account-scoped keys.

### Mobile charts (Skia)

Analysis loads `victory-native` and Skia on demand. On Expo web, Metro serves Skia's
matching CanvasKit WebAssembly asset before the chart module loads. Missing samples
and chart failures leave the other tabs usable.

`components/charts/chartMath.ts` keeps the first and last fixes and local peaks and
valleys in track order, up to 500 points. The x-axis uses metres until display.
Grade uses metre deltas, ignores movements below 0.5 m, clamps at ±50% and smooths
across two neighbouring samples on each side.

`ActivityChart.tsx` starts at the highest point. Taps and horizontal drags select a
sample. Victory's matched index drives the marker and all three readouts on the UI
thread, keeping the last selection visible after release.

---

## 16. `apps/tile-provider` + `@repo/maps` — self-hosted tiles

### The self-hosting decision

> [!important] The default map on **both** platforms is a self-hosted South-India vector tileset
> `DEFAULT_TILE_PROVIDER = "southIndia"`. Both clients can read PMTiles through
> `south-india.pmtiles`. The tile provider streams bounded ranges
> from the local archive or signs requests to the private Altare U3 object.
> A blank client archive URL selects XYZ tiles from MBTiles.
> Both formats share the same styles. See the [tile-provider README](../apps/tile-provider/README.md).

### The data flow

```mermaid
flowchart LR
  subgraph Build["One-time, offline (tilemaker)"]
    PBF["south-india.osm.pbf<br/>483 MB"] --> LUA["data/process.lua<br/>OSM tags → layer/class/minzoom"]
    CFG["data/config.json<br/>layer zoom ranges"] --> TILE
    LUA --> TILE["south-india.mbtiles<br/>SQLite, gzip MVT"]
    TILE -->|go-pmtiles| ARCHIVE["south-india.pmtiles"]
  end
  subgraph Serve["Runtime"]
    TILE -->|"readonly: true"| TP["apps/tile-provider<br/>Cpeak on :4000"]
  end
  subgraph Client
    ST["@repo/maps<br/>southIndiaLayers + style"] --> MAP["MapLibre GL / Native"]
    MAP -->|"GET /tiles/{z}/{x}/{y}.pbf"| TP
    MAP -->|"PMTiles ranges"| TP
    TP -->|"local"| ARCHIVE
    TP -->|"u3 signed GET"| U3["Altare U3 / south-india.pmtiles"]
  end
```

### `@repo/maps` — 4 providers, style builder

| id | type | source | zoom |
|---|---|---|---|
| `openstreetmap` | raster | `https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png` | max 19 |
| `esriSatellite` | raster | Esri World Imagery — ⚠️ **`{z}/{y}/{x}`**, row before column | max 19 |
| **`southIndia`** ⭐ | **vector** | PMTiles or `${TILE_SERVER_URL}/tiles/{z}/{x}/{y}.pbf` | **4–14** |
| `southIndiaDark` | vector | same tiles, dark palette | **4–14** |

`southIndia` carries `bounds: [73.193, 7.812, 81.638, 16.479]` (South India) and
`center: [77.5946, 12.9716, 10]` (Bengaluru).

**`TILE_SERVER_URL` precedence:** `NEXT_PUBLIC_TILE_SERVER_URL` → `EXPO_PUBLIC_TILE_SERVER_URL` →
`http://localhost:4000`. Both clients trim whitespace and trailing slashes and
use HTTPS for bare hostnames. An omitted PMTiles URL defaults to
`/south-india.pmtiles` on that origin. An explicitly blank value selects XYZ,
which requires a provider with local MBTiles.

**`TILE_GLYPHS_URL`** is MapLibre's public demo glyph server — MBTiles ships no fonts, so the six
`symbol` layers in the South India style need an external font source.

`southIndia.ts` is a hand-written layer stack (18 entries) in a light, Mapbox-like palette:
background → landcover/landuse → water/waterway → building → tunnel → road cased fills (zoom-interpolated
widths via a nested `match` on `class`) → road labels → place labels (city/town/village/neighbourhood)
→ POIs. Roads use the OpenMapTiles class set (`motorway`, `trunk`, `primary`, `secondary`, `tertiary`,
`minor`, `service`, `path`), with links folded into their parent class and tagged `ramp`. All symbol
layers share a white text halo, `text-allow-overlap: false`, and
`symbol-sort-key: coalesce(get("rank"), 100)`. The layer `source-layer` names and `["get","class"]`
reads mirror exactly what `process.lua` emits.

`southIndiaDark.ts` is a **variant, not a replacement**. `createSouthIndiaLayers(palette)` builds both
palettes through the same function, so every filter, zoom stop, width and label placement is identical
and only the colours differ. The light palette is still the default; dark is an explicit choice in
the web Layers menu and the mobile "Choose Map Style" sheet. `TILE_SCHEME_VARIANTS` plus
`getTileProviderForScheme(id, scheme)` let an adapter switch schemes without hard-coding ids in either
app; raster providers are scheme-agnostic and pass through.

Both apps use their `useMapProvider` hook so the app theme picks the palette on load and on every
theme change; a manual Light/Dark choice wins until the theme changes again. A palette swap never
calls `setStyle`: `applyMapLibrePaint()` writes the new paint properties onto the same layers in
web, and mobile renders the basemap layers as declarative `<Layer>` children over a stable
source-only style. Because both palettes share `*-color-transition` props (400 ms), tiles stay put
while the colours fade. `setStyle` is only used for an actual source change (e.g. to satellite).

> [!tip] One non-obvious correctness requirement in `adapters/maplibre.ts`
> ```ts
> // tileSize must be ABSENT (not undefined) on a vector source, or MapLibre
> // throws "vector tile sources must have a tileSize of 512" and aborts the
> // style halfway through loading.
> if (provider.type === "raster") source.tileSize = provider.tileSize ?? 256
> ```
> The conditional **assignment** (not the object literal) is the whole point — `extend()` copies own
> enumerable keys, so a present-but-`undefined` key breaks it too.

### `apps/tile-provider` — the server

Cpeak `^2.9.2` (zero-dependency Node HTTP micro-framework), run directly from TS via `tsx`.

```mermaid
flowchart TD
  BOOT["index.ts: top-level await"] --> EX["existsSync(TILES_DB_PATH)?"]
  EX -- "no, local" --> EXIT1["process.exit(1) with a helpful message"]
  EX -- "no, U3" --> SERVE
  EX -- yes --> OPEN["openMbtiles() — readonly, fileMustExist"]
  OPEN --> CHECK["Read metadata, check pbf format and sample tile gzip header"]
  CHECK --> SERVE["Log source and listen (default :4000)"]
```

| Endpoint | Response |
|---|---|
| `GET /south-india.pmtiles` | HTTP byte ranges from local storage or signed U3 reads (up to 4 MiB per U3 request) |
| `GET /tiles/:z/:x/:y[.pbf]` | `application/vnd.mapbox-vector-tile` + `content-encoding: gzip`, **ETag = tileset fingerprint (size + mtime) + tile coordinate**, `cache-control: public, max-age=21600` (six hours), **304** on matching `If-None-Match`, `400` with Zod issues, `404` JSON |
| `GET /health` | `{ status, format, minzoom, maxzoom }` from startup, `no-store` |
| `GET /metadata` | Startup metadata incl. `vectorLayers`, weak ETag revalidation and precompressed gzip/Brotli variants for JSON of at least 1 KiB |

Without MBTiles, U3 mode serves only the archive and a minimal health response.
All endpoints are unauthenticated and CORS-open for any origin (a single `app.beforeEach(cors())`).

**The two structural gotchas:**
1. **`.pbf` is handled by suffix-stripping inside `parseCoord`, not by a second route.** A Cpeak `:param` matches a whole path segment, so one route answers both forms. *Adding* `/tiles/:z/:x/:y.pbf` would land on the same router node and **throw as a duplicate at boot.**
2. **Raw bytes bypass Cpeak's helpers** — Cpeak has JSON/file/compression helpers but none for raw bytes, so it is `res.setHeader()` + `res.end(buffer)`.

### The XYZ ↔ TMS flip

```ts
// packages/tiles/src/tileId.ts — parameter order is (y, z), NOT (z, y)
export function toStorageRow(y: number, z: number) { return 2 ** z - 1 - y }
```
MBTiles indexes in **TMS** (row 0 at the bottom), while every map client asks in **XYZ** (row 0 at the
top). The spec's own example, quoted in the code: z=11, y=791 → `2^11 - 1 - 791 = 1256`.
**Getting this wrong yields a vertically mirrored map.** There is no inverse function and no test.

> [!note] `packages/tiles` exists as a **library**, not just for this service
> All SQLite + validation logic lives there so `apps/web` and `apps/mobile` can read tiles directly
> later without an HTTP hop. Nothing in the monorepo uses it that way **yet**.

---

## 17. Environment variables

### `apps/web/.env` (copy `.env.example`)

| Var | Read by | Purpose | In `.env.example`? |
|---|---|---|---|
| `DATABASE_URL` | `packages/db/src/db.ts` | Pooled Postgres (Neon). **The only var the Next build needs.** | ✅ |
| `DATABASE_URL_DIRECT` | `drizzle.config.ts` only | Unpooled connection for migrations (DDL) | ✅ |
| `BETTER_AUTH_SECRET` | Better Auth implicitly | Signs session tokens | ✅ |
| `BETTER_AUTH_URL` | Better Auth implicitly | Canonical origin → cookie domain/secure | ✅ |
| `NEXT_PUBLIC_PMTILES_URL` | `apps/web/components/map/MapClient.tsx` | Archive path or absolute URL for both South India palettes, set at build time | ✅ |
| `NEXT_PUBLIC_TILE_SERVER_URL` | `packages/maps/src/tileServer.ts` | Base URL of the tile service | ✅ |
| `ROUTE_ENGINE_URL` | `app/api/routes/engine.ts` | Private routing service, defaults locally to `http://localhost:8003`. Required on Vercel preview and production | ✅ |
| `CLIENT_ID` | `lib/auth.ts` | Google OAuth client id — ⚠️ **misspelled** | ✅ |
| `CLIENT_SECRET` | `lib/auth.ts` | Google OAuth client secret — ⚠️ **misspelled** | ✅ |
| `EXPO_PUBLIC_API_URL` | `lib/auth.ts` `trustedOrigins` | Expo app's API base. **Must match the mobile client's `baseURL` or mobile auth fails cross-origin.** | ❌ |
| `NEXT_PUBLIC_BETTER_AUTH_URL` | `lib/auth-client.ts` | Browser auth base. Falls back to page origin if unset. | ❌ |

### `apps/mobile/.env`

| Var | Read by |
|---|---|
| `EXPO_PUBLIC_API_URL` | `src/lib/env.ts` requires this backend URL at startup. The auth client and mobile API requests use the validated value. |
| `EXPO_PUBLIC_PMTILES_URL` | Native archive URL or path resolved against `EXPO_PUBLIC_TILE_SERVER_URL`. |
| `EXPO_PUBLIC_TILE_SERVER_URL` | `packages/maps/src/tileServer.ts` (the web var also works as a fallback) |

### `apps/route-engine/.env`

`HOST` defaults to loopback, `PORT` to `8003` and `VALHALLA_URL` to
`http://localhost:8002` locally. On Vercel, the Express function uses
`dist/app.mjs`, which bundles workspace TypeScript at the app level.
Preview and production require a reachable `VALHALLA_URL`. Keep these
services private. The engine has no public fallback.

### `apps/tile-provider/.env`

| Var | Default | Notes |
|---|---|---|
| `PORT` | `4000` | Integer from 0 to 65535. Blank or invalid values fall back to 4000. |
| `HOST` | `0.0.0.0` | |
| `TILES_DB_PATH` | `data/south-india.mbtiles` | Read-only, optional in U3 mode |
| `PMTILES_SOURCE` | `local` | Switch both clients between local files and `u3` |
| `U3_BUCKET`, `Endpoint`, `Region`, `Access_Key_ID`, `Secret_Access_Key` | — | Private Altare settings for signed range requests |

> [!danger] Secrets hygiene
> `apps/web/.env` on disk contains a live Postgres password, a live `BETTER_AUTH_SECRET`, and a live
> Google OAuth secret. It **is** gitignored (root + `apps/web/.gitignore`), but if this workspace has
> ever been synced to a cloud IDE or copied into a container layer, rotate them and verify with
> `git log --all -- apps/web/.env`.

---

## 18. Commands & tooling

### Root (`package.json`)

| Command | Runs |
|---|---|
| `pnpm dev` | Wait for local Valhalla, then start web, mobile, tile-provider and route-engine in parallel |
| `pnpm web` | `pnpm --filter web dev` → `next dev --turbopack` |
| `pnpm app` | `pnpm --filter mobile dev` → `expo start` |
| `pnpm app:android` | `pnpm --filter mobile android` → prebuild + `run:android` (dev client) |
| `pnpm tiles` | `pnpm --filter tile-provider dev` → `tsx watch src/index.ts` |
| `pnpm engine` | `pnpm --filter route-engine dev` → `tsx watch src/index.ts` |
| `pnpm lint` | `biome lint` (the only real linter) |
| `pnpm dbg` / `dbm` / `dbp` | `drizzle-kit generate` / `migrate` / `push` |
| `pnpm test` | Tile provider, route engine, shared, web and mobile tests |

### Local dev order

1. `pnpm dbm` (or `dbp`) — apply migrations to Postgres
2. Build the local graph once with `./services/valhalla/build.sh`. The build stages the timezone database and graph archive before replacing each file. Both build and startup use Python 3 to check the configuration and indexed archive. Run `pnpm dev` to start Valhalla and all four apps.
3. `pnpm app:android` — the mobile app needs `EXPO_PUBLIC_API_URL` pointing at your **LAN** IP, not `localhost`

### Linting

```bash
pnpm lint                                  # Biome lint for the workspace
pnpm --filter web lint                     # Biome lint for the web app
```

---

## 19. Deployment

`Dockerfile` is a multi-target build on `node:22-alpine`:

```mermaid
flowchart LR
  B["base<br/>build tools + pnpm"] --> D["deps<br/>all workspace manifests<br/>pnpm install --frozen-lockfile"]
  D --> S["source<br/>COPY . ."]
  S --> WB["web-build<br/>ARG DATABASE_URL<br/>ARG NEXT_PUBLIC_TILE_SERVER_URL<br/>pnpm --filter web build"]
  WB --> W["web<br/>.next/standalone → /app<br/>CMD node apps/web/server.js"]
  W -->|.next/static| H["apps/web/http/Dockerfile<br/>Brotli + gzip → Nginx"]
  S --> TB["tiles-build<br/>pnpm deploy --prod<br/>tile-provider"]
  TB --> T["tiles<br/>tsx src/index.ts<br/>TILES_DB_PATH=/app/data/south-india.mbtiles"]
  S --> M["mobile<br/>expo start --web --port 8081"]
```

- `output: "standalone"` in `next.config.ts` is what makes the web target's 2-line `COPY` possible.
- The deps stage now copies **every** workspace manifest, so pnpm installs the whole workspace. The old
  three-manifest list left `@repo/gpx`, `@repo/maps`, `@repo/units`, `@repo/types`, `@repo/tiles`,
  `apps/mobile` and `apps/tile-provider` without `node_modules` symlinks.
- `DATABASE_URL` is a build `ARG` only because the DB module is imported while Next collects page data;
  the runtime value comes from the environment. `NEXT_PUBLIC_PMTILES_URL` and `NEXT_PUBLIC_TILE_SERVER_URL` are build args because
  Next inlines `NEXT_PUBLIC_*` into the browser bundle.
- The tile target runs `pnpm deploy --prod --legacy` to get a self-contained copy of the tile-provider,
  its workspace packages and production dependencies. The tile provider and route engine start with
  `node --import tsx src/index.ts` so the TypeScript loader runs in the server process.
- The mobile target runs `pnpm deploy --legacy` for just the mobile workspace, then the Expo/Metro dev
  server. It is not a production mobile build; native binaries still ship through EAS (`f2e55542-…`,
  owner `redstonenights-team`). `metro.config.js` reads `packages/shared/theme.css` through a relative
  path, so the deploy copies that one file to `/packages/shared/`.

### `compose.yaml`

`pnpm compose:up` (or `docker compose up --build`) starts:

| Service | Port | Notes |
| --- | --- | --- |
| `web` | 3000 | Nginx serves the Next build's static assets and proxies other requests to `web-next`. |
| `web-next` | 3000 (internal) | Next.js app, API and Better Auth. Reads `apps/web/.env` if present. |
| `tiles` | 4000 | Read-only bind mount of `apps/tile-provider/data`; `TILES_DB_PATH=/app/data/south-india.mbtiles`. |
| `mobile` | 8081 | Expo/Metro bundler and web preview. Reads `apps/mobile/.env` if present. |

Compose supplies `web-next` as a build context for `web`. Both images therefore
use the same build ID and chunk names. The HTTP image precompresses JS and CSS
of at least 1 KiB with Brotli and gzip. Nginx serves whole JS, CSS and WOFF2
files under `/_next/static/` with immutable caching. It passes byte ranges,
missing assets and all application traffic to Next with request and response
buffering disabled. Its upstream pool retires idle sockets after 10 seconds.

The `.mbtiles` is deliberately **not** baked into the image. `.dockerignore` excludes `**/*.mbtiles` and
`**/*.osm.pbf` (they are hundreds of MB), and Compose mounts the data directory into the tile container
read-only. To swap tilesets, point the volume / `TILES_DB_PATH` at another file.

`env_file` uses `required: false`, so the stack still starts without a local `.env`; copy the example
files for auth / database / mobile URLs. For a physical phone set `REACT_NATIVE_PACKAGER_HOSTNAME` and
the `EXPO_PUBLIC_*` URLs to your LAN IP. Restart `mobile` after changing `EXPO_PUBLIC_*` because Metro
inlines them.

> [!note] Migrations still run out-of-band
> `.dockerignore` excludes `**/drizzle`, so migrations never reach the image. Run `pnpm dbm` against
> `DATABASE_URL_DIRECT`.


---

## 20. Invariants — do not break these

> [!danger] If you only read one section, read this one
> These are the properties the codebase is built around. Violating any of them produces subtly wrong
> data rather than a crash.

1. **Storage units are integer metres and integer seconds.** `distance`, `duration`, `elevationGain`, `elevationLoss` are all `integer` columns. Convert for display, never for storage.
2. **`userId` for writes comes from the session, never from the request body.** This is the one place ownership is enforced at creation.
3. **Every normalizer must return `NormalizedActivityData`**, and must use the `to*` coercion helpers so `NaN` / `Invalid Date` can never reach Postgres.
4. **Any error other than `ZodError` / `NormalizationError` is a server bug** — rethrow it to get a 500. Do not launder server faults into user-facing validation errors.
5. **Stats and streams come from RAW points; only the polyline is simplified.** Do not "optimize" by simplifying before computing.
6. **Activity, streams, timed efforts, tracks and segment matches are written in one transaction** (`CreateActivity`).
7. **Polyline precision is 1e-5 and the format is Google Encoded Polyline v1.** Anything that changes it invalidates every stored `encoded_polyline`.
8. **XP/coord conversion at the boundary only.** `ActivityPoint.latitude` → `RawTrackpoint.lat` happens in exactly one place per normalizer.
9. **The active session in AsyncStorage is the source of truth**; the hook is a projection of it. Never compute distance in the hook.
10. **GPS listeners receive committed state.** Both background and foreground fixes flow through the same storage mutation before updating the recorder.
11. **Packages ship raw TS.** Adding a `build` step to any `packages/*` is a significant architectural change.
12. **`tileSize` must be absent on vector sources** (not `undefined`).
13. **MBTiles rows are TMS.** `toStorageRow(y, z)` — argument order is `(y, z)`.

---

## 21. Known gaps, bugs & sharp edges

> [!warning] Documented deliberately so you don't rediscover them
> These were found by reading the code, not reported by users.

### 🔴 Security

| Issue | Where | Detail |
|---|---|---|
| **Error leakage** | `api/activities/route.ts` GET | `NextResponse.json({ error: err }, …)` serialises the **raw thrown error**, including stack/DB detail. |
| **`DeleteActivity`'s optional `userId`** | `packages/db` | Omit the argument and any caller can delete any activity. There is no RLS behind it. |

### 🟠 Correctness

| Issue | Where | Detail |
|---|---|---|
| **UTC vs local formatter disagreement** | `@repo/units/timestamp` | `toDateAndTime` uses `toISOString()` (UTC); `formatDateAndTime` uses local methods. |
| **`altitudeData` plots missing elevation at 0** | `packages/gpx/src/streams.ts` | `p.ele ?? 0`, while `computeElevation` correctly *skips* nulls. Inconsistent. |
| **Un-timestamped GPX produces a nonsense time axis** | `packages/gpx/src/streams.ts` | `timeData[i] = i` (the index) when a point has no timestamp, mixed into an array otherwise measured in seconds. |
| **Migration 0004 not backfill-safe** | `drizzle/0004_*.sql` | The `text → enum` cast aborts if any row has a `type` outside the five labels. |

### 🟡 Dead code & drift

| Item | Where |
|---|---|
| `lat`/`lng` arrays built then discarded | `packages/gpx/src/streams.ts` — dead work on every call. |
| `MetaDataSchema` exported, zero call sites | `packages/validation` |
| `preferences.theme` collected, stored, never applied | see [[#14. `apps/web` — routes, data fetching, components]] |
| Older saves lack continuous GPS | Private segments require a new timed import or recording. |
| Two different "default" preference objects | `useOnboarding.DEFAULT_PREFS` (`system`/`24h`) vs `ActivityFeed.DEFAULT_PREFERENCES` (`light`/`12h`) |
| `ActivityPoint.speed`/`accuracy` are validated then discarded | mobile normalizer drops them |
| `movingTimeSeconds` / `avgSpeedMps` accepted and never persisted | `MobileActivitySchema` |
| Unit string unions declared 2–3 times independently | `@repo/units/types.ts` vs DB enums vs `MetaDataSchema` |
| `UnitPreferences`, `MetaDataType`, `tilesType`, `metadataType` exported, never used | various |
| Typos: "Upload Activitiy", `CLIENT_ID`, `ActivtyCard.tsx` | various |

### 🟠 Performance

- **Zero indexes in the entire schema.** Every activity list is a sequential scan + sort.
- **Offset pagination** (`LIMIT/OFFSET`) degrades linearly with page depth.
- **No server-side caching** on the RSC pages — every navigation is a full DB round-trip.
- **`getActivityDetails` issues 4 separate statements** (activity, streams, user, preferences), not one JOIN.

---

## 22. Glossary

| Term | Meaning here |
|---|---|
| **Activity** | One recorded/uploaded/typed workout. The central entity. |
| **Source** | Where an activity came from: `"mobile" \| "gpx" \| "manual"`. |
| **Normalization** | Converting a source-specific payload into `NormalizedActivityData`. |
| **RawTrackpoint** | Internal point shape: `{ lat, lng, ele, time }`. |
| **ActivityPoint** | Client-facing point shape: `{ latitude, longitude, altitude, speed, accuracy, timestamp }`. |
| **Stream** | One of four parallel `number[]` arrays (`time`, `distance`, `altitude`, `speed`) powering the charts. |
| **Polyline** | Google Encoded Polyline v1 string; **the only stored geometry**. |
| **Simplification** | Douglas-Peucker, ε = 0.0001 (≈ 10 m). Applied to the polyline only. |
| **Canonical units** | Integer metres, integer seconds, `real` m/s. |
| **Haversine** | Great-circle distance between two coordinates; R = 6 371 000 m. |
| **Dead-band** | The 2 m threshold below which an elevation step is discarded entirely. |
| **Projection** | The hook's React state being a view of the AsyncStorage session. |
| **ETag = fingerprint + coordinate** | The tile server uses `"<size>-<mtime>-z/x/y"` as the ETag, so replacing the tileset invalidates cached tiles. |
| **XYZ vs TMS** | Tile row axis direction. MBTiles stores TMS; map clients ask for XYZ. |
| **MBTiles** | A SQLite file holding a pre-rendered tile pyramid (+ metadata). |
| **Vector tile (MVT/pbf)** | Compact binary vector geometry per tile, gzip-compressed. |
| **`db.query` vs `db.select`** | Drizzle's relational API (follows `with:`, needs the `schema` passed to `drizzle()`) vs the core query builder. |
| **`$inferSelect` / `$inferInsert`** | Drizzle's type derivation from a table definition. |
| **`$onUpdate`** | Drizzle-Kit feature that bumps a timestamp column on update (not a Postgres `ON UPDATE`). |
| **`proxy.ts`** | Next 16's rename of `middleware.ts`. |
| **RSC** | React Server Component. Runs on the server, can query the DB directly. |
| **`proxy` (the pattern)** | A tiny closure component passed as a Server Action prop. |
| **`$fetch`** | Better Auth's fetch wrapper — serializes the body and attaches the session automatically. |
| **`as any` on a href** | Silences `typedRoutes`; a common source of broken mobile navigation. |
| **Dev client** | An Expo build with native modules — required for MapLibre Native + background location. |

---

## 23. File index — "where do I look?"

### "How does an activity get created?"

| # | File | Why |
|---|---|---|
| 1 | `apps/web/app/api/activities/route.ts` | The gate: auth, size cap, source dispatch, error taxonomy |
| 2 | `apps/web/lib/normalization/index.ts` | The barrel |
| 3 | `apps/web/lib/normalization/{gpx,manual,mobile}.ts` | The three normalizers |
| 4 | `apps/web/lib/normalization/shared.ts` | `NormalizedActivityData` + coercion helpers |
| 5 | `packages/validation/src/zodSchema.ts` | The input contract |
| 6 | `packages/gpx/src/{parser,verify,haversine,simplify,polyline,stats,streams,efforts,segments}.ts` | GPS processing and matching |
| 7 | `packages/db/src/queries/activities.ts` | `CreateActivity` — the transaction |

### "How are routes generated?"

| Concern | File |
|---|---|
| Authenticated engine calls | `apps/web/app/api/routes/{engine,routing}.ts` |
| Loop search and request budget | `apps/route-engine/src/loop/{search,candidate,budget}.ts` |
| Route quality and geometry | `apps/route-engine/src/loop/quality.ts`, `apps/route-engine/src/geo/analysis.ts` |
| Custom paths and pin corrections | `apps/route-engine/src/server/{path,nearby}.ts` |
| Valhalla transport and validation | `apps/route-engine/src/valhalla/{client,route,locate,status}.ts` |

### "How does the route library load?"

`/maps/routes` renders six summaries at a time. The server page and authenticated
`GET /api/routes/feed` share `apps/web/lib/route-feed.ts`. Omit the cursor for the first batch. The cursor uses the
exact PostgreSQL update time and route ID, scoped to the signed-in owner.
Only the preview copy of the joined legs is simplified. The editor keeps the
original snapshot. `RouteFeed.tsx` fetches near the end of the list and mounts
static maps only for cards that stay visible for 200 ms.

### "How does the map work?"

| Concern | File |
|---|---|
| Style / layer stack | `packages/maps/src/styles/southIndia.ts` |
| Provider registry + default | `packages/maps/src/providers.ts` |
| Style builder (source + layers) | `packages/maps/src/adapters/maplibre.ts` |
| Tile server URL resolution | `packages/maps/src/tileServer.ts` |
| Web map (MapLibre GL JS) | `apps/web/components/map/MapClient.tsx` |
| Mobile map (MapLibre Native) | `apps/mobile/src/components/map/Map.tsx` |
| Tile HTTP service | `apps/tile-provider/src/routes/tiles.ts` |
| XYZ↔TMS | `packages/tiles/src/tileId.ts` |
| Tileset build inputs | `apps/tile-provider/data/{config.json,process.lua}` |

### "How does recording work?"

| # | File | Why |
|---|---|---|
| 1 | `apps/mobile/src/lib/locationTask.ts` | The native background task + pub/sub |
| 2 | `apps/mobile/src/lib/activeSessionStorage.ts` | The session object, buffering, distance math, pause |
| 3 | `apps/mobile/src/hooks/useActivityRecorder.ts` | The React state machine |
| 4 | `apps/mobile/src/app/(app)/recorder/recorder.tsx` | The screen |
| 5 | `apps/mobile/src/app/(app)/recorder/save.tsx` | Review + save |
| 6 | `apps/web/lib/normalization/mobile.ts` | The server side of the same activity |

### "How does auth work?"

| Concern | File |
|---|---|
| Server config | `apps/web/lib/auth.ts` |
| Better Auth mount | `apps/web/app/api/auth/[...all]/route.ts` |
| Web client | `apps/web/lib/auth-client.ts` |
| Web sign-in UI and callback validation | `apps/web/app/auth/page.tsx` and `apps/web/lib/auth-destination.ts` |
| Route gating | `apps/web/proxy.ts` |
| Mobile client + SecureStore + staleness logic | `apps/mobile/src/lib/auth-client.ts` |
| Mobile auth UI | `apps/mobile/src/app/(auth)/auth.tsx` |
| Mobile gate | `apps/mobile/src/app/index.tsx` + `(app)/_layout.tsx` |
| Tables | `packages/db/src/schema.ts` (`user`, `session`, `account`, `verification`) |

### "Where are the preferences / units formatted?"

| Concern | File |
|---|---|
| Storage + schema | `packages/db/src/schema.ts` → `user_preferences` |
| Queries | `packages/db/src/queries/preferences.ts` |
| API | `apps/web/app/api/preferences/route.ts` |
| Onboarding (web) | `apps/web/app/onboarding/page.tsx` + `components/onboarding/` |
| Onboarding (mobile) | `apps/mobile/src/app/(onboarding)/index.tsx` + `hooks/useOnboarding.ts` |
| **All conversions & formatting** | `packages/units/src/*` — the single place to look |
| Username API | `apps/web/app/api/user/route.ts` |

### "What should I read to understand the data model?"

1. `packages/db/src/schema.ts` — every table, column, enum, and relation
2. `packages/db/drizzle/*.sql` — the five migrations in order
3. `packages/db/src/queries/*.ts` — how rows are actually read and written
4. `apps/web/lib/normalization/shared.ts` — the canonical shape the DB is fed
5. `packages/types/src/*.ts` — the DTOs shared with the client

---

> [!tip] Keeping this document alive
> - When you add a package, a table, or a source → update §4, §5, §6.
> - When you add an invariant → add it to §20. That section is the highest-value part.
> - When you find a new sharp edge → §21. Future-you will be grateful.
> - Cross-link aggressively. Every "see §N" is a link you can follow without leaving Obsidian.

---

<div align="center">

*Strava Clone — System Map · living document · keep in sync with the code*

</div>
