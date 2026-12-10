// v2.0.0：遗留问题 R1–R8、内存方案 1（舞台模式）、属性（饱食度 / 成就）、亲密度行为、来访点选
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const M = JSON.parse(read('src/renderer/pet/sprites/manifest.js').replace(/^\/\/.*\n/, '').replace(/^export default /, '').trim().replace(/;$/, ''));
const pet = () => read('src/renderer/pet/pet.js'), visits = () => read('src/renderer/pet/visits.js'), main = () => read('src/main/main.js');

test('R1 拖放接收区：透明处普通移动会撤销临时可点，离开后才重新判断', () => {
  const D = require('../src/main/dropzone');
  const st = D.create();
  assert.strictEqual(D.tick(st, true), 'enable');
  assert.strictEqual(D.tick(st, true), null);
  assert.strictEqual(D.plainHover(st), 'disable');
  assert.strictEqual(D.tick(st, true), null, '还在区里：不再自动可点');
  assert.strictEqual(D.tick(st, false), null);
  assert.strictEqual(D.tick(st, true), 'enable', '离开再进：重新可点（拖文件进来）');
  assert.strictEqual(D.tick(st, false), 'disable');
  assert.ok(D.inside({ x: 150, y: 300 }, { x: 0, y: 0 }, { x: 140, y: 280, width: 140, height: 190 }));
  assert.ok(!D.inside({ x: 100, y: 300 }, { x: 0, y: 0 }, { x: 140, y: 280, width: 140, height: 190 }));
  assert.ok(main().includes("ipcMain.on('pet:plainHover'") && pet().includes('api.plainHover'));
});
test('R4 眼睛锚点：眼距离群的格剔掉再插值；撑伞 / 起床也戴帽子', () => {
  const E = require('../src/shared/eyes');
  const s = E.sanitize([[0, 0, 33, 0], [0, 0, 34, 0], [0, 0, 118, 0], [0, 0, 32, 0]]);
  assert.strictEqual(s[2], null); assert.deepStrictEqual(E.at(s, 2), [0, 0, 33, 0]);
  for (const [n, a] of Object.entries(M.actions)) {
    const ok = E.sanitize(a.eyes); const bad = ok.filter((x) => !x).length;
    assert.ok(bad <= 2, `${n} 有 ${bad} 格离群`);
    for (let i = 0; i < ok.length; i++) assert.ok(E.at(ok, i), `${n}[${i}] 插值后有眼睛`);
  }
  const p = pet(); const hat = p.slice(p.indexOf('const HAT_OK'), p.indexOf('function drawOutfit'));
  for (const n of ['umbFloat', 'umbLand', 'wake']) assert.ok(hat.includes(`'${n}'`), n);
  assert.ok(p.includes('window.NaiwaEyes.sanitize') && read('src/renderer/pet/index.html').includes('shared/eyes.js'));
});
test('R5 冲击波位置是一个常量（默认跟幽灵光标）', () => {
  assert.match(visits(), /export const SHOCK_AT = 'cursor';/);
});
test('R6 惊醒衔接帧按剪影重合度挑（wake 18 → shock 7）', () => {
  const p = pet();
  assert.match(p, /const STARTLE_END = 18, STARTLE_LAND = 7;/);
  assert.ok(M.actions.wake.seq.length > 18 && M.actions.shock.seq.length > 7);
  assert.ok(fs.existsSync(path.join(ROOT, 'art/startle20.py')));
});
test('R7 下班倒计时不叫醒睡觉的奶蛙；下班那一刻轻轻叫醒', () => {
  const p = pet(); const ex = p.slice(p.indexOf('function extraTick('), p.indexOf('function SHOT_FREEZE'));
  assert.ok(!/resting[^\n]*wakeUp\(\)/.test(ex));
  const cm = p.slice(p.indexOf('function checkMode('), p.indexOf('function onModeChange('));
  assert.ok(cm.includes('next0(prev, mode, c)') && cm.includes('wakeUp(() => play('));
});
test('R8 安装包瘦身：afterPack 删掉 SwiftShader / Vulkan / d3dcompiler；不再开 SwiftShader；保底 sleepLoop 只留第 0 格', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.strictEqual(pkg.build.afterPack, 'build-res/afterpack.js');
  const ap = require('../build-res/afterpack.js');
  for (const f of ['vk_swiftshader.dll', 'vulkan-1.dll', 'd3dcompiler_47.dll']) assert.ok(ap.DROP.includes(f));
  assert.ok(!main().includes("appendSwitch('enable-unsafe-swiftshader')"));
  assert.ok(fs.statSync(path.join(ROOT, 'art/fallback-lq/pet-2x/sleepLoop.webp')).size < 80000);
  assert.ok(!/getContext\(['"]webgl/.test(pet()), '只用 Canvas 2D');
});
