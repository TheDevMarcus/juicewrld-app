const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');

const CLICK = `(() => {
  const btns = Array.from(document.querySelectorAll('button, [role="button"]'));
  const hit = btns.find(el => /\\bplay\\b/.test(((el.getAttribute('aria-label')||'')+' '+(el.title||'')).toLowerCase()));
  if (hit) { hit.click(); return 'ok'; }
  return 'no button';
})()`;

// Count how often the site actually calls setPositionState.
const COUNTER = `(() => {
  window.__posCalls = [];
  const ms = navigator.mediaSession;
  const orig = ms.setPositionState.bind(ms);
  ms.setPositionState = (s) => { window.__posCalls.push(Date.now()); return orig(s); };
  return 'hooked';
})()`;

let t0 = 0;
let firstMeta = 0, firstDuration = 0;

ipcMain.on('jwrpc:nowplaying', (_e, p) => {
  if (!t0) return;
  const dt = Date.now() - t0;
  if (!firstMeta && p.title) { firstMeta = dt; console.log('META at +' + dt + 'ms: ' + p.title); }
  if (!firstDuration && p.duration > 0) { firstDuration = dt; console.log('DURATION at +' + dt + 'ms: ' + p.duration.toFixed(1) + 's'); }
});

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: 1100, height: 760, show: true,
    webPreferences: { preload: path.join(__dirname, '..', 'preload.js'), contextIsolation: true }
  });
  await win.loadURL('https://juicewrld.io/snippets');
  await new Promise(r => setTimeout(r, 9000));

  // Re-hook on top of the preload wrapper purely to count calls.
  console.log('HOOK: ' + await win.webContents.executeJavaScript(COUNTER, true));

  t0 = Date.now();
  console.log('CLICK: ' + await win.webContents.executeJavaScript(CLICK, true));

  await new Promise(r => setTimeout(r, 20000));
  const calls = await win.webContents.executeJavaScript('JSON.stringify(window.__posCalls)');
  const arr = JSON.parse(calls).map(t => t - t0);
  console.log('POS_CALLS (ms after click): ' + JSON.stringify(arr.slice(0, 12)));
  console.log('POS_CALL_COUNT in 20s: ' + arr.length);
  app.quit();
});
