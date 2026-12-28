// 2.0 舞台模式（渲染进程这一半）：客人来时窗口变成一条大舞台，奶蛙本体画在 off 处，客人层画在同一个窗口里。
// 导演（visits.js）照旧发 gcmd；这里把它们直接交给本窗口里的客人层，不再走主进程转发。
// 2.5：同伴奶蛙和客人共用同一个舞台；任何一方还需要舞台就不收起。
export function createStage(h) {
  const { api } = h;
  const body = document.body, stageEl = document.getElementById('stage');
  const layer = window.NaiwaGuestStage.create({ canvas: document.getElementById('gc'), bubbles: document.getElementById('gbubbles'), emit: (e) => evts.forEach((f) => f(e)) });
  const evts = [], aborts = [];
  let st = null, opening = null, queue = [], chars = null, lastKey = '';
  let guestOn = false, crowdOn = false, guestReady = false;

  function off() { if (!st) return { x: 0, y: 0 }; const w = h.win(); return { x: w.x - st.rect.x, y: w.y - st.rect.y }; }
  /** 每帧调：奶蛙本体跟着 win.x / win.y 在舞台里挪 */
  function apply() {
    if (!st) return;
    const o = off(), w = h.win(), key = `${Math.round(o.x)},${Math.round(o.y)},${w.width},${w.height}`;
    if (key === lastKey) return; lastKey = key;
    stageEl.style.width = w.width + 'px'; stageEl.style.height = w.height + 'px';
    stageEl.style.translate = `${Math.round(o.x)}px ${Math.round(o.y)}px`;
  }
  function owners() { if (api.stageOwners) api.stageOwners({ guest: guestOn, crowd: crowdOn }); }
  function initGuests() {
    if (!st || guestReady || !chars) return;
    const s = st.data;
    layer.init({ chars, k: h.k(), gk: s.gk, sizes: s.sizes, alpha: s.alpha, rect: s.rect, debug: h.debug });
    guestReady = true;
  }
  function enter(s) {
    st = { rect: s.rect, data: s }; lastKey = '';
    body.classList.add('staged'); apply();
    if (guestOn) initGuests();
  }
  function leave(why, notify) {
    const was = !!st || !!opening;
    st = null; opening = null; queue = []; lastKey = '';
    guestOn = false; crowdOn = false; guestReady = false;
    layer.stop();
    body.classList.remove('staged'); stageEl.style.width = stageEl.style.height = stageEl.style.translate = '';
    if (was && notify) aborts.forEach((f) => f(why));
  }
  async function ensure() {
    if (st || opening) return opening;
    opening = (async () => {
      if (!chars) chars = await api.chars();
      const s = await api.stage(true);
      return s;
    })();
    const p = opening; const s = await p;
    if (opening !== p) return;          // 半路被收场了
    opening = null;
    if (!s) { queue = []; guestOn = false; crowdOn = false; return; }
    enter(s);
    owners();
    const q = queue; queue = []; for (const c of q) layer.cmd(c);
  }
  async function open() {
    guestOn = true;
    if (st) { initGuests(); owners(); return; }
    return ensure();
  }
  function closeAll() {
    const was = !!st || !!opening;
    leave('close', false);
    if (was) api.stage(false);
  }
  function setCrowd(on) {
    on = !!on;
    if (on === crowdOn) {
      if (on && !st && !opening) { crowdOn = false; }
      else return;
    }
    crowdOn = on;
    if (on) { if (st) owners(); else ensure(); return; }
    if (!guestOn) closeAll(); else owners();
  }
  function cmd(c) {
    if (!c) return;
    if (c.op === 'open') return void open();
    if (c.op === 'close') {
      guestOn = false;
      if (crowdOn && (st || opening)) {
        queue = [];
        if (guestReady) { layer.stop(); guestReady = false; const gc = document.getElementById('gc'); gc.width = 1; gc.height = 1; }
        owners();
        return;
      }
      closeAll(); return;
    }
    if (opening) { queue.push(c); return; }
    if (st) layer.cmd(c);
  }
  api.onStage && api.onStage((m) => { if (m && !m.on) leave(m.why || 'main', true); });
  api.onStageOpts && api.onStageOpts((g) => { if (st && g) { const V = window.NaiwaVisit, sizes = {};
    if (V) for (const id of V.MEMBERS) sizes[id] = V.memberScale(g, id);
    Object.assign(st.data, { gk: g.scale || 1, sizes, alpha: g.opacity == null ? 1 : g.opacity });
    layer.setOpts({ k: h.k(), gk: g.scale || 1, sizes, alpha: g.opacity == null ? 1 : g.opacity }); } });
  return {
    layer, off, apply, setCrowd, closeAll,
    get active() { return !!st; },
    get opening() { return !!opening; },
    get rect() { return st ? st.rect : null; },
    get crowd() { return crowdOn; },
    /** 窗口坐标 → 舞台里奶蛙本体的坐标 */
    local(x, y) { const o = off(); return { x: x - o.x, y: y - o.y }; },
    /** 窗口坐标上的客人 */
    guestAt(x, y) { if (!st) return null; return layer.hit(x + st.rect.x, y + st.rect.y); },
    // 给导演用的“api”：和以前主进程转发的一模一样
    guestApi: {
      guest: cmd,
      onGuestEvent: (f) => { evts.push(f); },
      onGuestAbort: (f) => { aborts.push(f); },
      chars: () => (chars ? Promise.resolve(chars) : api.chars().then((c) => (chars = c))),
    },
  };
}
