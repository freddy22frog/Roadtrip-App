#!/bin/bash
# Browser checks. Usage: tools/checks/run.sh [names...]   Skip the export with NOEXPORT=1.
# Prints only problems. Screenshots go to $OUT/app-*.png.
cd "$(dirname "$0")/../.."; export OUT=${OUT:-/tmp/roadtrip-checks}; mkdir -p "$OUT" public
if [ -z "$NOEXPORT" ]; then
  for n in worker shared; do cp node_modules/maplibre-gl/dist/maplibre-gl-$n.mjs public/; done
  CI=1 EXPO_OFFLINE=1 npx expo export -p web --output-dir "$OUT/web" > "$OUT/export.log" 2>&1 || { tail -20 "$OUT/export.log"; exit 1; }
fi
names=("$@"); [ $# = 0 ] && names=(address app share explore hold depart detours dots plan flash settings fullexp fulltrip edge onboarding radar google)
one() { P=$((8100 + $2)) timeout 110 node tools/checks/$1.js > "$OUT/$1.log" 2>&1; r=$?; echo "== $1: $(tail -1 "$OUT/$1.log")$([ $r = 124 ] && echo ' (ran out of time)')"; grep -A3 "^FAIL\|^ERR" "$OUT/$1.log"; return $r; }
export -f one
# Two at a time: more makes the timing checks unreliable
i=0; for n in "${names[@]}"; do echo "$n $((i++))"; done | xargs -P 2 -L 1 bash -c 'one $0 $1'
