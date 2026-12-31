# Kinetic

[Architecture](ARCHITECTURE.md) · [Roadmap](ROADMAP.md) · [Colour token rename](COLOR-RENAME.md)

Run the commands below from the repository root.

## Local development

For local maps, see the [tile-provider README](../apps/tile-provider/README.md).
For maps hosted on Altare, see [Map archive](#map-archive).

```bash
pnpm dev
```

This starts all four workspace apps — web (`:3000`),
mobile/Metro (`:8081`), tile provider (`:4000`) and route engine (`:8003`) — in
parallel, plus the Valhalla routing server (`:8002`) in Docker. The script waits
for Valhalla to report healthy before starting the apps, so the engine does not
boot in a degraded state.

The route engine needs Valhalla. Build its graph once with Docker and Python 3
installed. The build and startup scripts check the archive against its index.

```bash
./services/valhalla/build.sh
```

If the graph is missing or Docker is not running, `pnpm dev` stops with an
actionable message instead of starting a route engine that cannot route. Use
`pnpm dev:apps` to run only the workspace apps, and `pnpm valhalla:down` to stop
the routing container.

If Valhalla is down, routing requests fail with `502`. The engine keeps the
configured upstream address private and has no public fallback. See the
[route engine README](../apps/route-engine/README.md) for limits and live tests.

## Map archive

Both apps read `/south-india.pmtiles` directly from the tile provider.
Run `pnpm tiles` in either mode. Change `PMTILES_SOURCE` in
`apps/tile-provider/.env`, restart the provider and reload the maps.
Neither client needs a new build to switch sources.

- `local` uses the PMTiles archive beside the MBTiles file in
  `apps/tile-provider/data`.
- `u3` signs range reads for `kinetic-tiles/south-india.pmtiles`. Configure
  `U3_BUCKET`, `Endpoint`, `Region`, `Access_Key_ID` and `Secret_Access_Key`
  only on the tile provider. Use a read-only key scoped to the bucket.
  Clients can read ranges of this map without credentials. The bucket stays
  private. Local files are optional. Mount MBTiles to also enable XYZ and metadata.

For deployment, set `NEXT_PUBLIC_TILE_SERVER_URL` on web and
`EXPO_PUBLIC_TILE_SERVER_URL` on mobile to the provider's public HTTPS origin
before building. For development a phone needs a reachable LAN address.
Compose takes the web URL as a build argument from the shell.

For a Vercel web deployment, set these public variables on the web project
and redeploy so the new bundle includes them. Replace the example host with
your tile provider's domain.

```dotenv
NEXT_PUBLIC_TILE_SERVER_URL=https://tiles.example.com
NEXT_PUBLIC_PMTILES_URL=/south-india.pmtiles
```

Both apps assume HTTPS for a bare tile hostname. Use an explicit `http://`
for local servers. If omitted, `NEXT_PUBLIC_PMTILES_URL` and
`EXPO_PUBLIC_PMTILES_URL` default to `/south-india.pmtiles`. A full archive URL
overrides the provider. An explicitly empty value selects XYZ tiles, which
require MBTiles on the provider and return 404 on a U3-only deployment.

## Docker

`compose.yaml` exposes three local ports.

| Service | URL | What it is |
| --- | --- | --- |
| `web` | http://localhost:3000 | Nginx serves public assets and forwards pages, API and auth to `web-next` |
| `tiles` | http://localhost:4000 | Tile server for `apps/tile-provider/data/south-india.mbtiles` |
| `mobile` | http://localhost:8081 | Expo/Metro bundler and web preview |

```bash
pnpm compose:up      # docker compose up --build
pnpm compose:down    # docker compose down
```

The `web` image takes its assets from the `web-next` image and precompresses
JavaScript and CSS at build time. Rebuild them together with
`docker compose build web`. Use `docker compose logs web-next` for Next.js logs.
Run `pnpm --filter web test:http` against the running stack to check compression,
cache validation, byte ranges and redirects. The development server and direct
Next.js starts work independently of Nginx.

The `.mbtiles` file is mounted read-only from `apps/tile-provider/data`; it is
not baked into the image. The tile server's health is at
http://localhost:4000/health and a sample tile at
http://localhost:4000/tiles/8/181/117.pbf.

The containers read `apps/web/.env`, `apps/tile-provider/.env` and `apps/mobile/.env` when those files
exist. Copy each `.env.example` if they are missing. For a physical phone, set
`REACT_NATIVE_PACKAGER_HOSTNAME` and the `EXPO_PUBLIC_*` URLs to your LAN IP and
restart `mobile` (Metro inlines those values when it bundles).

`apps/mobile` still ships through EAS; the container only runs its development
server so it can sit next to `web` and `tiles`.

The `web-next` service pins Docker DNS to `1.1.1.1` / `8.8.8.8`. If the host router
refuses the Neon hostname, containers otherwise fail with
`getaddrinfo EAI_AGAIN` even though `DATABASE_URL` is correct. Override the
resolvers with `DOCKER_DNS` and `DOCKER_DNS_FALLBACK` if your network blocks
public DNS.

See [Architecture](ARCHITECTURE.md) §19 for the Dockerfile stages and environment details.
