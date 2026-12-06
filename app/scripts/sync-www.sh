#!/usr/bin/env bash
# Assemble the WebView payload from the game at the repo root. The game files
# are never edited here — this only copies them, so `www/` is always exactly
# what the browser build serves.
set -euo pipefail
APP="$(cd "$(dirname "$0")/.." && pwd)"
ROOT="$(cd "$APP/.." && pwd)"
cd "$ROOT"
rm -rf "$APP/www"
mkdir -p "$APP/www"
cp index.html manifest.webmanifest sw.js favicon.svg "$APP/www/"
cp -r css js icons "$APP/www/"
echo "www/ assembled from $ROOT ($(du -sh "$APP/www" | cut -f1))"
