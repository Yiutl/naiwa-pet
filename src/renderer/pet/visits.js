// 奶家人串门导演：谁来、从哪边来、怎么和奶蛙互动、怎么走。
// 2.0：gcmd 直接交给本窗口里的客人层（stage.js，舞台模式）；奶蛙本体的动作由 pet.js 经 hooks 提供。
// 2.0：点客人可以接管来访 —— 选动作 / 和奶蛙的互动（GP = shared/guestplay.js），没人点了就自己走。
const V = window.NaiwaVisit, Aff = window.NaiwaAffection, Chars = window.NaiwaCharacters, GP = window.NaiwaGuestPlay;
const ABORT = Symbol('abort');
/** R5：大锤冲击波打在哪儿：'cursor' = 幽灵光标处（默认，1.7.0 起）；'ground' = 光标正下方的地面 */
export const SHOCK_AT = 'cursor';

export function createVisits(h) {
  const api = h.api;
  let chars = null, cur = null, nextAt = 0, waiters = [], flickLast = 0, lastKind = null;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const log = (...a) => { if (h.debug) console.log('[visit]', ...a); };

  api.onGuestEvent((e) => {
    if (e.type === 'clipEnd') log('clipEnd', e.gid, e.clip);
    waiters = waiters.filter((w) => { if (w.match(e)) { clearTimeout(w.to); w.res(e); return false; } return true; });
  });
  api.onGuestAbort(() => abort('display'));

  const present = new Map();   // 2.0：在场的客人 gid → cid
  const gcmd = (c) => {
    if (c.op === 'spawn') present.set(c.gid, c.cid); else if (c.op === 'remove') present.delete(c.gid); else if (c.op === 'clear') present.clear();
    api.guest(c);
  };
  const freqOf = () => { const g = h.settings().guest; return g && g.freq && g.freq !== 'follow' ? g.freq : h.settings().freq; };
  // 2.1：拖客人 = 拎起来。拎着的时候剧本暂停（sleep 等松手、等待事件的超时顺延），松手从当前这一步接着演
  const held = new Set();
  let pauseP = null, pauseRes = null;
  const pendingWalk = new Map();   // gid → { retarget() → 新目标 x }：松手时按新位置重新找路
  function wait(match, ms) {
    return new Promise((res) => {
      const w = { match, res };
      const arm = () => { w.to = setTimeout(() => { if (held.size) return arm(); waiters = waiters.filter((x) => x !== w); res(null); }, ms); };
      arm(); waiters.push(w);
    });
  }
  const nap = (ms) => new Promise((res) => { const v = cur; const t = setTimeout(res, ms); if (v) v.naps.push({ t, res }); });
  const chk = () => { if (!cur || cur.aborted) throw ABORT; };
  const unpaused = () => {
    if (!held.size || !cur || cur.aborted) return null;
    if (!pauseP) pauseP = new Promise((r) => { pauseRes = r; });
    return pauseP;
  };
  const unpause = () => { if (pauseRes) { const r = pauseRes; pauseP = null; pauseRes = null; r(); } };
  const sleep = async (ms) => { await nap(ms); for (let p = unpaused(); p; p = unpaused()) await p; chk(); };
  function hold(gid, on) {
    if (!present.has(gid)) return false;
    if (on) {
      if (held.has(gid)) return true;
      held.add(gid); gcmd({ op: 'hold', gid, on: true });
      log('hold', gid);
      return true;
    }
    if (!held.has(gid)) return false;
    held.delete(gid);
    const pw = pendingWalk.get(gid);
    let to = null; try { to = pw && pw.retarget ? pw.retarget() : null; } catch (_) { to = null; }
    gcmd({ op: 'hold', gid, on: false, to });
    log('release', gid, to != null ? 'retarget ' + Math.round(to) : '');
    const cid = present.get(gid); if (cid && cur) say(gid, cid, 'drag', 1500);
    if (cur && cur.inter) cur.inter.until = performance.now() + GP.IDLE_MS;   // 拖一下不算“不理”，更不算送客
    if (!held.size) unpause();
    return true;
  }

  function chr(id) { return chars.find((c) => c.id === id); }
  const say = (gid, cid, key, ms = 2300, avoid) => { const t = Chars.line(chr(cid), key, Math.random, avoid); if (t) gcmd({ op: 'say', gid, text: t, ms }); return t; };
  const clip = (cid, role) => chr(cid).clips[role];
  const dur = (cid, act) => { const a = chr(cid).sprites.actions[act]; return a.seq.length / (a.fps || chr(cid).sprites.fps); };
  const mark = (cid, act, name, d = 1) => { const a = chr(cid).sprites.actions[act]; return a && a.marks && a.marks[name] != null ? a.marks[name] : d; };
  /** 到点做一件事（被 abort 时自动取消） */
  function later(sec, fn) { if (!cur) return; const t = setTimeout(() => { if (cur && !cur.aborted) { try { fn(); } catch (e) { console.error(e); } } }, Math.max(0, sec) * 1000); cur.naps.push({ t, res() {} }); }
  const tierOf = () => Aff.tier(h.affValue());
  const play = (gid, cid, role, o = {}) => gcmd({ op: 'play', gid, clip: clip(cid, role), ...o });
  const playAndWait = async (gid, cid, role, o = {}) => {
    const act = clip(cid, role); const p = wait((e) => e.type === 'clipEnd' && e.gid === gid && e.clip === act, dur(cid, act) * 1000 / (o.rate || 1) + 1500);
    gcmd({ op: 'play', gid, clip: act, loop: false, ...o }); await p; chk();
  };
  const idleG = (gid, cid) => play(gid, cid, 'idle', { loop: true });
  async function walkG(gid, to, speed, retarget) {
    const p = wait((e) => e.type === 'arrived' && e.gid === gid, 60000);
    pendingWalk.set(gid, { retarget: retarget || null });
    gcmd({ op: 'walk', gid, to, speed });
    try { await p; } finally { pendingWalk.delete(gid); }
    for (let q = unpaused(); q; q = unpaused()) await q;
    chk();
  }

  /** 站位：从离奶蛙近的那条屏幕边进来，停在奶蛙的这一侧 */
  function layout(kindIds, k) {
    const wa = h.wa(), fx = h.frogX();
    const gapOf = (id) => chr(id).visit.gap * k;
    const lo = wa.x + 70 * k, hi = wa.x + wa.width - 70 * k;
    const first = fx - wa.x < wa.x + wa.width - fx ? 1 : -1;
    for (const dir of [first, -first]) {
      const targets = {}; let x = fx - dir * gapOf(kindIds[0]);
      targets[kindIds[0]] = x;
      if (kindIds[1]) { x = x - dir * (V.NEW.includes(kindIds[1]) ? 175 : 105) * k; targets[kindIds[1]] = x; }
      if (Object.values(targets).every((t) => t >= lo && t <= hi)) return { dir, targets, wa, fx };
    }
    return null;
  }
  const edgeX = (L, k, extra) => (L.dir > 0 ? L.wa.x - (220 + extra) * k : L.wa.x + L.wa.width + (220 + extra) * k);

  async function leaveAll(L, k, order) {
    // order: [{gid,cid}]，先走的先走，一起朝来的那条边
    chk();
    // 2.4 新奶家人：先做告别动作，再走出去
    const farewells = order.filter((o) => present.has(o.gid) && chr(o.cid).clips.leave);
    if (farewells.length) {
      await Promise.all(farewells.map((o) => { faceFrog(o.gid); return playAndWait(o.gid, o.cid, 'leave'); }));
      for (let q = unpaused(); q; q = unpaused()) await q;
      chk();
    }
    const ps = [];
    for (let i = 0; i < order.length; i++) {
      const o = order[i];
      ps.push((async () => { await sleep(i * 700); await walkG(o.gid, edgeX(L, k, i * 80), chr(o.cid).visit.speed * (order.length > 1 ? 0.95 : 1.1)); })());
    }
    await Promise.all(ps);
  }

  // ---------- 三种来访 ----------
  async function scenePig(L, k, ctx) {
    const gid = 'g_pig', cid = 'naizhu';
    await arrive([{ gid, cid }], L, k);
    say(gid, cid, 'arrive'); h.frogSay(pick(['来了。', '……猪。', '坐。']), 1800);
    await sleep(1600);
    // 一起笑
    say(gid, cid, 'laugh', 2200);
    h.frogPlay('laugh', {});
    await playAndWait(gid, cid, 'laugh'); idleG(gid, cid);
    ctx.joy = true;
    await sleep(500);
    // 趴下：下巴搁手上
    const t = Math.max(3000, ctx.remainMs() - 2500);
    gcmd({ op: 'hush', gid }); play(gid, cid, 'lie', { loop: true }); say(gid, cid, 'lie', 2400);
    await sleep(Math.min(t, 9000));
    idleG(gid, cid); say(gid, cid, 'leave', 1800);
    await sleep(1200);
    await leaveAll(L, k, [{ gid, cid }]);
  }

  async function sceneCouple(L, k, ctx) {
    const pig = { gid: 'g_pig', cid: 'naizhu' }, peach = { gid: 'g_peach', cid: 'naitao' };
    await arrive([pig, peach], L, k, true);
    say(pig.gid, pig.cid, 'arrive', 1800); say(peach.gid, peach.cid, 'arrive', 2200);
    h.frogSay(pick(['……你们俩。', '来了。']), 1800);
    await sleep(2000);
    // 奶桃靠着奶猪，奶猪僵住
    gcmd({ op: 'slide', gid: peach.gid, to: L.targets.naizhu - L.dir * 62 * k, dur: 0.7 });
    await sleep(750);
    gcmd({ op: 'lean', gid: peach.gid, angle: 0.11, dx: 4 }); say(peach.gid, peach.cid, 'lean', 2200);
    gcmd({ op: 'freeze', gid: pig.gid, on: true }); gcmd({ op: 'fx', kind: 'sweat', gid: pig.gid, dur: 1.8 });
    say(pig.gid, pig.cid, 'couple', 2200);
    await sleep(2600);
    // 对奶蛙抛媚眼
    gcmd({ op: 'lean', gid: peach.gid, angle: 0, dx: 0 });
    gcmd({ op: 'fx', kind: 'hearts', gid: peach.gid, n: 5, toX: L.fx, delay: 1.7, dur: 1.9 });
    say(peach.gid, peach.cid, 'kiss', 2000);
    const pk = playAndWait(peach.gid, peach.cid, 'kiss');
    setTimeout(() => { if (cur && !cur.aborted) h.frogPlay('shock', { say: pick(['……？！', '什、什么。']) }); }, 2000);
    await pk;
    gcmd({ op: 'freeze', gid: pig.gid, on: false }); say(pig.gid, pig.cid, 'idle', 1500);
    idleG(peach.gid, peach.cid);
    await sleep(900);
    if (ctx.intimate) {      // v1.6：暧昧小剧场（双人精灵）
      // 先挑眉舔唇、对着奶猪抛一个眼神，奶猪冒汗
      gcmd({ op: 'face', gid: peach.gid, face: L.dir });
      say(peach.gid, peach.cid, 'lick', 2400); gcmd({ op: 'fx', kind: 'sweat', gid: pig.gid, dur: 1.6 }); say(pig.gid, pig.cid, 'couple', 1800);
      gcmd({ op: 'fx', kind: 'hearts', gid: peach.gid, n: 3, toX: L.targets.naizhu, delay: 1.0, dur: 1.6 });
      await playAndWait(peach.gid, peach.cid, 'lick'); idleG(peach.gid, peach.cid);
      say(peach.gid, peach.cid, 'tease', 2200); await playAndWait(peach.gid, peach.cid, 'tease');
      play(peach.gid, peach.cid, 'sassy', { loop: true });
      await sleep(800);
      await duoScene(L, k, ctx, pig, peach);
      say(peach.gid, peach.cid, 'leave', 2000); say(pig.gid, pig.cid, 'leave', 1800);
      await sleep(1400);
      await leaveAll(L, k, [pig, peach]);
      return;
    }
    // 扭一扭 / 蹦一蹦
    const role = pick(['hip', 'bounce', 'tease', 'sassy', 'lick']);
    if (role === 'tease' || role === 'lick') { say(peach.gid, peach.cid, role, 2400); await playAndWait(peach.gid, peach.cid, role); idleG(peach.gid, peach.cid); ctx.joy = true; await sleep(900); }
    else if (role === 'sassy') { say(peach.gid, peach.cid, 'sassy', 2400); play(peach.gid, peach.cid, 'sassy', { loop: true }); await sleep(4200); idleG(peach.gid, peach.cid); }
    else say(peach.gid, peach.cid, role === 'hip' ? 'hip' : 'laugh', 2200);
    if (role === 'tease' || role === 'lick' || role === 'sassy') { /* 已演完 */ } else if (role === 'hip') { play(peach.gid, peach.cid, 'hip', { loop: true }); await sleep(3600); idleG(peach.gid, peach.cid); }
    else { await playAndWait(peach.gid, peach.cid, 'bounce'); idleG(peach.gid, peach.cid); }
    ctx.joy = true;
    await sleep(Math.max(600, Math.min(4000, ctx.remainMs() - 1500)));
    say(peach.gid, peach.cid, 'leave', 2000); say(pig.gid, pig.cid, 'leave', 1800);
    await sleep(1400);
    await leaveAll(L, k, [pig, peach]);
  }

  // ---------- 1.6：奶猪＆奶桃 暧昧小剧场 ----------
  const DUO_PICK = { high: 3, mid: 2, low: 1 };
  async function duoScene(L, k, ctx, pig, peach) {
    const gid = 'g_duo', cid = 'couple', D = chr(cid);
    const pigX = L.targets.naizhu, peachX = L.targets.naizhu - L.dir * 62 * k, cx = (pigX + peachX) / 2, face = -L.dir;   // 双人精灵原图奶猪在左；框线朝向奶蛙
    const swapIn = () => { gcmd({ op: 'remove', gid: pig.gid }); gcmd({ op: 'remove', gid: peach.gid }); gcmd({ op: 'spawn', gid, cid, x: cx, face, clip: 'idle', z: 1 }); };
    const swapOut = (soft) => {
      // 1.7.0：被子收尾不再硬切 —— 双人精灵淡出 + 一团“噗”的烟，两个人在烟里淡入
      const fade = soft ? 0.55 : 0;
      if (soft) gcmd({ op: 'fx', kind: 'poof', x: cx, y: h.footY() - 70 * k, dur: 0.9 });
      gcmd({ op: 'remove', gid, fade });
      gcmd({ op: 'spawn', gid: pig.gid, cid: pig.cid, x: pigX, face: L.dir, clip: 'idle', z: 0, fadeIn: fade });
      gcmd({ op: 'spawn', gid: peach.gid, cid: peach.cid, x: peachX, face: L.dir, clip: 'idle', z: 1, fadeIn: fade });
    };
    const pigPal = { ink: chr('naizhu').ink, paper: chr('naizhu').paper }, peachPal = { ink: chr('naitao').ink, paper: chr('naitao').paper };
    const sayP = (who, key, ms = 2000) => { const t = Chars.line(D, key + '_' + who); if (t) gcmd({ op: 'say', gid, text: t, ms, slot: who, dx: who === 'pig' ? -50 : 50, ...(who === 'pig' ? pigPal : peachPal) }); };
    const frog = (key, ms = 1800) => h.frogSay(Chars.line(D, key), ms);
    const hearts = (n, delay = 0, dur = 1.9) => gcmd({ op: 'fx', kind: 'hearts', gid, n, delay, dur });
    const mk = (name, d) => mark(cid, name, name === 'kiss' ? 'kiss' : name === 'hip' ? 'bump' : 'pop', d);
    const script = {
      cuddle() { later(0.3, () => sayP('peach', 'cuddle')); later(0.8, () => hearts(5)); later(1.7, () => { sayP('pig', 'cuddle'); gcmd({ op: 'fx', kind: 'sweat', gid, dur: 1.8 }); }); later(0.6, () => { h.frogPlay('sideEye', {}); frog('frog_side'); }); },
      kiss() { const m = mk('kiss', 2.0); later(m - 0.5, () => sayP('peach', 'kiss')); later(m - 0.5, () => { h.frogCover(3200); frog('frog_peek', 2200); }); later(m, () => hearts(9, 0, 2.4)); later(m + 1.0, () => sayP('pig', 'kiss')); },
      carry() { later(1.0, () => { sayP('peach', 'carry'); hearts(5); }); later(2.6, () => sayP('pig', 'carry')); later(2.3, () => { h.frogPlay('laugh', {}); frog('frog_laugh'); }); },
      sit() { later(1.7, () => { sayP('peach', 'sit'); hearts(4); }); later(3.0, () => sayP('pig', 'sit')); later(2.0, () => { h.frogPlay('sideEye', {}); frog('frog_side'); }); },
      hip() { const m = mk('hip', 1.8); later(m - 0.5, () => sayP('peach', 'hip')); later(m, () => gcmd({ op: 'fx', kind: 'sweat', gid, dur: 1.4 })); later(m + 0.4, () => sayP('pig', 'hip')); later(m + 0.5, () => hearts(4)); later(m + 0.8, () => { h.frogPlay('laugh', {}); frog('frog_laugh'); }); },
      blanket() {
        const pop = mark(cid, 'blanket', 'pop', 1.8), out = mark(cid, 'blanket', 'out', 5.6);
        later(pop - 0.3, () => { h.frogCover(Math.max(2000, (out - pop + 0.4) * 1000)); frog('frog_peek', 2400); });
        later(pop + 0.2, () => sayP('peach', 'blanket')); later(pop + 1.4, () => hearts(6, 0, 2.2)); later(pop + 2.0, () => sayP('pig', 'blanket'));
        later(pop + 2.8, () => hearts(7, 0, 2.2)); later(out - 0.3, () => hearts(8, 0, 2.4));
        later(out + 0.3, () => { sayP('peach', 'dazed', 2300); h.frogPlay('shock', {}); }); later(out + 1.4, () => sayP('pig', 'dazed', 2300));
      },
    };
    const pool = ['cuddle', 'kiss', 'carry', 'sit', 'hip'].sort(() => Math.random() - 0.5);
    const n = ctx.duoCount || DUO_PICK[tierOf()] || 2;
    let list = pool.slice(0, Math.max(1, n - 1)); list.push(n >= 2 && Math.random() < 0.55 ? 'blanket' : pool[n - 1] || pool[0]);
    if (h.duoSeq && h.duoSeq.length) list = h.duoSeq;   // 调试：NAIWA_DUO=kiss,carry,...
    await sleep(300);
    swapIn(); await sleep(500);
    gcmd({ op: 'hush', gid: pig.gid });
    for (const name of [...new Set(list)]) {
      log('duo', name);
      const act = D.clips[name]; const p = wait((e) => e.type === 'clipEnd' && e.gid === gid && e.clip === act, dur(cid, act) * 1000 + 2000);
      gcmd({ op: 'play', gid, clip: act, loop: false });
      script[name]();
      await p; chk();
      if (name === 'blanket') { gcmd({ op: 'freeze', gid, on: true }); await sleep(1100); }   // 定格在被子掀开那一下，再收
      else await sleep(500);
    }
    ctx.joy = true; ctx.intimateDone = true;
    gcmd({ op: 'hush', gid });
    swapOut(list.includes('blanket')); await sleep(list.includes('blanket') ? 900 : 400);
  }

  /** 西格玛的武器攻击：只打“画出来的”幽灵光标。kind = hammer|slipper|bazooka|nunchaku|combo */
  const WEAPONS = ['hammer', 'slipper', 'bazooka', 'nunchaku', 'combo'];
  async function attack(gid, cid, weapon, cu, L, k, face) {
    const act = chr(cid).clips[weapon], c = chr(cid);
    const m = (n, d) => mark(cid, act, n, d);
    const a = c.sprites.actions[act];
    const flight = (from) => Math.max(0.28, Math.min(0.75, Math.hypot(from.x - cu.cx, from.y - cu.cy) / 1100));
    say(gid, cid, 'weapon_' + weapon, 1900);
    const done = wait((e) => e.type === 'clipEnd' && e.gid === gid && e.clip === act, dur(cid, act) * 1000 + 2000);
    gcmd({ op: 'play', gid, clip: act, loop: false, face });
    const ghost = (hold, extra) => gcmd({ op: 'fx', kind: 'ghost', x: cu.cx, y: cu.cy, dir: face, hold, fly: 0.95, lock: true, ...extra });
    const boomAt = (delay, size) => gcmd({ op: 'fx', kind: 'boom', x: cu.cx, y: cu.cy, delay, size, dur: 0.9 });
    const dk = h.stripTop();   // y 都是屏幕坐标
    void dk; void a;
    if (weapon === 'hammer') {
      const t = m('hit', 3.0); ghost(t, { style: 'blast' });
      { const at = SHOCK_AT === 'ground' ? { x: cu.cx, y: h.footY() - 4 * k } : { x: cu.cx + 6 * k, y: cu.cy + 14 * k }; gcmd({ op: 'fx', kind: 'shock', ...at, delay: t, dur: 0.8 }); }   // R5：位置由 SHOCK_AT 决定
      later(t, () => h.frogPlay('shock', { say: null }));
    } else if (weapon === 'slipper') {
      const t = m('release', 2.6), fl = 0.4;
      gcmd({ op: 'fx', kind: 'proj', what: 'slipper', gid, clip: act, from: 'tip', x1: cu.cx, y1: cu.cy, dir: face, delay: t, dur: fl });
      ghost(t + fl, { style: 'fly' }); gcmd({ op: 'fx', kind: 'burst', x: cu.cx, y: cu.cy, delay: t + fl, dur: 0.5 });
    } else if (weapon === 'bazooka') {
      const t = m('fire', 2.5);
      gcmd({ op: 'fx', kind: 'smoke', gid, clip: act, at: 'muzzle', dir: face, delay: t, dur: 1.3 });
      const fl = flight({ x: cu.cx - face * 300 * k, y: cu.cy });
      gcmd({ op: 'fx', kind: 'proj', what: 'rocket', gid, clip: act, from: 'muzzle', x1: cu.cx, y1: cu.cy, dir: face, delay: t, dur: fl });
      ghost(t + fl, { style: 'blast' }); boomAt(t + fl, 1.5);
      later(t + fl, () => h.frogPlay('shock', { say: null }));
    } else if (weapon === 'nunchaku') {
      const t = m('hit', 2.6); ghost(t, { style: 'fly', bumps: [t - 0.6, t - 0.3] });
      gcmd({ op: 'fx', kind: 'burst', x: cu.cx, y: cu.cy, delay: t, dur: 0.5 });
    } else if (weapon === 'combo') {
      const j1 = m('jab1', 1.1), j2 = m('jab2', 2.6), t = m('hit', 3.1);
      ghost(t, { style: 'blast', bumps: [j1, j2] });
      for (const dl of [j1, j2]) gcmd({ op: 'fx', kind: 'burst', x: cu.cx, y: cu.cy, delay: dl, dur: 0.45 });
      boomAt(t, 1.0);
    }
    await done; chk();
    gcmd({ op: 'face', gid, face: L.dir }); idleG(gid, cid);
    say(gid, cid, 'hit', 1500);
  }
  // 1.7.0：秀肌肉 / 光环的手臂伸得很开（flex 半宽约 238、aura 约 199，单位 = 舞台像素），先往外退到够远再做，做完走回来
  const POSE_REACH = { flex: 238, aura: 199 };
  const FROG_HALF = 52;   // 奶蛙头半宽 + 余量
  function poseSpot(L, k, cid, role) {
    const need = (POSE_REACH[role] || 200) + FROG_HALF, base = chr(cid).visit.gap;
    const lo = L.wa.x + 70 * k, hi = L.wa.x + L.wa.width - 70 * k;
    const want = L.fx - L.dir * Math.max(base, need) * k;
    const x = Math.max(lo, Math.min(hi, want));
    return { x, ok: Math.abs(x - L.fx) >= need * k - 8 * k, moved: Math.abs(x - L.targets[cid]) > 4 * k };
  }
  async function bigPose(gid, cid, L, k, role, sayKey) {
    const sp = poseSpot(L, k, cid, role);
    if (!sp.ok) { say(gid, cid, 'guard', 1800); return false; }   // 太挤（贴着屏幕边）：不做大动作
    if (sp.moved) { await walkG(gid, sp.x, chr(cid).visit.speed * 1.2); gcmd({ op: 'face', gid, face: L.dir }); idleG(gid, cid); }
    if (sayKey) say(gid, cid, sayKey, 2000);
    await playAndWait(gid, cid, role, { face: L.dir }); idleG(gid, cid);
    if (sp.moved) { await walkG(gid, L.targets[cid], chr(cid).visit.speed); gcmd({ op: 'face', gid, face: L.dir }); idleG(gid, cid); }
    return true;
  }
  /** 蓄力光环（不打光标）：纯气势 */
  async function auraPose(gid, cid, L, k) {
    h.frogPlay('sideEye', { say: pick(['……（往旁边挪了挪）', '……别。']) });
    await bigPose(gid, cid, L, k, 'aura', 'weapon_aura');
  }
  const weaponChance = (c) => (c.visit.weapons || { low: 0.7, mid: 0.35, high: 0.1 })[tierOf()];
  const pickWeapon = (last) => { if (h.weaponSeq && h.weaponSeq.length) return h.weaponSeq.shift(); const p = WEAPONS.filter((w) => w !== last); return pick(p); };
  /** 光标在条窗口里就打光标；不在就在奶蛙旁边画一个幽灵光标（只在画面里） */
  function targetCursor(L, k, side) {
    const cu = h.cursor(), top = h.stripTop();
    if (cu && cu.cy >= top && cu.cy <= top + 520 * k) {
      // 光标正好压在奶蛙身上时，幽灵光标挪到奶蛙旁边再打（不拿奶蛙当靶子）
      if (Math.abs(cu.cx - L.fx) < 120 * k) return { cx: L.fx + side * 120 * k, cy: cu.cy };
      return cu;
    }
    return { cx: L.fx + side * 150 * k, cy: top + 330 * k };
  }

  async function sceneSigma(L, k, ctx) {
    const gid = 'g_sigma', cid = 'sigma', c = chr(cid);
    let lastWeapon = '';
    if (ctx.avenge) {     // 有人打了奶蛙：冲进来，直接找光标算账
      await arrive([{ gid, cid }], L, k, false, 2.4);
      const side = L.dir; say(gid, cid, 'avenge', 2000);
      await sleep(900);
      const cu = targetCursor(L, k, -side);
      if (Math.random() < 0.3) await auraPose(gid, cid, L, k);
      lastWeapon = pickWeapon(''); ctx.weaponsUsed++;
      await attack(gid, cid, lastWeapon, cu, L, k, cu.cx >= L.fx ? 1 : -1);
      h.frogSay(pick(['……谢了。', '过了。', '……不用这样。']), 1800);
      await sleep(1600); ctx.joy = false;
      say(gid, cid, 'leave', 1500); await sleep(1000);
      await leaveAll(L, k, [{ gid, cid }]);
      return;
    }
    await arrive([{ gid, cid }], L, k);
    say(gid, cid, 'arrive', 2000); h.frogPlay('sideEye', { say: pick(['……（往旁边挪了挪）', '……哦。']) });
    const total = Math.max(9000, ctx.remainMs() + (ctx.weapons ? 12000 : 0) + ((h.weaponSeq || []).length * 9000));
    const t0 = performance.now(); let flexed = false, laughed = false, face = L.dir, lastTalk = t0;
    const radius = (c.visit.guardRadius || 340) * k;
    while (performance.now() - t0 < total) {
      await sleep(100);
      const el = performance.now() - t0, cu = h.cursor();
      // 鼠标靠近奶蛙 → 弹指把“光标”弹开（只是画面效果，真实鼠标不动）
      if (cu && performance.now() - flickLast > 6500 && Math.abs(cu.cx - L.fx) < radius && cu.cy >= h.stripTop() && cu.cy <= h.stripTop() + 520 * k) {
        flickLast = performance.now();
        const side = cu.cx >= L.fx ? 1 : -1; gcmd({ op: 'face', gid, face: side }); face = side;
        if (ctx.weapons || Math.random() < weaponChance(c)) {   // 1.6：低亲密度时多半直接掏武器
          lastWeapon = pickWeapon(lastWeapon); ctx.weaponsUsed++;
          if (Math.random() < (tierOf() === 'low' ? 0.3 : 0.12)) await auraPose(gid, cid, L, k);
          const tg = targetCursor(L, k, side);
          await attack(gid, cid, lastWeapon, tg, L, k, tg.cx >= L.fx ? 1 : -1); face = L.dir; flickLast = performance.now();
          continue;
        }
        say(gid, cid, 'flick', 1800);
        const fl = playAndWait(gid, cid, 'flick', { face: side });
        await sleep(1900);
        const cu2 = h.cursor() || cu;
        gcmd({ op: 'fx', kind: 'ghost', x: cu2.cx, y: cu2.cy, dir: side, dur: 1.2 });
        gcmd({ op: 'fx', kind: 'burst', gid, dur: 0.5 });
        ctx.flicks++; log('flick at', cu2.cx, cu2.cy);
        await fl; gcmd({ op: 'face', gid, face: L.dir }); face = L.dir; idleG(gid, cid);
        continue;
      }
      if (!laughed && el > total * 0.55 && cur.flicksIdle()) {
        laughed = true;
        h.frogPlay('laugh', {});
        await sleep(500);
        gcmd({ op: 'hush', gid });
        await playAndWait(gid, cid, 'laugh'); idleG(gid, cid);
        say(gid, cid, 'composed', 2000); ctx.joy = true;
        await sleep(1500);
        continue;
      }
      if (!flexed && el > total * 0.3 && performance.now() - flickLast > 3000) {
        flexed = true;
        if (Math.random() < 0.4) await auraPose(gid, cid, L, k); else await bigPose(gid, cid, L, k, 'flex', 'flex');
        continue;
      }
      if (performance.now() - lastTalk > 7000 && performance.now() - flickLast > 2500) { lastTalk = performance.now(); say(gid, cid, 'guard', 1800); }
    }
    say(gid, cid, 'leave', 1500);
    await sleep(1100);
    await leaveAll(L, k, [{ gid, cid }]);
  }

  // ---------- 2.4 新奶家人 ----------
  async function newInteraction(gid, cid) {
    const c = chr(cid), k = h.k();
    const f = faceFrog(gid);
    const act = c.clips.signature;
    const total = dur(cid, act);
    const hit = Math.min(total * (cid === 'naidan' ? 0.7 : 0.45), mark(cid, act, 'hit', 1.1));
    say(gid, cid, act, 2600);
    play(gid, cid, 'signature', { loop: false });
    await sleep(hit * 1000);
    const gp = posOf(gid), fx = h.frogX(), foot = h.footY();
    if (cid === 'nairenyu') {
      gcmd({ op: 'fx', kind: 'splash', gid, toX: fx, toY: foot - 150 * k, dur: 1.5 });
      await sleep(650);
      h.frogPlay('shock', { say: pick(c.lines.frog) });
    } else if (cid === 'naishu') {
      gcmd({ op: 'fx', kind: 'snack', gid, fromX: fx, fromY: foot - 110 * k, dur: 1.2 });
      await sleep(650);
      h.frogPlay('angry', { say: pick(c.lines.frog) });
    } else if (cid === 'naihema') {
      const m = c.sprites.actions[act].mouth;
      const [BX, BY] = c.sprites.baseline;
      const gs = k * ((h.settings().guest || {}).scale || 1) * V.memberScale(h.settings().guest, cid);
      const mx = m ? gp.x + (m[0] - BX) * gp.face * gs : gp.x;
      const my = m ? foot + (m[1] - BY) * gs : foot - c.stand * 0.72 * gs;
      if (h.frogSwallow) h.frogSwallow(mx - fx, my - foot, 1600);
      h.frogSay(pick(c.lines.frog), 1800);
      await sleep(1600);
      gcmd({ op: 'fx', kind: 'poof', x: fx, y: foot - 120 * k, dur: 0.6 });
      h.frogPlay('shock', { say: pick(['……吐出来了。', '我还活着。', '……谢谢，不用再来。']) });
    } else if (cid === 'naigou') {
      gcmd({ op: 'fx', kind: 'hearts', gid, n: 5, toX: fx, delay: 0.1, dur: 1.6 });
      await sleep(650);
      h.frogPlay('sideEye', { say: pick(c.lines.frog), mirror: fx > gp.x });
    } else if (cid === 'naidan') {
      gcmd({ op: 'fx', kind: 'burst', x: gp.x, y: foot - c.stand * 0.6 * k, dur: 0.5 });
      await sleep(150);
      h.frogPlay('shock', { say: pick(c.lines.frog) });
      await sleep(500);
    } else if (cid === 'dounai') {
      gcmd({ op: 'fx', kind: 'think', gid, dur: 1.8 });
      await sleep(500);
      h.frogPlay('sideEye', { say: pick(c.lines.frog), mirror: fx > gp.x });
    }
    const used = cid === 'naihema' ? 1600 : cid === 'dounai' ? 500 : 650;
    await sleep(Math.max(500, (total - hit) * 1000 - used));
    idleG(gid, cid);
    await sleep(700);
  }

  async function sceneNew(kind, L, k, ctx) {
    const list = V.KIND_CHARS[kind].map((cid) => ({ gid: 'g_' + cid, cid }));
    await arrive(list, L, k, list.length > 1);
    for (const o of list) h.affect('meet_' + o.cid);
    for (const [i, o] of list.entries()) say(o.gid, o.cid, 'arrive', 2200 + i * 300);
    h.frogSay(pick(['来了。', '……又来新的。', '哦，是你。', '家里人越来越多了。']), 1800);
    await sleep(2000);
    if (list.length > 1) {
      const [a, b] = list;
      gcmd({ op: 'face', gid: a.gid, face: -L.dir });
      gcmd({ op: 'face', gid: b.gid, face: L.dir });
      if (kind === 'sea') {
        say(b.gid, b.cid, 'pair', 2400);
        play(a.gid, a.cid, 'signature', { loop: false });
        play(b.gid, b.cid, 'signature', { loop: false });
        gcmd({ op: 'fx', kind: 'splash', gid: b.gid, toX: posOf(a.gid).x, toY: h.footY() - 180 * k, delay: 0.8, dur: 1.5 });
      } else {
        say(b.gid, b.cid, 'pair', 2400);
        play(a.gid, a.cid, 'signature', { loop: false });
        play(b.gid, b.cid, 'signature', { loop: false });
        gcmd({ op: 'fx', kind: 'sweat', gid: a.gid, delay: 1.2, dur: 1.6 });
      }
      await sleep(2800);
      for (const o of list) { idleG(o.gid, o.cid); faceFrog(o.gid); }
      if (kind === 'sea' || kind === 'dogegg') say(a.gid, a.cid, 'pair', 2000);
      else gcmd({ op: 'say', gid: a.gid, text: pick(['你怎么知道！……我只偷了两块。', '诬陷！那是饼干自己进我嘴里的。']), ms: 2200 });
      h.frogPlay('laugh', {});
      await sleep(1800);
    }
    for (const o of list) await newInteraction(o.gid, o.cid);
    ctx.joy = true;
    const first = list[Math.floor(Math.random() * list.length)];
    say(first.gid, first.cid, 'idle', 2200);
    await sleep(1800);
    for (const o of list) say(o.gid, o.cid, 'leave', 1800);
    await leaveAll(L, k, list);
  }

  /** 走进来 */
  async function arrive(list, L, k, together, mul = 1) {
    chk();
    for (const [i, o] of list.entries()) gcmd({ op: 'spawn', gid: o.gid, cid: o.cid, x: edgeX(L, k, i * 80), face: L.dir, clip: 'walk', z: i });
    const speed = chr(list[0].cid).visit.speed * (together ? 0.95 : 1) * mul;
    await Promise.all(list.map(async (o, i) => {
      await sleep(i * 650);
      const retarget = list.length === 1 ? () => {
        const q = posOf(o.gid), f = h.frogX(), w = h.wa(), gap = gapOf(o.cid);
        let dir = q.x <= f ? 1 : -1;   // 在奶蛙左边就朝右走（停在左边），在右边就朝左走（停在右边），不再穿蛙走回对面
        let t = f - dir * gap;
        if (t < w.x + 60 * k || t > w.x + w.width - 60 * k) { dir = -dir; t = f - dir * gap; }
        L.dir = dir; L.targets[o.cid] = t; return t;
      } : null;
      await walkG(o.gid, L.targets[o.cid], speed, retarget);
      idleG(o.gid, o.cid);
    }));
  }

  async function begin(kind, opts = {}) {
    if (cur) return false;
    if (!chars) chars = await api.chars();
    const ids = [...(V.KIND_CHARS[kind] || [])]; if (!ids.length || !ids.every((id) => chr(id))) return false;
    const intimate = kind === 'couple' && !!chr('couple') && h.settings().intimate !== false && (opts.intimate || Math.random() < ({ high: 0.85, mid: 0.5, low: 0.15 })[tierOf()]);
    if (intimate) ids.push('couple');
    const k = h.k();
    const L = layout(ids, k); if (!L) { log('no room'); return false; }
    cur = { kind, aborted: false, naps: [], flicks: 0, joy: false, t0: performance.now(), flicksIdle: () => true, opts, guestSide: -L.dir };
    if (kind === 'dogegg') h.affect('meet_dogegg');
    cur.linger = rnd(...chr(ids[0]).visit.linger) * 1000;
    cur.flicksIdle = () => !cur || performance.now() - flickLast > 2500;
    const ctx = { flicks: 0, joy: false, intimate, avenge: !!opts.avenge, weapons: !!opts.weapons, weaponsUsed: 0, remainMs: () => Math.max(0, cur.linger - (performance.now() - cur.t0) + 8000) };
    h.setVisiting(true);
    log('begin', kind, 'dir', L.dir, JSON.stringify(L.targets));
    try {
      gcmd({ op: 'open' });
      const loaded = wait((e) => e.type === 'loaded', 15000);
      gcmd({ op: 'load', cids: ids });
      if (!(await loaded)) throw new Error('guest sprites failed to load');
      chk();
      await (kind === 'pig' ? scenePig : kind === 'couple' ? sceneCouple : kind === 'sigma' ? sceneSigma : (l, kk, c) => sceneNew(kind, l, kk, c))(L, k, ctx);
      Object.assign(cur, { flicks: ctx.flicks, joy: ctx.joy });
      // 亲密度：友好来访 +1（一起笑 / 奶桃撒娇 +2），西格玛被无视也算陪伴 +1（弹光标不算）
      if (ctx.avenge) { /* 报仇：不额外加减 */ } else if (kind === 'sigma') h.affect(ctx.joy ? 'visitJoy' : 'visit'); else h.affect(ctx.joy ? 'visitJoy' : 'visit');
      if (ctx.intimateDone) h.affect('intimate');
      return true;
    } catch (e) {
      if (e === ABORT && cur && cur.takeReq && !cur.hard) {   // 2.0：用户点了客人 → 接管
        try { await interactive(L, k); } catch (e2) { if (e2 !== ABORT) console.error('[visit] interactive failed', e2 && e2.message || e2); }
        return true;
      }
      if (e !== ABORT) console.error('[visit] failed', e && e.message || e);
      return false;
    } finally {
      await finish();
    }
  }

  // ---------- 2.0 点客人：接管来访 ----------
  function menuFor(gid) {
    if (!cur || cur.kind === 'help' || cur.hard) return null;
    const cid = present.get(gid); const c = cid && chr(cid); if (!c) return null;
    return { title: c.name || cid, items: GP.menuItems(cid, c.clips) };
  }
  function choose(gid, act) {
    if (!cur || cur.kind === 'help' || cur.hard) return;
    const cid = present.get(gid); if (!cid) return;
    const q = GP.parse(act, cid); if (!q) return;
    const req = { gid, cid, ...q };
    if (cur.inter) { cur.inter.queue.push(req); if (cur.inter.kick) cur.inter.kick(); return; }
    if (cur.takeReq) return;
    log('takeover', gid, act);
    cur.takeReq = req; cur.aborted = true; unpause();   // 让正在跑的剧本停下（不清场）
    for (const n of cur.naps) { clearTimeout(n.t); n.res(); } cur.naps = [];
    for (const w of waiters) { clearTimeout(w.to); w.res(null); } waiters = [];
  }
  function userMoved(gid) { return hold(gid, false); }
  const posOf = (gid) => h.guestPos(gid) || { x: h.frogX() - 150 * h.k(), face: 1 };
  function faceFrog(gid) { const p = posOf(gid), f = h.frogX() >= p.x ? 1 : -1; gcmd({ op: 'face', gid, face: f }); return f; }
  /** 走到奶蛙旁边 dist 处（保持在当前这一侧） */
  async function approach(gid, cid, dist) {
    const k = h.k(), p = posOf(gid), wa = h.wa(), fx = h.frogX();
    let side = p.x <= fx ? -1 : 1;
    let to = fx + side * dist * k;
    if (to < wa.x + 60 * k || to > wa.x + wa.width - 60 * k) { side = -side; to = fx + side * dist * k; }
    // 2.1：走到一半被拖走 → 松手时从新位置重新算该站在奶蛙哪一边
    const retarget = () => { const q = posOf(gid), f = h.frogX(), w = h.wa(); let sd = q.x <= f ? -1 : 1, t = f + sd * dist * k; if (t < w.x + 60 * k || t > w.x + w.width - 60 * k) { sd = -sd; t = f + sd * dist * k; } return t; };
    if (Math.abs(to - p.x) > 4 * k) await walkG(gid, to, chr(cid).visit.speed * 1.4, retarget);
    const p2 = posOf(gid), to2 = retarget();
    if (Math.abs(to2 - p2.x) > 8 * k) await walkG(gid, to2, chr(cid).visit.speed * 1.4, retarget);   // 走完后又被拖开过：再走回来
    idleG(gid, cid); return faceFrog(gid);
  }
  async function normalize(L, k) {
    if (h.frogSwallow) h.frogSwallow(0, 0, 0);
    for (const [gid, cid] of [...present]) {
      gcmd({ op: 'hush', gid }); gcmd({ op: 'freeze', gid, on: false }); gcmd({ op: 'lean', gid, angle: 0, dx: 0 });
      if (cid === 'couple') {   // 双人精灵 → 拆回奶猪 + 奶桃
        const p = posOf(gid), x = p.x;
        gcmd({ op: 'remove', gid, fade: 0.3 });
        gcmd({ op: 'spawn', gid: 'g_pig', cid: 'naizhu', x: x + L.dir * 40 * k, face: L.dir, clip: 'idle', z: 0, fadeIn: 0.3 });
        gcmd({ op: 'spawn', gid: 'g_peach', cid: 'naitao', x: x - L.dir * 40 * k, face: L.dir, clip: 'idle', z: 1, fadeIn: 0.3 });
      } else idleG(gid, cid);
    }
    h.frogCover(0);
    await sleep(380);
  }
  async function interactive(L, k) {
    const c = cur; c.aborted = false; c.naps = [];
    c.inter = { queue: [c.takeReq], until: 0, kick: null };
    h.setVisiting(true);
    await normalize(L, k);
    c.inter.until = performance.now() + GP.IDLE_MS;
    for (;;) {
      chk();
      const q = c.inter.queue.shift();
      if (q) {
        if (q.kind === 'leave') break;
        if (present.has(q.gid) || q.kind === 'split') { await doAct(q, L, k); chk(); }
        c.inter.until = performance.now() + GP.IDLE_MS;
        continue;
      }
      if (held.size) c.inter.until = Math.max(c.inter.until, performance.now() + GP.IDLE_MS);   // 2.1：正拎着客人 → 不会因为“没人理”而送客
      if (performance.now() > c.inter.until) break;
      await new Promise((res) => { const t = setTimeout(res, 400); c.inter.kick = () => { clearTimeout(t); res(); }; c.naps.push({ t, res }); });
      c.inter.kick = null;
    }
    const list = [...present].map(([gid, cid]) => ({ gid, cid }));
    for (const o of list) { idleG(o.gid, o.cid); say(o.gid, o.cid, 'leave', 1600); }
    h.frogSay(pick(['……走好。', '慢走。', '嗯。']), 1500);
    await sleep(1100);
    await leaveAll(L, k, list);
  }
  async function doAct(q, L, k) {
    const { gid, cid } = q;
    if (q.kind === 'split') return;
    if (q.kind === 'clip') {
      faceFrog(gid);
      say(gid, cid, chr(cid).lines[q.name] ? q.name : 'chosen', 2200);
      if (q.name === 'kiss') gcmd({ op: 'fx', kind: 'hearts', gid, n: 5, toX: h.frogX(), delay: 1.2, dur: 1.8 });
      if (q.name === 'lie' || q.name === 'sassy') { play(gid, cid, q.name, { loop: true }); await sleep(q.name === 'lie' ? 5000 : 3600); }
      else await playAndWait(gid, cid, q.name);
      idleG(gid, cid);
      if (q.name === 'kiss') h.frogPlay('shock', { say: pick(['……？！', '……哦。']) });
      else if (q.name === 'aura') h.frogPlay('sideEye', { say: pick(['……（往旁边挪了挪）', '……别。']) });
      else if (Math.random() < 0.5) h.frogPlay(pick(['thumb', 'laugh', 'sideEye']), {});
      h.affect('guestPlay');
      return;
    }
    await PLAYS[q.name](gid, cid, L, k);
    if (q.name !== 'feed') h.affect(q.name === 'hug' ? 'hug' : q.name === 'hi5' ? 'hi5' : 'guestPlay');   // 喂食由主进程按饱食度结算
  }
  // 和奶蛙的互动（2.0 新增；都是现有精灵 + 特效拼出来的）
  const PLAYS = {
    async with_nairenyu(gid, cid) { await newInteraction(gid, cid); },
    async with_naishu(gid, cid) { await newInteraction(gid, cid); },
    async with_naihema(gid, cid) { await newInteraction(gid, cid); },
    async with_naigou(gid, cid) { await newInteraction(gid, cid); },
    async with_naidan(gid, cid) { await newInteraction(gid, cid); },
    async with_dounai(gid, cid) { await newInteraction(gid, cid); },
    async hi5(gid, cid) {
      const f = await approach(gid, cid, 92), k = h.k();
      say(gid, cid, 'hi5', 1600);
      h.frogPlay('wave', { say: null });
      play(gid, cid, cid === 'naitao' ? 'bounce' : 'laugh', { loop: false });
      await sleep(620);
      const x = h.frogX() - f * 46 * k, y = h.footY() - 150 * k;
      gcmd({ op: 'fx', kind: 'burst', x, y, dur: 0.45 }); gcmd({ op: 'fx', kind: 'stars', x, y, dur: 0.9 });
      h.frogSay(pick(['啪。', '……啪。', '嗯，啪。']), 1400);
      await sleep(1300); idleG(gid, cid);
    },
    async hug(gid, cid) {
      const f = await approach(gid, cid, 64);
      gcmd({ op: 'lean', gid, angle: 0.13, dx: 6 }); void f;
      say(gid, cid, 'hug', 2200);
      gcmd({ op: 'fx', kind: 'hearts', gid, n: 6, toX: h.frogX(), delay: 0.3, dur: 2.0 });
      h.frogPlay('tiltSmile', { say: pick(['……热。', '贴什么贴。', '……嗯。', '我摆好了。']) });
      await sleep(2700);
      gcmd({ op: 'lean', gid, angle: 0, dx: 0 }); idleG(gid, cid);
    },
    async feed(gid, cid) {
      const f = await approach(gid, cid, 96);
      say(gid, cid, 'feed', 1800);
      play(gid, cid, cid === 'naitao' ? 'kiss' : 'laugh', { loop: false });
      await sleep(500);
      h.frogFeed && h.frogFeed({ food: pick(['cookie', 'melon', 'bottle']), from: f > 0 ? 'left' : 'right', by: cid });
      await sleep(2600); idleG(gid, cid);
    },
    async flick(gid, cid) {
      const f = await approach(gid, cid, 118), k = h.k();
      say(gid, cid, 'flickFrog', 1600);
      const act = clip(cid, 'flick'), hit = mark(cid, act, 'hit', 0.45);
      const p = playAndWait(gid, cid, 'flick');
      later(hit, () => { gcmd({ op: 'fx', kind: 'burst', x: h.frogX() - f * 30 * k, y: h.footY() - 175 * k, dur: 0.5 }); h.frogPlay('shock', { say: '……哦。' }); });
      await p; idleG(gid, cid);
      await sleep(900);
      h.frogPlay(Math.random() < 0.5 ? 'angry' : 'sideEye', { say: pick(['……记住了。', '不疼。', '哼。']) });
      await sleep(1400);
      say(gid, cid, 'laugh', 1400); await playAndWait(gid, cid, 'laugh'); idleG(gid, cid);
    },
    async nap(gid, cid) {
      await approach(gid, cid, 175);   // 趴下的身子是横的，离远一点
      say(gid, cid, 'nap', 2000);
      play(gid, cid, 'lie', { loop: true });
      h.frogPlay('chin', { say: pick(['……趴就趴。', '我摆好了。']) });
      await sleep(3200);
      gcmd({ op: 'fx', kind: 'zzz', gid, dur: 2.6 });
      await sleep(2600);
      idleG(gid, cid); h.frogSay('……起了。', 1400);
      await sleep(900);
    },
    async mabu(gid, cid) {
      await approach(gid, cid, 130);
      say(gid, cid, 'mabu', 1600); h.frogPlay('mabu', { say: '比。' });
      await sleep(400);
      play(gid, cid, cid === 'sigma' ? 'flex' : 'bounce', { loop: true });
      gcmd({ op: 'fx', kind: 'sweat', gid, delay: 1.4, dur: 1.6 });
      await sleep(3200);
      idleG(gid, cid);
      if (GP.mabuWin(Math.random, cid === 'sigma')) { say(gid, cid, 'mabuLose', 1800); h.frogPlay('pose', { say: pick(['我赢了。哟齁齁齁', '……我赢了。很正常。']) }); }
      else { say(gid, cid, 'mabuWin', 1800); h.frogPlay('shrug', { say: pick(['……让你的。', '我腿刚才抽筋了。', '……哦。']) }); }
      await sleep(2000);
    },
  };

  async function finish() {
    const c = cur; cur = null;
    if (h.frogSwallow) h.frogSwallow(0, 0, 0);
    if (c) for (const n of c.naps) clearTimeout(n.t);
    held.clear(); pendingWalk.clear(); unpause();
    gcmd({ op: 'clear' }); gcmd({ op: 'close' });
    h.setVisiting(false);
    nextAt = Date.now() + V.nextDelayMs(freqOf(), h.affValue());
    log('end');
  }
  function abort(why) {
    if (!cur || cur.hard) return;
    log('abort', why); cur.aborted = true; cur.hard = true; unpause();
    for (const n of cur.naps) { clearTimeout(n.t); n.res(); }
    for (const w of waiters) { clearTimeout(w.to); w.res(null); } waiters = [];
  }

  /** 大文件噎住了：奶猪跑来帮忙吃。返回是否来了 */
  async function helpEat() {
    if (cur) return false;
    if (!chars) chars = await api.chars();
    if (!chr('naizhu')) return false;
    const k = h.k(), L = layout(['naizhu'], k); if (!L) return false;
    cur = { kind: 'help', aborted: false, naps: [], t0: performance.now(), opts: {} };
    h.setVisiting(true);
    const gid = 'g_pig', cid = 'naizhu';
    try {
      gcmd({ op: 'open' });
      const loaded = wait((e) => e.type === 'loaded', 15000);
      gcmd({ op: 'load', cids: [cid] });
      if (!(await loaded)) throw new Error('load');
      chk();
      gcmd({ op: 'spawn', gid, cid, x: edgeX(L, k, 0), face: L.dir, clip: 'walk' });
      await walkG(gid, L.targets[cid] - L.dir * 20 * k, chr(cid).visit.speed * 2.1);
      idleG(gid, cid); say(gid, cid, 'eat', 2000, '');
      await sleep(800);
      gcmd({ op: 'fx', kind: 'file', gid, fromX: L.fx, fromY: h.footY() - 120 * k, delay: 0.5, dur: 1.4 });
      await playAndWait(gid, cid, 'eat'); idleG(gid, cid);
      h.frogSay(pick(['……谢了。', '你吃得比我快。']), 1800);
      say(gid, cid, 'eat', 1800);
      h.affect('help');
      await sleep(1800);
      say(gid, cid, 'leave', 1500);
      await sleep(1000);
      await leaveAll(L, k, [{ gid, cid }]);
      return true;
    } catch (e) { if (e !== ABORT) console.error('[visit] help failed', e && e.message || e); return false; }
    finally { await finish(); }
  }

  /** 每秒调一次：到点了就按亲密度挑人来串门 */
  function tick() {
    if (!nextAt) nextAt = Date.now() + Math.max(60000, V.nextDelayMs(freqOf(), h.affValue()));
    if (Date.now() < nextAt) return;
    const ok = V.canStart({ enabled: h.settings().visits !== false, visiting: !!cur, idleish: h.idleish(), hidden: false, eatMode: h.eatMode(), resting: h.resting() });
    if (!ok) return;
    const avail = V.KINDS.filter((k) => !chars || V.KIND_CHARS[k].every((id) => chr(id)));
    const kind = V.pickNext(h.affValue(), h.settings().guest, lastKind, Math.random, avail);
    lastKind = kind;
    nextAt = Date.now() + 20000;   // begin() 结束后会重设
    if (kind) begin(kind);
  }
  /** 用户打了奶蛙一拳：西格玛有概率冲来报仇（低亲密度几乎必来）。返回是否来了 */
  async function avenge() {
    if (cur || h.settings().visits === false || !(await ensure())) return false;
    const p = ({ low: 0.85, mid: 0.5, high: 0.2 })[tierOf()];
    if (Math.random() > p) return false;
    return begin('sigma', { avenge: true });
  }
  async function ensure() { if (!chars) chars = await api.chars(); return !!chr('sigma'); }
  let lastFB = '';
  function frogBubble(r) {   // 奶蛙自己的气泡（屏幕坐标）→ 客人气泡避开它
    if (!cur) { lastFB = ''; return; }
    const key = r ? [r.x, r.y, r.w, r.h].map((v) => Math.round(v / 3)).join(',') : '';
    if (key === lastFB) return; lastFB = key;
    gcmd({ op: 'frogBub', r: r || null });
  }
  return { guestSide: () => (cur && cur.guestSide) || 0, begin, helpEat, abort, tick, avenge, frogBubble, menuFor, choose, userMoved, hold, get held() { return held.size; }, get visiting() { return !!cur; }, get interactive() { return !!(cur && cur.inter); }, setNext(ms) { nextAt = Date.now() + ms; } };
}
