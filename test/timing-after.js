// Loads the real main.js, wrapping the RPC module first so every actual
// setPresence call is timestamped relative to the moment play is clicked.
const { app, BrowserWindow } = require('electron');
const path = require('path');

const discord = require(path.join(__dirname, '..', 'discord.js'));
const realSet = discord.setPresence;
let t0 = 0;
discord.setPresence = (p) => {
  if (t0) {
    const timed = p.start > 0;
    console.log('SEND +' + (Date.now() - t0) + 'ms: ' + JSON.stringify({
      top: p.title, second: p.artist, hover: p.coverText, bar: timed ? 'yes' : 'no'
    }));
  }
  return realSet(p);
};

const CLICK = `(() => {
  const btns = Array.from(document.querySelectorAll('button, [role="button"]'));
  const hit = btns.find(el => /\\bplay\\b/.test(((el.getAttribute('aria-label')||'')+' '+(el.title||'')).toLowerCase()));
  if (hit) { hit.click(); return 'ok'; }
  return 'no button';
})()`;

require(path.join(__dirname, '..', 'main.js'));

app.whenReady().then(async () => {
  await new Promise(r => setTimeout(r, 1000));
  const win = BrowserWindow.getAllWindows()[0];
  await win.loadURL('https://juicewrld.io/snippets');
  await new Promise(r => setTimeout(r, 16000));

  t0 = Date.now();
  console.log('CLICK: ' + await win.webContents.executeJavaScript(CLICK, true));
  await new Promise(r => setTimeout(r, 14000));
  app.quit();
});
