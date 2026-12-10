// 2.0 舞台模式（内存方案 1）：有客人来时，桌宠窗口临时变成“当前屏工作区全宽 × 一条”的大窗口，
// 奶蛙本体画在里面的 off 位置，客人画在同一个窗口里 —— 不再单开一个渲染进程。只管单块屏幕。
'use strict';
const GUEST_BASE_H = 520;

/** 舞台矩形：工作区全宽，底边对齐奶蛙窗口底边，高度够放下（放大后的）客人和奶蛙 */
function stageRect(petB, wa, k, gk) {
  const h = Math.max(petB.height, Math.round(GUEST_BASE_H * (k || 1) * Math.max(1, gk || 1)));
  return { x: wa.x, y: petB.y + petB.height - h, width: wa.width, height: h };
}
/** 奶蛙在舞台里的位置：左右最多露出去 30%，上下不出舞台 */
function clampOff(off, rect, size) {
  const x = Math.max(-size.w * 0.3, Math.min(rect.width - size.w * 0.7, off.x));
  const y = Math.max(0, Math.min(rect.height - size.h, off.y));
  return { x: Math.round(x), y: Math.round(y) };
}
/** 能不能进舞台模式 */
function canStage(s) { return !!(s.visible && !s.edge && !s.dragging && !s.eating && !s.shot); }
module.exports = { stageRect, clampOff, canStage, GUEST_BASE_H };
