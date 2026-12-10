/* 奶蛙桌宠 · 2.1 衣服贴合：按每一格精灵的像素算出“身体 / 肚皮 / 手脚”，西装、背心直接给身体换色（保留明暗），
 * 人字拖按脚的位置画；帽子按每一格量出来的头顶高度和头宽来放。纯函数（只吃 RGBA 数组），渲染进程和测试共用。
 * 坐标：U / V = 以两眼中点为原点、眼距为 1 的局部坐标（U 沿两眼连线，V 垂直向下 = 往身体方向）。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NaiwaOutfitFit = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const NONE = 0, YELLOW = 1, CREAM = 2, OLIVE = 3;
  /** 奶蛙配色分类：黄身体 / 奶白肚皮 / 橄榄色手脚 / 其它（眼睛、嘴、描边） */
  function classify(r, g, b) {
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    if (mx < 40) return NONE;
    const s = (mx - mn) / mx, v = mx / 255;
    if (!(r >= g && g >= b)) return NONE;
    if (v < 0.70 && s > 0.3) return OLIVE;          // 手脚（偏暗的橄榄 / 棕）；身体边缘的暗部也会落进来 → paintBody 再按“成块”筛
    if (v > 0.62 && (s < 0.42 || b > 0.44 * r)) return CREAM;   // 奶白肚皮（背光的下半个肚皮偏粉，饱和度高一点，但蓝分量明显比黄身体多）
    if (s >= 0.42) return YELLOW;
    return NONE;
  }
  /** 一格的分类图：先逐像素分类，再把“零散的暗像素”（身体轮廓的暗边）改回身体，只有成块的才算手脚 */
  function classMap(src, W, H) {
    const cls = new Uint8Array(W * H), cand = new Uint8Array(W * H);
    for (let p = 0, i = 0; p < W * H; p++, i += 4) {
      if (src[i + 3] < 8) continue;
      const c = classify(src[i], src[i + 1], src[i + 2]); cls[p] = c; if (c === OLIVE) cand[p] = 1;
    }
    const box = (m, R, thr, frac) => {   // 积分图 (2R+1)² 窗口里 m 的比例 ≥ thr（frac：直接给比例）
      const I = new Uint32Array((W + 1) * (H + 1));
      for (let y = 0; y < H; y++) { let row = 0; for (let x = 0; x < W; x++) { row += m[y * W + x]; I[(y + 1) * (W + 1) + x + 1] = I[y * (W + 1) + x + 1] + row; } }
      const out = frac ? new Float32Array(W * H) : new Uint8Array(W * H);
      for (let y = 0; y < H; y++) {
        const y0 = Math.max(0, y - R), y1 = Math.min(H, y + R + 1);
        for (let x = 0; x < W; x++) {
          const x0 = Math.max(0, x - R), x1 = Math.min(W, x + R + 1);
          const n = I[y1 * (W + 1) + x1] - I[y0 * (W + 1) + x1] - I[y1 * (W + 1) + x0] + I[y0 * (W + 1) + x0];
          if (frac) out[y * W + x] = n / ((y1 - y0) * (x1 - x0)); else if (n >= thr * (y1 - y0) * (x1 - x0)) out[y * W + x] = 1;
        }
      }
      return out;
    };
    const R = Math.max(2, Math.round(Math.min(W, H) / 120));
    const core = box(cand, R, 0.6), near = box(core, R, 1e-9);
    for (let p = 0; p < W * H; p++) if (cls[p] === OLIVE && !near[p]) cls[p] = YELLOW;
    const cream = new Uint8Array(W * H); for (let p = 0; p < W * H; p++) if (cls[p] === CREAM) cream[p] = 1;
    cls.cream = box(cream, R * 2, 0, true);   // 肚皮的“软边”：窗口里奶白的比例（背心沿着肚皮的椭圆走，边缘自然过渡）
    return cls;
  }
  const BODY = new Set(['suit', 'laoguang']);
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  // 西装：头（含两腮）留黄色，领口以下全是外套；V > 5.3 是腿 → 裤子
  function suitMask(U, V) {
    const e = Math.sqrt((U / 1.6) ** 2 + ((V - 0.2) / 0.95) ** 2);
    return clamp((e - 1) / 0.05, 0, 1);
  }
  // 白背心：U 形领口 + 两根肩带 + 袖窿（手臂留黄色），下摆在 V = 5.0
  function tankMask(U, V, cls, soft, profile) {
    const a = Math.abs(U), sm = (x, w) => clamp(x / w, 0, 1);
    if (V > 5.75 || V < 1.0) return 0;
    const hem = sm(5.75 - V, 0.08);
    const eb = Math.hypot(U / 1.4, (V - 3.6) / 1.95);
    const belly = Math.max(clamp(soft * 2.2, 0, 1), sm(1 - eb, 0.06));          // 肚皮（奶白那块的软边 ∪ 站姿下肚子的椭圆：背光的下半个肚皮偏黄）
    if (profile) return belly * hem;                                              // 侧身：只看得到肚皮这一面
    let top = 0;
    if (V < 1.45) top = sm(a - 0.42, 0.04) * sm(0.66 - a, 0.04) * sm(V - 1.0, 0.04);                 // 两根肩带
    else if (V < 2.6) {
      const w = 0.66 + (V - 1.45) * 0.45;
      top = sm(w - a, 0.1) * (a < 0.42 ? sm(V - (1.45 + 0.35 * (1 - (a / 0.42) ** 2)), 0.05) : 1);    // 胸口 + U 领
    }
    return Math.max(belly, top) * hem;
  }
  /**
   * 给一格精灵做衣服层。src = RGBA（W×H），g = { mx, my, ux, uy, d }（格内像素坐标，d = 眼距像素）
   * 返回 { data（RGBA，和 src 同尺寸，没衣服的地方透明）, box: [x0,y0,x1,y1] | null, feet: [{x0,x1,y0,y1}] }
   */
  function paintBody(src, W, H, g, id) {
    const out = new Uint8ClampedArray(W * H * 4);
    const cm = classMap(src, W, H);
    const nx = -g.uy, ny = g.ux;             // 垂直于两眼连线、朝下
    let bx0 = W, by0 = H, bx1 = -1, by1 = -1;
    const feet = [];
    const fp = [];
    const suit = id === 'suit', tank = id === 'laoguang', flip = id === 'laoguang';
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4, al = src[i + 3];
        if (al < 8) continue;
        const r = src[i], gg = src[i + 1], b = src[i + 2];
        const cls = cm[y * W + x];
        const dx = x - g.mx, dy = y - g.my;
        const U = (dx * g.ux + dy * g.uy) / g.d, V = (dx * nx + dy * ny) / g.d;
        if (cls === OLIVE) { if (flip && V > 5.5) fp.push(x, y, U); continue; }
        if (cls !== YELLOW && cls !== CREAM) continue;
        const m = suit ? suitMask(U, V) : tank ? tankMask(U, V, cls, cm.cream[y * W + x], g.side != null) : 0;
        if (m <= 0) continue;
        const lum = 0.3 * r + 0.59 * gg + 0.11 * b, shade = clamp(lum / (cls === CREAM ? 222 : 196), 0.35, 1.25);
        let cr, cg, cb;
        if (suit) {
          const base = V > 5.3 ? [44, 45, 54] : [50, 61, 92];
          const hi = Math.max(0, shade - 1) * 0.5;
          cr = base[0] * shade + 255 * hi; cg = base[1] * shade + 255 * hi; cb = base[2] * shade + 255 * hi;
        } else {
          const t = Math.pow(shade, 0.8);
          cr = 248 * t; cg = 246 * t; cb = 238 * t;
        }
        out[i] = cr; out[i + 1] = cg; out[i + 2] = cb; out[i + 3] = al * m;
        if (x < bx0) bx0 = x; if (y < by0) by0 = y; if (x > bx1) bx1 = x; if (y > by1) by1 = y;
      }
    }
    if (fp.length) {   // 脚：按 U 分左右两团（侧身时可能只有一团）
      let sum = 0; for (let j = 2; j < fp.length; j += 3) sum += fp[j];
      const uc = sum / (fp.length / 3);
      for (const side of [-1, 1]) {
        let x0 = W, x1 = -1, y0 = H, y1 = -1, n = 0;
        for (let j = 0; j < fp.length; j += 3) {
          if ((fp[j + 2] - uc) * side < 0) continue;
          const x = fp[j], y = fp[j + 1]; n++;
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
        if (n > g.d * g.d * 0.08) feet.push({ x0, x1, y0, y1 });
      }
      if (feet.length === 2 && feet[0].x1 >= feet[1].x0 && feet[1].x1 >= feet[0].x0 && Math.abs(feet[0].x0 - feet[1].x0) < g.d * 0.3) feet.pop();
    }
    return { data: out, box: bx1 >= 0 ? [bx0, by0, bx1 + 1, by1 + 1] : null, feet };
  }
  /** 头的几何：从两眼中点沿 -V 找头顶、沿 ±U 找头宽（都用眼距做单位）。alpha 只看 A 通道 */
  function headGeo(src, W, H, g) {
    const A = (x, y) => { x = Math.round(x); y = Math.round(y); return x < 0 || y < 0 || x >= W || y >= H ? 0 : src[(y * W + x) * 4 + 3]; };
    const nx = -g.uy, ny = g.ux;
    const scan = (dx, dy, max) => { let miss = 0, last = 0; for (let t = 0; t <= max; t += 0.02) { if (A(g.mx + dx * t * g.d, g.my + dy * t * g.d) > 96) { last = t; miss = 0; } else if (++miss > 3 && t > 0.2) break; } return last; };
    const crown = scan(-nx, -ny, 2.5);
    const l = scan(-g.ux, -g.uy, 2.5), r = scan(g.ux, g.uy, 2.5);
    return { crown, half: (l + r) / 2, l, r };
  }
  // 帽子的设计尺寸（drawHat 的局部坐标：眼距 33；idle 头顶在眼睛上方 0.57 眼距，眼线处头宽一半 0.76 眼距——眼睛长在头两侧）
  const DESIGN = { crown: 0.57, half: 0.76 };
  /** 由量出来的头几何得到帽子的位移 / 缩放（局部单位，眼距 = 33）；量歪了（遮挡 / 贴边）就退回设计值 */
  function hatFit(geo) {
    if (!geo) return { dy: 0, sx: 1 };
    const crown = geo.crown > 0.3 && geo.crown < 1.2 ? clamp(geo.crown, DESIGN.crown - 0.15, DESIGN.crown + 0.22) : DESIGN.crown;   // 头顶上方连着手 / 单杠时量出来会偏高 → 限幅
    const half = geo.half > 0.55 && geo.half < 1.2 ? geo.half : DESIGN.half;
    return { dy: -(crown - DESIGN.crown) * 33, sx: clamp(half / DESIGN.half, 0.82, 1.25) };
  }
  return { NONE, YELLOW, CREAM, OLIVE, BODY, classify, classMap, suitMask, tankMask, paintBody, headGeo, hatFit, DESIGN };
});
