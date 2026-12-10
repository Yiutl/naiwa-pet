// 2.1 T0：主进程统一调度提醒（喝水 / 久坐 / 番茄钟）+ 老板键。规则本身在 shared/reminders.js（纯函数，有测试）。
'use strict';
const R = require('../shared/reminders');
const MT = require('../shared/meetings');

function create(o) {
  // o: { settings(), nowMs(), sendPet(ch, data), ctx() → { hidden, stage, edge, working }, idleMs(), onChange() }
  let cfg = R.cfgOf(o.settings());
  const st = R.create(o.nowMs());
  const mst = MT.create();   // 2.2 会议提醒状态（只放内存）
  R.reschedule(st, cfg, o.nowMs(), null);
  let renderer = { busy: false, sleeping: false }, ready = false;   // ready：渲染进程第一次报状态之后才发提醒（启动时发出去会丢）
  let boss = false, timer = null;
  const debug = !!process.env.NAIWA_DEBUG;

  function context() {
    const c = o.ctx();
    return { ...c, boss, busy: renderer.busy, sleeping: renderer.sleeping, idleMs: o.idleMs() };
  }
  function pomoInfo() { return st.pomo ? { phase: st.pomo.phase, end: st.pomo.end === Infinity ? null : st.pomo.end, round: st.pomo.round } : null; }
  /** 2.2 会议：比喝水 / 久坐优先；被挡住（老板键 / 来访 / 正忙 / 人不在）就下个 tick 再看，开会后 2 分钟内补一句 */
  function meetingTick(now, ctx) {
    if (!o.meetings) return false;
    const mc = MT.cfgOf(o.settings()); if (!mc.on) return false;
    const due = MT.due(mst, o.meetings.occurrences(now), now, mc.lead);
    if (!due.length) return false;
    const g = R.gate('meeting', ctx, cfg);
    if (g !== 'fire' && g !== 'peek') return false;
    const m = due[0];
    MT.markFired(mst, m);
    MT.prune(mst, now);
    if (debug) console.log('[remind] meeting', g, MT.fmtAt(m.start, now));   // 不打印会议标题
    o.sendPet('pet:remind', { kinds: ['meeting'], action: g, meeting: { key: m.key, start: m.start, title: m.title || '会议', at: MT.fmtAt(m.start, now), min: MT.minsLeft(m.start, now) } });
    st.lastFire = now;
    return true;
  }
  function tick() {
    if (!ready) return;
    const now = o.nowMs();
    const ctx = context();
    if (meetingTick(now, ctx)) return;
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
        else if (k === 'meeting' && o.meetings) { mst.fired.clear(); }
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
  function ack(kind, result, extra) {
    if (kind === 'meeting') { if (result === 'snooze' && extra && extra.key) MT.snooze(mst, String(extra.key), Number(extra.start), o.nowMs()); return; }
    R.ack(st, cfg, o.nowMs(), kind, result); if (debug) console.log('[remind] ack', kind, result, JSON.stringify(st.due)); }
  function pomoLabel() {
    if (!st.pomo) return null;
    if (st.pomo.phase === 'done') return '番茄钟：这一轮完成';
    const left = R.fmtLeft(R.pomoLeft(st, o.nowMs()));
    return st.pomo.phase === 'focus' ? `番茄钟：专注中（还剩 ${left}）` : `番茄钟：休息中（还剩 ${left}）`;
  }
  return {
    start, tick, settingsChanged, ack, pomoStart, pomoStop, pomoLabel, pomoInfo,
    get cfg() { return cfg; }, get state() { return st; }, get meetingState() { return mst; },
    setRenderer(s) { renderer = { busy: !!(s && s.busy), sleeping: !!(s && s.sleeping) }; ready = true; },
    get boss() { return boss; }, setBoss(v) { boss = !!v; },
  };
}
module.exports = { create };
