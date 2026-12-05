import { getTileProvider, getTileProviderForScheme, getTileSource } from "./maplibre"
import { DEFAULT_TILE_PROVIDER, type TileProviderId } from "../providers"
import type { TileStyleScheme } from "../types"

export function getWebTileProvider(
  id: TileProviderId = DEFAULT_TILE_PROVIDER,
  scheme?: TileStyleScheme
) {
  const provider = getTileProvider(
    scheme ? getTileProviderForScheme(id, scheme) : id
  )
  const source = getTileSource(provider)

  return {
    id: provider.id,
    name: provider.name,
    type: provider.type,
    url: source.tiles[0] ?? "",
    attribution: provider.attribution,
    minZoom: provider.minZoom,
    maxZoom: provider.maxZoom,
    tileSize: source.tileSize,
    scheme: provider.scheme,
  }
}
