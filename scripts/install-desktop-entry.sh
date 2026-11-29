#!/usr/bin/env bash
# Adds a launcher entry pointing at this checkout.
set -euo pipefail

ROOT="$(cd "$(dirname "$(readlink -f "$0")")/.." && pwd)"
DEST="$HOME/.local/share/applications/juicewrld-app.desktop"

mkdir -p "$(dirname "$DEST")"
cat > "$DEST" <<EOF
[Desktop Entry]
Type=Application
Name=juicewrld.io
Comment=Juice WRLD archive with Discord Rich Presence
Exec=$ROOT/run.sh
Icon=juicewrld-app
Terminal=false
Categories=AudioVideo;Audio;Player;
StartupWMClass=juicewrld-app
EOF

update-desktop-database "$HOME/.local/share/applications" 2>/dev/null || true
echo "installed $DEST"
