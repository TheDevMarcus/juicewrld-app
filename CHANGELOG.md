# Changelog

## 1.0.8

### Changed

**New logo.** The app icon is updated in the window, taskbar, the Linux AppImage and the
Windows installer and shortcuts.

On Linux, a launcher icon you installed earlier with `scripts/install-icon.sh` was a copy
that nothing ever refreshed, so it would have kept the old logo after updating. The app
now rewrites any existing copy of its icon in `~/.local/share/icons/hicolor` when it
starts, so the launcher picks up the new logo on the first launch after updating. If your
launcher still shows the old one, log out and back in, or run `scripts/install-icon.sh`.
Windows can keep showing a cached icon for a shortcut or the taskbar for a while; it
clears after a restart.

### Fixed

The release build no longer downloads the icon from juicewrld.io, which still serves the
old logo. The icon is now committed as `build/icon.png`, so releases ship it.

## 1.0.7

### Changed

**No Discord status while you're just browsing.** The "When nothing is playing" option
could post a status while no song was playing. It's gone from Presence settings, and
presence now clears whenever there's no track, the same as it already does when paused
(with "Hide presence when paused" on). If you had set that line, the app ignores it now.

## 1.0.6

### Fixed

**1.0.5 crashed on startup and never opened a window.** Launching it appeared to do
nothing at all. `build.files` in package.json was a hand-written allowlist of source
files, and `notifier.js` was never added to it when it was created in 1.0.5, so the
packaged app required a module that wasn't in the bundle and the main process threw
immediately:

```
Error: Cannot find module './notifier.js'
```

Running from source could never catch this, because there every file exists on disk. The
allowlist is now an excludes list, so new source files are bundled by default rather than
silently dropped, and `test/packaged-smoke-test.sh` launches the built AppImage and fails
if the main process throws or a module is missing.

**If you are on 1.0.5, download 1.0.6 manually.** The crash happens before the updater
starts, so a 1.0.5 install can never prompt you to update.

**Opening the app again started another copy instead of focusing the existing one.** There
was no single-instance guard, so every launch ran a full second copy. The windows are
identical and group under one taskbar entry, so a relaunch looked like nothing had
happened, which invites clicking again. Each copy also pushed Discord presence under the
same application ID, competing for one activity slot.

Worth recording for anyone writing the same guard: the documented
`requestSingleInstanceLock()` pattern acquired and denied the lock correctly, but
`app.quit()` called before the app is ready does not reliably terminate — the denied
instance stayed alive with no window, exactly the state the guard exists to prevent.
`app.exit(0)` stops it outright. Verified in the packaged build: first launch acquires the
lock, second is denied and exits, leaving one process.

## 1.0.5

### Added

**Notifications for new drops.** The app watches the site's new-leaks-and-snippets feed
and raises a native notification when something lands. Clicking one opens that item in
the app. On/off and the check interval live in Presence settings; it's on by default.

The first run records what's already in the feed without announcing it, so turning it on
doesn't bury you under fifty notifications. A batch of more than three arriving at once
collapses into a single summary.

The site's own notification button cannot work in this app, and that's not a bug in the
site: it asks for push correctly, with a valid VAPID key, but Electron ships without
Chromium's push messaging backend, so `pushManager.subscribe()` always fails with
"push service not available". Nothing in the app can grant it — the service isn't
compiled in. Polling the public feed gets the same result by a route that does work.

The interval floor is 5 minutes because the feed is served with `max-age=300`; checking
more often cannot surface anything sooner. Requests are conditional (`If-None-Match` /
`If-Modified-Since`), so an unchanged feed costs a 304.

**A "Presence settings" button in the site's nav bar**, alongside Tracker, Discography,
Snippets and Charts — so the settings window no longer needs the hidden menu bar or
`Ctrl+,`.

The button is added by the app, not the website: it's created in the preload's isolated
world, which shares the DOM but runs nothing inside the page's own JavaScript, and its
styling is copied from a neighbouring nav item at runtime rather than hardcoded. The site
replaces its whole header during React hydration and re-renders the nav on route changes,
which strands both the button and any observer watching the old header, so re-injection
runs on a cheap two-second check instead.

### Fixed

- `notifier.check()` assumed `start()` had run first and would silently fail to save its
  state when called on its own. It now loads lazily, and a failed save is logged loudly
  rather than only under the debug flag.

## 1.0.4

### Added

**A "Presence settings" button in the site's nav bar.** It sits alongside Tracker,
Discography, Snippets and Charts, and opens the settings window — no more reaching for
the hidden menu bar or remembering `Ctrl+,`.

The button is added by the app, not by the website: it's created in the preload's
isolated world, which shares the DOM but runs none of its code inside the page's own
JavaScript. Its styling is copied from a neighbouring nav item at runtime rather than
hardcoded, so it keeps matching if the site restyles.

The site is a React single-page app that replaces its whole header during hydration and
re-renders the nav on every route change, so the button is re-added by a cheap two-second
check — one `getElementById`, with the rest running only when the button has actually
been dropped.

## 1.0.3

### Changed

**Presence now works out of the box, with no setup.** A Discord application ID ships as
the default, so the app connects on first launch without anyone having to create an
application first.

The ID field has been removed from the settings window, along with the first-run prompt
and the missing-ID notice added in 1.0.2 — none of which have anything left to ask for.

An application ID isn't a secret: it travels inside every presence Discord shows anyone,
and only the client *secret* needs protecting, which this app never uses. To run presence
under your own application instead, set `clientId` in `config.json` in your user config
directory (`~/.config/juicewrld-app/` on Linux, `%APPDATA%\juicewrld-app\` on Windows).

## 1.0.2

### Fixed

**Presence did nothing on a fresh install, and the app never said why.** The build ships
without a Discord application ID, and presence is keyed on that ID, so a new install had
nothing to connect with. The failure was invisible at every layer: the IPC client returns
early on a missing ID without logging, nothing prompted for one at startup, and the
settings window — which is where you'd set it — is behind a hidden menu bar. The hint
text beside the field made it worse by claiming an ID shipped with the app.

Now:

- The settings window opens by itself on first run when no application ID is set, with a
  notice explaining what's missing and a link to the Discord developer portal.
- The hint beside the field describes where an ID comes from instead of implying one is
  already there.
- `Ctrl+,` still opens settings directly; the menu bar stays hidden behind `Alt`.

Anyone already running 1.0.0 or 1.0.1 with a working ID is unaffected.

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
