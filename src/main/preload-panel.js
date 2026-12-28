const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('naiwa', {
  get: () => ipcRenderer.invoke('settings:get'),
  set: (patch) => ipcRenderer.invoke('settings:set', patch),
  moyuToggle: () => ipcRenderer.invoke('moyu:toggle'),
  moyuReset: () => ipcRenderer.invoke('moyu:reset'),
  close: () => ipcRenderer.send('panel:close'),
  minimize: () => ipcRenderer.send('panel:minimize'),
  quit: () => ipcRenderer.send('app:quit'),
  feed: (food) => ipcRenderer.send('panel:feed', food),   // 2.0 属性页的投喂按钮
  play: (name, say) => ipcRenderer.send('pet:play', { name, say }),
  pomoStart: () => ipcRenderer.send('pomo:start'),   // 2.1
  pomoStop: () => ipcRenderer.send('pomo:stop'),
  onPomo: (cb) => ipcRenderer.on('pomo', (_e, d) => cb(d)),
  meetings: () => ipcRenderer.invoke('meetings:get'),       // 2.2
  meetingsRefresh: () => ipcRenderer.invoke('meetings:refresh'),
  onMeetings: (cb) => ipcRenderer.on('meetings', (_e, d) => cb(d)),
  reportSave: (dataUrl, name) => ipcRenderer.invoke('report:save', { dataUrl, name }),   // 2.3 F13
  reportCopy: (dataUrl) => ipcRenderer.invoke('report:copy', dataUrl),
  reportGenerated: () => ipcRenderer.send('report:generated'),
  onReportOpen: (cb) => ipcRenderer.on('report:open', (_e, ym) => cb(ym)),
  dance: (op, bpm) => ipcRenderer.send('pet:dance', { op, bpm }),
  danceStatus: () => ipcRenderer.invoke('dance:status'),
  onDanceStatus: (cb) => ipcRenderer.on('dance:status', (_e, d) => cb(d)),
  voiceTest: (kind) => ipcRenderer.send('voice:test', kind || 'laugh'),   // 2.3 F15
  onSettings: (cb) => ipcRenderer.on('settings', (_e, d) => cb(d)),
  onTab: (cb) => ipcRenderer.on('panel:tab', (_e, d) => cb(d)),
  onClock: (cb) => ipcRenderer.on('clock', (_e, d) => cb(d)),
});
