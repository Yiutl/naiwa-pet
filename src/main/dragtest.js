// 开发用：NAIWA_DRAGTEST=1 时，模拟几百步拖拽 / 跨屏移动，检查窗口尺寸是否始终不变、是否一直在屏幕上
const { app } = require('electron');
const G = require('./geometry');
function wait(ms) { return new Promise((r) => setTimeout(r, ms)); }
async function run({ getPet, placePet, petSize, settlePet, screen }) {
  await wait(4000);
  const pet = getPet();
  const { w, h } = petSize();
  const displays = screen.getAllDisplays();
  console.log('[dragtest] displays', JSON.stringify(displays.map((d) => ({ id: d.id, bounds: d.bounds, workArea: d.workArea, sf: d.scaleFactor }))));
  const u = G.unionRect(displays.map((d) => d.bounds));
  let drift = 0, off = 0, steps = 0, maxD = 0;
  const check = (b, tag) => {
    steps++;
    maxD = Math.max(maxD, Math.abs(b.width - w), Math.abs(b.height - h));
    if (b.width !== w || b.height !== h) { drift++; if (drift < 5) console.log('[dragtest] DRIFT', tag, JSON.stringify(b)); }
    const kk = w / 420; const a = { x: b.x + 140 * kk, y: b.y + 280 * kk, width: 140 * kk, height: 190 * kk };   // 锚点跟着缩放档位走（和 main.petAnchor 一致）
    const vis = displays.some((d) => G.contains(d.workArea, { x: a.x + a.width / 2, y: a.y + a.height / 2 }));
    if (!vis) { off++; if (off < 5) console.log('[dragtest] OFFSCREEN', tag, JSON.stringify(b)); }
  };
  // 1) 来回拖 400 步（包括甩出屏幕外的目标点）
  for (let i = 0; i < 400; i++) {
    const t = i / 400;
    const x = u.x - 600 + (u.width + 1200) * (0.5 + 0.5 * Math.sin(t * Math.PI * 6));
    const y = u.y - 500 + (u.height + 1000) * (0.5 + 0.5 * Math.cos(t * Math.PI * 4));
    check(placePet(x, y), 'drag' + i);
    if (i % 20 === 0) await wait(16);
  }
  // 2) 小步慢拖 300 步（模拟真实鼠标 1~3px 增量，最容易出现累计放大）
  let b = pet.getBounds();
  for (let i = 0; i < 300; i++) { b = placePet(b.x + ((i % 7) - 2), b.y + ((i % 5) - 2)); check(b, 'nudge' + i); }
  // 3) 每块屏幕中心跳一次 + 屏幕外很远的点（找回）
  for (const d of displays) { check(placePet(d.workArea.x + d.workArea.width / 2 - w / 2, d.workArea.y + d.workArea.height / 2 - h / 2), 'disp' + d.id); await wait(50); }
  check(placePet(u.x + u.width + 5000, u.y - 5000), 'far');
  settlePet('dragtest');
  await wait(300);
  check(pet.getBounds(), 'final');
  console.log(`[dragtest] RESULT steps=${steps} size=${w}x${h} drift=${drift} maxDelta=${maxD}px offscreen=${off} final=${JSON.stringify(pet.getBounds())}`);
  app.exit(maxD > 1 || off ? 3 : 0);
}
module.exports = { run };
