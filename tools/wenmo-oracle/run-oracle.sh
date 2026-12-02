#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
RUNTIME_DIR="$REPO_ROOT/.wenmo-oracle"
AIRSDK_DIR="$RUNTIME_DIR/airsdk"
WINEPREFIX_DIR="$RUNTIME_DIR/wineprefix"
PROTON_DIR="${PROTON_DIR:-/usr/share/steam/compatibilitytools.d/proton-cachyos-native/files}"

for req in "$AIRSDK_DIR/bin/amxmlc" "$AIRSDK_DIR/bin/adl64.exe" "$RUNTIME_DIR/ZWDesktop.swf" "$RUNTIME_DIR/batch-in.json" "$PROTON_DIR/bin/wine"; do
  if [ ! -e "$req" ]; then
    echo "缺少运行依赖: $req" >&2
    exit 1
  fi
done

cp -f "$SCRIPT_DIR/app.xml" "$RUNTIME_DIR/app.xml"
if [ ! -f "$RUNTIME_DIR/OracleHarness.swf" ] || [ "$SCRIPT_DIR/OracleHarness.as" -nt "$RUNTIME_DIR/OracleHarness.swf" ]; then
  "$AIRSDK_DIR/bin/amxmlc" -output "$RUNTIME_DIR/OracleHarness.swf" "$SCRIPT_DIR/OracleHarness.as"
fi

rm -f "$RUNTIME_DIR/harness.log" "$RUNTIME_DIR/batch-out.json"
WIN_APP_XML="Z:$(printf '%s' "$RUNTIME_DIR/app.xml" | tr '/' '\\')"

WINEPREFIX="$WINEPREFIX_DIR" \
LD_LIBRARY_PATH="$PROTON_DIR/lib:$PROTON_DIR/lib64:${LD_LIBRARY_PATH:-}" \
WINEDEBUG=-all \
DISPLAY="${DISPLAY:-:0}" \
timeout 90 "$PROTON_DIR/bin/wine" "$AIRSDK_DIR/bin/adl64.exe" "$WIN_APP_XML"

cat "$RUNTIME_DIR/harness.log"
