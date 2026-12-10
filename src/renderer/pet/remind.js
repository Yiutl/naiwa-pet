// 2.1 提醒在奶蛙这边怎么演：喝水 / 久坐（奶蛙先做一套运动）/ 番茄钟 / 老板键 / 下班公文包冲刺。
// 什么时候提醒由主进程定（main/timers.js + shared/reminders.js）；这里只管演，演完用 api.remindAck 回话。
export const EXERCISES = ['pushup', 'pullup', 'bend'];          // 新精灵（2.1 生成）
export const EXERCISE_FALLBACK = ['stretch', 'squat', 'mabu'];  // 高清包 / 精灵缺新动作时用老动作顶上
export const NO_HAT = new Set(['pushup', 'dash', 'dashRun']);   // 侧身趴下 / 侧身跑：头饰摘掉（侧脸没有可靠的头顶锚点）

/** 这次运动做哪几个（纯函数，测试用）：有新动作就从新动作里挑 n 个不重复的，否则用老动作 */
export function pickExercises(has, rnd = Math.random, n = 2) {
  const pool = EXERCISES.filter(has);
  const src = pool.length ? pool : EXERCISE_FALLBACK.filter(has);
  const a = [...src]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, Math.min(n, a.length));
}

export function createRemind(h) {
  // h: { api, debug, has(name), say(t, ms, o), line(trigger, extra), askChoice(title, yes, no, ms), playA(name, opts) → Promise,
  //      resting(), sleeping(), wake() → Promise, busy(), edge(), visiting(), hideBubble(), pill(el) }
  const log = (...a) => { if (h.debug) console.log('[remind]', ...a); };
  let running = null, queue = [], pomo = null, token = 0, lastCfg = {};
  const ORDER = ['meeting', 'pomoFocusEnd', 'pomoRestEnd', 'water', 'sit'];

  function onRemind(r) {
    if (!r || !Array.isArray(r.kinds)) return;
    if (r.cfg) lastCfg = r.cfg;
    if (r.pomo !== undefined) setPomo(r.pomo);
    log('got', JSON.stringify(r.kinds), r.action, r.late ? 'late' : '');
    if (r.action === 'peek') {   // 贴边：探头说一句，不下来；喝水 / 久坐推迟一会儿
      if (r.meeting) { const m = r.meeting; h.say(h.line('remind:meeting:peek', { title: m.title, at: m.at, min: m.min }) || `「${m.title}」${m.at}。`, 5000); return; }
      h.say(h.line('remind:peek') || '……喝水。', 3200);
      for (const k of r.kinds) if (k === 'water' || k === 'sit') h.api.remindAck(k, 'snooze');
      return;
    }
    for (const k of [...r.kinds].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b))) if (!queue.some((q) => q.kind === k && (!r.meeting || q.meeting.key === r.meeting.key))) queue.push({ kind: k, late: !!r.late, meeting: r.meeting || null });
    if (!running) running = run(++token).finally(() => { running = null; });
  }
  const alive = (t) => t === token;
  async function run(t) {
    while (queue.length && alive(t)) {
      const q = queue.shift();
      try { await show(q, t); } catch (e) { console.error('[remind]', q.kind, e); ack(q.kind, 'defer'); }
    }
  }
  function ack(kind, result) { log('ack', kind, result); h.api.remindAck(kind, result); }
  async function wakeIfNeeded() { if (h.resting() || h.sleeping()) await h.wake(); }
  async function show(q, t) {
    const min = { water: lastCfg.water, sit: lastCfg.sit, pomoFocusEnd: lastCfg.rest, pomoRestEnd: lastCfg.focus }[q.kind] || { water: 60, sit: 50, pomoFocusEnd: 5, pomoRestEnd: 25 }[q.kind];
    if (q.kind === 'pomoFocusEnd' || q.kind === 'pomoRestEnd') {
      await wakeIfNeeded(); if (!alive(t)) return;
      if (q.late) h.say(h.line('remind:pomoLate') || '刚才的番茄熟了。', 2600);
      if (q.kind === 'pomoFocusEnd') {
        ack(q.kind, 'done');
        await h.playA('laugh', { say: h.line('remind:pomoFocusEnd', { min }) || '番茄熟了。歇会儿。' });
        return;
      }
      const yes = await h.askChoice(h.line('remind:pomoRestEnd') || '再来一个番茄？', '再来一个', '先不了', 20000);
      ack(q.kind, yes ? 'done' : 'skip');
      if (yes) { h.api.pomoStart(); h.say(h.line('remind:pomoStart', { min: lastCfg.focus || 25 }) || '开始。', 2400); }
      return;
    }
    await wakeIfNeeded(); if (!alive(t)) return;
    if (q.kind === 'meeting') {   // 2.2：快开会了——奶蛙先慌（吓一跳 + 原地小跑 + 闹钟），再把会议名和时间给你看
      const m = q.meeting || {}, ex = { title: m.title || '会议', at: m.at || '', min: m.min != null ? m.min : '' };
      if (h.hurry) await h.hurry(m.min);
      if (!alive(t)) return;
      const title = h.line(m.min > 0 ? 'remind:meeting' : 'remind:meeting:now', ex) || `「${ex.title}」${ex.at} 开。`;
      const yes = await h.askChoice(title, '知道了', '等会儿再叫我', 30000);
      if (yes === false) { h.api.remindAck('meeting', 'snooze', { key: m.key, start: m.start }); h.say(h.line('remind:meeting:later') || '行。开会前一分钟我再喊。', 2400); }
      else { h.api.remindAck('meeting', 'done', { key: m.key, start: m.start }); if (yes) h.say(h.line('remind:meeting:done', ex) || '去吧。带上脑子。', 2200); }
      return;
    }
    if (q.kind === 'water') {
      const yes = await h.askChoice(h.line('remind:water', { min }) || '喝水。', '喝了', '等会儿', 20000);
      if (!alive(t)) return ack('water', 'defer');
      ack('water', yes ? 'done' : 'snooze');
      if (yes) await h.playA('thumb', { say: h.line('remind:water:done') || '好。湿润了。' });
      else h.say(h.line('remind:water:later') || '行。我记着。', 2200);
      return;
    }
    if (q.kind === 'sit') {
      h.say(h.line('remind:sit', { min }) || '起来。我先来。', 2600);
      await wait(1200);
      for (const ex of pickExercises(h.has)) {
        if (!alive(t)) return ack('sit', 'defer');
        await h.playA(ex, { say: h.line('exercise:' + ex), sayAt: 0.8 });
      }
      if (!alive(t)) return ack('sit', 'defer');
      const yes = await h.askChoice(h.line('remind:sit:ask') || '到你了。', '起来了', '不起', 20000);
      if (!alive(t)) return ack('sit', 'defer');
      ack('sit', yes ? 'done' : 'snooze');
      h.say(h.line(yes ? 'remind:sit:done' : 'remind:sit:later') || (yes ? '好。' : '行。'), 2400);
    }
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  /** 老板键：立刻收起提醒（主进程已经把窗口藏了），回来时平淡一句 */
  function onBoss(on) {
    if (on) { token++; queue = []; h.hideBubble(); return; }
    setTimeout(() => h.say(h.line('boss:back') || '……走了？', 1800), 400);
  }

  // ---------- 番茄钟小药丸 ----------
  function setPomo(p) { pomo = p && p.phase ? p : null; render(); }
  function onPomo(p) {
    const started = p && p.started; setPomo(p);
    if (started) h.say(h.line('remind:pomoStart', { min: Math.round(((p.end || Date.now()) - Date.now()) / 60000) || lastCfg.focus || 25 }) || '番茄开种。', 2400);
  }
  function render(now = Date.now()) {
    const el = h.pill(); if (!el) return;
    if (!pomo || pomo.phase === 'done' || !pomo.end) { el.hidden = true; return; }
    const left = Math.max(0, pomo.end - now), s = Math.ceil(left / 1000);
    const txt = (pomo.phase === 'focus' ? '番茄 ' : '休息 ') + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    if (el.textContent !== txt) el.textContent = txt;
    el.classList.toggle('rest', pomo.phase === 'rest');
    el.hidden = false;
  }
  return { onRemind, onBoss, onPomo, setPomo, render, get running() { return !!running; }, get pomo() { return pomo; } };
}
