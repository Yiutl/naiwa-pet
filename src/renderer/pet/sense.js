// 2.2 系统感知在奶蛙这边怎么演：CPU 烫（出汗 + 扇扇子）/ 凉快了、拔电 / 低电量（讨电）/ 快没电 / 插上电（开心）、剪贴板类型。
// CPU 和剪贴板由主进程发来（main/sense.js）；电量这里直接用 Battery API 的事件（不轮询）。台式机没有电池事件，不会打扰。
const INK = '#3A3418';
const outline = (c, w = 2.2) => { c.lineWidth = w; c.strokeStyle = INK; c.lineJoin = 'round'; c.lineCap = 'round'; };
const fadeA = (t, dur) => Math.max(0, Math.min(1, t * 5, (dur - t) * 2.5));

/** 汗珠：从头两侧往下滑 */
export function drawSweat(c, head, t, dur = 3) {
  c.save();
  for (let i = 0; i < 3; i++) {
    const u = ((t * 0.9 + i * 0.37) % 1), sd = i % 2 ? 1 : -1;
    const x = head.x + sd * (34 + i * 4), y = head.y + 26 + u * 34;
    c.globalAlpha = fadeA(t, dur) * (1 - u * 0.6);
    c.fillStyle = '#8FD3FF'; outline(c, 1.6);
    c.beginPath(); c.moveTo(x, y - 9); c.quadraticCurveTo(x + 6, y, x, y + 5); c.quadraticCurveTo(x - 6, y, x, y - 9); c.fill(); c.stroke();
  }
  c.restore();
}
/** 热气：头顶三道波浪线 */
export function drawHeat(c, head, t, dur = 3) {
  c.save(); c.globalAlpha = fadeA(t, dur) * 0.9; c.strokeStyle = '#E8603C'; c.lineWidth = 2.6; c.lineCap = 'round';
  for (let i = -1; i <= 1; i++) {
    const x0 = head.x + i * 16, y0 = head.y - 12 - ((t * 30) % 10);
    c.beginPath(); for (let k = 0; k <= 12; k++) { const y = y0 - k * 2.2, x = x0 + Math.sin(k * 0.9 + t * 8 + i) * 3.5; k ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke();
  }
  c.restore();
}
/** 扇子：在脸旁边扇 */
export function drawFan(c, head, t, dur = 3, side = 1) {
  c.save(); c.globalAlpha = fadeA(t, dur);
  c.translate(head.x + side * 52, head.y + 44); c.rotate(side * (0.35 + Math.sin(t * 14) * 0.38)); outline(c, 2);
  c.fillStyle = '#FF9EB5';
  c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 30, -Math.PI * 0.85, -Math.PI * 0.15); c.closePath(); c.fill(); c.stroke();
  c.lineWidth = 1.2; for (let a = -0.8; a <= -0.2; a += 0.15) { c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a * Math.PI) * 28, Math.sin(a * Math.PI) * 28); c.stroke(); }
  c.fillStyle = '#8A5A2B'; outline(c, 1.6); c.beginPath(); c.roundRect(-2.5, 0, 5, 16, 2); c.fill(); c.stroke();
  c.restore();
}
/** 电池：level 0–1；charging 画闪电；low 闪红 */
export function drawBattery(c, head, t, dur, level, charging) {
  const x = head.x - 66, y = head.y + 30;   // 脸旁边（头顶留给气泡）
  c.save(); c.globalAlpha = fadeA(t, dur); c.translate(x, y - Math.sin(Math.min(1, t * 3) * Math.PI) * 6);
  outline(c, 2.2); c.fillStyle = '#FFFFFF';
  c.beginPath(); c.roundRect(-20, -11, 36, 22, 4); c.fill(); c.stroke();
  c.fillStyle = INK; c.beginPath(); c.roundRect(17, -5, 5, 10, 2); c.fill();
  const lv = Math.max(0.04, Math.min(1, level));
  const blink = !charging && lv <= 0.2 && Math.floor(t * 4) % 2 === 0;
  c.fillStyle = charging ? '#5CC46A' : lv <= 0.2 ? (blink ? '#FF4D3D' : '#B83A2E') : lv <= 0.5 ? '#F2B233' : '#5CC46A';
  c.beginPath(); c.roundRect(-17, -8, 30 * lv, 16, 2); c.fill();
  if (charging) {
    c.fillStyle = '#FFE14D'; outline(c, 1.8);
    c.beginPath(); c.moveTo(2, -16); c.lineTo(-8, 2); c.lineTo(-1, 2); c.lineTo(-4, 16); c.lineTo(8, -3); c.lineTo(1, -3); c.closePath(); c.fill(); c.stroke();
  }
  c.restore();
}
/** 剪贴板类型的小图标（头顶冒出来） */
export function drawClip(c, head, t, dur, kind) {
  const ICON = { url: '🔗', code: '</>', number: '123', image: '🖼', long: '≡', path: '📁', email: '@' };
  c.save(); c.globalAlpha = fadeA(t, dur); c.translate(head.x + 66, head.y + 30 - Math.min(1, t * 4) * 8);
  outline(c, 2); c.fillStyle = '#FFF8E2';
  c.beginPath(); c.roundRect(-20, -16, 40, 32, 6); c.fill(); c.stroke();
  c.fillStyle = '#C9A15A'; c.beginPath(); c.roundRect(-8, -20, 16, 8, 3); c.fill(); c.stroke();
  c.fillStyle = INK; c.font = 'bold 14px "Microsoft YaHei UI","Noto Sans CJK SC","Segoe UI Emoji",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(ICON[kind] || '?', 0, 2);
  c.restore();
}

/** 剪贴板类型 → 做哪个动作 */
export const CLIP_ACT = { url: 'point', code: 'shock', number: 'thumb', image: 'selfie', long: 'scratch', path: 'sideEye', email: 'salute' };

export function createSense(h) {
  // h: { api, debug, S(shared/sense), settings(), say(t, ms), line(tr, extra), play(name, opts), addProp(dur, draw), head(), canReact(), edge(), sleeping() }
  const log = (...a) => { if (h.debug) console.log('[sense]', ...a); };
  const bw = h.S.batteryWatch();
  let pending = [], battery = null, last = { level: 1, charging: true };   // 排队（最多 3 条，同类只留最新）

  let lastPerform = 0;
  function cfg() { return h.S.cfgOf(h.settings()); }
  /** 能演就演；正忙（说话 / 来客人 / 吃文件 / 睡觉）就等一会儿（最多 90 秒，过期就算了） */
  function want(ev) {
    const same = (x) => x.ev.kind === ev.kind || (['unplug', 'plug', 'low', 'critical'].includes(x.ev.kind) && ['unplug', 'plug', 'low', 'critical'].includes(ev.kind));
    pending = pending.filter((x) => !same(x)); pending.push({ ev, at: Date.now() }); if (pending.length > 3) pending.shift();
    tryNow();
  }
  function tryNow() {
    pending = pending.filter((x) => Date.now() - x.at <= 90000);
    if (!pending.length) return;
    if (h.sleeping()) return;                                         // 睡觉时不为这点事叫醒它
    if (Date.now() - lastPerform < 4000) return;                      // 一条演完再下一条
    if (h.edge()) { const ev = pending.shift().ev; lastPerform = Date.now(); const t = text(ev); if (t) h.say(t, 2600); return; }   // 贴边：只探头说一句
    if (!h.canReact()) return;
    const ev = pending.shift().ev; lastPerform = Date.now();
    perform(ev);
  }
  function text(ev) {
    const ex = { cpu: ev.cpu != null ? ev.cpu + '%' : '', batt: ev.level != null ? Math.round(ev.level * 100) + '%' : '' };
    if (ev.kind === 'clip') return h.line('clip:' + ev.clip, ex);
    return h.line('sense:' + ev.kind, ex);
  }
  function perform(ev) {
    log('perform', ev.kind, ev.clip || '');
    const say = text(ev);
    const head = () => h.head();
    if (ev.kind === 'cpuHot') {
      h.addProp(3.6, (c, t) => { drawSweat(c, head(), t, 3.6); drawHeat(c, head(), t, 3.6); drawFan(c, head(), t, 3.6, 1); });
      h.play('wave', { say: say || '烫。CPU 在煎奶蛙。', sayAt: 0.2 });
    } else if (ev.kind === 'cpuCool') {
      h.play('stretch', { say: say || '……凉快了。', sayAt: 0.3 });
    } else if (ev.kind === 'unplug' || ev.kind === 'low' || ev.kind === 'critical' || ev.kind === 'plug') {
      const lv = ev.level != null ? ev.level : last.level;
      h.addProp(3.2, (c, t) => drawBattery(c, head(), t, 3.2, lv, ev.kind === 'plug'));
      if (ev.kind === 'critical') h.addProp(3.2, (c, t) => drawSweat(c, head(), t, 3.2));
      const act = { unplug: 'shrug', low: 'chin', critical: 'chin', plug: 'laugh' }[ev.kind];
      h.play(act, { say: say || { unplug: '拔了？行。', low: '电。给点电。', critical: '要没电了。真的。', plug: '插上了！活了！' }[ev.kind], sayAt: 0.25 });
    } else if (ev.kind === 'clip') {
      h.addProp(2.6, (c, t) => drawClip(c, head(), t, 2.6, ev.clip));
      h.play(CLIP_ACT[ev.clip] || 'scratch', { say: say || '复制了个东西。', sayAt: 0.25 });
    }
  }

  // ---------- 主进程发来的 CPU / 剪贴板 ----------
  function onSense(ev) {
    if (!ev || !ev.kind) return;
    const c = cfg();
    if ((ev.kind === 'cpuHot' || ev.kind === 'cpuCool') && !c.cpu) return;
    if (ev.kind === 'clip' && !c.clipboard) return;
    want(ev);
  }
  // ---------- 电量（Battery API，事件驱动） ----------
  function battFeed(b) {
    last = { level: b.level, charging: b.charging };
    const kind = h.S.batteryFeed(bw, b, Date.now());
    if (kind && cfg().battery) { log('battery', kind, Math.round(b.level * 100)); want({ kind, level: b.level }); }
  }
  async function startBattery() {
    try {
      if (!navigator.getBattery) return;
      battery = await navigator.getBattery();
      const read = () => battFeed({ level: battery.level, charging: battery.charging });
      battery.addEventListener('chargingchange', read);
      battery.addEventListener('levelchange', read);
      read();
    } catch (e) { log('no battery api', e && e.message); }
  }
  /** 调试：NAIWA_SENSE_SIM="cpu@6,unplug@12,low@18,plug@26,clip:url@32" */
  function simulate(spec) {
    let lv = 0.55, ch = true;
    for (const part of String(spec || '').split(',').filter(Boolean)) {
      const [what, at] = part.split('@'); const ms = (Number(at) || 5) * 1000;
      setTimeout(() => {
        if (what === 'cpu') onSense({ kind: 'cpuHot', cpu: 97 });
        else if (what === 'cool') onSense({ kind: 'cpuCool', cpu: 12 });
        else if (what === 'unplug') { ch = false; battFeed({ level: lv, charging: ch }); }
        else if (what === 'low') { lv = 0.18; battFeed({ level: lv, charging: ch }); }
        else if (what === 'critical') { lv = 0.07; battFeed({ level: lv, charging: ch }); }
        else if (what === 'plug') { ch = true; battFeed({ level: lv, charging: ch }); }
        else if (what.startsWith('clip:')) want({ kind: 'clip', clip: what.slice(5) });
      }, ms);
    }
    if (spec) battFeed({ level: lv, charging: ch });                    // 先给一个基准状态
  }
  return { onSense, tick: tryNow, startBattery, simulate, get pending() { return pending; } };
}
