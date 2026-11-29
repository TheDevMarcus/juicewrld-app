const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');

const CLICK = `(() => {
  const btns = Array.from(document.querySelectorAll('button, [role="button"]'));
  const hit = btns.find(el => /\\bplay\\b/.test(((el.getAttribute('aria-label')||'')+' '+(el.title||'')).toLowerCase()));
  if (hit) { hit.click(); return 'clicked play'; }
  return 'no play button';
})()`;

let last = null;
ipcMain.on('jwrpc:nowplaying', (_e, p) => { last = p; });

const show = (tag) => {
  if (!last) return console.log(tag + ': (no payload yet)');
  console.log(tag + ': ' + JSON.stringify({
    hasTrack: last.hasTrack, playing: last.playing, state: last.playbackState,
    title: last.title, artist: last.artist,
    pos: +last.position.toFixed(1), dur: +last.duration.toFixed(1),
    art: last.artwork ? last.artwork.slice(0, 60) : ''
  }));
};

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: 1200, height: 800, show: true,
    webPreferences: { preload: path.join(__dirname, '..', 'preload.js'), contextIsolation: true }
  });
  await win.loadURL('https://juicewrld.io/snippets');
  await new Promise(r => setTimeout(r, 8000));
  show('IDLE');
  console.log('CLICK: ' + await win.webContents.executeJavaScript(CLICK, true));
  for (const w of [4000, 5000, 5000]) {
    await new Promise(r => setTimeout(r, w));
    show('PLAYING');
  }
  app.quit();
});
