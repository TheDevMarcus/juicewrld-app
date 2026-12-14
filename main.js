const { app, BrowserWindow, ipcMain, Menu, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { execFile } = require('child_process');

// Same raw-IPC Rich Presence module Uaid and chandol.wav use.
const discord = require('./discord.js');
const updater = require('./updater.js');
const notifier = require('./notifier.js');

const TITLE = 'juicewrld.io';
// electron-builder doesn't pack build/ into the app, so packaged builds carry the icon
// as an extra resource instead (see build.extraResources in package.json).
const ICON = app.isPackaged
  ? path.join(process.resourcesPath, 'icon.png')
  : path.join(__dirname, 'build', 'icon.png');

// app.setName below changes where Electron puts userData, which would split the
// config between the dev run and a packaged build. Pin it to one directory.
const CONFIG_DIR = 'juicewrld-app';

const DEFAULTS = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.default.json'), 'utf8'));
const CONFIG_PATH = () => path.join(path.dirname(app.getPath('userData')), CONFIG_DIR, 'config.json');

let config = { ...DEFAULTS };
let mainWindow = null;
let settingsWindow = null;
let lastPayload = null;
let presenceActive = false;

function loadConfig() {
  try {
    config = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(CONFIG_PATH(), 'utf8')) };
  } catch (e) {
    config = { ...DEFAULTS };
  }
}

function saveConfig(next) {
  config = { ...config, ...next };
  fs.mkdirSync(path.dirname(CONFIG_PATH()), { recursive: true });
  fs.writeFileSync(CONFIG_PATH(), JSON.stringify(config, null, 2));
}

/* ---------- templating ---------- */

function fmtTime(s) {
  if (!isFinite(s) || s <= 0) return '0:00';
  return Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
}

function render(tpl, p) {
  if (!tpl) return '';
  const vars = {
    title: p.title || '',
    artist: p.artist || 'Juice WRLD',
    album: p.album || '',
    position: fmtTime(p.position),
    duration: fmtTime(p.duration),
    status: p.playing ? 'Playing' : 'Paused',
    site: 'juicewrld.io',
    page: p.docTitle || ''
  };
  return tpl.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m)).trim();
}

// The application ID ships in config.default.json. It isn't a secret — it travels in
// every presence Discord shows — and there's no UI for it; override it by editing
// clientId in the config file if you want presence under your own application.

/* ---------- presence ---------- */

// The site reports duration ~1.5s after the title. Firing presence in between
// gets us a barless activity, and the follow-up counts as a non-change and so
// waits out the module's 3s floor. Hold the first send briefly instead.
const DURATION_GRACE_MS = 4000;
let trackKey = '';
let trackSeenAt = 0;

function pushPresence(p) {
  lastPayload = p;

  const hasTrack = !!(p.title && (p.hasTrack || p.playing));

  const key = p.title + '|' + p.artist;
  if (key !== trackKey) {
    trackKey = key;
    trackSeenAt = Date.now();
  }

  // Waiting on duration for the time bar — give it a moment.
  if (hasTrack && p.playing && config.showTimestamps && !(p.duration > 0)
      && Date.now() - trackSeenAt < DURATION_GRACE_MS) {
    return;
  }

  // Browsing with nothing playing: no presence at all.
  if (!hasTrack) return clearPresence();

  if (!p.playing && config.clearWhenPaused) return clearPresence();

  send({
    details: render(p.playing ? config.detailsTemplate : config.pausedDetailsTemplate, p),
    state: render(p.playing ? config.stateTemplate : config.pausedStateTemplate, p),
    timed: !!(config.showTimestamps && p.playing && p.duration > 0),
    p
  });
}

// Uaid pushes presence on events, not on a timer. We poll, so gate here:
// anything below the drift threshold with identical text is a no-op, which
// keeps us well under Discord's rate limit (~5 updates per 20s).
const DRIFT_MS = 3000;
let sent = null;

// discord.js takes { clientId, statusDisplayType, id, title, artist, cover, start, end }
// and turns it into a type-2 (Listening) activity: title -> details, artist -> state.
function send({ details, state, timed, p }) {
  const start = timed ? Date.now() - p.position * 1000 : 0;

  const sig = [details, state, render(config.coverTextTemplate, p), timed, config.statusDisplayType, config.clientId].join('\u0000');
  if (sent && sent.sig === sig && Math.abs(start - sent.start) < DRIFT_MS) {
    presenceActive = true;
    return;
  }
  sent = { sig, start };

  discord.setPresence({
    clientId: String(config.clientId || '').trim(),
    statusDisplayType: Number(config.statusDisplayType) || 0,
    id: p.title + '|' + p.artist + '|' + (timed ? 't' : 'u'),
    title: details,
    artist: state,
    cover: config.useArtwork && /^https:\/\//i.test(p.artwork || '') ? p.artwork : '',
    coverText: render(config.coverTextTemplate, p),
    start,
    end: timed && p.duration > 0 ? start + p.duration * 1000 : 0
  });
  presenceActive = true;
}

function clearPresence() {
  if (!presenceActive) return;
  presenceActive = false;
  sent = null;
  discord.clear();
}

/* ---------- windows ---------- */

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    backgroundColor: '#0b0b0e',
    autoHideMenuBar: true,
    title: TITLE,
    icon: ICON,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  // The site retitles itself on every page; keep our own title instead.
  mainWindow.webContents.on('page-title-updated', (e) => {
    e.preventDefault();
    mainWindow.setTitle(TITLE);
  });

  mainWindow.loadURL(config.url);

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (e, url) => {
    try {
      if (new URL(url).hostname !== new URL(config.url).hostname) {
        e.preventDefault();
        shell.openExternal(url);
      }
    } catch (err) {}
  });

  mainWindow.on('closed', () => { mainWindow = null; });
}

function openDropLink(url) {
  if (!mainWindow) return;
  try {
    if (new URL(url).hostname === new URL(config.url).hostname) mainWindow.loadURL(url);
  } catch (e) { /* ignore a malformed feed link */ }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.focus();
}

function openSettings() {
  if (settingsWindow) { settingsWindow.focus(); return; }
  settingsWindow = new BrowserWindow({
    width: 560,
    height: 720,
    title: 'Presence settings',
    icon: ICON,
    parent: mainWindow,
    backgroundColor: '#101014',
    webPreferences: {
      preload: path.join(__dirname, 'settings-preload.js'),
      contextIsolation: true
    }
  });
  settingsWindow.setMenu(null);
  settingsWindow.loadFile(path.join(__dirname, 'settings.html'));
  settingsWindow.on('closed', () => { settingsWindow = null; });
}

function buildMenu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    {
      label: 'App',
      submenu: [
        { label: 'Presence settings…', accelerator: 'CmdOrCtrl+,', click: openSettings },
        { label: 'Check for updates…', click: () => updater.checkNow() },
        { label: 'Reload', accelerator: 'CmdOrCtrl+R', click: () => mainWindow && mainWindow.reload() },
        { label: 'Toggle dev tools', accelerator: 'F12', click: () => mainWindow && mainWindow.webContents.toggleDevTools() },
        { type: 'separator' },
        { role: 'quit' }
      ]
    },
    { label: 'Edit', submenu: [{ role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] }
  ]));
}

/* ---------- ipc ---------- */

ipcMain.on('jwrpc:nowplaying', (_e, payload) => {
  if (process.env.JW_DEBUG === '1') {
    const id = String(config.clientId || '');
    try {
      fs.writeFileSync('/tmp/jw-nowplaying.json', JSON.stringify({
        configPath: CONFIG_PATH(),
        clientId: id ? id.slice(0, 4) + '…' + id.slice(-4) : '(none)',
        presenceActive,
        payload
      }, null, 2));
    } catch (e) {}
  }
  pushPresence(payload);
});

ipcMain.on('jwrpc:openSettings', () => openSettings());
ipcMain.handle('jwrpc:getConfig', () => ({ config, defaults: DEFAULTS }));
ipcMain.handle('jwrpc:getStatus', () => ({ nowPlaying: lastPayload, presenceActive }));
ipcMain.handle('jwrpc:saveConfig', async (_e, next) => {
  const pollChanged = next.dropCheckMinutes !== config.dropCheckMinutes
    || next.dropNotifications !== config.dropNotifications;
  saveConfig(next);
  presenceActive = false;
  sent = null;
  if (pollChanged) {
    notifier.stop();
    notifier.start(() => config, openDropLink);
  }
  if (lastPayload) pushPresence(lastPayload);
  return { ok: true };
});

/* ---------- boot ---------- */

app.setName(TITLE);

// The launcher icon is copied into the user's icon theme once (install-icon.sh) and
// never touched again, so after a logo change it would keep showing the old one.
// Rewrite any copy that already exists; nothing is created for people without one.
function refreshLauncherIcons() {
  if (process.platform !== 'linux') return;
  try {
    const { nativeImage } = require('electron');
    const img = nativeImage.createFromPath(ICON);
    if (img.isEmpty()) return;
    const root = path.join(os.homedir(), '.local', 'share', 'icons', 'hicolor');
    let changed = false;
    for (const size of [512, 192, 128, 64, 48, 32, 16]) {
      const file = path.join(root, size + 'x' + size, 'apps', CONFIG_DIR + '.png');
      if (!fs.existsSync(file)) continue;
      const png = size === 512
        ? fs.readFileSync(ICON)
        : img.resize({ width: size, height: size, quality: 'best' }).toPNG();
      if (Buffer.compare(png, fs.readFileSync(file)) === 0) continue;
      fs.writeFileSync(file, png);
      changed = true;
    }
    if (changed) execFile('gtk-update-icon-cache', ['-f', '-t', root], () => {});
  } catch (e) { /* cosmetic only */ }
}

// One instance only. A second launch focuses the window that already exists
// instead of starting another copy, which previously looked like nothing
// happening and left several copies competing for one Discord activity slot.
const gotTheLock = app.requestSingleInstanceLock();
if (process.env.JW_DEBUG === '1') console.log('[instance] gotTheLock=' + gotTheLock);
if (!gotTheLock) {
  // app.quit() before the app is ready does not reliably terminate: the denied
  // instance stays alive with no window, which is the very thing this guard is
  // meant to prevent. exit() stops it outright.
  app.exit(0);
}

app.on('second-instance', () => {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
});

if (gotTheLock) app.whenReady().then(() => {
  loadConfig();
  refreshLauncherIcons();
  buildMenu();
  createWindow();
  updater.start(() => mainWindow);

  // The site's own push notifications can't work in Electron, so we poll its
  // leaks feed and raise native ones instead.
  notifier.start(() => config, openDropLink);
});

app.on('before-quit', () => {
  try { updater.stop(); } catch (e) {}
  try { notifier.stop(); } catch (e) {}
  try { discord.shutdown(); } catch (e) {}
});
app.on('window-all-closed', () => { app.quit(); });
