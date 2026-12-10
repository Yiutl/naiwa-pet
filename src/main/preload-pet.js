const { contextBridge, ipcRenderer, webUtils } = require('electron');
// 文件拖放：在 preload 里监听（页面脚本拿不到真实路径），把路径交给页面注册的回调
let dropCb = null, dragCb = null;
window.addEventListener('dragenter', (e) => { e.preventDefault(); if (dragCb) dragCb(true); });
window.addEventListener('dragover', (e) => { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'; });
window.addEventListener('dragleave', (e) => { if (!e.relatedTarget && dragCb) dragCb(false); });
window.addEventListener('drop', (e) => {
  e.preventDefault();
  if (dragCb) dragCb(false);
  const paths = [];
  for (const f of (e.dataTransfer && e.dataTransfer.files) || []) { try { const p = webUtils.getPathForFile(f); if (p) paths.push(p); } catch (_) { /* */ } }
  if (paths.length && dropCb) dropCb({ paths, x: e.clientX, y: e.clientY });
});
const on = (ch) => (cb) => { const f = (_e, d) => cb(d); ipcRenderer.on(ch, f); return () => ipcRenderer.removeListener(ch, f); };
contextBridge.exposeInMainWorld('naiwa', {
  init: () => ipcRenderer.invoke('pet:init'),
  ready: () => ipcRenderer.send('pet:ready'),
  setIgnore: (v) => ipcRenderer.send('pet:setIgnore', v),
  plainHover: () => ipcRenderer.send('pet:plainHover'),
  move: (x, y, free) => ipcRenderer.send('pet:move', { x, y, free: !!free }),
  freeMove: (v) => ipcRenderer.send('pet:freeMove', !!v),
  workArea: (pt) => ipcRenderer.invoke('pet:workArea', pt),
  dragStart: () => ipcRenderer.send('pet:dragStart'),
  dragEnd: () => ipcRenderer.send('pet:dragEnd'),
  contextMenu: () => ipcRenderer.send('pet:contextMenu'),
  openPanel: (tab) => ipcRenderer.send('pet:openPanel', tab),
  eatConfirm: (p) => ipcRenderer.invoke('eat:confirm', p),
  onDrop: (cb) => { dropCb = cb; },
  onDragState: (cb) => { dragCb = cb; },
  eatStat: (paths) => ipcRenderer.invoke('eat:stat', paths),
  onReset: on('pet:reset'),
  onBelly: on('belly'),
  onSpit: on('belly:spit'),
  eatDone: () => ipcRenderer.send('eat:done'),
  onCursor: on('cursor'),
  onSettings: on('settings'),
  onBounds: on('pet:bounds'),
  onPlay: on('pet:play'),
  onEat: on('eat:request'),
  onEatTarget: on('eat:target'),
  onInteract: on('pet:interact'),
  onClock: on('clock'),
  onShot: on('shot:cmd'),
  chars: () => ipcRenderer.invoke('chars:get'),
  guest: (c) => ipcRenderer.send('guest:cmd', c),
  onGuestEvent: on('guest:event'),
  onGuestAbort: on('guest:abort'),
  onVisit: on('pet:visit'),
  onEdge: on('pet:edge'),
  affect: (ev) => ipcRenderer.send('aff:event', ev),
  shotAck: (d) => ipcRenderer.send('shot:ack', d),
});
