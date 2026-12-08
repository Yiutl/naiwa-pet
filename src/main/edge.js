// 1.7.0 贴边隐藏：纯几何（主进程用，单元测试直接测）
// 坐标一律是屏幕 DIP；k = 设置里的大小。奶蛙身体在窗口里的矩形 = 待机姿势的外框（舞台 108..251 × 71..329，窗口里再偏 30 / 140）
const BODY = { x: 138, y: 211, w: 143, h: 258 };
const SIDES = ['left', 'right', 'top'];          // 不做底边
const SNAP = 16;                                 // 松手时身体离边 ≤ 这么多就算“贴边”
const VIS = { hidden: { lr: 0.24, top: 0.2 }, peek: { lr: 0.62, top: 0.5 } };

function body(k) { return { x: BODY.x * k, y: BODY.y * k, w: BODY.w * k, h: BODY.h * k }; }
/** 窗口在 (x,y) 时身体的屏幕矩形 */
function bodyRect(x, y, k) { const b = body(k); return { x: x + b.x, y: y + b.y, w: b.w, h: b.h }; }

/** 松手位置 → 贴哪条边（null = 不贴）。cursor 可选：鼠标顶到屏幕边也算 */
function detectEdge(win, wa, k, cursor) {
  const r = bodyRect(win.x, win.y, k), th = SNAP * Math.max(1, k);
  const d = {
    left: r.x - wa.x,
    right: wa.x + wa.width - (r.x + r.w),
    top: r.y - wa.y,
  };
  if (cursor) {
    if (cursor.x <= wa.x + 3) d.left = Math.min(d.left, 0);
    if (cursor.x >= wa.x + wa.width - 4) d.right = Math.min(d.right, 0);
    if (cursor.y <= wa.y + 3) d.top = Math.min(d.top, 0);
  }
  let best = null;
  for (const s of SIDES) if (d[s] <= th && (best === null || d[s] < d[best])) best = s;
  return best;
}
/** 沿边方向的位置：左右边记窗口 y，上边记窗口 x */
function alongOf(side, win) { return side === 'top' ? win.x : win.y; }
function visPx(side, phase, k) {
  const b = body(k), v = VIS[phase] || VIS.hidden;
  return side === 'top' ? Math.round(b.h * v.top) : Math.round(b.w * v.lr);
}
/** 贴边状态下窗口应该在哪（phase = hidden | peek） */
function edgeBounds(side, along, wa, k, phase = 'hidden') {
  const b = body(k), vis = visPx(side, phase, k);
  if (side === 'left' || side === 'right') {
    const x = side === 'left' ? wa.x + vis - (b.x + b.w) : wa.x + wa.width - vis - b.x;
    const y = Math.max(wa.y - b.y, Math.min(wa.y + wa.height - b.y - b.h, along));
    return { x: Math.round(x), y: Math.round(y) };
  }
  // 上边：渲染进程把奶蛙倒过来（头朝下），露出来的是头顶那一截
  const x = Math.max(wa.x - b.x, Math.min(wa.x + wa.width - b.x - b.w, along));
  return { x: Math.round(x), y: Math.round(wa.y + vis - (b.y + b.h)) };
}
/** 屏幕上看得见的那一截身体 */
function visibleRect(win, wa, k) {
  const r = bodyRect(win.x, win.y, k);
  const x0 = Math.max(r.x, wa.x), y0 = Math.max(r.y, wa.y), x1 = Math.min(r.x + r.w, wa.x + wa.width), y1 = Math.min(r.y + r.h, wa.y + wa.height);
  return { x: x0, y: y0, w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0) };
}
/** 光标是否“靠近”露出来的那一截（pad = 感应距离） */
function near(cur, rect, pad) {
  return cur.x >= rect.x - pad && cur.x <= rect.x + rect.w + pad && cur.y >= rect.y - pad && cur.y <= rect.y + rect.h + pad;
}
/** 状态机一步：返回 { phase, changed }。lastNear 由调用方保存（ms） */
function step(state, isNear, now, opts = {}) {
  const retractMs = opts.retractMs ?? 1500;
  if (isNear) { state.lastNear = now; if (state.phase !== 'peek') { state.phase = 'peek'; return true; } return false; }
  if (state.phase === 'peek' && now - (state.lastNear || 0) > retractMs) { state.phase = 'hidden'; return true; }
  return false;
}
/** 存下来的贴边状态是否还能用（显示器还在） */
function validSaved(e) { return !!(e && SIDES.includes(e.side) && Number.isFinite(e.along) && e.wa && Number.isFinite(e.wa.x)); }

module.exports = { BODY, SIDES, SNAP, VIS, body, bodyRect, detectEdge, alongOf, visPx, edgeBounds, visibleRect, near, step, validSaved };
