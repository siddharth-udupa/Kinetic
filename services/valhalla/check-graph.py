"""Check the configured graph and the index written last by valhalla_build_extract."""
import json
import struct
import sys
import tarfile

config, archive = sys.argv[1:]
try:
    with open(config) as source:
        if json.load(source)["mjolnir"]["tile_extract"] != "/custom_files/valhalla_tiles.tar":
            raise ValueError("unexpected graph path")
    with tarfile.open(archive, "r:") as graph:
        index = graph.next()
        if not index or index.name != "index.bin" or not index.size:
            raise ValueError("missing graph index")
        # Valhalla 3.9.3 stores a byte offset, graph ID and size per tile.
        # A killed extractor can leave a full-length, partly zeroed index.
        tiles = {(tile.offset_data, tile.size) for tile in graph if tile.name.endswith(".gph")}
        if not tiles or index.size != len(tiles) * 16:
            raise ValueError("incomplete graph index")
        entries = struct.iter_unpack("<QII", graph.extractfile(index).read())
        if tiles != {(offset, size) for offset, _, size in entries}:
            raise ValueError("graph index does not match tiles")
except (OSError, KeyError, TypeError, ValueError, struct.error, tarfile.TarError) as error:
    sys.exit(f"Graph validation failed: {error}")
