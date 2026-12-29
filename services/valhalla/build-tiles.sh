#!/usr/bin/env bash
#
# Runs INSIDE the plain ghcr.io/valhalla/valhalla image (see build.sh).
#
# The plain image has no entrypoint and none of the scripted image's
# /valhalla/scripts/* helpers, so this drives the same binaries directly:
# valhalla_build_config/admins/timezones/tiles/elevation/extract, in the
# same order the scripted image used. Paths are fixed to /custom_files,
# which build.sh bind-mounts from services/valhalla/custom_files/.
#
# Usage: build-tiles.sh <threads> <True|False force-rebuild>
#
set -euo pipefail

threads="${1:-2}"
force="${2:-False}"

custom_files="/custom_files"
config_file="$custom_files/valhalla.json"
tile_dir="$custom_files/valhalla_tiles"
tile_tar="$custom_files/valhalla_tiles.tar"
pbf="$custom_files/south-india.osm.pbf"
admin_db="$custom_files/admins.sqlite"
timezone_db="$custom_files/timezones.sqlite"
elevation_path="$custom_files/elevation_data"
default_speeds_config="$custom_files/default_speeds.json"

mkdir -p "$tile_dir" "$elevation_path"

# The scripted image downloaded this for us; the plain image does not.
if [ ! -f "$default_speeds_config" ]; then
  echo "Downloading default_speeds.json"
  curl -fsSL -o "$default_speeds_config" \
    "https://raw.githubusercontent.com/OpenStreetMapSpeeds/schema/master/default_speeds.json"
fi

if [ ! -f "$config_file" ]; then
  valhalla_build_config \
    --mjolnir-tile-dir "$tile_dir" \
    --mjolnir-tile-extract "$tile_tar" \
    --mjolnir-admin "$admin_db" \
    --mjolnir-timezone "$timezone_db" \
    --mjolnir-concurrency "$threads" \
    --mjolnir-default-speeds-config "$default_speeds_config" \
    --additional-data-elevation "$elevation_path" \
    > "$config_file"
else
  # Re-pin our paths/concurrency on an existing config. The plain image has
  # no jq/sponge, but it does ship python3.
  python3 - "$config_file" "$tile_dir" "$tile_tar" "$admin_db" "$timezone_db" \
    "$elevation_path" "$default_speeds_config" "$threads" <<'PY'
import json, sys

path, tile_dir, tile_tar, admin, tz, elev, speeds, threads = sys.argv[1:]
with open(path) as f:
    cfg = json.load(f)
mjolnir = cfg.setdefault("mjolnir", {})
mjolnir.update({
    "tile_dir": tile_dir,
    "tile_extract": tile_tar,
    "admin": admin,
    "timezone": tz,
    "concurrency": threads,
    "default_speeds_config": speeds,
})
cfg.setdefault("additional_data", {})["elevation"] = elev
with open(path, "w") as f:
    json.dump(cfg, f, indent=2)
    f.write("\n")
PY
fi

do_build="False"
do_admins="False"
do_timezones="False"

if [ "$force" = "True" ] || [ ! -f "$admin_db" ]; then
  do_admins="True"
fi
if [ "$force" = "True" ] || [ ! -f "$timezone_db" ]; then
  do_timezones="True"
fi
if [ "$force" = "True" ] || [ ! -f "$tile_tar" ] \
  || [ -z "$(ls -A "$tile_dir" 2>/dev/null)" ] \
  || [ "$do_admins" = "True" ] || [ "$do_timezones" = "True" ] \
  || [ -z "$(ls -A "$elevation_path" 2>/dev/null)" ]; then
  do_build="True"
fi

if [ "$do_admins" = "True" ]; then
  echo "= Building admin db ="
  valhalla_build_admins --config "$config_file" "$pbf"
fi
if [ "$do_timezones" = "True" ]; then
  echo "= Building timezone db ="
  valhalla_build_timezones > "$timezone_db"
fi

if [ "$do_build" = "True" ]; then
  if [ "$force" = "True" ]; then
    # Drop stale tiles from the previous PBF; the tar is only replaced at
    # the extract step below, so a failed build leaves the old graph servable.
    rm -rf "$tile_dir"
    mkdir -p "$tile_dir"
  fi

  echo "= Build the initial graph ="
  valhalla_build_tiles -c "$config_file" -e build "$pbf"

  echo "= Download the elevation tiles (reuses cached ones) ="
  valhalla_build_elevation --from-tiles --decompress -c "$config_file" -v

  echo "= Enhancing the initial graph ="
  valhalla_build_tiles -c "$config_file" -s enhance "$pbf"
fi

if [ "$do_build" = "True" ] || [ ! -f "$tile_tar" ]; then
  extract_options="-c $config_file -v"
  if [ "$force" = "True" ] && [ -f "$tile_tar" ]; then
    extract_options="$extract_options --overwrite"
  fi
  # shellcheck disable=SC2086 # options word-split by design
  valhalla_build_extract $extract_options
fi
