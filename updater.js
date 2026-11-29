'use strict';

const { app, dialog, shell } = require('electron');
const { autoUpdater } = require('electron-updater');

const CHECK_INTERVAL_MS = 30000;
const REPO_RELEASES = 'https://github.com/TheDevMarcus/juicewrld-app/releases';

let timer = null;
let busy = false;          // a prompt is open or a download is running
let promptedFor = '';      // version we've already asked about this session
let getWindow = () => null;

function log(...args) {
  if (process.env.JW_DEBUG === '1') console.log('[updater]', ...args);
}

async function onUpdateAvailable(info) {
  const version = info && info.version ? info.version : '';
  if (busy || version === promptedFor) return;
  promptedFor = version;
  busy = true;

  const { response } = await dialog.showMessageBox(getWindow(), {
    type: 'info',
    title: 'Update available',
    message: 'Version ' + version + ' is available.',
    detail: 'You’re on ' + app.getVersion() + '. Download it now?',
    buttons: ['Download', 'Release notes', 'Later'],
    defaultId: 0,
    cancelId: 2
  });

  if (response === 1) {
    shell.openExternal(REPO_RELEASES);
    busy = false;
    return;
  }
  if (response !== 0) {
    busy = false;
    return;
  }

  try {
    await autoUpdater.downloadUpdate();
  } catch (e) {
    busy = false;
    log('download failed:', e.message);
    dialog.showMessageBox(getWindow(), {
      type: 'error',
      title: 'Update failed',
      message: 'Couldn’t download version ' + version + '.',
      detail: e.message,
      buttons: ['OK']
    });
  }
}

async function onUpdateDownloaded(info) {
  busy = true;
  const version = info && info.version ? info.version : '';
  const { response } = await dialog.showMessageBox(getWindow(), {
    type: 'info',
    title: 'Update ready',
    message: 'Version ' + version + ' is ready to install.',
    detail: 'The app will restart to finish installing.',
    buttons: ['Restart now', 'On next launch'],
    defaultId: 0,
    cancelId: 1
  });

  if (response === 0) {
    setImmediate(() => autoUpdater.quitAndInstall());
  } else {
    busy = false;
  }
}

function check() {
  if (busy) return;
  autoUpdater.checkForUpdates().catch((e) => log('check failed:', e.message));
}

function start(windowGetter) {
  if (typeof windowGetter === 'function') getWindow = windowGetter;

  // Unpackaged runs have no update metadata to compare against.
  if (!app.isPackaged) {
    log('skipped: not a packaged build');
    return;
  }

  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('update-available', onUpdateAvailable);
  autoUpdater.on('update-downloaded', onUpdateDownloaded);
  autoUpdater.on('update-not-available', () => log('up to date'));
  autoUpdater.on('error', (e) => log('error:', e && e.message));

  check();
  timer = setInterval(check, CHECK_INTERVAL_MS);
}

function stop() {
  if (timer) clearInterval(timer);
  timer = null;
}

// Menu entry: always answers, even when there's nothing new.
async function checkNow() {
  if (!app.isPackaged) {
    return dialog.showMessageBox(getWindow(), {
      type: 'info',
      title: 'Updates',
      message: 'Update checks only run in a packaged build.',
      buttons: ['OK']
    });
  }
  try {
    const result = await autoUpdater.checkForUpdates();
    const version = result && result.updateInfo ? result.updateInfo.version : null;
    if (!version || version === app.getVersion()) {
      return dialog.showMessageBox(getWindow(), {
        type: 'info',
        title: 'Updates',
        message: 'You’re up to date.',
        detail: 'Version ' + app.getVersion() + '.',
        buttons: ['OK']
      });
    }
  } catch (e) {
    return dialog.showMessageBox(getWindow(), {
      type: 'error',
      title: 'Updates',
      message: 'Couldn’t check for updates.',
      detail: e.message,
      buttons: ['OK']
    });
  }
}

module.exports = { start, stop, checkNow, CHECK_INTERVAL_MS };
