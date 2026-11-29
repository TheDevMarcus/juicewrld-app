#!/usr/bin/env bash
# Fetches the site's icon from its web manifest and installs it into the
# user's icon theme, so the launcher and taskbar use it.
set -euo pipefail

ROOT="$(cd "$(dirname "$(readlink -f "$0")")/.." && pwd)"
ICON_URL="https://juicewrld.io/brand/icon-512.png?v=3"
NAME="juicewrld-app"

mkdir -p "$ROOT/build"
curl -fsS --max-time 30 -o "$ROOT/build/icon.png" "$ICON_URL"
echo "fetched $ROOT/build/icon.png"

install_size() {
  local size="$1" dir="$HOME/.local/share/icons/hicolor/${1}x${1}/apps"
  mkdir -p "$dir"
  if [ "$size" = "512" ]; then
    cp "$ROOT/build/icon.png" "$dir/$NAME.png"
  elif command -v magick >/dev/null 2>&1; then
    magick "$ROOT/build/icon.png" -resize "${size}x${size}" "$dir/$NAME.png"
  elif command -v ffmpeg >/dev/null 2>&1; then
    ffmpeg -y -loglevel error -i "$ROOT/build/icon.png" -vf "scale=${size}:${size}" "$dir/$NAME.png"
  else
    cp "$ROOT/build/icon.png" "$dir/$NAME.png"
  fi
}

for s in 512 192 128 64 48 32 16; do install_size "$s"; done
gtk-update-icon-cache -f -t "$HOME/.local/share/icons/hicolor" 2>/dev/null || true
echo "installed icon as '$NAME' in the hicolor theme"
