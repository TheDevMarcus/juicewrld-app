# juicewrld.io desktop app

An unofficial desktop wrapper around [juicewrld.io](https://juicewrld.io/) that reports
what you're listening to as Discord Rich Presence.

Not affiliated with juicewrld.io, and not affiliated with the artist's label or estate.
The site itself is a fan archive; this is just a window onto it with a presence bridge
attached.

## What it does

- Opens juicewrld.io in its own window, with a fixed title and the site's icon
- Reads the currently playing track and pushes it to Discord as a "Listening to" activity
- Song title, artist, elapsed/remaining bar, cover art, and the album as hover text
- Every line is a template you can edit in-app, no config file editing needed
- Links to other sites open in your real browser instead of hijacking the window

## How the detection works

The site plays audio through the Web Audio API, so there is no `<audio>` element to
read. What it does keep current is [`navigator.mediaSession`](https://developer.mozilla.org/en-US/docs/Web/API/MediaSession):

- `metadata` gives the title, artist, album and cover art
- `playbackState` gives play/pause
- `setPositionState` carries position and duration, but is write-only — so the preload
  wraps it to capture what the site reports

The preload injects its reporter into the page's main world before the site's own
scripts run, which is what makes the wrapper possible without the site cooperating.

Position is only reported in a burst at track start, so the elapsed figure is
extrapolated from that snapshot while playing.

## Download

Prebuilt installers are on the [releases page](https://github.com/TheDevMarcus/juicewrld-app/releases):

- **Windows** — `juicewrld-app-<version>-win-x64.exe` (installer; pick your own install directory)
- **Linux** — `juicewrld-app-<version>-linux-x86_64.AppImage` (`chmod +x` it and run)

### Updates

The app checks for updates on launch and every 30 seconds after that. When one exists it
offers to download it, then offers to restart once the download finishes. There's also
**App → Check for updates…** for an answer on demand.

Auto-update only works in a packaged build — running from source does nothing but log.
On Linux it works for the AppImage; a distro package would be updated by its own manager.

## Setup (from source)

Requires Node and a running Discord client (Discord, Vesktop, or anything exposing a
`discord-ipc-*` socket).

```sh
npm install
./scripts/install-icon.sh            # installs the app icon into your icon theme
./scripts/install-desktop-entry.sh   # optional: adds a launcher entry
./run.sh
```

### Discord application ID

An application ID ships as the default, so presence works on first launch with no setup.
It isn't a secret — it travels inside every presence Discord shows anyone, and only the
client *secret* would need protecting, which this app never uses.

To run presence under your own application instead, create one at
<https://discord.com/developers/applications> and set `clientId` in `config.json` in your
user config directory (`~/.config/juicewrld-app/` on Linux,
`%APPDATA%\juicewrld-app\` on Windows). Whatever you name the application is what
Discord shows when the display type is set to the app name.

## Settings

Open it from the **Presence settings** button in the site's nav bar, from
**App → Presence settings** (the menu bar is hidden until you press `Alt`), or with
`Ctrl+,`:

| Setting | What it does |
| --- | --- |
| Top line / second line | Templates for the two visible presence lines |
| Cover hover text | Shown when hovering the cover art (defaults to the album) |
| Paused lines | Used instead while playback is paused |
| When nothing is playing | Blank hides the presence entirely |
| Listening-to line | Which field Discord puts in your status text |
| Cover art / time bar / hide when paused | Toggles |
| Notify me about new drops | Native notifications from the site's leaks feed |
| How often to check | Feed poll interval (5 minutes minimum) |

Templates understand `{title}`, `{artist}`, `{album}`, `{position}`, `{duration}`,
`{status}`, `{site}` and `{page}`.

Discord has no third visible text line — `details` and `state` are the only two, and
`assets.large_text` is hover text. To get the album on screen, put it in the second
line, e.g. `{artist} · {album}`.

### Drop notifications

The app polls the site's new-leaks-and-snippets RSS feed and raises a native notification
for anything new; clicking it opens that item. The first run records the existing feed
silently, so enabling it doesn't produce a backlog of notifications.

The site's own notification button can't work here. It requests push correctly, with a
valid VAPID key, but Electron is built without Chromium's push messaging backend, so
`pushManager.subscribe()` fails with "push service not available" no matter what
permissions are granted. The feed poll is the working equivalent.

The 5-minute floor matches the feed's own `max-age=300`; polls are conditional, so an
unchanged feed costs a 304.

## Layout

| File | Role |
| --- | --- |
| `main.js` | Window, config, templating, presence gating |
| `preload.js` | mediaSession reporter and the bridge to main |
| `discord.js` | Raw Discord IPC client (lifted from my Uaid player) |
| `updater.js` | Update checks, prompts and install handoff |
| `notifier.js` | Feed polling and drop notifications |
| `settings.html` | Settings window |
| `test/` | Electron harnesses for detection, timing and presence |

### Tests

`test/packaged-smoke-test.sh <path-to-AppImage>` launches a built AppImage and fails if
the main process throws or a required module is missing from the bundle. Run it on any
build before releasing: a dev run reads every file from disk and so cannot catch a file
missing from the package.

Each harness opens a real window against the live site:

```sh
./node_modules/.bin/electron test/detect-test.js    # what the page exposes
./node_modules/.bin/electron test/timing-after.js   # when presence actually fires
JW_CLIENT_ID=<id> ./node_modules/.bin/electron test/presence-test.js
```

## Notes

- Presence is only pushed on real change — track, play state, text, or a position drift
  over 3s — to stay under Discord's rate limit of roughly 5 updates per 20 seconds
- Cover art is passed as the site's own image URL for Discord to proxy
- On Wayland, `run.sh` passes `--class=juicewrld-app` so the taskbar matches the
  launcher entry's `StartupWMClass` and picks up the right icon

## Releases

Builds run in CI, because the Windows installer needs a Windows (or wine) host:

```sh
npm version patch        # or minor / major
git push --follow-tags
```

Pushing a `v*` tag triggers `.github/workflows/release.yml`, which builds on
`ubuntu-latest` and `windows-latest` and publishes both artifacts plus the
`latest.yml` / `latest-linux.yml` manifests the updater reads.

Releases publish directly rather than as drafts (`build.publish.releaseType`) — a draft
release is invisible to the updater, which reports "No published versions on GitHub".
GitHub's releases Atom feed, which the updater reads, can also lag a minute or two
behind publishing.

The app icon lives in `build/icon.png` and is committed, so CI builds ship exactly what's
in the repo. Replace that file to change the logo.

## License

MIT
