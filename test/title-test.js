// Loads the real main.js and checks the window title survives navigation.
const { app, BrowserWindow } = require('electron');
const path = require('path');

require(path.join(__dirname, '..', 'main.js'));

app.whenReady().then(async () => {
  await new Promise(r => setTimeout(r, 1000));
  const win = BrowserWindow.getAllWindows()[0];

  await new Promise(r => setTimeout(r, 10000));
  console.log('HOME   window=' + JSON.stringify(win.getTitle()) +
              ' page=' + JSON.stringify(await win.webContents.executeJavaScript('document.title')));

  await win.loadURL('https://juicewrld.io/tracker');
  await new Promise(r => setTimeout(r, 9000));
  console.log('NAV    window=' + JSON.stringify(win.getTitle()) +
              ' page=' + JSON.stringify(await win.webContents.executeJavaScript('document.title')));

  console.log('ICON   ' + require('fs').existsSync(path.join(__dirname, '..', 'build', 'icon.png')));
  app.quit();
});
