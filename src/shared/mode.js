/* 奶蛙桌宠 · 模式判断（上班 / 摸鱼 / 下班）、台词挑选、休息计时（主进程 / 渲染进程 / 单元测试共用） */
(function (root, factory) {
  const Salary = (typeof module === 'object' && module.exports) ? require('./salary') : root.NaiwaSalary;
  const api = factory(Salary);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NaiwaMode = api;
})(typeof self !== 'undefined' ? self : this, function (Salary) {
  const MODE_LABEL = { work: '上班模式', moyu: '摸鱼模式', off: '下班模式' };
  const MODE_SHORT = { work: '打工中', moyu: '摸鱼中', off: '下班了' };
  const WEEK = '日一二三四五六';

  // 一天分成几段（分钟）
  const PARTS = [[0, 300, '深夜'], [300, 540, '早上'], [540, 690, '上午'], [690, 810, '午饭'], [810, 1050, '下午'], [1050, 1200, '傍晚'], [1200, 1380, '晚上'], [1380, 1440, '深夜']];
  function dayPart(d) {
    const m = d.getHours() * 60 + d.getMinutes();
    for (const [a, b, n] of PARTS) if (m >= a && m < b) return n;
    return '深夜';
  }

  /** 当前模式：只有“上班时段内”（不含午休）才是 work / moyu，其余（上班前、下班后、午休、非工作日）都是 off */
  function detect(cfg, now, moyu) {
    const r = Salary.compute(cfg, now, moyu);
    let mode = 'off';
    if (r.status === 'working') mode = r.moyuActive ? 'moyu' : 'work';
    return { mode, status: r.status, r };
  }

  function context(cfg, now, moyu) {
    const { mode, status, r } = detect(cfg, now, moyu);
    const d = new Date(now);
    const dow = d.getDay();
    const inDay = status === 'working' || status === 'lunch';
    return {
      mode, status, part: dayPart(d), hour: d.getHours(), minute: d.getMinutes(), dow,
      weekend: dow === 0 || dow === 6, workday: !!r.workday,
      earned: r.earned, daily: r.dailyWage, pct: r.progress, perMin: r.perSecond * 60,
      leftMin: inDay ? r.remainingSec / 60 : null, leftSec: inDay ? r.remainingSec : null,
      holiday: r.holiday || null,
      untilStartMin: status === 'before' ? r.untilStartSec / 60 : null,
      moyuActive: !!r.moyuActive, moyuMin: r.moyuSec / 60, moyuEarned: r.moyuEarned,
    };
  }

  // ---------- 台词 ----------
  const asList = (v) => (v == null ? null : Array.isArray(v) ? v : [v]);
  const inRange = (v, rg) => v != null && v >= rg[0] && v < rg[1];
  const COND_KEYS = ['holiday', 'belly', 'outfit', 'mode', 'status', 'part', 'dow', 'weekend', 'workday', 'leftMin', 'untilStartMin', 'pct', 'moyuMin', 'earned', 'hour'];
  /** 一行台词在当前情境 + 触发方式下能不能说 */
  function matches(line, ctx, trigger) {
    const on = asList(line.on) || ['idle'];
    if (!on.includes(trigger)) return false;
    for (const k of ['mode', 'status', 'part', 'dow']) { const l = asList(line[k]); if (l && !l.includes(ctx[k])) return false; }
    for (const k of ['belly', 'outfit']) { const l = asList(line[k]); if (l && !l.includes(ctx[k])) return false; }
    if (line.holiday != null && !!line.holiday !== !!ctx.holiday) return false;
    for (const k of ['weekend', 'workday']) if (line[k] != null && !!line[k] !== !!ctx[k]) return false;
    for (const k of ['leftMin', 'untilStartMin', 'pct', 'moyuMin', 'earned', 'hour']) if (line[k] && !inRange(ctx[k], line[k])) return false;
    return true;
  }
  function specificity(line) { let n = 0; for (const k of COND_KEYS) if (line[k] != null) n++; return n; }

  function fmtMin(min) {
    min = Math.max(0, Math.round(min || 0));
    if (min < 60) return min + '分钟';
    const h = Math.floor(min / 60), m = min % 60;
    return m ? `${h}小时${m}分` : `${h}小时`;
  }
  function money(v) { return Salary.fmtMoney(v, v >= 1000 ? 0 : 2); }
  function fill(text, ctx) {
    const pad = (n) => String(n).padStart(2, '0');
    const vars = {
      earned: money(ctx.earned || 0), daily: money(ctx.daily || 0), perMin: Salary.fmtMoney(ctx.perMin || 0, 2),
      left: fmtMin(ctx.leftMin), untilStart: fmtMin(ctx.untilStartMin), moyu: fmtMin(ctx.moyuMin), moyuEarned: money(ctx.moyuEarned || 0),
      pct: Math.round((ctx.pct || 0) * 100) + '%', time: `${pad(ctx.hour || 0)}:${pad(ctx.minute || 0)}`, week: '周' + WEEK[ctx.dow || 0],
      mode: MODE_LABEL[ctx.mode] || '',
      holiday: ctx.holiday || '', size: ctx.size || '', count: ctx.count != null ? ctx.count : '', outfitName: ctx.outfitName || '',
      sec: ctx.leftSec != null ? Math.ceil(ctx.leftSec) : '',
      min: ctx.min != null && ctx.min !== '' ? ctx.min : '',   // 2.1 提醒：间隔 / 番茄钟分钟数
      title: ctx.title || '', at: ctx.at || '', cpu: ctx.cpu || '', batt: ctx.batt || '',   // 2.2 会议标题 / 时间、CPU / 电量
    };
    return String(text).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
  }
  /**
   * 挑一句台词。条件越具体权重越高（同等 w 下“周五下午”比泛泛的一句更容易被选中）；最近说过的尽量不重复。
   * opts: { rng, recent: string[] }
   */
  function candidates(table, ctx, trigger) {
    const lines = Array.isArray(table) ? table : (table && table.lines) || [];
    return lines.filter((l) => matches(l, ctx, trigger));
  }
  function pickLine(table, ctx, trigger, opts = {}) {
    const rng = opts.rng || Math.random;
    let c = candidates(table, ctx, trigger);
    if (!c.length) return null;
    const recent = opts.recent || [];
    const fresh = c.filter((l) => !recent.includes(l.t));
    if (fresh.length) c = fresh;
    const ws = c.map((l) => (l.w == null ? 1 : l.w) * (1 + 0.6 * specificity(l)));
    let sum = ws.reduce((a, b) => a + b, 0), r = rng() * sum;
    for (let i = 0; i < c.length; i++) { r -= ws[i]; if (r <= 0) return { text: fill(c[i].t, ctx), raw: c[i].t, line: c[i] }; }
    const l = c[c.length - 1];
    return { text: fill(l.t, ctx), raw: l.t, line: l };
  }

  // ---------- 每个模式的动作权重 ----------
  const WEIGHTS = {
    work: { stretch: 2.4, chin: 3, salute: 2.2, sideEye: 3, scratch: 1.6, shrug: 1.4, thumb: 1.2, tiltSmile: 1, slap: 1, squat: 0.5, mabu: 0.5, point: 0.5, laugh: 0.5, wave: 0.6, shock: 0.5, angry: 0.3 },
    moyu: { shh: 3, lookout: 3.2, laugh: 2.4, selfie: 2.6, pose: 1.2, tiltSmile: 1.5, thumb: 1.4, squat: 0.8, chin: 1, mabu: 0.6, wave: 0.6, sideEye: 0.6 },
    off: { laugh: 3.4, runFall: 2.4, stretch: 2.4, squat: 2.4, mabu: 1.5, wave: 1.2, tiltSmile: 1.2, selfie: 1, pose: 1, shrug: 1, scratch: 1, slap: 0.5, angry: 0.3, sideEye: 0.8, thumb: 0.8 },
  };
  const WALK_MUL = { work: 0.4, moyu: 0.7, off: 1.2 };
  const NAP_MUL = { work: 0.6, moyu: 0.3, off: 1.4 };
  // 各活跃度下“闲着时自己冒一句”的概率（每次进入发呆时掷一次）
  const CHAT_CHANCE = { adhd: 0.38, full: 0.3, normal: 0.22, light: 0.14, none: 0.07 };

  // ---------- 下班倒计时 ----------
  /** 离下班 ≤30 分钟进入倒计时；最后 60 秒出大数字。非上班时段（休息日 / 假日 / 午休 / 下班后）一律 none */
  function countdown(ctx) {
    if (!ctx || (ctx.mode !== 'work' && ctx.mode !== 'moyu') || ctx.leftSec == null) return { phase: 'none' };
    const sec = ctx.leftSec;
    if (sec <= 0) return { phase: 'none' };
    if (sec <= 60) return { phase: 'final', sec: Math.ceil(sec) };
    if (sec <= 1800) return { phase: 'last30', min: Math.ceil(sec / 60), gap: countdownGap(sec) };
    return { phase: 'none' };
  }
  /** 倒计时阶段里，两次“看表 / 收拾东西”之间隔多少秒：越近越勤 */
  function countdownGap(sec) {
    if (sec > 1200) return 180;
    if (sec > 600) return 110;
    if (sec > 300) return 70;
    return 40;
  }

  // ---------- 休息计时 ----------
  const REST_OPTIONS = [0, 1, 3, 5, 10, 30];
  /** minutes<=0 表示关闭 */
  function restDue(lastActive, now, minutes) {
    if (!(minutes > 0)) return false;
    return now - lastActive >= minutes * 60000;
  }
  /** 小状态机：poke() 记录互动；tick() 返回 'rest' 表示该睡了（只返回一次）；wake() 醒来重新计时 */
  function createRest(now = Date.now()) {
    const st = { last: now, resting: false };
    return {
      get resting() { return st.resting; },
      get last() { return st.last; },
      poke(t = Date.now()) { st.last = t; },
      tick(t, minutes, busy) {
        if (st.resting) return null;
        if (busy) { return null; }
        if (restDue(st.last, t, minutes)) { st.resting = true; return 'rest'; }
        return null;
      },
      wake(t = Date.now()) { const was = st.resting; st.resting = false; st.last = t; return was; },
      idleMs(t) { return t - st.last; },
    };
  }

  return { MODE_LABEL, MODE_SHORT, dayPart, detect, context, matches, pickLine, candidates, fill, fmtMin, WEIGHTS, WALK_MUL, NAP_MUL, CHAT_CHANCE, REST_OPTIONS, restDue, createRest, countdown, countdownGap };
});
