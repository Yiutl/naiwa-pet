// 2.0 R1：拖文件接收区（纯状态机，可单测）。
// Windows 上奶蛙窗口平时是点穿的，拖着文件过来时收不到 mousemove，所以主进程轮询光标：进了身体附近就让窗口能接收拖放。
// 1.4 起的老问题：光标只是普通地停在身体旁边的透明角落时，这一块也被设成“可点”，挡住了下面窗口的点击。
// 修法：渲染进程在透明处收到普通 mousemove（拖文件时不会有）就报一声 → 这次进区作废，直到光标离开接收区再重新判断。
'use strict';
function create() { return { hot: false, suppressed: false }; }
/** 每次轮询：inside = 光标在接收区里。返回 'enable' | 'disable' | null */
function tick(st, inside) {
  if (!inside) { st.suppressed = false; if (st.hot) { st.hot = false; return 'disable'; } return null; }
  if (!st.hot && !st.suppressed) { st.hot = true; return 'enable'; }
  return null;
}
/** 渲染进程说：光标在透明处正常移动（不是在拖文件） */
function plainHover(st) {
  if (!st.hot) return null;
  st.hot = false; st.suppressed = true; return 'disable';
}
/** 接收区：身体矩形外扩 pad */
function inside(c, b, a, pad = 12) {
  return c.x >= b.x + a.x - pad && c.x <= b.x + a.x + a.width + pad && c.y >= b.y + a.y - pad && c.y <= b.y + a.y + a.height + pad;
}
module.exports = { create, tick, plainHover, inside };
