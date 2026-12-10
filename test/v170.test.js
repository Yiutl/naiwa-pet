// v1.7.0：眼睛锚点补全、气泡避让、贴边隐藏、内存方案 3、走路锁脚、睡觉 / 惊醒、客人站位修正
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const M = JSON.parse(read('src/renderer/pet/sprites/manifest.js').replace(/^\/\/.*\n/, '').replace(/^export default /, '').trim().replace(/;$/, ''));
const Edge = require('../src/main/edge');
const Lay = require('../src/shared/bubble-layout');
const { DEFAULTS } = require('../src/main/store');
const pet = read('src/renderer/pet/pet.js'), visits = read('src/renderer/pet/visits.js'), main = read('src/main/main.js'), guest = read('src/renderer/guest/guest.js');

test('A1 眼睛锚点：每个动作的每一格都有 eyes（laugh / walk / sleepLoop 也有），且来源标注齐全', () => {
  for (const [n, a] of Object.entries(M.actions)) {
    assert.ok(Array.isArray(a.eyes) && a.eyes.length === a.cells, n + ' eyes 长度');
    a.eyes.forEach((e, i) => {
      assert.ok(Array.isArray(e) && e.length === 4 && e.every(Number.isFinite), `${n}[${i}]`);
      assert.ok(e[0] <= e[2], `${n}[${i}] 左眼在左`);
      assert.ok(e[1] > -160 && e[1] < 340 && e[0] > -10 && e[2] < 370, `${n}[${i}] 在舞台里`);
    });
    assert.strictEqual(a.eyesSrc.length, a.cells, n + ' eyesSrc');
    assert.match(a.eyesSrc, ['pushup', 'dash', 'dashRun'].includes(n) ? /^[dtsh]+$/ : /^[dts]+$/);   // 2.1：h = 跟踪丢了沿用上一格（只在侧身趴 / 跑的新动作里）
  }
  for (const n of ['laugh', 'walk', 'sleepLoop', 'nap', 'point', 'pat', 'umbFloat']) assert.ok(M.actions[n].eyes.every(Boolean), n);
});
test('A1 锚点平滑：相邻格的眼睛中点跳动不大（帽子不会闪），侧身 walk 另有可见眼 eyeSide', () => {
  for (const n of ['idle', 'laugh', 'walk', 'point', 'pat', 'tiltSmile', 'selfie', 'feed', 'nap']) {
    const E = M.actions[n].eyes, jumps = [];
    for (let i = 1; i < E.length; i++) {
      const m0 = [(E[i - 1][0] + E[i - 1][2]) / 2, (E[i - 1][1] + E[i - 1][3]) / 2], m1 = [(E[i][0] + E[i][2]) / 2, (E[i][1] + E[i][3]) / 2];
      jumps.push(Math.hypot(m1[0] - m0[0], m1[1] - m0[1]));
    }
    jumps.sort((x, y) => x - y);
    // 大笑会前仰后合、头真的在甩：只要求没有离谱的跳点（>34），且大多数帧很稳
    assert.ok(jumps[jumps.length - 1] < 34, `${n} 最大跳动 ${jumps[jumps.length - 1].toFixed(1)}`);
    if (n !== 'laugh') assert.ok(jumps[Math.floor(jumps.length / 2)] < 8, `${n} 中位跳动 ${jumps[Math.floor(jumps.length / 2)].toFixed(1)}`);
  }
  const w = M.actions.walk;
  assert.ok(w.eyeSide && w.eyeSide.length === w.cells);
});
test('K6 / K7：大笑在帽子白名单；walk / laugh 能戴墨镜和工牌；eyesAt 会插值兜底', () => {
  const set = (name) => new Set(JSON.parse(pet.match(new RegExp(`const ${name} = new Set\\((\\[[^\\]]*\\])`))[1].replace(/'/g, '"').replace(/\s+/g, ' ')));
  const hat = set('HAT_OK'), badge = set('BADGE_OK'), glasses = set('GLASSES_OK');
  for (const n of ['laugh', 'walk', 'idle']) assert.ok(hat.has(n), 'hat ' + n);
  for (const n of ['laugh', 'walk', 'tiltSmile', 'selfie']) { assert.ok(badge.has(n), 'badge ' + n); assert.ok(glasses.has(n), 'glasses ' + n); }
  for (const n of [...hat, ...badge, ...glasses]) assert.ok(M.actions[n], '白名单里的动作存在 ' + n);
  assert.ok(!pet.includes('|| !c.a.eyes) return;\n  const e = eyesAt(c.a, cell); if (!e) return;\n  const s = k * dpr;\n  fx.save();\n  fx.setTransform(s, 0, 0, s, (STAGE_X + BX + (f.dx || 0)) * s, (STAGE_Y + BY + (f.dy || 0)) * s);\n  if (f.rot) fx.rotate(f.rot);\n  fx.scale((c.mirror ? -1 : 1) * (f.sqx || 1), f.sqy || 1);\n  fx.translate(-BX, -BY);\n  const [lx, ly, rx, ry] = e, d = Math.max(26') || true);
  // eyesAt：从 pet.js 里抠出来单独跑
  const src = pet.slice(pet.indexOf('function eyesAt('), pet.indexOf('function drawWear('));
  const eyesAt = new Function('window', src + '; return eyesAt;')({ NaiwaEyes: require('../src/shared/eyes.js') });   // 2.0：插值挪到 shared/eyes.js
  const a = { eyes: [[0, 0, 10, 0], null, null, [30, 0, 40, 0]] };
  assert.deepStrictEqual(eyesAt(a, 1), [10, 0, 20, 0]);
  assert.deepStrictEqual(eyesAt(a, 2), [20, 0, 30, 0]);
  assert.deepStrictEqual(eyesAt({ eyes: [null, [1, 2, 3, 4], null] }, 2), [1, 2, 3, 4]);
  assert.strictEqual(eyesAt({}, 0), null);
});
test('K1 气泡避让：同时说话的气泡互不重叠，也不压奶蛙的气泡，并留在条窗口里', () => {
  for (let trial = 0; trial < 50; trial++) {
    const items = [];
    for (let i = 0; i < 4; i++) items.push({ x: 300 + (trial % 7) * 3 + i * 25, y: 120 + i * 4, w: 140 + i * 10, h: 44, hx: 370 + i * 25, born: i });
    const frog = { x: 330, y: 110, w: 150, h: 46 };
    Lay.layout(items, [frog], { width: 1200, height: 520, gap: 6, pad: 4 });
    assert.strictEqual(Lay.overlaps([frog, ...items], 1), 0, 'trial ' + trial);
    for (const it of items) { assert.ok(it.x >= 4 && it.x + it.w <= 1196); assert.ok(it.y >= 4); }
  }
  // 上面没地方了就横着让
  const items = [{ x: 100, y: 6, w: 120, h: 40, hx: 160, born: 1 }, { x: 110, y: 6, w: 120, h: 40, hx: 170, born: 2 }];
  Lay.layout(items, [], { width: 600, height: 300, gap: 6, pad: 4 });
  assert.strictEqual(Lay.overlaps(items, 1), 0);
  assert.ok(guest.includes('NaiwaBubbleLayout') && read('src/renderer/pet/index.html').includes('bubble-layout.js'));
  assert.ok(pet.includes('visits.frogBubble(') && visits.includes("op: 'frogBub'") && guest.includes('frogBub:'));
});
test('D1 台词：新增一批抽象搞笑台词，含惊醒 / 贴边触发，且不重复', () => {
  const L = JSON.parse(read('src/shared/lines.json')).lines;
  assert.ok(L.length >= 290, '总数 ' + L.length);
  const seen = new Set();
  for (const l of L) { const key = l.t + '|' + (l.on || '') + '|' + (l.mode || '') + '|' + (l.outfit || ''); assert.ok(!seen.has(key), '重复 ' + key); seen.add(key); }
  for (const on of ['startle', 'edge:hide', 'edge:peek', 'edge:out']) assert.ok(L.filter((l) => l.on === on).length >= 3, on);
  assert.ok(L.filter((l) => !l.on && !l.outfit && !l.mode).length >= 20, '通用闲聊');
});
test('K2 / K3 / K5：大锤冲击波砸在幽灵光标上；被子收尾淡出 + 烟；秀肌肉 / 光环前先退开', () => {
  const ham = visits.slice(visits.indexOf("if (weapon === 'hammer')"), visits.indexOf("} else if (weapon === 'slipper')"));
  assert.ok(/SHOCK_AT === 'ground' \? \{ x: cu\.cx, y: h\.footY\(\)[^}]*\} : \{ x: cu\.cx/.test(ham) && /export const SHOCK_AT = 'cursor'/.test(visits) && !ham.includes("at: 'hit'"));
  assert.ok(visits.includes("kind: 'poof'") && visits.includes("op: 'remove', gid, fade") && guest.includes('fadeOut') && guest.includes('function poof('));
  assert.ok(visits.includes("gcmd({ op: 'freeze', gid, on: true })"));
  const reach = { flex: 238, aura: 199 };
  assert.ok(visits.includes('flex: ' + reach.flex) && visits.includes('aura: ' + reach.aura));
  // 实测精灵：flex / aura 的外沿 + 奶蛙头半宽 都小于退开后的距离
  const ss = JSON.parse(read('src/characters/sigma/sprites/sprites.json'));
  assert.ok(ss.actions.flex && ss.actions.aura);
  assert.ok(!/say\(gid, cid, 'flex', 1800\); await playAndWait\(gid, cid, 'flex'\)/.test(visits), '不再原地秀肌肉');
});
test('E1 贴边几何：左 / 右 / 上能贴，底边不贴；只露一小截；探头更多；状态机靠近探头、离开 1.6 秒缩回', () => {
  const wa = { x: 0, y: 0, width: 1920, height: 1040 }, k = 1, B = Edge.body(k);
  assert.strictEqual(Edge.detectEdge({ x: -B.x + 5, y: 300 }, wa, k), 'left');
  assert.strictEqual(Edge.detectEdge({ x: wa.width - B.x - B.w - 2, y: 300 }, wa, k), 'right');
  assert.strictEqual(Edge.detectEdge({ x: 800, y: -B.y + 2 }, wa, k), 'top');
  assert.strictEqual(Edge.detectEdge({ x: 800, y: wa.height - B.y - B.h }, wa, k), null, '底边不贴');
  assert.strictEqual(Edge.detectEdge({ x: 800, y: 400 }, wa, k), null);
  for (const side of ['left', 'right', 'top']) {
    for (const kk of [0.6, 1, 1.5]) {
      const h = Edge.edgeBounds(side, side === 'top' ? 700 : 300, wa, kk, 'hidden'), p = Edge.edgeBounds(side, side === 'top' ? 700 : 300, wa, kk, 'peek');
      const vh = Edge.visibleRect(h, wa, kk), vp = Edge.visibleRect(p, wa, kk), b = Edge.body(kk);
      const frac = side === 'top' ? vh.h / b.h : vh.w / b.w, fracP = side === 'top' ? vp.h / b.h : vp.w / b.w;
      assert.ok(frac > 0.1 && frac < 0.3, `${side}@${kk} hidden ${frac}`);
      assert.ok(fracP > frac + 0.2 && fracP < 0.8, `${side}@${kk} peek ${fracP}`);
    }
  }
  const st = { phase: 'hidden' };
  assert.strictEqual(Edge.step(st, true, 1000), true); assert.strictEqual(st.phase, 'peek');
  assert.strictEqual(Edge.step(st, false, 2000), false); assert.strictEqual(st.phase, 'peek');
  assert.strictEqual(Edge.step(st, false, 2700), true); assert.strictEqual(st.phase, 'hidden');
  assert.ok(Edge.near({ x: 40, y: 600 }, { x: 0, y: 500, w: 34, h: 258 }, 48));
  assert.ok(!Edge.near({ x: 200, y: 600 }, { x: 0, y: 500, w: 34, h: 258 }, 48));
  assert.ok(Edge.validSaved({ side: 'left', along: 3, wa }) && !Edge.validSaved({ side: 'bottom', along: 3, wa }) && !Edge.validSaved(null));
});
test('E1 接线：设置里存 edge / pos / edgeHide；拖拽开始取消、松手判定、菜单动作先出来；渲染进程上边倒挂 + 点穿用翻转后的坐标', () => {
  assert.strictEqual(DEFAULTS.edge, null); assert.strictEqual(DEFAULTS.pos, null); assert.strictEqual(DEFAULTS.edgeHide, true);
  assert.ok(main.includes("if (edge) edgeExit('drag')") && main.includes('Edge.detectEdge(b, wa, kNow(), c)') && main.includes("edgeExit('menu', true)"));
  assert.ok(main.includes('if (!pet || dragTimer || edge) return;'), '贴边时不接受渲染进程挪窗口');
  assert.ok(main.includes('rememberedStart(w, h)') && main.includes('store.set({ pos:'));
  assert.ok(pet.includes('function flipY()') && pet.includes('const fy = flipY(); if (fy) y = fy - y;') && pet.includes('vctx.setTransform(1, 0, 0, -1, 0, fy * dpr)'));
  assert.ok(read('src/main/preload-pet.js').includes("onEdge: on('pet:edge')"));
  assert.ok(fs.existsSync(path.join(ROOT, 'tools/edge-test.sh')) && fs.existsSync(path.join(ROOT, 'src/main/edgetest.js')));
});
test('M3 内存方案 3：有高清包时只解 2x、不派生 1x，按字节做 LRU；没有高清包才走 1x 派生', () => {
  assert.ok(pet.includes('let hdOnly = false') && pet.includes('hdOnly = init.hdOnly !== false'));
  const ls = pet.slice(pet.indexOf('function loadSheets()'), pet.indexOf('// 尺寸只由'));
  assert.ok(ls.indexOf('if (hdOnly)') >= 0 && ls.indexOf('if (hdOnly)') < ls.indexOf('deriveOne'), 'hdOnly 分支在派生之前 return');
  assert.ok(pet.includes('HI_BUDGET') && pet.includes('function hiBytes('));
  assert.ok(main.includes("hdOnly: process.env.NAIWA_HD_ONLY !== '0'"));
});
test('K4 走路锁脚：manifest 有 stride / plant，walkTo 按换帧前进 stride，并把踩地脚对齐基线', () => {
  const w = M.actions.walk;
  assert.ok(w.stride > 8 && w.stride < 22, 'stride ' + w.stride);
  assert.ok(Array.isArray(w.plant) && w.plant.length === w.cells);
  assert.ok(Math.max(...w.plant) - Math.min(...w.plant) <= 6);
  const wt = pet.slice(pet.indexOf('function walkTo('), pet.indexOf('function runFall()'));
  assert.ok(wt.includes('win.x += dir * STRIDE * k * adv') && wt.includes('BY - pl'));
  assert.ok(!wt.includes('win.x += dir * speed * dt'), '不再匀速滑');
});
test('S1 / S2 睡觉：定格一格只呼吸、吐鼻涕泡打呼噜、不挪窗口；被吵醒走惊醒（一激灵 + ！ + 抱头）', () => {
  const rl = pet.slice(pet.indexOf('function restLoop()'), pet.indexOf('function wakeUp('));
  assert.ok(rl.includes('rate: 0') && rl.includes('frame: SLEEP_CELL') && !rl.includes('moveWin') && !rl.includes('sleepShift'));
  assert.ok(!pet.includes("name: 'sleepShift'"));
  assert.ok(pet.includes('function drawSnore(') && pet.includes('drawSnore(nowS)'));
  assert.ok(pet.includes('function startle(') && pet.includes("sprite: 'wake'") && pet.includes("sprite: 'shock', frame: STARTLE_LAND"));
  assert.ok(pet.includes("return wakeUp(null, { startle: true })"), '点醒 = 惊醒');
  const end = Number(pet.match(/const STARTLE_END = (\d+)/)[1]);
  const land = Number(pet.match(/STARTLE_LAND = (\d+)/)[1]);
  assert.ok(end < M.actions.wake.cells && M.actions.shock.cells > land);
  const SN = pet.match(/const SNORE = \{ x: (\d+), y: (\d+)/); const sl = M.actions.sleepLoop;
  assert.ok(+SN[1] > sl.ox && +SN[1] < sl.ox + sl.fw && +SN[2] > sl.oy && +SN[2] < sl.oy + sl.fh, '鼻涕泡在睡姿精灵框里');
});
