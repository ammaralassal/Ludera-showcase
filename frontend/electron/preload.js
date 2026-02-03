// electron/preload.js
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  // add methods later, e.g. ping: () => ipcRenderer.invoke('ping')
});
