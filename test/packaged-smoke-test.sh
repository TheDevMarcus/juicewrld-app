#!/usr/bin/env bash
# Guards the bug that shipped in 1.0.5: a source file required by main.js but
# missing from the bundle, so the packaged app died before opening a window.
# Dev runs cannot catch it - they read from disk, where every file exists.
set -uo pipefail

APPIMAGE="${1:?usage: packaged-smoke-test.sh <path-to-AppImage>}"
LOG="$(mktemp)"

setsid env -u DISPLAY JW_DEBUG=1 XDG_RUNTIME_DIR="/run/user/$(id -u)" \
  WAYLAND_DISPLAY="${WAYLAND_DISPLAY:-wayland-0}" XDG_SESSION_TYPE=wayland \
  "$APPIMAGE" --class=juicewrld-app --ozone-platform=wayland \
  --enable-features=UseOzonePlatform > "$LOG" 2>&1 < /dev/null &
APP_PID=$!

sleep 18

fail=0
if grep -qa "A JavaScript error occurred" "$LOG"; then
  echo "FAIL: main process threw on startup"
  grep -a -m3 -A2 "Uncaught Exception" "$LOG"
  fail=1
fi
if grep -qa "Cannot find module" "$LOG"; then
  echo "FAIL: a required module is missing from the bundle"
  grep -a -m2 "Cannot find module" "$LOG"
  fail=1
fi
[ "$fail" = 0 ] && echo "PASS: packaged app started with no main-process exception"

kill "$APP_PID" 2>/dev/null
sleep 2
rm -f "$LOG"
exit "$fail"
