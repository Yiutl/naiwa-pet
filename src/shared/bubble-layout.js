/* 奶蛙桌宠 · 1.7.0 气泡避让：几只气泡同时出现时互相不叠，也不压住固定障碍（奶蛙自己的气泡）
 * items: [{ x, y, w, h, hx, born }]（x/y = 想放的位置，hx = 尾巴要指的头顶 x）→ 原地改 x / y，挪过的标 moved
 * 规则：先出现的气泡（born 小）不动；后来的先往上让，顶到天花板就往旁边让（朝远离障碍的方向）。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NaiwaBubbleLayout = api;
})(typeof self !== 'undefined' ? self : this, function () {
  function hit(a, b, gap) { return a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap; }
  function clampX(it, o) { it.x = Math.max(o.pad, Math.min(o.width - it.w - o.pad, it.x)); }
  function layout(items, fixed, opts) {
    const o = { width: 800, height: 520, gap: 6, pad: 4, ...(opts || {}) };
    const placed = (fixed || []).filter(Boolean).map((r) => ({ ...r }));
    items.sort((a, b) => (a.born || 0) - (b.born || 0));
    for (const it of items) {
      clampX(it, o); it.y = Math.max(o.pad, it.y);
      const x0 = it.x, y0 = it.y;
      for (let n = 0; n < 12; n++) {
        const ob = placed.find((p) => hit(it, p, o.gap));
        if (!ob) break;
        const up = ob.y - it.h - o.gap;
        if (up >= o.pad) { it.y = Math.min(it.y, up); continue; }
        // 上面没地方了：横向让开（往尾巴所在的那一侧）
        it.y = y0;
        const left = ob.x - it.w - o.gap, right = ob.x + ob.w + o.gap;
        const goLeft = it.hx < ob.x + ob.w / 2 ? left >= o.pad : !(right + it.w <= o.width - o.pad);
        it.x = goLeft ? left : right; clampX(it, o);
        if (hit(it, ob, o.gap)) { it.x = goLeft ? right : left; clampX(it, o); }
      }
      it.moved = Math.abs(it.x - x0) > 0.5 || Math.abs(it.y - y0) > 0.5;
      placed.push(it);
    }
    return items;
  }
  function overlaps(rects, gap = 0) {
    let n = 0;
    for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) if (hit(rects[i], rects[j], gap)) n++;
    return n;
  }
  return { layout, overlaps };
});
