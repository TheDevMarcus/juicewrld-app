// Simulates a fresh install: checks the settings window opens by itself when no
// Discord application ID is configured, and stays shut when one is.
const { app, BrowserWindow } = require('electron');
const path = require('path');

require(path.join(__dirname, '..', 'main.js'));

app.whenReady().then(async () => {
  await new Promise(r => setTimeout(r, 6000));
  const wins = BrowserWindow.getAllWindows();
  console.log('WINDOWS: ' + JSON.stringify(wins.map(w => w.getTitle())));

  const settings = wins.find(w => w.getTitle() === 'Presence settings');
  if (settings) {
    const shown = await settings.webContents.executeJavaScript(
      "document.getElementById('noid').classList.contains('show')"
    );
    console.log('BANNER_VISIBLE: ' + shown);
  } else {
    console.log('BANNER_VISIBLE: n/a (settings window not open)');
  }
  app.quit();
});
