# Changelog

## 1.0.1

### Fixed

**Rich Presence never connected in the packaged builds.** The app detected the playing
track correctly but never opened a connection to Discord, so nothing appeared on your
profile.

The cause was the app name. 1.0.0 calls `app.setName('juicewrld.io')` so that desktop
environments associate the window with the launcher entry and show the right icon.
Electron also derives its `userData` directory from that name, so the two builds
disagreed about where the config lived:

| Build | Config directory |
| --- | --- |
| Run from source | `~/.config/juicewrld-app/` |
| AppImage / installer | `~/.config/juicewrld.io/` |

On its own that split was harmless — each build read back whatever it had written. It
turned into a bug for anyone who had saved a Discord application ID under one name and
then ran the other build: the packaged app found no ID, and since the ID is what the
presence connection is keyed on, it silently never connected.

The config path is now pinned to `juicewrld-app` and no longer follows the display name,
so every build reads the same file.

If you saved an application ID with 1.0.0, either move
`~/.config/juicewrld.io/config.json` to `~/.config/juicewrld-app/config.json`, or just
paste the ID into **App → Presence settings** again.

### Changed

- Debug output (`JW_DEBUG=1`) now reports the resolved config path, a masked application
  ID and whether presence is currently live — the detail that would have made the
  directory split obvious straight away.
- Releases publish directly instead of as drafts. electron-builder drafts by default and
  electron-updater treats a draft release as no release at all, so 1.0.0 had to be
  un-drafted by hand before any client could see it.

## 1.0.0

First release.

- Desktop window onto juicewrld.io with a fixed title and the site's own icon
- Discord Rich Presence for the playing track: title, artist, elapsed/remaining bar,
  cover art, and the album as the cover's hover text
- Every presence line is an editable template, with tokens for title, artist, album,
  position, duration, status, site and page
- Reads playback from `navigator.mediaSession`, since the site plays through the Web
  Audio API and exposes no media element; `setPositionState` is wrapped to recover
  position and duration
- Presence is pushed only on real change, to stay under Discord's rate limit
- Update checks on launch and every 30 seconds, with a prompt to download and install
- Windows installer and Linux AppImage, built and published from CI
