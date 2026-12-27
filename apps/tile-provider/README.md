# Tile provider

Cpeak service that puts HTTP in front of a local `.mbtiles` tileset, so MapLibre
can request `{z}/{x}/{y}` like any tile server.

Read-only by design: the `.mbtiles` file is a finished artefact from a tiling
pipeline (tilemaker, planetiler, …) and this service never writes to it, runs no
migrations, or accepts uploads. To change the map, rebuild the tileset and
restart.

SQLite access lives in `@repo/tiles` (`packages/tiles`) so the web/mobile apps
can read tiles directly later without going through HTTP.

## PMTiles archive

Set `PMTILES_SOURCE` in this service’s `.env` and restart it to switch both clients.
In `u3` mode the server signs bounded range requests to Altare. Local files are
optional. Without MBTiles only the archive and health endpoints are available.

In `local` mode the server serves `GET /south-india.pmtiles` with byte ranges when
`south-india.pmtiles` is next to the configured MBTiles file. The server still
requires MBTiles at startup. To generate a new archive with the
[go-pmtiles CLI](https://github.com/protomaps/go-pmtiles), run from the repository root.

```bash
cd apps/tile-provider/data
pmtiles convert south-india.mbtiles south-india.pmtiles
pmtiles verify south-india.pmtiles
```

See [web and mobile map configuration](../../docs/README.md#map-archive) for deployment.

## Run

Put a compatible, gzip-compressed vector tileset at
`apps/tile-provider/data/south-india.mbtiles`, or set `TILES_DB_PATH` to the
file you want to serve. If you need to generate the South India tileset, follow
the build steps below. Run the server from the repository root.

```bash
pnpm tiles
```

Use `pnpm --filter tile-provider start` to run a single Node process without
the development watcher. `pnpm --filter tile-provider test` exercises the
HTTP layer with a fixture and needs no local tileset.

| Env var         | Default               | Purpose                                     |
| --------------- | --------------------- | ------------------------------------------- |
| `PORT`          | `4000`                | Port to listen on                           |
| `HOST`          | `0.0.0.0`             | Address to bind                             |
| `TILES_DB_PATH` | `./data/south-india.mbtiles` | The `.mbtiles` file to serve (read-only)    |

Startup checks the MBTiles schema, the `pbf` format, and a sample tile's gzip
header. A missing or unusable tileset fails startup. Blank or invalid `PORT`
values fall back to `4000`.

## Rebuild the tileset

The source extract and generated tileset are each hundreds of megabytes and
are Git-ignored. Download `southern-zone-latest.osm.pbf` and save it as
`apps/tile-provider/data/south-india.osm.pbf`.
[Geofabrik's Southern Zone downloads](https://download.geofabrik.de/asia/india/southern-zone.html)

Install Tilemaker 3.1 and the `sqlite3` CLI to run the build.
`data/config.json` sets layer zoom ranges and line/polygon simplification.
`data/process.lua` turns OSM tags into vector layers and attributes. Build to a
temporary file so you can check it before replacing the active tileset.

```bash
cd apps/tile-provider/data
tilemaker \
  --input south-india.osm.pbf \
  --output south-india.new.mbtiles \
  --config config.json \
  --process process.lua
sqlite3 south-india.new.mbtiles "select name, value from metadata where name in ('format', 'json');"
```

After verifying the format is `pbf` and the layer list matches the profile,
rename `south-india.new.mbtiles` to `south-india.mbtiles` in the same directory
and restart the tile provider.

The emitted layers are `place`, `transportation`, `transportation_name`, `water`,
`waterway`, `landcover`, `landuse`, `building` and `poi`. Roads carry a normalized
`class` (links use the parent class plus `ramp=1`), plus `subclass`, `brunnel`,
`oneway` and `surface`; the shared map style in `packages/maps` reads them.

Cpeak has no dependencies and no logger of its own, so the service logs its
startup lines and unexpected failures through `console` and nothing else.

## Endpoints

| Method | Path                    | Notes                                       |
| ------ | ----------------------- | ------------------------------------------- |
| `GET`  | `/tiles/:z/:x/:y[.pbf]` | Tile bytes, or 404 if the tileset has none   |
| `GET`  | `/health`               | Format and zoom range of the served tileset  |
| `GET`  | `/metadata`             | Full metadata table, incl. vector layer list |

```bash
curl http://localhost:4000/health
curl http://localhost:4000/tiles/4/11/7.pbf -o tile.pbf
```

Successful tile responses are publicly cacheable for six hours. After that,
clients can revalidate with `If-None-Match` and receive a bodyless `304` if the
tile still matches. The ETag includes the tileset's file size and modification
time at startup plus the tile coordinate. After a tileset swap and restart,
fresh cached tiles can still be used until their six-hour freshness expires.
MBTiles stores rows in TMS, so the lookup flips Y for XYZ requests.
An invalid coordinate gets a 400 with the validation issues.

A `pbf` tile is served as the stored gzipped bytes with `Content-Encoding: gzip`.
MapLibre can unpack it before parsing. Browser requests allow any origin.

The server prepares `/health` and `/metadata` from the startup snapshot.
Health is uncompressed and uncached. Metadata of at least 1 KiB is compressed
once at startup for clients accepting gzip or Brotli. Clients can revalidate
metadata with its weak ETag on every use, including after a tileset swap.
Tile bodies bypass JSON compression entirely.

The server keeps idle connections reusable for 10 seconds between bursts of
map requests. It sets header and request receipt timeouts of 10 and 15 seconds
and closes stalled sockets after 30 seconds of inactivity.

## Layout

Cpeak has no plugin system, so `src/routes/*.ts` export plain functions that
register their paths on the app handed to them, and `src/server.ts` owns the
error handler both of them rely on.

Two details are worth knowing before editing the routes:

- A `:param` matches a whole path segment, so `/tiles/:z/:x/:y` already answers
  `.pbf` requests. Registering a second `/tiles/:z/:x/:y.pbf` route collides in
  the router and throws at boot.
- Cpeak has helpers for JSON, files and compression, but none for raw bytes, so
  tile payloads are written straight onto the Node response with
  `res.setHeader()` and `res.end(buffer)`.

## Not done yet

- No auth. Reads are public anyway, so this only matters if the service is
  exposed publicly.
- One tileset at a time. Serving several (e.g. base + overlay) needs a lookup
  across files.
