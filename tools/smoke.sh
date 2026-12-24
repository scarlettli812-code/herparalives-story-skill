#!/usr/bin/env bash
set -euo pipefail
base=$(mktemp -d)
trap 'rm -rf -- "$base"' EXIT
studio=skills/herparalives-story-studio/scripts
node examples/rain.mjs "$base"
node "$studio/story.mjs" "$base/story.json" --test "$base/tests.json" --timeline "$base/chronology.json" --routes "$base/routes.json" --review --out "$base/release" --ts
node tools/verify-reader.mjs "$base/story.json" "$base/tests.json" "$base/release/play.html" "$base/chronology.json" "$base/routes.json"
node "$studio/manuscript.mjs" "$base/story.json" AAA,BBB "$base/read.txt" "$base/chronology.json"
test -s "$base/read.txt"
test -s "$base/release/rain-on-tin.ts"
