#!/usr/bin/env bash
#
# One-off Valhalla graph build.
#
# Builds south-india.osm.pbf into custom_files/valhalla_tiles.tar with admin,
# timezone and 30 m elevation data, then exits. The compose service only ever
# serves the result, so this never runs as part of `docker compose up`.
#
# Usage:
#   ./services/valhalla/build.sh            # no-op when the graph validates
#   ./services/valhalla/build.sh --force    # rebuild the graph
#   VALHALLA_THREADS=3 ./services/valhalla/build.sh
#
set -euo pipefail

here="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
root="$(cd -- "$here/../.." && pwd)"
files="$here/custom_files"
pbf_src="$root/apps/tile-provider/data/south-india.osm.pbf"
pbf_dst="$files/south-india.osm.pbf"
tar="$files/valhalla_tiles.tar"
image="${VALHALLA_IMAGE:-ghcr.io/valhalla/valhalla:3.9.3}"
# valhalla_build_tiles is the process that gets OOM-killed first. This box has
# 7 GB total, so 2 is the safe default; raise it if the build survives.
threads="${VALHALLA_THREADS:-2}"
force=0

for arg in "$@"; do
  case "$arg" in
    --force) force=1 ;;
    *) echo "Unknown argument: $arg" >&2; exit 2 ;;
  esac
done

command -v docker >/dev/null 2>&1 || { echo "docker is required" >&2; exit 1; }
[ -f "$pbf_src" ] || { echo "Missing OSM extract: $pbf_src" >&2; exit 1; }

mkdir -p "$files"

# The image expects its PBFs inside the mounted volume. Copy once so the volume
# is self-contained; a hard link would silently follow later in-place updates.
if [ ! -f "$pbf_dst" ]; then
  echo "Copying $(basename "$pbf_src") into custom_files/ (~461 MB, one-off)"
  cp "$pbf_src" "$pbf_dst"
fi

check_graph() {
  [ -s "$files/timezones.sqlite" ] && python3 "$here/check-graph.py" "$files/valhalla.json" "$tar"
}

if [ "$force" -eq 0 ] && check_graph; then
  echo "Graph already built: $tar"
  echo "Pass --force to rebuild it."
  exit 0
fi

if [ "$force" -eq 1 ]; then
  echo "Forcing a rebuild (elevation tiles are reused)."
fi

echo "Image:   $image"
echo "Threads: $threads"
echo "Disk:    $(du -sh "$files" | cut -f1) in custom_files/ so far"
echo "First build downloads ~1 GB of elevation tiles and can take 15-30 min."
echo

# The plain image has no entrypoint and ignores the scripted image's env
# vars (build_elevation, serve_tiles, …) — its default Cmd is /bin/bash.
# Drive its valhalla_build_* binaries explicitly via build-tiles.sh.
docker run --rm \
  -v "$files:/custom_files" \
  -v "$here/build-tiles.sh:/build-tiles.sh:ro" \
  -v "$here/check-graph.py:/check-graph.py:ro" \
  --entrypoint bash \
  "$image" /build-tiles.sh "$threads" "$([ "$force" -eq 1 ] && echo True || echo False)" \
  2>&1 | tee "$files/build.log"

# Never report success without an artefact: a silently-exiting container
# command must not look like a finished build.
if ! check_graph; then
  echo "Build finished without a valid graph. See $files/build.log" >&2
  exit 1
fi

# The image runs as root and writes root-owned files. Hand them back
# so the checkout stays editable and deletable without sudo.
docker run --rm \
  -v "$files:/custom_files" \
  --entrypoint chown \
  "$image" -R "$(id -u):$(id -g)" /custom_files

echo
echo "Built: $tar"
ls -lh "$tar"
