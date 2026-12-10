/* 奶蛙桌宠 · 亲密度（0–100，持久化在 settings.affection）。纯函数，可单测。
 * 状态：{ value, last, neglect, day, dayGain }
 * 事件：喂食 / 吃文件 / 摸摸 / 挠痒 / 拍照 / 串门 → 涨；打一拳 → 掉；很久没人理 → 慢慢掉。
 * 钩子：tier(value) = low | mid | high，后续奶蛙行为（台词、动作、串门权重）都读它。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NaiwaAffection = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const DEFAULT = 40, MAX = 100, MIN = 0;
  const DAY_CAP = 15;                       // 每天最多靠互动涨 15 点，防止狂点刷满
  const NEGLECT_AFTER_H = 12, NEGLECT_STEP_H = 12, NEGLECT_MAX = 10;
  const DELTA = { feed: 2, eat: 2, eatBig: 3, pat: 3, tickle: 2, photo: 1, visit: 1, visitJoy: 2, help: 3, intimate: 1, punch: -5, slap: -3, guestFeed: 1, guestPlay: 1, hi5: 1, hug: 2, nuzzle: 1, drink: 1, exercise: 2, pomo: 2 };   // 2.0：客人互动 / 蹭蹭；2.1：听劝喝水 / 起来动 / 完成番茄
  const clamp = (v) => Math.max(MIN, Math.min(MAX, Math.round(Number(v) || 0)));
  function dayKey(ms) { const d = new Date(ms); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; }
  function init() { return { value: DEFAULT, last: 0, neglect: 0, day: '', dayGain: 0 }; }
  function normalize(s) {
    const b = init();
    if (!s || typeof s !== 'object') return b;
    return { value: clamp(s.value == null ? DEFAULT : s.value), last: Number(s.last) || 0, neglect: Math.max(0, Number(s.neglect) || 0), day: String(s.day || ''), dayGain: Math.max(0, Number(s.dayGain) || 0) };
  }
  /** 一次互动。返回新状态（不改入参）。未知事件原样返回。 */
  function apply(state, ev, now) {
    const s = normalize(state);
    const d = DELTA[ev];
    if (d == null) return s;
    const key = dayKey(now);
    if (s.day !== key) { s.day = key; s.dayGain = 0; }
    let delta = d;
    if (delta > 0) delta = Math.min(delta, Math.max(0, DAY_CAP - s.dayGain));
    s.value = clamp(s.value + delta);
    if (delta > 0) s.dayGain += delta;
    s.last = now; s.neglect = 0;           // 任何互动（包括打一拳）都算“有人理”
    return s;
  }
  /** 冷落衰减：距上次互动超过 12 小时后，每 12 小时 −1，一次冷落期最多 −10。 */
  function decay(state, now) {
    const s = normalize(state);
    if (!s.last) { s.last = now; return s; }
    const h = (now - s.last) / 3600000;
    if (h < NEGLECT_AFTER_H) return s;
    const due = Math.min(NEGLECT_MAX, Math.floor((h - NEGLECT_AFTER_H) / NEGLECT_STEP_H) + 1);
    if (due > s.neglect) { s.value = clamp(s.value - (due - s.neglect)); s.neglect = due; }
    return s;
  }
  function tier(v) { v = clamp(v); return v < 30 ? 'low' : v >= 65 ? 'high' : 'mid'; }
  const LABELS = [[15, '看你不顺眼'], [30, '有点疏远'], [50, '普通交情'], [70, '熟了'], [90, '很亲近'], [101, '铁奶']];
  function label(v) { v = clamp(v); for (const [m, t] of LABELS) if (v < m) return t; return LABELS[LABELS.length - 1][1]; }
  return { DEFAULT, MAX, MIN, DAY_CAP, DELTA, clamp, init, normalize, apply, decay, tier, label, dayKey };
});
