const { contextBridge, ipcRenderer, shell } = require('electron');

contextBridge.exposeInMainWorld('jwrpc', {
  getConfig: () => ipcRenderer.invoke('jwrpc:getConfig'),
  getStatus: () => ipcRenderer.invoke('jwrpc:getStatus'),
  saveConfig: (next) => ipcRenderer.invoke('jwrpc:saveConfig', next),
  openExternal: (url) => shell.openExternal(url)
});
