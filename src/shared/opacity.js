/* 奶蛙桌宠 · 透明度：只在“呈现”时乘上去；命中检测永远看未缩放的精灵 alpha */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NaiwaOpacity = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const MIN = 0.15, HIT_ALPHA = 40;
  function clamp(v) { v = Number(v); if (!Number.isFinite(v) || v <= 0) return 1; return Math.max(MIN, Math.min(1, v)); }
  /** 命中：用精灵本身的 alpha（0–255），与透明度设置无关 */
  function hit(spriteAlpha) { return spriteAlpha >= HIT_ALPHA; }
  return { MIN, HIT_ALPHA, clamp, hit };
});
