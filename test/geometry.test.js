const test = require('node:test');
const assert = require('node:assert');
const G = require('../src/main/geometry.js');
const L = require('../src/main/locate.js');

// 两块屏：左边 1920x1080 @100%（主屏），右边 2560x1440 @150%（DIP 1707x960），底部任务栏 40/48
const D1 = { id: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 }, workArea: { x: 0, y: 0, width: 1920, height: 1040 }, scaleFactor: 1 };
const D2 = { id: 2, bounds: { x: 1920, y: 0, width: 1707, height: 960 }, workArea: { x: 1920, y: 0, width: 1707, height: 928 }, scaleFactor: 1.5 };
// 竖着放在主屏上方的一块 125% 屏
const D3 = { id: 3, bounds: { x: 200, y: -1152, width: 1536, height: 864 }, workArea: { x: 200, y: -1152, width: 1536, height: 864 }, scaleFactor: 1.25 };
const SIZE = { width: 420, height: 440 };
const ANCHOR = { x: 140, y: 240, width: 140, height: 190 };
const anchorCenter = (p) => ({ x: p.x + ANCHOR.x + ANCHOR.width / 2, y: p.y + ANCHOR.y + ANCHOR.height / 2 });
const inside = (r, p) => G.contains(r, p);

test('nearestDisplay：点在屏内取该屏，屏外取最近的', () => {
  assert.strictEqual(G.nearestDisplay([D1, D2], { x: 100, y: 100 }).id, 1);
  assert.strictEqual(G.nearestDisplay([D1, D2], { x: 2500, y: 500 }).id, 2);
  assert.strictEqual(G.nearestDisplay([D1, D2], { x: 9000, y: 500 }).id, 2);
  assert.strictEqual(G.nearestDisplay([D1, D2], { x: -500, y: 2000 }).id, 1);
  assert.strictEqual(G.nearestDisplay([D1, D2, D3], { x: 600, y: -300 }).id, 3);
});

test('unionRect 包住所有屏', () => {
  assert.deepStrictEqual(G.unionRect([D1.bounds, D2.bounds, D3.bounds]), { x: 0, y: -1152, width: 3627, height: 2232 });
});

test('clamp：甩到屏幕外很远也能找回来（身体完全在某块屏的工作区里）', () => {
  const ds = [D1, D2, D3];
  for (const p of [{ x: 99999, y: 0 }, { x: -99999, y: -99999 }, { x: 1800, y: 5000 }, { x: 900, y: -600 }, { x: 3700, y: 950 }]) {
    const c = G.clampPetPosition(p, SIZE, ds, ANCHOR);
    const ac = anchorCenter(c);
    assert.ok(ds.some((d) => inside(d.workArea, ac)), `anchor ${JSON.stringify(ac)} 不在任何屏上 (from ${JSON.stringify(p)})`);
    // 锚点矩形的四角都在同一块屏的工作区里
    const d = G.nearestDisplay(ds.map((x) => ({ ...x, bounds: x.workArea })), ac);
    const a = { x: c.x + ANCHOR.x, y: c.y + ANCHOR.y };
    assert.ok(a.x >= d.workArea.x && a.y >= d.workArea.y && a.x + ANCHOR.width <= d.workArea.x + d.workArea.width && a.y + ANCHOR.height <= d.workArea.y + d.workArea.height);
  }
});

test('clamp：屏内的位置不动；结果总是整数', () => {
  const p = { x: 700.4, y: 500.6 };
  assert.deepStrictEqual(G.clampPetPosition(p, SIZE, [D1, D2], ANCHOR), { x: 700, y: 501 });
});

test('clamp：站在任务栏上（地面）时不被往上推', () => {
  const groundY = D1.workArea.y + D1.workArea.height - (ANCHOR.y + ANCHOR.height);
  assert.strictEqual(G.clampPetPosition({ x: 300, y: groundY }, SIZE, [D1], ANCHOR).y, groundY);
  assert.strictEqual(G.clampPetPosition({ x: 300, y: groundY + 300 }, SIZE, [D1], ANCHOR).y, groundY);
});

test('clamp：两屏之间的缝隙按最近的屏夹（不会卡在不存在的区域）', () => {
  // 右屏比左屏矮：在 x=2000,y=1000（右屏下方、左屏右侧）的位置
  const c = G.clampPetPosition({ x: 2000 - 210, y: 1000 - 335 }, SIZE, [D1, D2], ANCHOR);
  const ac = anchorCenter(c);
  assert.ok(inside(D1.workArea, ac) || inside(D2.workArea, ac));
});

test('clamp free 模式（吃文件从屏外走进来）：允许窗口大部分在屏外，但不会完全丢失', () => {
  const c = G.clampPetPosition({ x: -419, y: 600 }, SIZE, [D1, D2], ANCHOR, true);
  assert.deepStrictEqual(c, { x: -419, y: 600 });
  const far = G.clampPetPosition({ x: -5000, y: 600 }, SIZE, [D1, D2], ANCHOR, true);
  assert.strictEqual(far.x, -419);
});

test('fixedBounds / sizeDrifted：尺寸永远是设定的 DIP 值', () => {
  for (let i = 0; i < 500; i++) {
    const b = G.fixedBounds({ x: i * 7.3 - 900, y: i * 3.1 }, SIZE);
    assert.strictEqual(b.width, 420); assert.strictEqual(b.height, 440);
  }
  assert.strictEqual(G.sizeDrifted({ width: 525, height: 550 }, SIZE), true);   // 150% 屏上被放大的典型值
  assert.strictEqual(G.sizeDrifted({ width: 420, height: 440 }, SIZE), false);
});

test('物理像素 → DIP（后备换算）：主屏 1:1，150% 屏按比例', () => {
  assert.deepStrictEqual(G.physToDipPoint({ x: 100, y: 200 }, [D1, D2]), { x: 100, y: 200 });
  // 右屏物理原点 = 1920*1.5 = 2880（无 nativeOrigin 时的近似）；物理 (2880+300, 150) → DIP (1920+200, 100)
  assert.deepStrictEqual(G.physToDipPoint({ x: 3180, y: 150 }, [D1, D2]), { x: 2120, y: 100 });
  // 有 nativeOrigin 时用真实物理原点（Windows 上右屏紧贴主屏：物理 x=1920）
  const D2n = { ...D2, nativeOrigin: { x: 1920, y: 0 } };
  assert.deepStrictEqual(G.physToDipPoint({ x: 1920 + 300, y: 150 }, [D1, D2n]), { x: 2120, y: 100 });
  const r = G.physToDipRect({ x: 1920 + 300, y: 150, width: 96, height: 120 }, [D1, D2n]);
  assert.deepStrictEqual(r, { x: 2120, y: 100, width: 64, height: 80 });
});

test('chooseSide：桌面最左列的图标 → 奶蛙站在右边指', () => {
  assert.strictEqual(G.chooseSide({ x: 10, y: 20, width: 76, height: 90 }, D1.workArea), 'right');
  assert.strictEqual(G.chooseSide({ x: 1830, y: 20, width: 76, height: 90 }, D1.workArea), 'left');
  assert.strictEqual(G.chooseSide({ x: 600, y: 300, width: 76, height: 90 }, D1.workArea), 'left');
  assert.strictEqual(G.chooseSide({ x: 1300, y: 300, width: 76, height: 90 }, D1.workArea), 'right');
});

test('locate.parseOutput：只认最后一行合法 JSON', () => {
  assert.deepStrictEqual(L.parseOutput('垃圾\r\n{"ok":true,"src":"desktop","x":12,"y":40,"w":76,"h":90,"name":"周报.docx"}\r\n'),
    { ok: true, src: 'desktop', rect: { x: 12, y: 40, width: 76, height: 90 }, name: '周报.docx' });
  assert.strictEqual(L.parseOutput('{"ok":false,"reason":"not-found"}').reason, 'not-found');
  assert.strictEqual(L.parseOutput('{"ok":true,"x":1,"y":2,"w":0,"h":5}').ok, false);
  assert.strictEqual(L.parseOutput('').reason, 'no-json');
  assert.strictEqual(L.parseOutput('{broken').reason, 'no-json');
});

test('locate.buildScript / encodeCommand：中文路径经 base64 注入，不受引号影响', () => {
  const p = "C:\\Users\\奶蛙\\Desktop\\it's \"周报\" (3).docx";
  const sc = L.buildScript(p, 'Write-Host 1');
  const b64 = /\$NaiwaPathB64 = '([^']+)'/.exec(sc)[1];
  assert.strictEqual(Buffer.from(b64, 'base64').toString('utf8'), p);
  const enc = L.encodeCommand(sc);
  assert.strictEqual(Buffer.from(enc, 'base64').toString('utf16le'), sc);
  assert.ok(enc.length < 30000);
});

test('locate.rectToDip：非 Windows 时走后备换算', () => {
  const fakeScreen = { getAllDisplays: () => [D1, { ...D2, nativeOrigin: { x: 1920, y: 0 } }] };
  assert.deepStrictEqual(L.rectToDip({ x: 2220, y: 150, width: 96, height: 120 }, fakeScreen), { x: 2120, y: 100, width: 64, height: 80 });
});

test('snapToDeviceGrid：坐标吸附到物理像素整格（避免 125%/175% 下窗口多 1px）', () => {
  assert.strictEqual(G.deviceGridStep(1), 1); assert.strictEqual(G.deviceGridStep(1.25), 4);
  assert.strictEqual(G.deviceGridStep(1.5), 2); assert.strictEqual(G.deviceGridStep(1.75), 4); assert.strictEqual(G.deviceGridStep(2), 1);
  for (const sf of [1, 1.25, 1.5, 1.75, 2, 2.25]) {
    for (let i = 0; i < 200; i++) {
      const q = G.snapToDeviceGrid({ x: i * 3.7 - 333, y: i * 1.3 }, sf);
      assert.ok(Math.abs(q.x * sf - Math.round(q.x * sf)) < 1e-6 && Math.abs(q.y * sf - Math.round(q.y * sf)) < 1e-6);
    }
  }
});

test('clamp：窗口底边不超出屏幕物理底边（没有任务栏时）', () => {
  const D = { bounds: { x: 0, y: 0, width: 2194, height: 822.857 }, workArea: { x: 0, y: 0, width: 2194, height: 822 }, scaleFactor: 1.75 };
  const size = { width: 420, height: 480 }, anchor = { x: 140, y: 280, width: 140, height: 190 };
  const r = G.clampPetPosition({ x: 500, y: 352 }, size, [D], anchor);
  assert.ok(r.y + 480 <= 822.857, JSON.stringify(r));
  // 有任务栏：工作区比屏幕矮，窗口可以伸进任务栏区域（脚踩在任务栏上沿）
  const T = { bounds: { x: 0, y: 0, width: 1920, height: 1080 }, workArea: { x: 0, y: 0, width: 1920, height: 1040 } };
  assert.strictEqual(G.clampPetPosition({ x: 500, y: 1040 - 470 }, size, [T], anchor).y, 570);
});
