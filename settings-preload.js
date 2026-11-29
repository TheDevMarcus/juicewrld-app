const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('jwrpc', {
  getConfig: () => ipcRenderer.invoke('jwrpc:getConfig'),
  getStatus: () => ipcRenderer.invoke('jwrpc:getStatus'),
  saveConfig: (next) => ipcRenderer.invoke('jwrpc:saveConfig', next)
});
