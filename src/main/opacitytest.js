// 回归测试：NAIWA_OPACITYTEST=1。每个透明度下：奶蛙可见（合成后 alpha>0）、命中检测不受透明度影响、能开始拖拽；隐藏 / 再显示后仍然能拖。
const { app } = require('electron');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function run({ getPet, updateSettings, getDragTimer }) {
  const pet = getPet(); let bad = 0;
  for (let i = 0; i < 60; i++) { await wait(500); if (await pet.webContents.executeJavaScript('!!window.__naiwaTest').catch(() => false)) break; }
  await wait(8000);   // 等精灵图解完、落到地面
  const probe = () => pet.webContents.executeJavaScript('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(JSON.stringify({ h: window.__naiwaTest.hitCenter() })))))').then((j) => JSON.parse(j).h);
  const drag = () => pet.webContents.executeJavaScript('window.__naiwaTest.fakeDrag()');
  for (const op of [1, 0.85, 0.5, 0.3, 0.15, 0.05, 0, 1]) {
    updateSettings({ opacity: op }); await wait(500);
    let h = await probe();
    const expect = op <= 0 ? 1 : Math.max(0.15, op);
    const ok = h.part && h.spriteA >= 200 && h.viewA > 0 && Math.abs(h.viewA / 255 - expect) < 0.08 && await drag();
    console.log('[opacitytest]', op, JSON.stringify(h), ok ? 'OK' : 'FAIL'); if (!ok) bad++;
    await wait(300);
    // 隐藏 -> 显示（托盘 / Ctrl+Alt+N 的路径）
    updateSettings({ hidden: true }); await wait(300); updateSettings({ hidden: false }); await wait(700);
    h = await probe();
    const ok2 = pet.isVisible() && !getDragTimer() && h.part && await drag();
    console.log('[opacitytest]   after hide/show', ok2 ? 'OK' : 'FAIL'); if (!ok2) bad++;
    await wait(1800);   // 等 fall / umbrella 之类落完
  }
  console.log('[opacitytest] RESULT bad=' + bad);
  app.exit(bad ? 4 : 0);
}
module.exports = { run };
