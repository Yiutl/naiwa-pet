const { contextBridge, ipcRenderer } = require('electron');
const on = (ch) => (cb) => { const f = (_e, d) => cb(d); ipcRenderer.on(ch, f); return () => ipcRenderer.removeListener(ch, f); };
contextBridge.exposeInMainWorld('guestApi', {
  onInit: on('guest:init'),
  onCmd: on('guest:cmd'),
  ready: () => ipcRenderer.send('guest:ready'),
  event: (d) => ipcRenderer.send('guest:event', d),
});
