#!/usr/bin/env bash
# Launch the juicewrld.io desktop app.
cd "$(dirname "$(readlink -f "$0")")" || exit 1

FLAGS=(--class=juicewrld-app)
if [ "${XDG_SESSION_TYPE:-}" = "wayland" ] || [ -n "${WAYLAND_DISPLAY:-}" ]; then
  FLAGS+=(--ozone-platform=wayland --enable-features=UseOzonePlatform,WaylandWindowDecorations)
fi

exec ./node_modules/.bin/electron . "${FLAGS[@]}" "$@"
