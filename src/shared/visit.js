/* 奶蛙桌宠 · 串门：谁来、什么时候来（纯函数，可单测） */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NaiwaVisit = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const KINDS = ['pig', 'couple', 'sigma'];                       // pig=奶猪；couple=奶猪+奶桃；sigma=西格玛
  const KIND_LABEL = { pig: '奶猪', couple: '奶猪和奶桃', sigma: '西格玛奶蛙' };
  const KIND_CHARS = { pig: ['naizhu'], couple: ['naizhu', 'naitao'], sigma: ['sigma'] };
  /** 亲密度 → 各组合的权重。西格玛主要在 <30 来；奶猪、奶桃（和奶猪一起）亲密度越高越常来。 */
  function weights(value) {
    const v = Math.max(0, Math.min(100, Number(value) || 0));
    return {
      pig: 2 + v / 25,
      couple: v < 30 ? 0.3 : 0.5 + (v - 30) / 25,
      sigma: v < 30 ? 5 : v < 60 ? 0.6 : 0.15,
    };
  }
  function pickKind(value, rng = Math.random, avail = KINDS) {
    const w = weights(value); const ks = avail.filter((k) => w[k] > 0);
    if (!ks.length) return null;
    let sum = 0; for (const k of ks) sum += w[k];
    let r = rng() * sum;
    for (const k of ks) { r -= w[k]; if (r <= 0) return k; }
    return ks[ks.length - 1];
  }
  /** 串门间隔（秒区间），跟着“活跃度”走；亲密度高一点来得勤一点 */
  const GAP_S = { adhd: [90, 180], full: [180, 360], normal: [360, 840], light: [900, 1800], none: [2700, 5400] };
  function nextDelayMs(freq, value, rng = Math.random) {
    const g = GAP_S[freq] || GAP_S.normal;
    const mul = 1.15 - Math.max(0, Math.min(100, value || 0)) / 100 * 0.35;     // 0→1.15，100→0.8
    return Math.round((g[0] + (g[1] - g[0]) * rng()) * mul * 1000);
  }
  /** 能不能现在来：开关开着、没人在串门、奶蛙闲着 */
  function canStart(c) { return !!(c.enabled && !c.visiting && c.idleish && !c.hidden && !c.eatMode && !c.resting); }
  return { KINDS, KIND_LABEL, KIND_CHARS, GAP_S, weights, pickKind, nextDelayMs, canStart };
});
