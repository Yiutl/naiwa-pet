// 测试用：在 node 里把客人层（guest.js）和来访导演（visits.js）真跑起来 —— 假时钟 + 假画布 + 真角色数据。
// 只用于 test/，不进安装包（package.json build.files 只收 src/）。
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..', '..');
const src = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

function createSim(o = {}) {
  let T = 1000; const timers = []; let seq = 0, raf = null;
  const el = () => { const e = { style: { setProperty() {} }, classList: { toggle() {}, add() {}, remove() {} }, remove() {}, appendChild() {}, set textContent(v) { e.text = v; }, get textContent() { return e.text; }, offsetWidth: 80, offsetHeight: 30, getBoundingClientRect: () => ({ width: 80, height: 30, x: 0, y: 0 }) }; return e; };
  const ctxStub = new Proxy({}, { get: (t, k) => (k === 'getImageData' ? () => ({ data: [0, 0, 0, 255] }) : k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
  const sb = {
    console: o.quiet === false ? console : { log() {}, warn() {}, error: (...a) => { sb.errors.push(a.join(' ')); } },
    errors: [],
    performance: { now: () => T }, Date: { now: () => T + 1.7e12 },
    setTimeout: (f, ms) => { const id = ++seq; timers.push({ id, at: T + Math.max(0, ms || 0), f }); return id; },
    clearTimeout: (id) => { const i = timers.findIndex((t) => t.id === id); if (i >= 0) timers.splice(i, 1); },
    requestAnimationFrame: (f) => { raf = f; },
    devicePixelRatio: 1,
    document: { createElement: el, getElementById: () => el() },
    Image: class { set src(v) { this._s = v; this.complete = true; this.naturalWidth = 64; Promise.resolve().then(() => this.onload && this.onload()); } get src() { return this._s; } },
    Math, JSON, Promise, Symbol, Map, Set, Array, Object, Number, String, Error,
  };
  sb.window = sb; sb.globalThis = sb;
  vm.createContext(sb);
  for (const f of ['src/shared/bubble-layout.js', 'src/shared/visit.js', 'src/shared/affection.js', 'src/shared/characters.js', 'src/shared/guestplay.js', 'src/renderer/guest/guest.js']) vm.runInContext(src(f), sb, { filename: f });
  const vsrc = src('src/renderer/pet/visits.js').replace(/^export (const|function)/gm, '$1') + '\n;({ createVisits })';
  const { createVisits } = vm.runInContext(vsrc, sb, { filename: 'visits.js' });

  const { loadCharacters } = require(path.join(ROOT, 'src/main/guests.js'));
  const chars = loadCharacters(path.join(ROOT, 'src/characters'));
  const evts = []; const cmds = [];
  const layer = sb.NaiwaGuestStage.create({ canvas: { getContext: () => ctxStub, style: {} }, bubbles: el(), emit: (e) => { evts.push(e); for (const f of onEv) f(e); } });
  const onEv = [];
  const WA = { x: 0, y: 0, width: 1920, height: 1040 }, RECT = { x: 0, y: 700, width: 1920, height: 380 };
  const frogX = o.frogX || 1210;
  const api = {
    chars: async () => chars,
    guest: (c) => { cmds.push({ t: T, ...c }); if (c.op === 'open') layer.init({ chars, k: 1, gk: 1, alpha: 1, rect: RECT }); layer.cmd(c); },
    onGuestEvent: (f) => onEv.push(f), onGuestAbort: () => {},
  };
  const noop = () => {};
  const h = {
    api, debug: false, k: () => 1, wa: () => WA, frogX: () => frogX, footY: () => RECT.y + RECT.height - 12, stripTop: () => RECT.y,
    cursor: () => ({ x: 10, y: 10 }), settings: () => ({ intimate: false }), affValue: () => 40, guestPos: (gid) => layer.posOf(gid),
    setVisiting: noop, affect: noop, frogSay: noop, frogPlay: noop, frogCover: noop, frogFeed: noop,
    duoSeq: () => null, weaponSeq: () => null, eatMode: () => false, idleish: () => true, resting: () => false,
  };
  const visits = createVisits(h);
  const flush = () => new Promise((r) => setImmediate(r));
  /** 往前走 ms 毫秒（每 1/60 秒一帧：到点的定时器、一帧客人层、清微任务） */
  async function run(ms, until) {
    const end = T + ms;
    while (T < end) {
      T = Math.min(end, T + 1000 / 60);
      for (;;) { timers.sort((a, b) => a.at - b.at || a.id - b.id); if (!timers.length || timers[0].at > T) break; const t = timers.shift(); try { t.f(); } catch (e) { sb.errors.push(String(e && e.stack || e)); } await flush(); }
      if (raf) { const f = raf; raf = null; f(); }
      await flush(); await flush();
      if (until && until()) return true;
    }
    return false;
  }
  return { sb, layer, visits, cmds, evts, run, now: () => T, frogX, guest: (gid) => layer.guests.get(gid) };
}
module.exports = { createSim };
