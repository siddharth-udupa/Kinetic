# Route engine

Express 5 service for custom routes and generated loops. Both endpoints use
the same typed Valhalla client and geometry primitives.

Valhalla is the routing graph in `services/valhalla`. This service is the only
thing that calls it; web and mobile reach it through the BFF, never Valhalla
directly.

## Run

From the repo root, `pnpm dev` starts Valhalla on `:8002`, waits for it to
be healthy and starts all four apps. Build the graph once with
`./services/valhalla/build.sh`. To start only Valhalla, run

```bash
pnpm valhalla:up
```

When launched on its own, the engine still boots if Valhalla is down.
`/health` reports the outage and routing requests return `502`. There is no
public fallback.

To run the engine on its own:

```bash
pnpm engine
```

`pnpm engine` is `pnpm --filter route-engine dev`, so it watches `src/` and
restarts on change. For a single Node process without a watcher, run

```bash
pnpm --filter route-engine start
```

| Env var | Default | Purpose |
| --- | --- | --- |
| `PORT` | `8003` | Integer from 0 to 65535. Zero lets the OS choose the port. |
| `HOST` | `127.0.0.1` | Loopback by default; the engine is not public |
| `VALHALLA_URL` | `http://localhost:8002` | Valhalla base URL |

Copy `.env.example` to `.env` to change a value. Keep `VALHALLA_URL` pointed at
your own graph. The engine has no public fallback.

## Vercel

Set the project root to `apps/route-engine` and include workspace files outside
that directory. The Express configuration in `vercel.json` runs `pnpm run build`.
This bundles the shared TypeScript packages into `dist/app.mjs` so Node can
load the function without a TypeScript loader.

For preview and production, set `VALHALLA_URL` on the engine to a graph
reachable from the function. Set `ROUTE_ENGINE_URL` on the web project to
the engine's base URL. Omit endpoint names such as `/route` and `/loop`.
Bare hostnames use HTTPS. Keep both services private and allow requests
from their respective callers.

Redeploy after changing these settings. Check that `GET /health` returns
200 with the expected Valhalla version. A 503 means the function started
but could not confirm graph availability.

## Endpoints

| Method | Path | Notes |
| --- | --- | --- |
| `GET` | `/health` | Proxies Valhalla `/status`; `200` when reachable, `503` when not |
| `POST` | `/path` | Routes ordered waypoints for a custom ride or run |
| `POST` | `/loop` | Builds a loop; `400` invalid body, `422` no candidate, `502` Valhalla failure |

```bash
curl -s localhost:8003/health | jq
```

```json
{
  "status": "ok",
  "service": "route-engine",
  "valhalla": {
    "reachable": true,
    "version": "3.9.1-53821e16f",
    "tilesetLastModified": 1793105738,
    "latencyMs": 2
  }
}
```

Every response carries an `x-request-id`. An incoming `x-request-id` is reused
when it is 128 characters or fewer of `[A-Za-z0-9._:-]`, otherwise a UUID is
generated. The same id is sent to Valhalla and appears in the engine's
`[valhalla]` log line. Responses use `Cache-Control: no-store`. The authenticated
web API forwards cancellation through the engine to in-flight Valhalla calls.
Each engine process admits two simultaneous loop searches and eight custom
paths. Additional requests get `429` with `Retry-After: 2`.

Express skips ETag generation for these non-cacheable responses. For `/path`
and `/loop`, replies of at least 1 KiB can use Brotli, gzip or deflate according
to `Accept-Encoding`. Smaller replies stay plain. The web API's fetch client
decompresses the body before applying its size limit.

Connections stay reusable for 15 seconds between requests. Node allows 10
seconds for headers and 30 seconds for the incoming request, checked every
5 seconds. The separate routing deadlines start after body parsing.

The HTTP server rejects JSON bodies larger than 256 KiB with `413`. The web
API limits planner input to 16 KiB. The engine caps each Valhalla response at
2,000,000 bytes and validates the trip, units, leg count and decoded geometry.
Invalid upstream data yields `502` when no usable result is available.

### `POST /path`

Custom rides use Valhalla's bicycle profile with `use_roads: 1` so a busy
road attracts less of a penalty when connecting waypoints. Bicycle access
rules still apply. Runs and generated loops keep their default profiles.

An editor can send `suggestNearby: true` to request a correction when Valhalla
reports no suitable road within 30 m. A successful correction response contains
`nearby` (zero-based pin indices with new coordinates) and `maxMove` in metres.
The engine searches up to 75 m for non-motorway alternatives and checks the
whole proposed route. The editor asks before applying the moves. A regular
request returns a path or an error and never applies a correction.

With the local South India graph running, `TEST_VALHALLA=1 pnpm test` at the
root also checks NH66, NICE Road, short legs and both loop profiles over HTTP.

### `POST /loop`

```bash
curl -s localhost:8003/loop \
  -H 'content-type: application/json' \
  -d '{
    "origin": { "lat": 12.9716, "lon": 77.5946 },
    "distanceMeters": 10000,
    "profile": "bike",
    "seed": 48213
  }' | jq
```

Example response with the polyline shortened for display.

```json
{
  "seed": 48213,
  "profile": "bike",
  "requestedDistanceMeters": 10000,
  "routes": [
    {
      "rank": 1,
      "distanceMeters": 8808,
      "durationSeconds": 1886,
      "elevationGainMeters": 34,
      "accuracy": 0.1192,
      "loopiness": 0.5111,
      "repeatedRoadPercent": 0.5,
      "repeatedRoadMeters": 40,
      "selfIntersections": 0,
      "sharpTurns": 1,
      "uTurns": 0,
      "score": 0.2561,
      "polyline": "{odnA}erxM…"
    }
  ],
  "warnings": [
    "Only 1 route could be built from this start point."
  ]
}
```

The engine accepts distances from 1–80 km and profiles `bike` and `foot`.
Supply a 32-bit seed to repeat the search on the same graph. The response
contains up to six distinct loops, best first. If the search finds fewer
than three, the warning reports how many it found. If every candidate fails,
the endpoint returns `422` with code `no_candidate`.

### How the loop is built

The engine starts with 16 triangles, diamonds, pentagons and hexagons, sampling
both directions around the origin. Valhalla snaps their control points to the
road graph and routes each circuit using the requested profile. The initial
20 m radius limits the number of competing road matches on dense streets.
A separate search cutoff allows a match further away when the pin is off-road.
The engine checks each result for closure, ferries, distance error, overlap,
crossings, compactness and turns.

**Backtracking.** The engine samples the routed geometry every 10 m. A sample
within 14 m of an earlier pass with a parallel or opposite heading contributes
to total repeated road. A sustained repeat also requires the passes to lie
within 4 m across the direction of travel, or to travel in opposite directions
within 500 m along the loop, as can happen around a median. One missed sample
at a bend can belong to the same stretch. A measured stretch over 50 m or
total overlap above 4% rules out a candidate at every route length.

**Repair.** If fewer than six loops pass, the engine tries up to eight repairs
per batch. It skips identical repair requests across batches in the same search.
When the route revisits a junction, it can skip the excursion while
choosing new control points at one quarter, one half and three quarters of the
remaining circuit. Valhalla routes these points again for the same profile.
Distance, duration, climb and the polyline all come from that new trip, which
must pass the same checks. Before sampling another batch from the requested
start, the engine scales promising circuits to improve distance. Up to four
distinct circuits get a distance correction across the whole search.

**Nearby starts.** Only when the requested start yields no clean route, the
engine looks for an approach road shared by the outbound and return legs. It
tries a new trip from the junction where the two diverge, snapping within 2 m
of that junction. For circuits over 20 km it uses seven evenly spaced vias to
preserve more of the original circuit. If necessary it then samples other
nearby starts. Both endpoints must be within 1 km of the original pin. A start
offset above 150 m triggers a warning for that route.

**Selection.** The trip summary and measured geometry must both be within 20%
of the target. A loop must close within 2 m before map rounding, have zero
detected self-intersections and reach a compactness of 0.18. Turn limits allow
ordinary bends and penalize frequent reversals. Ranking considers distance,
start offset, overlap, crossings, compactness and turns. When each route covers
at least 65% of the other's sampled road cells, only the better route survives,
even if a detour makes one longer.

A request has a budget of 25 s and 64 Valhalla calls with up to eight calls in
flight. Only a missing road match (Valhalla code 171) gets one retry with a
wider radius. Disconnected roads skip the retry. A mix of isolated timeouts
or 5xx errors and normal replies allows the search to continue. A full wave
of at least two such failures stops it. An interrupted search returns any
accepted loops with a warning. If no usable loop remains after an upstream failure, the engine
returns `502` so the caller can distinguish the failure from a genuine `422`.

## The triangle check

A quick end-to-end check against a live Valhalla. It routes the same
origin → two `through` vias → origin triangle used to validate the graph,
decodes the returned polyline and prints the numbers that matter:

```bash
pnpm --filter route-engine triangle
```

```text
Valhalla triangle check
  request id    2c4e3128-… (233 ms)
  legs          1
  distance      8.63 km from shape (Valhalla summary 8.63 km, 0.1% apart)
  shape         1506 chars → 397 points
  closure       0.0 m between first and last point
  vias          via 1 4.8 m from shape, via 2 13.3 m from shape
  elevation     289 samples, 908–943 m
  area          1.34 km² · loopiness 0.226 (1 = circle, 0 = out-and-back)
  destination   1500 m at 0° lands 1.1 m from via 1
```

`loopiness` is Polsby-Popper compactness, `4πA / P²`. It compares the enclosed
area with the perimeter: a circle is `1`, a straight out-and-back is `0`. It is
a cheap shape score for candidate loops and needs no extra routing calls.

## Layout

| File | Purpose |
| --- | --- |
| `src/index.ts` | Boots the HTTP server |
| `src/app.ts` | Express app; default-exported entrypoint for Vercel |
| `src/env.ts` | Environment parsing |
| `src/server/` | Request ids, routes and error handling |
| `src/valhalla/` | Validated `/route`, `/locate` and `/status` client |
| `src/geo/` | `destination`, `decodePolyline6`, shape metrics and loop analysis |
| `src/loop/` | Loop seeds, batch routing, quality checks, repair, distance correction and alternative starts |
| `src/scripts/triangle.ts` | End-to-end check against a live Valhalla |

### Three details worth knowing

- **Valhalla shapes are polyline6.** `@repo/gpx`'s `decodePolyline` is hardcoded
  to 1e5, which turns 12.97 into 129.7. `decodePolyline6` exists for that reason;
  do not swap it for the shared decoder without adding a precision parameter.
- **`trip.locations` echoes the request.** It does not contain the snapped
  coordinates, so a via cannot be validated from the response. `distanceToShape`
  measures the requested via against the decoded route geometry instead, which
  also catches a via that snapped far from where it was asked to be.
- **Valhalla returns HTTP errors as JSON.** The client classifies known
  routing rejections on `ValhallaError`. The engine keeps upstream error
  text out of client responses and logs.
