// v2.5.0：奶狗、奶蛋、F4 节拍跳舞、F14 同窗口多只奶蛙
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const json = (p) => JSON.parse(read(p));
const V = require('../src/shared/visit'), GP = require('../src/shared/guestplay');
const B = require('../src/shared/beat'), C = require('../src/shared/crowd');
const Ach = require('../src/shared/achievements'), Chars = require('../src/shared/characters');
const { createSim } = require('./helpers/stage-sim');

test('2.5 奶狗、奶蛋：四个动作都有 12fps 高清精灵和保底版', () => {
  for (const id of ['naigou', 'naidan']) {
    const c = json(`src/characters/${id}/character.json`);
    const sp = json(`src/characters/${id}/sprites/sprites.json`);
    const lq = json(`art/fallback-lq/characters/${id}/sprites/sprites.json`);
    assert.deepEqual(Chars.validate(c, sp), []);
    assert.equal(sp.sheetScale, 1.5); assert.equal(lq.sheetScale, 0.7);
    for (const role of ['walk', 'idle', 'signature', 'leave']) {
      const a = sp.actions[c.clips[role]];
      assert.ok(a, id + role);
      assert.equal(a.fps || sp.fps, 12);
      assert.ok(a.cells >= 12);
      assert.ok(fs.existsSync(path.join(ROOT, 'src/characters', id, 'sprites', a.file)));
      assert.ok(lq.actions[c.clips[role]]);
    }
    for (const k of ['arrive', 'idle', 'leave', 'frog', 'pair', c.clips.signature]) assert.ok(c.lines[k] && c.lines[k].length, id + ' ' + k);
  }
});

test('2.5 来访轮换、双人组合、独立设置和点击菜单', () => {
  const seen = new Set();
  for (let i = 0; i < 1000; i++) seen.add(V.pickNext(50, {}, null, () => (i + .5) / 1000));
  for (const k of ['naigou', 'naidan', 'dogegg']) assert.ok(seen.has(k), k);
  assert.deepEqual(V.KIND_CHARS.dogegg, ['naigou', 'naidan']);
  const g = { members: { naigou: { freq: 'off', scale: .8 }, naidan: { freq: 'more', scale: 1.2 } } };
  const w = V.weights(50, g);
  assert.equal(w.naigou, 0); assert.equal(w.dogegg, 0);
  assert.ok(w.naidan > V.weights(50, {}).naidan);
  assert.equal(V.memberScale(g, 'naigou'), .8); assert.equal(V.memberScale(g, 'naidan'), 1.2);
  for (const id of ['naigou', 'naidan']) {
    const c = json(`src/characters/${id}/character.json`);
    const acts = GP.menuItems(id, c.clips).flatMap((m) => (m.items || []).map((i) => i.act));
    assert.ok(acts.includes('clip:signature'));
    assert.ok(acts.includes('play:with_' + id));
    assert.deepEqual(GP.parse('play:with_' + id, id), { kind: 'play', name: 'with_' + id });
  }
});

for (const kind of ['naigou', 'naidan', 'dogegg']) {
  test(`2.5 来访模拟：${kind} 完整进场、互动、离开`, async () => {
    const sim = createSim();
    let done = false, result;
    sim.visits.begin(kind).then((r) => { done = true; result = r; });
    await sim.run(120000, () => done);
    assert.ok(done); assert.equal(result, true); assert.deepEqual(sim.sb.errors, []);
    for (const id of V.KIND_CHARS[kind]) {
      const c = json(`src/characters/${id}/character.json`);
      const clips = sim.cmds.filter((m) => m.gid === 'g_' + id && m.op === 'play').map((m) => m.clip);
      assert.ok(clips.includes(c.clips.signature)); assert.ok(clips.includes('leave'));
    }
    assert.equal(sim.layer.guests.size, 0);
  });
}

test('2.5 节拍检测：识别低频节拍并计算 BPM，静音和持续声音不误触发', () => {
  for (const bpm of [90, 120, 150]) {
    const d = B.createDetector(), period = 60000 / bpm;
    let n = 0;
    for (let t = 0; t < 6000; t += 30) {
      const ph = t % period;
      const e = .08 + .65 * Math.exp(-ph / 90);
      if (d.push(e, t, 'normal')) n++;
    }
    assert.ok(n >= Math.floor(6000 / period) - 2, `${bpm}: ${n}`);
    assert.ok(Math.abs(d.bpm - bpm) <= 12, `${bpm} -> ${d.bpm}`);
    assert.ok(d.active(5900));
    assert.equal(d.active(9000), false);
  }
  const silent = B.createDetector(), steady = B.createDetector();
  for (let t = 0; t < 3000; t += 30) { assert.equal(silent.push(0, t, 'high'), false); steady.push(.6, t, 'normal'); }
  assert.equal(steady.active(3000), false);
});

test('2.5 节拍灵敏度、频谱和调试 BPM', () => {
  const low = B.createDetector(), high = B.createDetector();
  assert.equal(low.push(.22, 1000, 'low'), false);
  assert.equal(high.push(.22, 1000, 'high'), true);
  const data = new Uint8Array(1024);
  for (let i = 1; i <= 12; i++) data[i] = 200;
  assert.ok(B.lowEnergy(data, 48000, 2048) > .7);
  data.fill(0); for (let i = 100; i < 200; i++) data[i] = 255;
  assert.equal(B.lowEnergy(data, 48000, 2048), 0);
  assert.equal(B.parseBpm('128'), 128);
  for (const v of ['', 'abc', '10', '999']) assert.equal(B.parseBpm(v), 0);
  assert.deepEqual(B.cfg({ dance: { on: true, sensitivity: 'bad' } }), { on: true, sensitivity: 'normal' });
  assert.equal(B.pulse(1000, 1000, 120), 1);
  assert.equal(B.pulse(1600, 1000, 120), 0);
});

test('2.5 跳舞遵守老板键、睡觉和勿扰', () => {
  assert.equal(B.blocked({}), '');
  for (const k of ['boss', 'hidden', 'sleeping', 'edge', 'visiting', 'eating', 'dragging', 'remind', 'focus']) assert.equal(B.blocked({ [k]: true }), k);
  const main = read('src/main/main.js');
  assert.ok(main.includes("audio: 'loopback'"));
  assert.ok(main.includes('setDisplayMediaRequestHandler'));
  const panel = read('src/renderer/panel/index.html');
  assert.ok(panel.includes('id="s-dance"') && panel.includes('id="s-dance-sens"') && panel.includes('id="s-crowd"'));
  assert.equal((main.match(/\.\.\.partyItems\(\)/g) || []).length, 2);
});

function seeded(seed = 1) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }
const env = (o = {}) => ({ k: 1, lo: 85, hi: 1835, mainX: 1200, maxLift: 180, hasDance: true, ...o });

test('2.5 多只奶蛙：默认 1 只，数量限制在 1~4，旧设置自动补默认值', () => {
  assert.deepEqual(C.cfg({}), { count: 1, distinct: true });
  assert.equal(C.cfg({ crowd: { count: 9 } }).count, 4);
  assert.equal(C.cfg({ crowd: { count: 0 } }).count, 1);
  assert.equal(C.cfg({ crowd: { count: 'x' } }).count, 1);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'naiwa-250-'));
  try {
    fs.writeFileSync(path.join(dir, 'naiwa-settings.json'), JSON.stringify({ scale: 1.2 }));
    const { Store } = require('../src/main/store');
    const s = new Store(dir);
    assert.equal(s.get().crowd.count, 1); assert.equal(s.get().dance.on, false);
    s.set({ crowd: { count: 3 } });
    assert.deepEqual(new Store(dir).get().crowd, { count: 3, distinct: true });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  const m = C.create(seeded());
  for (const n of [1, 2, 3, 4, 2, 1]) {
    m.sync(n, env()); assert.equal(m.list.length, n - 1);
    for (const c of m.list) assert.ok(Math.abs(c.x - 1200) >= 149);
  }
});

test('2.5 同伴奶蛙：独立闲逛、拎起暂停、松手继续', () => {
  const m = C.create(seeded(7)), e = env();
  m.sync(4, e);
  const states = new Set();
  for (let i = 0; i < 600; i++) { m.step(.05, e); for (const c of m.list) { states.add(c.state); assert.ok(c.x >= e.lo && c.x <= e.hi); } }
  assert.ok(states.has('walk')); assert.ok(states.has('idle'));
  const c = m.list[0];
  m.grab(c, c.x, 100);
  assert.equal(c.held, true);
  const before = { x: c.x, t: c.t };
  m.step(.5, e);
  assert.equal(c.x, before.x); assert.equal(c.t, before.t);
  m.move(c, c.x - 100, 180, e);
  assert.equal(c.x, before.x - 100); assert.equal(c.y, 80);
  m.release(c);
  assert.equal(c.held, false);
  for (let i = 0; i < 40; i++) m.step(.05, e);
  assert.equal(c.y, 0); assert.notEqual(c.state, 'drop');
});

test('2.5 同伴奶蛙：跟着笑、一起跳舞、睡觉和给客人让位', () => {
  const m = C.create(seeded(3));
  m.sync(4, env());
  m.mainAction('laugh', env());
  assert.ok(m.list.every((c) => c.anim === 'laugh'));
  m.step(.05, env({ dancing: true }));
  assert.ok(m.list.every((c) => c.state === 'dance' && c.anim === 'dance'));
  m.step(.05, env({ sleeping: true }));
  assert.ok(m.list.every((c) => c.state === 'sleep'));
  const e = env({ mainX: 960, guestSide: -1, obstacles: [{ x: 800, half: 170 }, { x: 625, half: 170 }] });
  m.relocate(e);
  for (const c of m.list) {
    assert.ok(c.x > 960);
    for (const o of e.obstacles) assert.ok(Math.abs(c.x - o.x) >= o.half);
  }
});

test('2.5 同伴凑近时会互瞪或碰头', () => {
  let met = 0;
  const m = C.create(() => .1), e = env({ onMeet: () => met++ });
  m.sync(2, e);
  const c = m.list[0]; c.x = e.mainX - 150; c.cooldown = 0;
  m.step(.05, e);
  assert.equal(met, 1); assert.equal(c.state, 'react');
  assert.ok(['shock', 'sideEye'].includes(c.anim));
});

test('2.5 多只奶蛙共用主奶蛙精灵缓存，不新建窗口', () => {
  const crowd = read('src/renderer/pet/crowd.js'), dance = read('src/renderer/pet/dance.js');
  for (const s of [crowd, dance]) assert.ok(!/new BrowserWindow|window\.open\(/.test(s));
  assert.ok(!/new Image\(|loadOne\(|fetch\(/.test(crowd));
  const pet = read('src/renderer/pet/pet.js');
  assert.ok(pet.includes('sheets2[name] ? { img: sheets2[name], r: 2 }'));
  assert.ok(read('src/renderer/pet/index.html').includes('id="cc"'));
});

test('2.5 跳舞精灵、旧高清包逐项降级和成就', () => {
  const M = json('src/renderer/pet/sprites/manifest.json');
  const a = M.actions.dance;
  assert.ok(a && a.loop && a.seq.length >= 12);
  assert.equal(M.fps, 12);
  assert.ok(fs.existsSync(path.join(ROOT, 'src/renderer/pet/sprites', a.file2)));
  assert.ok(fs.existsSync(path.join(ROOT, 'art/fallback-lq/pet-2x/dance.webp')));
  const Hd = require('../src/main/hd-sprites'), Guests = require('../src/main/guests');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'naiwa-hd250-'));
  try {
    const pack = path.join(dir, 'sprites-hd');
    fs.mkdirSync(path.join(pack, 'pet/2x'), { recursive: true });
    fs.writeFileSync(path.join(pack, 'pet/2x/idle.webp'), 'x');
    fs.mkdirSync(path.join(pack, 'characters/dounai/sprites'), { recursive: true });
    fs.writeFileSync(path.join(pack, 'characters/dounai/sprites/sprites.json'), '{}');
    assert.equal(Hd.isFresh(pack), false, '2.4 高清包是旧包');
    assert.ok(Hd.bundledFallback('pet/2x/dance.webp').endsWith('dance.webp'));
    const bundled = path.join(dir, 'bundled');
    for (const id of ['naigou', 'naidan']) {
      fs.mkdirSync(path.join(bundled, id), { recursive: true });
      fs.copyFileSync(path.join(ROOT, 'src/characters', id, 'character.json'), path.join(bundled, id, 'character.json'));
      fs.cpSync(path.join(ROOT, 'art/fallback-lq/characters', id, 'sprites'), path.join(bundled, id, 'sprites'), { recursive: true });
    }
    fs.cpSync(path.join(ROOT, 'src/characters/naigou/sprites'), path.join(pack, 'characters/naigou/sprites'), { recursive: true });
    fs.rmSync(path.join(pack, 'characters/naigou/sprites/present.webp'));
    Hd._setRootForTest(pack);
    const chars = Guests.loadCharacters(bundled, Hd.charSpriteDir);
    const dog = chars.find((c) => c.id === 'naigou'), egg = chars.find((c) => c.id === 'naidan');
    assert.equal(dog.sprites.actions.idle.url, undefined);
    assert.equal(dog.sprites.actions.present.sheetScale, .7);
    assert.equal(egg.sprites.sheetScale, .7);
    fs.cpSync(path.join(ROOT, 'src/characters/naidan/sprites'), path.join(pack, 'characters/naidan/sprites'), { recursive: true });
    assert.equal(Hd.isFresh(pack), true);
  } finally { Hd._resetForTest(); fs.rmSync(dir, { recursive: true, force: true }); }
  for (const [ev, id] of [['meet_naigou', 'meet_naigou'], ['meet_naidan', 'meet_naidan'], ['meet_dogegg', 'meet_dogegg'], ['dance', 'dance_1'], ['danceLong', 'dance_long'], ['crowd2', 'crowd_2'], ['crowd4', 'crowd_4'], ['crowdMeet', 'crowd_meet'], ['crowdDrag', 'crowd_drag']]) {
    assert.ok(!Ach.check({}, {}, {}).includes(id));
    assert.ok(Ach.check(Ach.bump({}, ev), {}, {}).includes(id), id);
  }
});

test('2.5 群舞时同伴会平滑拉开距离，并留在舞台内', () => {
  const C = require('../src/shared/crowd');
  const m = C.create(() => 0.5);
  const env = { k: 1, lo: 85, hi: 1515, mainX: 1000, obstacles: [], dancing: false, hasDance: true };
  m.sync(4, env);
  m.list.forEach((c, i) => { c.x = 1000 - (i + 1) * 60; });
  env.dancing = true;
  for (let i = 0; i < 60; i++) m.step(0.05, env);
  const xs = [env.mainX, ...m.list.map((c) => c.x)].sort((a, b) => a - b);
  for (let i = 1; i < xs.length; i++) assert.ok(xs[i] - xs[i - 1] >= 220, JSON.stringify(xs));
  for (const c of m.list) assert.ok(c.x >= env.lo && c.x <= env.hi);
});
