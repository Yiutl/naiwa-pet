'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const Aff = require('../src/shared/affection');
const Visit = require('../src/shared/visit');
const Chars = require('../src/shared/characters');
const G = require('../src/main/geometry');
const { Store } = require('../src/main/store');

const T0 = Date.parse('2026-12-03T10:00:00');
const H = 3600000;

// ---------- 亲密度 ----------
test('亲密度：喂食 / 摸摸涨，打一拳掉，范围夹在 0–100', () => {
  let s = Aff.init(); assert.strictEqual(s.value, 40);
  s = Aff.apply(s, 'pat', T0); assert.strictEqual(s.value, 43);
  s = Aff.apply(s, 'punch', T0); assert.strictEqual(s.value, 38);
  for (let i = 0; i < 40; i++) s = Aff.apply(s, 'punch', T0);
  assert.strictEqual(s.value, 0);
  assert.strictEqual(Aff.apply({ value: 100 }, 'feed', T0).value, 100);
  assert.strictEqual(Aff.apply(s, 'nonsense', T0).value, 0);
});
test('亲密度：每天靠互动最多涨 15，隔天重置；打一拳不受上限限制', () => {
  let s = Aff.init();
  for (let i = 0; i < 20; i++) s = Aff.apply(s, 'pat', T0);
  assert.strictEqual(s.value, 40 + Aff.DAY_CAP);
  s = Aff.apply(s, 'punch', T0); assert.strictEqual(s.value, 40 + Aff.DAY_CAP - 5);
  s = Aff.apply(s, 'pat', T0 + 24 * H); assert.strictEqual(s.value, 40 + Aff.DAY_CAP - 5 + 3);
});
test('亲密度：冷落 12 小时后每 12 小时 −1，最多 −10，互动后重新计', () => {
  let s = Aff.apply(Aff.init(), 'feed', T0);                 // 42
  assert.strictEqual(Aff.decay(s, T0 + 11 * H).value, 42);
  assert.strictEqual(Aff.decay(s, T0 + 12 * H).value, 41);
  const s2 = Aff.decay(s, T0 + 12 * H); assert.strictEqual(Aff.decay(s2, T0 + 12.5 * H).value, 41);   // 同一档不重复扣
  assert.strictEqual(Aff.decay(s, T0 + 36 * H).value, 39);
  assert.strictEqual(Aff.decay(s, T0 + 30 * 24 * H).value, 32);
  const back = Aff.apply(Aff.decay(s, T0 + 48 * H), 'pat', T0 + 49 * H); assert.strictEqual(back.neglect, 0);
  assert.strictEqual(Aff.decay(Aff.init(), T0).last, T0);    // 第一次只记时间
});
test('亲密度：档位和文案', () => {
  assert.strictEqual(Aff.tier(0), 'low'); assert.strictEqual(Aff.tier(29), 'low'); assert.strictEqual(Aff.tier(30), 'mid');
  assert.strictEqual(Aff.tier(64), 'mid'); assert.strictEqual(Aff.tier(65), 'high');
  assert.strictEqual(Aff.label(0), '看你不顺眼'); assert.strictEqual(Aff.label(100), '铁奶'); assert.ok(Aff.label(50));
  assert.deepStrictEqual(Aff.normalize(null), Aff.init()); assert.strictEqual(Aff.normalize({ value: 999 }).value, 100);
});
test('亲密度：settings 里有默认值，旧存档升级后自动补上', () => {
  const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'naiwa-t-'));
  fs.writeFileSync(path.join(dir, 'naiwa-settings.json'), JSON.stringify({ freq: 'full', scale: 1.5 }));
  const st = new Store(dir).get();
  assert.strictEqual(st.visits, true); assert.strictEqual(st.affection.value, 40); assert.strictEqual(st.freq, 'full');
});

// ---------- 串门 ----------
function dist(value, n = 6000) {
  let i = 0; const rng = () => ((i++ * 0.61803398875) % 1);   // 均匀低差异序列，结果稳定
  const c = { pig: 0, couple: 0, sigma: 0 };
  for (let j = 0; j < n; j++) c[Visit.pickKind(value, rng)]++;
  return c;
}
test('串门：西格玛主要在低亲密度来，奶猪 / 奶桃（情侣）高亲密度更常来', () => {
  const lo = dist(10), mid = dist(45), hi = dist(90);
  assert.ok(lo.sigma > lo.pig && lo.sigma > lo.couple * 5, 'low: 西格玛为主 ' + JSON.stringify(lo));
  assert.ok(hi.sigma < hi.pig * 0.1, 'high: 西格玛很少 ' + JSON.stringify(hi));
  assert.ok(hi.couple > mid.couple && mid.couple > lo.couple, '情侣随亲密度增多');
  assert.ok(hi.pig > lo.pig);
});
test('串门：奶桃不会单独来；组合引用的角色都存在', () => {
  assert.ok(!Visit.KINDS.includes('peach'));
  assert.deepStrictEqual(Visit.KIND_CHARS.couple, ['naizhu', 'naitao']);
  assert.strictEqual(Visit.pickKind(50, () => 0.5, ['sigma']), 'sigma');
  assert.strictEqual(Visit.pickKind(50, Math.random, []), null);
});
test('串门：间隔跟活跃度走，亲密度高来得勤，且是“偶尔”（至少 1.5 分钟）', () => {
  const order = ['adhd', 'full', 'normal', 'light', 'none'];
  let prev = 0;
  for (const f of order) { const d = Visit.nextDelayMs(f, 40, () => 0.5); assert.ok(d > prev, f); prev = d; }
  assert.ok(Visit.nextDelayMs('adhd', 40, () => 0) >= 90 * 1000 * 0.8);
  assert.ok(Visit.nextDelayMs('normal', 100, () => 0.5) < Visit.nextDelayMs('normal', 0, () => 0.5));
  assert.ok(Visit.nextDelayMs('bogus', 40, () => 0.5) > 0);
});
test('串门：开关 / 忙碌时不来', () => {
  const ok = { enabled: true, visiting: false, idleish: true, hidden: false, eatMode: false, resting: false };
  assert.ok(Visit.canStart(ok));
  for (const k of ['enabled', 'idleish']) assert.ok(!Visit.canStart({ ...ok, [k]: false }), k);
  for (const k of ['visiting', 'hidden', 'eatMode', 'resting']) assert.ok(!Visit.canStart({ ...ok, [k]: true }), k);
});

// ---------- 角色数据包 ----------
const ROOT = path.join(__dirname, '..', 'src', 'characters');
const ids = fs.readdirSync(ROOT, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
test('角色包：成员都在，清单 / 台词 / 性格 / 精灵引用全部通过校验', () => {
  assert.deepStrictEqual(ids.sort(), ['couple', 'dounai', 'naidan', 'naigou', 'naihema', 'nairenyu', 'naishu', 'naitao', 'naizhu', 'sigma']);   // 1.6 多了 couple（双人精灵）
  for (const id of ids) {
    const c = JSON.parse(fs.readFileSync(path.join(ROOT, id, 'character.json'), 'utf8'));
    const sp = JSON.parse(fs.readFileSync(path.join(ROOT, id, 'sprites', 'sprites.json'), 'utf8'));
    assert.deepStrictEqual(Chars.validate(c, sp), [], id);
    assert.strictEqual(c.id, id);
    for (const a of Object.values(sp.actions)) assert.ok(fs.existsSync(path.join(ROOT, id, 'sprites', a.file)), id + '/' + a.file);
  }
});
test('角色包：站高比例 奶蛙 256 → 奶猪 ≈0.85、奶桃 ≈0.75、西格玛 ≈1.3', () => {
  const st = (id) => JSON.parse(fs.readFileSync(path.join(ROOT, id, 'sprites', 'sprites.json'), 'utf8')).stand;
  assert.ok(Math.abs(st('naizhu') / 256 - 0.85) < 0.02); assert.ok(Math.abs(st('naitao') / 256 - 0.75) < 0.02); assert.ok(Math.abs(st('sigma') / 256 - 1.3) < 0.02);
});
test('角色包：每位的动作和需求一致（奶猪 趴/吃；奶桃 蹦/飞吻/扭；西格玛 弹指/秀肌肉）', () => {
  const need = { naizhu: ['lie', 'eat'], naitao: ['bounce', 'kiss', 'hip'], sigma: ['flick', 'flex'] };
  for (const [id, roles] of Object.entries(need)) {
    const c = JSON.parse(fs.readFileSync(path.join(ROOT, id, 'character.json'), 'utf8'));
    for (const r of roles) assert.ok(c.clips[r], id + ' ' + r);
  }
  const s = JSON.parse(fs.readFileSync(path.join(ROOT, 'sigma', 'sprites', 'sprites.json'), 'utf8'));
  assert.ok(Array.isArray(s.actions.flick.tip), '弹指有指尖锚点'); assert.ok(Array.isArray(JSON.parse(fs.readFileSync(path.join(ROOT, 'naizhu', 'sprites', 'sprites.json'), 'utf8')).actions.eat.mouth));
});
test('角色包：校验器能挡住坏数据', () => {
  const sp = { actions: { idle: {}, walk: {}, laugh: {} }, stand: 100 };
  const good = { id: 'x', name: 'X', clips: { idle: 'idle', walk: 'walk', laugh: 'laugh' }, lines: { arrive: ['a'], idle: ['a'], laugh: ['a'], leave: ['a'] }, personality: { a: 0.5 }, visit: { linger: [5, 9], speed: 50 } };
  assert.deepStrictEqual(Chars.validate(good, sp), []);
  assert.ok(Chars.validate({ ...good, clips: { idle: 'idle' } }, sp).length >= 2);
  assert.ok(Chars.validate({ ...good, clips: { ...good.clips, walk: 'nope' } }, sp).some((e) => e.includes('not in sprites')));
  assert.ok(Chars.validate({ ...good, lines: { arrive: [] } }, sp).length >= 3);
  assert.ok(Chars.validate({ ...good, personality: { a: 2 } }, sp).length === 1);
  assert.ok(Chars.validate({ ...good, visit: { linger: [9, 5], speed: 50 } }, sp).length === 1);
  assert.ok(Chars.validate({ ...good, id: 'Bad Id' }, sp).length === 1);
});

// ---------- 条状窗口几何 ----------
test('guest 条：和桌宠窗口同一个底边，宽度 = 工作区，随缩放变高', () => {
  const pet = { x: 1382, y: 600, width: 420, height: 480 }, wa = { x: 0, y: 0, width: 1920, height: 1040 };
  const r = G.guestStrip(pet, wa, 1);
  assert.deepStrictEqual([r.x, r.width, r.height, r.y + r.height], [0, 1920, 520, 1080]);
  const r2 = G.guestStrip({ ...pet, height: 720, y: 320 }, wa, 1.5);
  assert.strictEqual(r2.height, 780); assert.strictEqual(r2.y + r2.height, 1040);
  const second = G.guestStrip(pet, { x: 1920, y: 0, width: 2560, height: 1400 }, 1);       // 副屏
  assert.strictEqual(second.x, 1920); assert.strictEqual(second.width, 2560);
});
