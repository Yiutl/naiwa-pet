// 回归测试：NAIWA_EDGETEST=1 / 2（xvfb）。1 = 贴左边 / 探头 / 缩回 / 点穿 / 上边倒挂 / 拖走取消 / 最后贴右边退出；2 = 重启后仍贴在右边
const { app, ipcMain } = require('electron');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function run({ getPet, screen, getEdge, settings, store, Edge, kNow, setFakeCursor }) {
  const pet = getPet(); let bad = 0;
  const log = (...a) => console.log('[edgetest]', ...a);
  const check = (name, ok, extra) => { log(name, ok ? 'OK' : 'FAIL', extra !== undefined ? JSON.stringify(extra) : ''); if (!ok) bad++; };
  for (let i = 0; i < 60; i++) { await wait(500); if (await pet.webContents.executeJavaScript('!!window.__naiwaTest').catch(() => false)) break; }
  await wait(5000);
  const js = (code) => pet.webContents.executeJavaScript(code);
  const rEdge = () => js('JSON.stringify(window.__naiwaTest.edge())').then((j) => JSON.parse(j));
  const wa = screen.getPrimaryDisplay().workArea, k = kNow();
  const fakeDrop = async (x, y) => {   // 模拟拖到 (x,y) 松手：走真实的 dragStart / 拖拽定时器 / dragEnd
    const b0 = pet.getBounds(), c0 = { x: 900, y: 500 };
    setFakeCursor(c0);
    ipcMain.emit('pet:dragStart', {});
    await wait(60);
    for (let i = 1; i <= 6; i++) { setFakeCursor({ x: c0.x + (x - b0.x) * i / 6, y: c0.y + (y - b0.y) * i / 6 }); await wait(40); }
    await wait(80);
    ipcMain.emit('pet:dragEnd', {});
    setFakeCursor({ x: wa.x + wa.width / 2, y: wa.y + wa.height / 2 });
    await wait(800);
  };
  const B = Edge.body(k);
  if (process.env.NAIWA_EDGETEST === '2') {
    await wait(1500);
    const e = getEdge(), b = pet.getBounds(), r = await rEdge();
    const want = Edge.edgeBounds('right', settings().edge && settings().edge.along, wa, k, 'hidden');
    check('restart: still edge right', !!e && e.side === 'right' && r && r.side === 'right', { e: e && e.side, r });
    check('restart: hidden bounds restored', Math.abs(b.x - want.x) <= 2 && Math.abs(b.y - want.y) <= 2, { b, want });
    console.log('[edgetest] RESULT bad=' + bad); app.exit(bad ? 4 : 0); return;
  }
  // 1) 拖到左边松手 → 贴左边
  await fakeDrop(wa.x - B.x + 4, wa.y + 300);
  await wait(500);
  let e = getEdge(), b = pet.getBounds(), r = await rEdge();
  let want = Edge.edgeBounds('left', e && e.along, wa, k, 'hidden');
  check('left: entered', !!e && e.side === 'left' && r && r.side === 'left', { e: e && e.side, r });
  check('left: hidden bounds', e && Math.abs(b.x - want.x) <= 2 && Math.abs(b.y - want.y) <= 2, { b, want });
  let vr = Edge.visibleRect(b, wa, k);
  check('left: only a small part visible', vr.w > 10 && vr.w <= B.w * 0.3, vr);
  check('left: settings saved', settings().edge && settings().edge.side === 'left');
  // 点穿：露出部分能点到，旁边透明处点穿（窗口坐标）
  const hv = await js(`window.__naiwaTest.hitFlipped(${Math.round(vr.x - b.x + vr.w / 2)}, ${Math.round(vr.y - b.y + vr.h * 0.55)})`);
  const hn = await js(`window.__naiwaTest.hitFlipped(${Math.round(vr.x - b.x + vr.w + 40)}, ${Math.round(vr.y - b.y + 10)})`);
  check('left: visible part solid, transparent area click-through', !!hv && !hn, { hv, hn });
  // 2) 光标靠近 → 探头；离开 → 1.6 秒后缩回
  setFakeCursor({ x: vr.x + vr.w + 20, y: vr.y + vr.h / 2 }); await wait(700);
  e = getEdge(); b = pet.getBounds(); want = Edge.edgeBounds('left', e.along, wa, k, 'peek');
  r = await rEdge();
  check('left: peek on hover', e.phase === 'peek' && r.phase === 'peek' && Math.abs(b.x - want.x) <= 2, { phase: e.phase, b, want });
  setFakeCursor({ x: wa.x + wa.width / 2, y: wa.y + wa.height / 2 }); await wait(1000);
  check('left: still peeking 1s after leaving', getEdge().phase === 'peek');
  await wait(1600);
  e = getEdge(); b = pet.getBounds(); want = Edge.edgeBounds('left', e.along, wa, k, 'hidden');
  check('left: retract after leaving', e.phase === 'hidden' && Math.abs(b.x - want.x) <= 2, { phase: e.phase, b, want });
  // 3) 拖走（放到屏幕中间）→ 取消
  await fakeDrop(wa.x + wa.width / 2 - 200, wa.y + wa.height - pet.getBounds().height);
  r = await rEdge();
  check('drag away: cancelled', !getEdge() && !r && !settings().edge, { r });
  b = pet.getBounds();
  check('drag away: back inside work area', b.x + B.x >= wa.x && b.x + B.x + B.w <= wa.x + wa.width, b);
  // 4) 上边：倒挂，露出头顶
  await fakeDrop(wa.x + 600, wa.y - B.y + 3);
  e = getEdge(); b = pet.getBounds(); r = await rEdge();
  check('top: entered + flipped', !!e && e.side === 'top' && r && r.flip > 0, { e: e && e.side, r });
  vr = Edge.visibleRect(b, wa, k);
  check('top: small strip visible', vr.h > 10 && vr.h <= B.h * 0.25, vr);
  const ht = await js(`window.__naiwaTest.hitFlipped(${Math.round(vr.x - b.x + vr.w / 2)}, ${Math.round(vr.y - b.y + vr.h * 0.6)})`);
  check('top: visible strip hits the head (flipped)', ht === 'head', { ht });
  // 5) 底边不贴
  await fakeDrop(wa.x + 700, wa.y + wa.height - pet.getBounds().height);
  check('bottom: never hides', !getEdge());
  // 6) 最后贴右边，退出 → NAIWA_EDGETEST=2 验证重启后还贴着
  await fakeDrop(wa.x + wa.width - B.x - B.w - 3, wa.y + 260);
  e = getEdge();
  check('right: entered', !!e && e.side === 'right');
  await wait(600);
  log('saved', JSON.stringify(settings().edge));
  setFakeCursor(null);
  console.log('[edgetest] RESULT bad=' + bad);
  app.exit(bad ? 4 : 0);
}
module.exports = { run };
