// 奶家人：角色数据包加载 + guest 条状窗口（透明、点穿、不抢焦点）
'use strict';
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const G = require('./geometry');
const Chars = require('../shared/characters');

function loadCharacters(root, resolveSprites) {
  const out = [];
  let dirs = [];
  try { dirs = fs.readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort(); } catch (_) { return out; }
  for (const d of dirs) {
    try {
      const c = JSON.parse(fs.readFileSync(path.join(root, d, 'character.json'), 'utf8'));
      const resolved = resolveSprites ? resolveSprites(root, d) : { dir: path.join(root, d, 'sprites'), base: pathToFileURL(path.join(root, d, 'sprites')).href + '/' };
      const sprites = JSON.parse(fs.readFileSync(path.join(resolved.dir, 'sprites.json'), 'utf8'));
      const errs = Chars.validate(c, sprites);
      if (errs.length) { console.warn('[naiwa] character', d, 'invalid:', errs.join('; ')); continue; }
      out.push({ ...c, sprites, base: resolved.base });
    } catch (e) { console.warn('[naiwa] character', d, 'skipped:', e.message); }
  }
  return out;
}

class GuestHost {
  /** deps: { getPet, getScale, enabled(): bool, onEvent(ev), onAbort(), chars(), debug } */
  constructor(deps) { this.d = deps; this.win = null; this.ready = false; this.queue = []; this.last = null; this.displayId = null; }
  get alive() { return !!(this.win && !this.win.isDestroyed()); }
  _rect() {
    const { screen } = require('electron');
    const pet = this.d.getPet(); if (!pet || pet.isDestroyed()) return null;
    const b = pet.getBounds();
    const disp = screen.getDisplayNearestPoint({ x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height * 0.8) });
    let r = G.guestStrip(b, disp.workArea, this.d.getScale());
    const sf = disp.scaleFactor;
    const sn = G.snapToDeviceGrid({ x: r.x, y: r.y }, sf);
    r = { x: sn.x, y: sn.y, width: r.width, height: r.height };
    return { rect: r, display: disp };
  }
  open() {
    if (this.alive || !this.d.enabled()) return !!this.alive;
    const { BrowserWindow } = require('electron');
    const rr = this._rect(); if (!rr) return false;
    this.displayId = rr.display.id;
    const { x, y, width, height } = rr.rect;
    this.win = new BrowserWindow({
      x, y, width, height, transparent: true, backgroundColor: '#00000000', frame: false, resizable: false, movable: false,
      hasShadow: false, skipTaskbar: true, alwaysOnTop: true, focusable: false, fullscreenable: false, maximizable: false, minimizable: false,
      show: false, title: '奶家人', thickFrame: false,
      webPreferences: { preload: path.join(__dirname, 'preload-guest.js'), contextIsolation: true, nodeIntegration: false, sandbox: false, backgroundThrottling: false },
    });
    this.win.setAlwaysOnTop(true, 'floating');          // 比桌宠（screen-saver 层）低一层：奶蛙永远在前面
    this.win.setIgnoreMouseEvents(true);
    this.win.setMinimumSize(width, height); this.win.setMaximumSize(width, height);
    this.last = { x, y, width, height };
    this.ready = false; this.queue = [];
    this.win.loadFile(path.join(__dirname, '..', 'renderer', 'guest', 'index.html'));
    this.win.webContents.on('did-finish-load', () => {
      if (!this.alive) return;
      this.win.webContents.send('guest:init', { chars: this.d.chars(), k: this.d.getScale(), rect: this.last, scaleFactor: rr.display.scaleFactor, debug: !!this.d.debug });
    });
    this.win.once('ready-to-show', () => { if (this.alive) this.win.showInactive(); });
    if (this.d.debug) this.win.webContents.on('console-message', (_e, level, msg, line, src) => console.log(`[guest:${level}] ${msg} (${src}:${line})`));
    this.win.on('closed', () => { this.win = null; this.ready = false; });
    return true;
  }
  markReady() { this.ready = true; for (const c of this.queue) this.win && this.win.webContents.send('guest:cmd', c); this.queue = []; }
  send(cmd) { if (!this.alive) return; if (this.ready) this.win.webContents.send('guest:cmd', cmd); else this.queue.push(cmd); }
  /** 跟着桌宠窗口走（同一块屏幕的工作区全宽，底边对齐）；换了屏幕就叫导演撤退 */
  sync() {
    if (!this.alive) return;
    const rr = this._rect(); if (!rr) return;
    if (rr.display.id !== this.displayId) { this.displayId = rr.display.id; this.d.onAbort(); }
    const n = rr.rect, l = this.last;
    if (l && n.x === l.x && n.y === l.y && n.width === l.width && n.height === l.height) return;
    const nb = G.fixedBounds(n, n);
    this.win.setMinimumSize(nb.width, nb.height); this.win.setMaximumSize(nb.width, nb.height);
    this.win.setBounds(nb);
    let b = this.win.getBounds();
    if (G.sizeDrifted(b, nb)) { this.win.setBounds(nb); b = this.win.getBounds(); }
    this.last = { x: nb.x, y: nb.y, width: nb.width, height: nb.height };
    this.win.webContents.send('guest:cmd', { op: 'rect', rect: this.last, scaleFactor: rr.display.scaleFactor });
  }
  close() { if (this.alive) this.win.close(); this.win = null; this.ready = false; this.queue = []; }
}
module.exports = { loadCharacters, GuestHost };
