// 2.1 T0：主进程统一调度提醒（喝水 / 久坐 / 番茄钟）+ 老板键。规则本身在 shared/reminders.js（纯函数，有测试）。
'use strict';
const R = require('../shared/reminders');

function create(o) {
  // o: { settings(), nowMs(), sendPet(ch, data), ctx() → { hidden, stage, edge, working }, idleMs(), onChange() }
  let cfg = R.cfgOf(o.settings());
  const st = R.create(o.nowMs());
  R.reschedule(st, cfg, o.nowMs(), null);
  let renderer = { busy: false, sleeping: false }, ready = false;   // ready：渲染进程第一次报状态之后才发提醒（启动时发出去会丢）
  let boss = false, timer = null;
  const debug = !!process.env.NAIWA_DEBUG;

  function context() {
    const c = o.ctx();
    return { ...c, boss, busy: renderer.busy, sleeping: renderer.sleeping, idleMs: o.idleMs() };
  }
  function pomoInfo() { return st.pomo ? { phase: st.pomo.phase, end: st.pomo.end === Infinity ? null : st.pomo.end, round: st.pomo.round } : null; }
  function tick() {
    if (!ready) return;
    const now = o.nowMs();
    const ctx = context();
    const r = R.tick(st, cfg, now, ctx);
    if (st.missed && !ctx.boss && !ctx.hidden) { const m = st.missed; st.missed = null; o.sendPet('pet:remind', { kinds: [m], action: ctx.edge ? 'peek' : 'fire', late: true, pomo: pomoInfo() }); o.onChange(); return; }
    if (!r) return;
    if (debug) console.log('[remind]', JSON.stringify(r), JSON.stringify({ ...ctx }));
    o.sendPet('pet:remind', { ...r, pomo: pomoInfo(), cfg: { water: cfg.water.every, sit: cfg.sit.every, focus: cfg.pomo.focus, rest: cfg.pomo.rest } });
    if (r.kinds.some((k) => k.startsWith('pomo'))) { o.sendPet('pet:pomo', pomoInfo()); o.onChange(); }
  }
  function start() {
    clearInterval(timer);
    timer = setInterval(tick, Number(process.env.NAIWA_REMIND_TICK_MS) || 15000);
    // 调试：NAIWA_REMIND=water@8,sit@20 → 启动后第 8 / 20 秒强制到期
    for (const part of String(process.env.NAIWA_REMIND || '').split(',').filter(Boolean)) {
      const [k, s] = part.split('@');
      setTimeout(() => {
        if (k === 'water' || k === 'sit') { st.due[k] = o.nowMs() - 1; st.lastFire = 0; }
        else if (k === 'focusEnd' && st.pomo) st.pomo.end = o.nowMs() - 1;
        else if (k === 'pomo') pomoStart();
        tick();
      }, (Number(s) || 10) * 1000);
    }
  }
  function settingsChanged() {
    const prev = cfg; cfg = R.cfgOf(o.settings());
    R.reschedule(st, cfg, o.nowMs(), prev);
    return { prev, cfg };
  }
  function pomoStart() { R.pomoStart(st, cfg, o.nowMs()); o.sendPet('pet:pomo', { ...pomoInfo(), started: true }); o.onChange(); }
  function pomoStop() { if (!st.pomo) return; R.pomoStop(st); o.sendPet('pet:pomo', null); o.onChange(); }
  function ack(kind, result) { R.ack(st, cfg, o.nowMs(), kind, result); if (debug) console.log('[remind] ack', kind, result, JSON.stringify(st.due)); }
  function pomoLabel() {
    if (!st.pomo) return null;
    if (st.pomo.phase === 'done') return '番茄钟：这一轮完成';
    const left = R.fmtLeft(R.pomoLeft(st, o.nowMs()));
    return st.pomo.phase === 'focus' ? `番茄钟：专注中（还剩 ${left}）` : `番茄钟：休息中（还剩 ${left}）`;
  }
  return {
    start, tick, settingsChanged, ack, pomoStart, pomoStop, pomoLabel, pomoInfo,
    get cfg() { return cfg; }, get state() { return st; },
    setRenderer(s) { renderer = { busy: !!(s && s.busy), sleeping: !!(s && s.sleeping) }; ready = true; },
    get boss() { return boss; }, setBoss(v) { boss = !!v; },
  };
}
module.exports = { create };
