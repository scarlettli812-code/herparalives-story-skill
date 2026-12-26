#!/usr/bin/env bash
set -euo pipefail
base=$(mktemp -d)
trap 'rm -rf -- "$base"' EXIT
studio=skills/herparalives-story-studio/scripts
extra=()
if [[ -n "${SITE_ROOT:-}" ]]; then extra=(--site "$SITE_ROOT"); fi
node examples/rain.mjs "$base"
node "$studio/story.mjs" "$base/story.json" --test "$base/tests.json" --timeline "$base/chronology.json" --routes "$base/routes.json" --review --out "$base/release" --ts "${extra[@]}"
node tools/verify-reader.mjs "$base/story.json" "$base/tests.json" "$base/release/play.html" "$base/chronology.json" "$base/routes.json" "${SITE_ROOT:--}"
node "$studio/manuscript.mjs" "$base/story.json" AAA,BBB "$base/read.txt" "$base/chronology.json"
test -s "$base/read.txt"
test -s "$base/release/rain-on-tin.ts"
# Exercise the same build with local alternatives and a complete notes table.
# SITE_ROOT is optional and must point to a trusted checkout with dependencies.
dir="$base/variants"
node examples/with-variants.mjs "$dir"
node "$studio/story.mjs" "$dir/story.json" --reader "$dir/reader.json" --test "$dir/tests.json" \
  --timeline "$dir/chronology.json" --routes "$dir/routes.json" --review --out "$dir/out" --ts "${extra[@]}"
node tools/verify-reader.mjs "$dir/story.json" "$dir/tests.json" "$dir/out/play.html" \
  "$dir/chronology.json" "$dir/routes.json" "${SITE_ROOT:--}" "$dir/reader.json"
node "$studio/story.mjs" "$dir/out/play.html" --out "$dir/extracted" "${extra[@]}"
cmp "$dir/extracted/story.json" "$dir/out/story.json"
cmp "$dir/extracted/rain-on-tin.ts" "$dir/out/rain-on-tin.ts"
if [[ -n "${CI:-}" || -n "${CHROME_BIN:-}" ]]; then
 node tools/browser-smoke.mjs "$dir/story.json" AAA "$dir/chronology.json" "$dir/routes.json" "$dir/reader.json"
fi
