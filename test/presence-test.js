const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const discord = require('../discord.js');

const CLIENT_ID = process.env.JW_CLIENT_ID || '';
if (!CLIENT_ID) {
  console.error('Set JW_CLIENT_ID to a Discord application ID to run this test.');
  process.exit(1);
}

const CLICK = `(() => {
  const btns = Array.from(document.querySelectorAll('button, [role="button"]'));
  const hit = btns.find(el => /\\bplay\\b/.test(((el.getAttribute('aria-label')||'')+' '+(el.title||'')).toLowerCase()));
  if (hit) { hit.click(); return 'clicked play'; }
  return 'no play button';
})()`;

let last = null;
ipcMain.on('jwrpc:nowplaying', (_e, p) => {
  last = p;
  if (!p.title || !p.playing) return;
  const start = Date.now() - p.position * 1000;
  discord.setPresence({
    clientId: CLIENT_ID,
    statusDisplayType: 2,
    id: p.title + '|' + p.artist,
    title: p.title,
    artist: p.artist,
    cover: /^https:\/\//i.test(p.artwork || '') ? p.artwork : '',
    start,
    end: p.duration > 0 ? start + p.duration * 1000 : 0
  });
});

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: 1100, height: 760, show: true,
    webPreferences: { preload: path.join(__dirname, '..', 'preload.js'), contextIsolation: true }
  });
  await win.loadURL('https://juicewrld.io/snippets');
  await new Promise(r => setTimeout(r, 8000));
  console.log('CLICK: ' + await win.webContents.executeJavaScript(CLICK, true));
  await new Promise(r => setTimeout(r, 9000));
  console.log('SENT: ' + JSON.stringify({
    title: last && last.title, artist: last && last.artist,
    playing: last && last.playing, dur: last && Math.round(last.duration)
  }));
  console.log('PID: ' + process.pid);
  await new Promise(r => setTimeout(r, 6000));
  discord.clear();
  await new Promise(r => setTimeout(r, 1500));
  discord.shutdown();
  app.quit();
});
