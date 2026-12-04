const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('naiwa', {
  get: () => ipcRenderer.invoke('settings:get'),
  set: (patch) => ipcRenderer.invoke('settings:set', patch),
  moyuToggle: () => ipcRenderer.invoke('moyu:toggle'),
  moyuReset: () => ipcRenderer.invoke('moyu:reset'),
  close: () => ipcRenderer.send('panel:close'),
  minimize: () => ipcRenderer.send('panel:minimize'),
  quit: () => ipcRenderer.send('app:quit'),
  play: (name, say) => ipcRenderer.send('pet:play', { name, say }),
  onSettings: (cb) => ipcRenderer.on('settings', (_e, d) => cb(d)),
  onTab: (cb) => ipcRenderer.on('panel:tab', (_e, d) => cb(d)),
  onClock: (cb) => ipcRenderer.on('clock', (_e, d) => cb(d)),
});
