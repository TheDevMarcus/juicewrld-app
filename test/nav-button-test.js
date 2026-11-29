// Checks the injected nav button: that it appears, matches sibling styling,
// survives client-side navigation, and opens the settings window on click.
const { app, BrowserWindow } = require('electron');
const path = require('path');

require(path.join(__dirname, '..', 'main.js'));

const INSPECT = `(() => {
  const b = document.getElementById('jwrpc-settings-button');
  if (!b) return JSON.stringify({ present: false });
  const nav = b.parentElement;
  const sibs = Array.from(nav.children).map(e => (e.textContent || '').trim().slice(0, 14));
  const r = b.getBoundingClientRect();
  return JSON.stringify({
    present: true,
    text: b.textContent,
    matchesSiblingStyle: b.className.includes('text-[14px]'),
    height: Math.round(r.height),
    visible: r.width > 0 && r.height > 0,
    navOrder: sibs.filter(Boolean)
  });
})()`;

const GO_SNIPPETS = `(() => {
  const link = Array.from(document.querySelectorAll('a'))
    .find(a => a.getAttribute('href') === '/snippets');
  if (!link) return 'link not found';
  link.click();
  return 'clicked';
})()`;

const CLICK_BUTTON = `(() => {
  const b = document.getElementById('jwrpc-settings-button');
  if (!b) return 'button missing';
  b.click();
  return 'clicked';
})()`;

app.whenReady().then(async () => {
  await new Promise(r => setTimeout(r, 1000));
  const win = BrowserWindow.getAllWindows()[0];
  win.webContents.on('console-message', (e, level, message) => {
    if (message.indexOf('[navbutton]') === 0) console.log('LOG: ' + message);
  });
  await new Promise(r => setTimeout(r, 11000));
  console.log('HOME: ' + await win.webContents.executeJavaScript(INSPECT));

  console.log('NAVIGATE: ' + await win.webContents.executeJavaScript(GO_SNIPPETS, true));
  await new Promise(r => setTimeout(r, 6000));
  console.log('AFTER_NAV: ' + await win.webContents.executeJavaScript(INSPECT));

  console.log('CLICK: ' + await win.webContents.executeJavaScript(CLICK_BUTTON, true));
  await new Promise(r => setTimeout(r, 3000));
  console.log('WINDOWS: ' + JSON.stringify(BrowserWindow.getAllWindows().map(w => w.getTitle())));
  app.quit();
});
