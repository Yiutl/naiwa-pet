/* 奶蛙桌宠 · 眼睛锚点（2.0 R4）：把明显不对的格（眼距离群）当成“缺”，再在前后可信格之间插值。纯函数，可单测。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NaiwaEyes = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const TOL = 0.3;   // 眼距偏离本动作中位数超过 30% → 不可信
  const dist = (e) => Math.hypot(e[2] - e[0], e[3] - e[1]);
  function median(v) { const s = v.slice().sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; }
  /** 返回同长度数组：可信格原样，不可信 / 缺的格为 null */
  function sanitize(E, tol = TOL) {
    if (!Array.isArray(E)) return [];
    const ds = E.filter(Boolean).map(dist); const m = median(ds);
    if (!m) return E.map((e) => e || null);
    return E.map((e) => (e && Math.abs(dist(e) - m) <= tol * m ? e : null));
  }
  /** 第 cell 格的眼睛：可信就用；否则在最近的前后可信格之间线性插值，只有一边就用那一边 */
  function at(E, cell) {
    if (!E || !E.length) return null;
    if (E[cell]) return E[cell];
    let l = cell - 1, r = cell + 1;
    while (l >= 0 && !E[l]) l--;
    while (r < E.length && !E[r]) r++;
    const L = l >= 0 ? E[l] : null, R = r < E.length ? E[r] : null;
    if (L && R) { const u = (cell - l) / (r - l); return L.map((v, i) => v + (R[i] - v) * u); }
    return L || R || null;
  }
  return { TOL, dist, median, sanitize, at };
});
