// 奶家人串门导演：谁来、从哪边来、怎么和奶蛙互动、怎么走。
// 通过 window.naiwa 的 guest* IPC 指挥 guest 条窗口里的渲染进程；奶蛙本体的动作由 pet.js 经 hooks 提供。
const V = window.NaiwaVisit, Aff = window.NaiwaAffection, Chars = window.NaiwaCharacters;
const ABORT = Symbol('abort');
/** R5：大锤冲击波打在哪儿：'cursor' = 幽灵光标处（默认，1.7.0 起）；'ground' = 光标正下方的地面 */
export const SHOCK_AT = 'cursor';

export function createVisits(h) {
  const api = h.api;
  let chars = null, cur = null, nextAt = 0, waiters = [], flickLast = 0;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const log = (...a) => { if (h.debug) console.log('[visit]', ...a); };

  api.onGuestEvent((e) => {
    if (e.type === 'clipEnd') log('clipEnd', e.gid, e.clip);
    waiters = waiters.filter((w) => { if (w.match(e)) { clearTimeout(w.to); w.res(e); return false; } return true; });
  });
  api.onGuestAbort(() => abort('display'));

  const gcmd = (c) => api.guest(c);
  function wait(match, ms) {
    return new Promise((res) => { const w = { match, res, to: setTimeout(() => { waiters = waiters.filter((x) => x !== w); res(null); }, ms) }; waiters.push(w); });
  }
  const nap = (ms) => new Promise((res) => { const v = cur; const t = setTimeout(res, ms); if (v) v.naps.push({ t, res }); });
  const chk = () => { if (!cur || cur.aborted) throw ABORT; };
  const sleep = async (ms) => { await nap(ms); chk(); };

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
  async function walkG(gid, to, speed) { const p = wait((e) => e.type === 'arrived' && e.gid === gid, 60000); gcmd({ op: 'walk', gid, to, speed }); await p; chk(); }

  /** 站位：从离奶蛙近的那条屏幕边进来，停在奶蛙的这一侧 */
  function layout(kindIds, k) {
    const wa = h.wa(), fx = h.frogX();
    const gapOf = (id) => chr(id).visit.gap * k;
    const lo = wa.x + 70 * k, hi = wa.x + wa.width - 70 * k;
    const first = fx - wa.x < wa.x + wa.width - fx ? 1 : -1;
    for (const dir of [first, -first]) {
      const targets = {}; let x = fx - dir * gapOf(kindIds[0]);
      targets[kindIds[0]] = x;
      if (kindIds[1]) { x = x - dir * 105 * k; targets[kindIds[1]] = x; }
      if (Object.values(targets).every((t) => t >= lo && t <= hi)) return { dir, targets, wa, fx };
    }
    return null;
  }
  const edgeX = (L, k, extra) => (L.dir > 0 ? L.wa.x - (220 + extra) * k : L.wa.x + L.wa.width + (220 + extra) * k);

  async function leaveAll(L, k, order) {
    // order: [{gid,cid}]，先走的先走，一起朝来的那条边
    chk();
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

  /** 走进来 */
  async function arrive(list, L, k, together, mul = 1) {
    chk();
    for (const [i, o] of list.entries()) gcmd({ op: 'spawn', gid: o.gid, cid: o.cid, x: edgeX(L, k, i * 80), face: L.dir, clip: 'walk', z: i });
    const speed = chr(list[0].cid).visit.speed * (together ? 0.95 : 1) * mul;
    await Promise.all(list.map(async (o, i) => { await sleep(i * 650); await walkG(o.gid, L.targets[o.cid], speed); idleG(o.gid, o.cid); }));
  }

  async function begin(kind, opts = {}) {
    if (cur) return false;
    if (!chars) chars = await api.chars();
    const ids = [...(V.KIND_CHARS[kind] || [])]; if (!ids.length || !ids.every((id) => chr(id))) return false;
    const intimate = kind === 'couple' && !!chr('couple') && h.settings().intimate !== false && (opts.intimate || Math.random() < ({ high: 0.85, mid: 0.5, low: 0.15 })[tierOf()]);
    if (intimate) ids.push('couple');
    const k = h.k();
    const L = layout(ids, k); if (!L) { log('no room'); return false; }
    cur = { kind, aborted: false, naps: [], flicks: 0, joy: false, t0: performance.now(), flicksIdle: () => true, opts };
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
      await (kind === 'pig' ? scenePig : kind === 'couple' ? sceneCouple : sceneSigma)(L, k, ctx);
      Object.assign(cur, { flicks: ctx.flicks, joy: ctx.joy });
      // 亲密度：友好来访 +1（一起笑 / 奶桃撒娇 +2），西格玛被无视也算陪伴 +1（弹光标不算）
      if (ctx.avenge) { /* 报仇：不额外加减 */ } else if (kind === 'sigma') h.affect(ctx.joy ? 'visitJoy' : 'visit'); else h.affect(ctx.joy ? 'visitJoy' : 'visit');
      if (ctx.intimateDone) h.affect('intimate');
      return true;
    } catch (e) {
      if (e !== ABORT) console.error('[visit] failed', e && e.message || e);
      return false;
    } finally {
      await finish();
    }
  }
  async function finish() {
    const c = cur; cur = null;
    if (c) for (const n of c.naps) clearTimeout(n.t);
    gcmd({ op: 'clear' }); gcmd({ op: 'close' });
    h.setVisiting(false);
    nextAt = Date.now() + V.nextDelayMs(h.settings().freq, h.affValue());
    log('end');
  }
  function abort(why) {
    if (!cur || cur.aborted) return;
    log('abort', why); cur.aborted = true;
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
    if (!nextAt) nextAt = Date.now() + Math.max(60000, V.nextDelayMs(h.settings().freq, h.affValue()));
    if (Date.now() < nextAt) return;
    const ok = V.canStart({ enabled: h.settings().visits !== false, visiting: !!cur, idleish: h.idleish(), hidden: false, eatMode: h.eatMode(), resting: h.resting() });
    if (!ok) return;
    const kind = V.pickKind(h.affValue());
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
  return { begin, helpEat, abort, tick, avenge, frogBubble, get visiting() { return !!cur; }, setNext(ms) { nextAt = Date.now() + ms; } };
}
