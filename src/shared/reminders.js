/* 奶蛙桌宠 · 2.1 T0：共用计时 / 提醒基建（纯函数，主进程调度，测试直接跑）
 * 提醒种类：water 喝水、sit 久坐、pomo 番茄钟（focus / break 两段）。
 * 勿扰规则（gate）：老板键 / 隐藏 → 推迟；来访舞台 / 吃文件 / 拖动中 → 稍后重试；
 *   贴边隐藏 → 只探头说一句，不下来做运动；睡觉 → 用户在电脑前才轻轻叫醒，不在就推迟；
 *   用户离开电脑（系统空闲）→ 久坐计时清零（已经起来了），喝水推迟。
 * 合并：两条提醒在 MERGE_MS 内都到期就并成一次；两次提醒之间至少隔 GAP_MS。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NaiwaReminders = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const MIN = 60000;
  const DEFAULTS = {
    water: { on: true, every: 60 },          // 分钟
    sit: { on: true, every: 50 },
    onlyWork: true,                          // 只在上班 / 摸鱼时间提醒（番茄钟不受限）
    pomo: { focus: 25, rest: 5 },
    bossKey: { on: true, key: 'Control+Alt+B' },
    dash: true,                              // 下班公文包冲刺
  };
  const CHOICES = { water: [30, 45, 60, 90, 120], sit: [30, 45, 50, 60, 90], focus: [15, 25, 45, 50], rest: [5, 10, 15] };
  const BOSS_KEYS = ['Control+Alt+B', 'Control+Shift+Space', 'Control+Alt+Z', 'Alt+`'];
  const MERGE_MS = 2 * MIN, GAP_MS = 60000, RETRY_MS = 45000, AWAY_MS = 5 * MIN, ACTIVE_MS = 2 * MIN;
  const SNOOZE = { water: 10 * MIN, sit: 15 * MIN };
  const PENDING_MS = 3 * MIN;

  function cfgOf(s) {
    const r = (s && s.reminders) || {};
    const pick = (v, list, d) => (list.includes(Number(v)) ? Number(v) : d);
    return {
      water: { on: r.water ? r.water.on !== false : true, every: pick(r.water && r.water.every, CHOICES.water, 60) },
      sit: { on: r.sit ? r.sit.on !== false : true, every: pick(r.sit && r.sit.every, CHOICES.sit, 50) },
      onlyWork: r.onlyWork !== false,
      pomo: { focus: pick(r.pomo && r.pomo.focus, CHOICES.focus, 25), rest: pick(r.pomo && r.pomo.rest, CHOICES.rest, 5) },
      bossKey: { on: !(r.bossKey && r.bossKey.on === false), key: BOSS_KEYS.includes(r.bossKey && r.bossKey.key) ? r.bossKey.key : BOSS_KEYS[0] },
      dash: r.dash !== false,
    };
  }

  /** 调度状态（只放内存；重启后从“现在”重新算） */
  function create(now) {
    return { due: { water: now + 60 * MIN, sit: now + 50 * MIN }, lastFire: 0, pomo: null, pending: null };
  }
  /** 设置变了：开 / 关 / 改间隔 → 从现在重新排 */
  function reschedule(st, cfg, now, prevCfg) {
    for (const k of ['water', 'sit']) {
      const c = cfg[k], p = prevCfg && prevCfg[k];
      if (!c.on) st.due[k] = null;
      else if (!p || !p.on || p.every !== c.every || st.due[k] == null) st.due[k] = now + c.every * MIN;
    }
    return st;
  }

  /** 番茄钟 */
  function pomoStart(st, cfg, now) { st.pomo = { phase: 'focus', start: now, end: now + cfg.pomo.focus * MIN, round: (st.pomo && st.pomo.round || 0) + 1 }; return st.pomo; }
  function pomoStop(st) { const p = st.pomo; st.pomo = null; return p; }
  function pomoLeft(st, now) { return st.pomo ? Math.max(0, st.pomo.end - now) : 0; }

  /**
   * 勿扰判断。ctx = { boss, hidden, stage, edge, busy, sleeping, idleMs, working }
   * 返回 'fire' | 'peek'（贴边：探头说一句）| 'retry'（稍后再试）| 'defer'（等状态变了再说）| 'skip'（这次不提醒，重新计时）
   */
  function gate(kind, ctx, cfg) {
    const pomo = kind === 'pomoFocusEnd' || kind === 'pomoRestEnd';
    if (ctx.boss || ctx.hidden) return 'defer';
    if (kind === 'meeting') {                                            // 2.2 会议：不受「只在上班时间」限制
      if (ctx.idleMs >= ACTIVE_MS) return 'defer';                       // 人不在：回来了再说（开会后 2 分钟内还会补）
      if (ctx.stage || ctx.busy) return 'retry';
      return ctx.edge ? 'peek' : 'fire';
    }
    if (!pomo && cfg.onlyWork && !ctx.working) return 'skip';
    if (kind === 'sit' && ctx.idleMs >= AWAY_MS) return 'skip';          // 人都走开了，算起来过
    if (!pomo && ctx.idleMs >= ACTIVE_MS) return 'defer';                // 人不在电脑前：等回来
    if (ctx.stage || ctx.busy) return 'retry';
    if (ctx.edge) return 'peek';
    return 'fire';                                                       // 睡觉也提醒：渲染进程负责轻轻叫醒（不是惊醒）
  }

  /**
   * 每次 tick（主进程约 15 秒一次）：返回这次要发的提醒（可能是合并的多条）或 null。
   * 同时处理：久坐在用户离开时清零、番茄钟段落结束。
   */
  function tick(st, cfg, now, ctx) {
    // 渲染进程一直没回话（窗口被藏 / 崩了重开）：3 分钟后按“稍后”重排，别让这条提醒永远停在 null
    if (st.pending && now - st.pending.at > PENDING_MS) {
      for (const k of st.pending.kinds) if ((k === 'water' || k === 'sit') && cfg[k].on && st.due[k] == null) st.due[k] = now + SNOOZE[k];
      st.pending = null;
    }
    if (ctx.idleMs >= AWAY_MS && st.due.sit != null && cfg.sit.on) st.due.sit = Math.max(st.due.sit, now + cfg.sit.every * MIN - ctx.idleMs);   // 起来过了：从离开那刻起重新算
    const kinds = [];
    if (st.pomo && now >= st.pomo.end) kinds.push(st.pomo.phase === 'focus' ? 'pomoFocusEnd' : 'pomoRestEnd');
    for (const k of ['water', 'sit']) if (cfg[k].on && st.due[k] != null && now >= st.due[k]) kinds.push(k);
    if (!kinds.length) return null;
    if (now - st.lastFire < GAP_MS && !kinds.some((k) => k.startsWith('pomo'))) return null;
    // 合并：快到期（MERGE_MS 内）的也一起
    for (const k of ['water', 'sit']) if (!kinds.includes(k) && cfg[k].on && st.due[k] != null && st.due[k] - now <= MERGE_MS && kinds.length) kinds.push(k);
    const out = [];
    let action = 'fire';
    for (const k of kinds) {
      const g = gate(k, ctx, cfg);
      if (g === 'skip') { if (st.due[k] != null) st.due[k] = now + cfg[k].every * MIN; continue; }
      if (g === 'defer' || g === 'retry') {
        if (k.startsWith('pomo')) continue;                              // 番茄钟段落不推迟：时间到了照样切换，回来再告诉
        st.due[k] = now + (g === 'retry' ? RETRY_MS : RETRY_MS * 2); continue;
      }
      if (g === 'peek') action = 'peek';
      out.push(k);
    }
    // 番茄钟段落切换（不管能不能显示都要切）
    let pomoEvt = null;
    if (kinds.includes('pomoFocusEnd')) { pomoEvt = 'pomoFocusEnd'; st.pomo = { phase: 'rest', start: now, end: now + cfg.pomo.rest * MIN, round: st.pomo.round }; }
    else if (kinds.includes('pomoRestEnd')) { pomoEvt = 'pomoRestEnd'; st.pomo = { phase: 'done', start: now, end: Infinity, round: st.pomo.round }; }
    const shown = out.filter((k) => !k.startsWith('pomo') || k === pomoEvt);
    if (pomoEvt && !shown.includes(pomoEvt)) st.missed = pomoEvt;
    if (!shown.length) return null;
    for (const k of shown) if (k === 'water' || k === 'sit') st.due[k] = null;   // 等渲染进程回话（ack）再排下一次
    st.lastFire = now;
    st.pending = { kinds: shown, at: now };
    return { kinds: shown, action };
  }
  /** 渲染进程回话：done（喝了 / 起来了）→ 按间隔重排；snooze → 稍后；defer（正忙）→ 45 秒后重试 */
  function ack(st, cfg, now, kind, result) {
    if (kind !== 'water' && kind !== 'sit') return st;
    if (!cfg[kind].on) { st.due[kind] = null; return st; }
    if (result === 'snooze') st.due[kind] = now + SNOOZE[kind];
    else if (result === 'defer') st.due[kind] = now + RETRY_MS;
    else st.due[kind] = now + cfg[kind].every * MIN;
    st.pending = null;
    return st;
  }
  function fmtLeft(ms) { const s = Math.ceil(ms / 1000), m = Math.floor(s / 60); return `${m}:${String(s % 60).padStart(2, '0')}`; }
  return { PENDING_MS, DEFAULTS, CHOICES, BOSS_KEYS, MERGE_MS, GAP_MS, RETRY_MS, AWAY_MS, ACTIVE_MS, SNOOZE, cfgOf, create, reschedule, gate, tick, ack, pomoStart, pomoStop, pomoLeft, fmtLeft };
});
