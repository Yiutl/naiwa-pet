/* 奶蛙桌宠 · 2.0 饱食度（纯函数，可单测）
 * 0–100，按墙钟每小时 −4（关着程序也会饿，最多饿到 0）；投喂按食物加；95 以上不吃（嘴硬：「饱了。」） */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NaiwaSatiety = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const MIN = 0, MAX = 100, DEFAULT = 70, PER_HOUR = 4, FULL = 95;
  const FOODS = { bottle: 18, cookie: 12, melon: 25 };
  const FOOD_LABEL = { bottle: '奶瓶', cookie: '饼干', melon: '西瓜' };
  /** 档位：starving <15 / hungry <35 / ok <75 / full */
  const LEVELS = [['starving', 15], ['hungry', 35], ['ok', 75], ['full', Infinity]];
  const LEVEL_LABEL = { starving: '饿扁了', hungry: '饿了', ok: '还行', full: '饱饱的' };
  const clamp = (v) => Math.max(MIN, Math.min(MAX, Number.isFinite(+v) ? +v : DEFAULT));
  function init(now = 0) { return { value: DEFAULT, last: now }; }
  function normalize(s, now = 0) { if (!s || typeof s !== 'object') return init(now); return { value: clamp(s.value), last: Number(s.last) || now }; }
  /** 按墙钟算现在的饱食度（不改入参）。时钟往回拨时不加不减 */
  function current(s, now) {
    const n = normalize(s, now);
    const h = Math.max(0, (now - n.last) / 3600000);
    return { value: Math.round(clamp(n.value - h * PER_HOUR) * 10) / 10, last: now };
  }
  function level(v) { for (const [n, t] of LEVELS) if (v < t) return n; return 'full'; }
  /** 投喂：返回 { state, gained, refused, level }；太饱就拒绝（状态只结算衰减） */
  function feed(s, food, now) {
    const c = current(s, now);
    const add = FOODS[food] == null ? FOODS.cookie : FOODS[food];
    if (c.value >= FULL) return { state: c, gained: 0, refused: true, level: level(c.value) };
    const v = clamp(c.value + add);
    return { state: { value: v, last: now }, gained: Math.round((v - c.value) * 10) / 10, refused: false, level: level(v) };
  }
  /** 多久之后会饿（小时，<35）；已经饿了返回 0 */
  function hoursUntilHungry(s, now) { const c = current(s, now); return Math.max(0, (c.value - 35) / PER_HOUR); }
  return { MIN, MAX, DEFAULT, PER_HOUR, FULL, FOODS, FOOD_LABEL, LEVELS, LEVEL_LABEL, init, normalize, current, level, feed, hoursUntilHungry };
});
