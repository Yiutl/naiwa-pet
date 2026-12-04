// 纯函数：多显示器坐标 / 夹取 / DIP 换算（可单测，不依赖 electron）
'use strict';

const rectOf = (r) => ({ x: r.x, y: r.y, width: r.width, height: r.height });
const contains = (r, p) => p.x >= r.x && p.x < r.x + r.width && p.y >= r.y && p.y < r.y + r.height;
function distToRect(r, p) {
  const dx = Math.max(r.x - p.x, 0, p.x - (r.x + r.width - 1));
  const dy = Math.max(r.y - p.y, 0, p.y - (r.y + r.height - 1));
  return Math.hypot(dx, dy);
}

/** 离点最近的显示器（点在里面则就是它） */
function nearestDisplay(displays, p) {
  if (!displays || !displays.length) return null;
  let best = displays[0], bd = Infinity;
  for (const d of displays) {
    const r = d.bounds || d.workArea;
    if (contains(r, p)) return d;
    const dd = distToRect(r, p);
    if (dd < bd) { bd = dd; best = d; }
  }
  return best;
}

/** 所有工作区的外接矩形 */
function unionRect(rects) {
  if (!rects.length) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const r of rects) { x0 = Math.min(x0, r.x); y0 = Math.min(y0, r.y); x1 = Math.max(x1, r.x + r.width); y1 = Math.max(y1, r.y + r.height); }
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

/**
 * 把桌宠窗口夹回到“某个显示器的工作区”里，保证身体（锚点）可见。
 * size: 窗口 DIP 尺寸；anchor: 身体可见区在窗口内的矩形 {x,y,width,height}（比如精灵脚底附近）
 * 规则：取锚点中心最近的显示器工作区，要求锚点矩形完全落在该工作区内（允许窗口其余透明部分出屏）。
 * free=true 时（吃文件从屏幕边走进来）只要求窗口和所有显示器并集有交集。
 */
function clampPetPosition(pos, size, displays, anchor, free = false) {
  const was = displays.map((d) => d.workArea || d.bounds);
  if (!was.length) return { x: Math.round(pos.x), y: Math.round(pos.y) };
  let x = pos.x, y = pos.y;
  if (free) {
    const u = unionRect(was);
    x = Math.min(Math.max(x, u.x - size.width + 1), u.x + u.width - 1);
    y = Math.min(Math.max(y, u.y - size.height + 1), u.y + u.height - 1);
    return { x: Math.round(x), y: Math.round(y) };
  }
  const a = anchor || { x: 0, y: 0, width: size.width, height: size.height };
  const c = { x: x + a.x + a.width / 2, y: y + a.y + a.height / 2 };
  const idx = displays.indexOf(nearestDisplay(displays.map((dd) => ({ bounds: dd.workArea || dd.bounds, src: dd })), c).src);
  const disp = displays[idx] || displays[0];
  const wa = disp.workArea || disp.bounds;
  const minX = wa.x - a.x, maxX = wa.x + wa.width - a.x - a.width;
  const minY = wa.y - a.y, maxY = wa.y + wa.height - a.y - a.height;
  x = maxX < minX ? (minX + maxX) / 2 : Math.min(Math.max(x, minX), maxX);
  y = maxY < minY ? (minY + maxY) / 2 : Math.min(Math.max(y, minY), maxY);
  // 窗口底边不超出这块屏幕的物理底边（超出时 Linux/X11 在小数缩放下会把窗口量成大 1px；脚本来就离窗口底边有余量）
  if (disp.bounds) {
    const by = disp.bounds.y + disp.bounds.height - size.height;
    if (y > by && by + a.y >= wa.y) return { x: Math.round(x), y: Math.floor(by) };
  }
  return { x: Math.round(x), y: Math.round(y) };
}

/**
 * 把 DIP 坐标吸附到“物理像素整格”上：x*scaleFactor 为整数时，Chromium/Windows 换算物理矩形不会多出 1px。
 * 例：125% → 4 DIP 一格；150% → 2 DIP 一格；175% → 4；100%/200% → 1。
 */
function deviceGridStep(sf) {
  sf = sf || 1;
  for (let n = 1; n <= 8; n++) if (Math.abs(n * sf - Math.round(n * sf)) < 1e-6) return n;
  return 1;
}
function snapToDeviceGrid(p, sf) {
  const n = deviceGridStep(sf);
  return { x: Math.round(p.x / n) * n, y: Math.round(p.y / n) * n };
}

/** 固定 DIP 尺寸的 bounds（每次移动都带上明确宽高，避免 Electron 跨 DPI 移动时窗口变大） */
function fixedBounds(pos, size) {
  return { x: Math.round(pos.x), y: Math.round(pos.y), width: Math.round(size.width), height: Math.round(size.height) };
}
function sizeDrifted(bounds, size, tol = 0) {
  return Math.abs(bounds.width - size.width) > tol || Math.abs(bounds.height - size.height) > tol;
}

/**
 * 物理像素 → DIP（Windows 上优先用 electron screen.screenToDipPoint；这是后备实现）
 * displays 需要带 bounds(DIP) 和 scaleFactor；可选 nativeOrigin(物理像素原点)。
 * 没有 nativeOrigin 时，按 Windows 的排布规则近似：主屏原点 (0,0)，其余屏物理原点 ≈ DIP 原点 × 该屏 scaleFactor。
 */
function physicalRectOf(d) {
  const sf = d.scaleFactor || 1;
  const o = d.nativeOrigin || { x: Math.round(d.bounds.x * sf), y: Math.round(d.bounds.y * sf) };
  return { x: o.x, y: o.y, width: Math.round(d.bounds.width * sf), height: Math.round(d.bounds.height * sf) };
}
function physToDipPoint(p, displays) {
  let best = null, bd = Infinity;
  for (const d of displays) {
    const pr = physicalRectOf(d);
    if (contains(pr, p)) { best = d; bd = 0; break; }
    const dd = distToRect(pr, p);
    if (dd < bd) { bd = dd; best = d; }
  }
  if (!best) return { x: p.x, y: p.y };
  const pr = physicalRectOf(best), sf = best.scaleFactor || 1;
  return { x: best.bounds.x + (p.x - pr.x) / sf, y: best.bounds.y + (p.y - pr.y) / sf };
}
function physToDipRect(r, displays, toDip = (p) => physToDipPoint(p, displays)) {
  const a = toDip({ x: r.x, y: r.y });
  const b = toDip({ x: r.x + r.width, y: r.y + r.height });
  return { x: a.x, y: a.y, width: b.x - a.x, height: b.y - a.y };
}


/** 奶家人 guest 条状窗口：工作区全宽，底边和桌宠窗口底边对齐（脚底线在条里同一高度） */
const GUEST_BASE_H = 520;      // 1x 时条高（DIP）：西格玛举手撑到 ~430 + 头顶气泡
function guestStrip(petBounds, workArea, k) {
  const h = Math.round(GUEST_BASE_H * (k || 1));
  return { x: workArea.x, y: petBounds.y + petBounds.height - h, width: workArea.width, height: h };
}

/** 文件图标在屏幕左半还是右半 → 奶蛙从哪边进来；靠边没空间时换边 */
function chooseSide(iconRect, workArea, petReach = 300) {
  const cx = iconRect.x + iconRect.width / 2;
  let side = cx < workArea.x + workArea.width / 2 ? 'left' : 'right';
  if (side === 'left' && iconRect.x - workArea.x < petReach * 0.6) side = 'right';
  if (side === 'right' && workArea.x + workArea.width - (iconRect.x + iconRect.width) < petReach * 0.6) side = 'left';
  // 两边都不够（超窄屏）：回到按屏幕中线
  if (iconRect.x - workArea.x < petReach * 0.6 && workArea.x + workArea.width - (iconRect.x + iconRect.width) < petReach * 0.6) {
    side = cx < workArea.x + workArea.width / 2 ? 'left' : 'right';
  }
  return side;
}

module.exports = { guestStrip, GUEST_BASE_H, deviceGridStep, snapToDeviceGrid, nearestDisplay, unionRect, clampPetPosition, fixedBounds, sizeDrifted, physToDipPoint, physToDipRect, physicalRectOf, chooseSide, contains, rectOf };
