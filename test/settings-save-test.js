// Settings panel lost its application ID field; make sure Save still round-trips
// and that a fresh config picks up the shipped default ID.
const { app, BrowserWindow } = require('electron');
const path = require('path');

require(path.join(__dirname, '..', 'main.js'));

app.whenReady().then(async () => {
  await new Promise(r => setTimeout(r, 4000));

  const win = new BrowserWindow({
    width: 560, height: 720, show: true,
    webPreferences: {
      preload: path.join(__dirname, '..', 'settings-preload.js'),
      contextIsolation: true
    }
  });

  const errors = [];
  win.webContents.on('console-message', (e, level, message) => {
    if (level >= 2) errors.push(message);
  });

  await win.loadFile(path.join(__dirname, '..', 'settings.html'));
  await new Promise(r => setTimeout(r, 2500));

  console.log('LOADED_ID: ' + await win.webContents.executeJavaScript(
    "(async () => { const r = await window.jwrpc.getConfig(); const i = String(r.config.clientId||''); " +
    "return i ? i.slice(0,4) + '...' + i.slice(-4) : '(none)'; })()"
  ));

  // Change a template and save through the real IPC handler.
  await win.webContents.executeJavaScript(
    "document.getElementById('detailsTemplate').value = 'SAVE PROBE'; " +
    "document.getElementById('save').click(); true"
  );
  await new Promise(r => setTimeout(r, 2000));

  const after = await win.webContents.executeJavaScript(
    "(async () => { const r = await window.jwrpc.getConfig(); " +
    "const i = String(r.config.clientId||''); " +
    "return JSON.stringify({ details: r.config.detailsTemplate, idKept: !!i }); })()"
  );
  console.log('AFTER_SAVE: ' + after);
  console.log('PAGE_ERRORS: ' + (errors.length ? JSON.stringify(errors.slice(0,3)) : 'none'));
  app.quit();
});
