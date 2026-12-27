import {
  getMbtilesMetadata,
  openMbtiles,
  type MbtilesDb,
  type MbtilesMetadata,
} from "@repo/tiles"
import { existsSync, statSync } from "node:fs"
import { env } from "./env.js"
import { buildServer } from "./server.js"

/** Opens the tileset before the server starts, so a bad path fails boot with an
 * explanation instead of serving 404s. */
async function openTileset(file: string): Promise<{
  db: MbtilesDb
  metadata: MbtilesMetadata
  version: string
}> {
  if (!existsSync(file)) {
    console.error(
      `No tileset at ${file}\n` +
        `Point TILES_DB_PATH at an .mbtiles file (see .env.example).`
    )
    process.exit(1)
  }

  try {
    const db = openMbtiles(file)
    const metadata = getMbtilesMetadata(db)
    if (metadata.format !== "pbf") {
      throw new Error(`Expected format pbf, got ${metadata.format ?? "no format"}`)
    }

    // Check the tile schema and a sample payload before reporting readiness.
    const sample = await db.query.tiles.findFirst()
    if (!sample) {
      throw new Error("The tileset has no tiles")
    }
    if (sample.tileData?.[0] !== 0x1f || sample.tileData[1] !== 0x8b) {
      throw new Error("Expected gzip-compressed vector tiles")
    }

    // Include the file fingerprint so revalidation detects a tileset swap.
    const { size, mtimeMs } = statSync(file)
    return {
      db,
      metadata,
      version: `${size}-${mtimeMs}`,
    }
  } catch (error) {
    console.error(
      `Could not read ${file} as an MBTiles file: ${
        error instanceof Error ? error.message : error
      }`
    )
    process.exit(1)
  }
}

const { db, metadata, version } = await openTileset(env.dbPath)

const app = buildServer({ db, metadata, version })

console.log(
  `Serving ${metadata.name ?? "tileset"} (${metadata.format ?? "unknown format"}) ` +
    `zoom ${metadata.minzoom}-${metadata.maxzoom} from ${env.dbPath}`
)

app.server.on("error", (error) => {
  console.error(`Tile server could not start: ${error.message}`)
  process.exit(1)
})

app.listen(env.port, env.host, () => {
  const address = app.server.address()
  const port = address && typeof address === "object" ? address.port : env.port
  console.log(`Tile server listening on http://${env.host}:${port}`)
})
