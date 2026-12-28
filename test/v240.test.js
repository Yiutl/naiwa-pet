// v2.4.0：安装包瘦身、旧高清包降级、新奶家人
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), os = require('os');
const Hd = require('../src/main/hd-sprites');
const Guests = require('../src/main/guests');
const ROOT = path.join(__dirname, '..');
const json = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const ids = () => fs.readdirSync(path.join(ROOT, 'src/characters')).filter((d) => fs.existsSync(path.join(ROOT, 'src/characters', d, 'sprites/sprites.json')));

function sizeOf(dir) {
  let n = 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); n += e.isDirectory() ? sizeOf(p) : fs.statSync(p).size; }
  return n;
}

test('2.4 安装包：每个奶家人都有小体积保底精灵，时长和动作与高清版一致', () => {
  for (const id of ids()) {
    const hd = json(path.join(ROOT, 'src/characters', id, 'sprites/sprites.json'));
    const dir = path.join(ROOT, 'art/fallback-lq/characters', id, 'sprites');
    const lq = json(path.join(dir, 'sprites.json'));
    assert.equal(hd.sheetScale, 1.5, id);
    assert.equal(lq.sheetScale, 0.7, id);
    assert.deepEqual(Object.keys(lq.actions), Object.keys(hd.actions), id);
    assert.deepEqual(lq.baseline, hd.baseline);
    for (const [n, a] of Object.entries(hd.actions)) {
      const b = lq.actions[n];
      assert.ok(fs.existsSync(path.join(dir, b.file)), id + '/' + n);
      assert.equal(b.seq.length, a.seq.length, id + '/' + n);
      assert.ok(b.seq.every((i) => i >= 0 && i < b.cells));
      assert.ok(Math.abs(b.fw / lq.sheetScale - a.fw / hd.sheetScale) < 2, id + '/' + n);
      assert.deepEqual(b.mouth, a.mouth);
    }
  }
  assert.ok(sizeOf(path.join(ROOT, 'art/fallback-lq/characters')) < 6e6);
  const pack = fs.readFileSync(path.join(ROOT, 'tools/pack240.sh'), 'utf8');
  assert.ok(pack.includes('src/characters/*/sprites/sprites.json'));
});

test('2.4 旧高清包：缺整个角色或缺单个动作 → 用安装包保底版，其余动作继续高清', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'naiwa-hd24-'));
  const bundled = path.join(dir, 'bundled');
  try {
    fs.cpSync(path.join(ROOT, 'src/characters/naizhu'), path.join(bundled, 'naizhu'), { recursive: true });
    fs.cpSync(path.join(ROOT, 'art/fallback-lq/characters/naizhu/sprites'), path.join(bundled, 'naizhu/sprites'), { recursive: true });
    fs.cpSync(path.join(ROOT, 'src/characters/naitao'), path.join(bundled, 'naitao'), { recursive: true });
    fs.cpSync(path.join(ROOT, 'art/fallback-lq/characters/naitao/sprites'), path.join(bundled, 'naitao/sprites'), { recursive: true });
    const pack = path.join(dir, 'sprites-hd');
    fs.mkdirSync(path.join(pack, 'pet/2x'), { recursive: true });
    fs.writeFileSync(path.join(pack, 'pet/2x/idle.webp'), 'x');
    fs.writeFileSync(path.join(pack, 'pet/2x/pushup.webp'), 'x');
    fs.cpSync(path.join(ROOT, 'src/characters/naizhu/sprites'), path.join(pack, 'characters/naizhu/sprites'), { recursive: true });
    const hdFile = path.join(pack, 'characters/naizhu/sprites/sprites.json');
    const hd = json(hdFile);
    delete hd.actions.eat;
    fs.writeFileSync(hdFile, JSON.stringify(hd));
    fs.rmSync(path.join(pack, 'characters/naizhu/sprites', hd.actions.walk.file));
    Hd._setRootForTest(pack);
    assert.equal(Hd.isFresh(pack), false);
    assert.equal(Hd.status().stale, true);
    const chars = Guests.loadCharacters(bundled, Hd.charSpriteDir);
    const pig = chars.find((c) => c.id === 'naizhu'), peach = chars.find((c) => c.id === 'naitao');
    assert.ok(pig.base.startsWith('naiwa-hd://'));
    assert.equal(pig.sprites.sheetScale, 1.5);
    assert.equal(pig.sprites.actions.idle.url, undefined);
    for (const n of ['eat', 'walk']) {
      const a = pig.sprites.actions[n];
      assert.equal(a.sheetScale, 0.7, n);
      assert.ok(a.url.startsWith('file://'), n);
      assert.ok(fs.existsSync(require('url').fileURLToPath(a.url)));
    }
    assert.ok(peach.base.startsWith('file://'));
    assert.equal(peach.sprites.sheetScale, 0.7);
    // 损坏的高清 json → 整个角色用保底版
    fs.writeFileSync(hdFile, '{broken');
    const again = Guests.loadCharacters(bundled, Hd.charSpriteDir).find((c) => c.id === 'naizhu');
    assert.ok(again && again.base.startsWith('file://'));
  } finally { Hd._resetForTest(); fs.rmSync(dir, { recursive: true, force: true }); }
});

const V = require('../src/shared/visit');
const GP = require('../src/shared/guestplay');
const Ach = require('../src/shared/achievements');
const Chars = require('../src/shared/characters');
const { createSim } = require('./helpers/stage-sim');
const NEW = ['nairenyu', 'naishu', 'naihema', 'dounai'];

test('2.4 新奶家人：四个动作都是 12fps 高清精灵，带锚点，角色数据有效', () => {
  assert.deepEqual(V.NEW.slice(0, NEW.length), NEW);
  for (const id of NEW) {
    const c = json(path.join(ROOT, 'src/characters', id, 'character.json'));
    const sp = json(path.join(ROOT, 'src/characters', id, 'sprites/sprites.json'));
    assert.deepEqual(Chars.validate(c, sp), [], id);
    for (const role of ['walk', 'idle', 'signature', 'leave']) {
      const a = sp.actions[c.clips[role]];
      assert.ok(a, id + '/' + role);
      assert.equal(a.fps || sp.fps, 12);
      assert.ok(a.cells >= 12, id + '/' + role);
      assert.equal(a.mouth.length, 2);
      assert.deepEqual(a.anchors.feet, sp.baseline);
    }
  }
});

test('2.4 来访轮换：新成员和双人组合都会来，单独频率设置生效', () => {
  const seen = new Set();
  for (let i = 0; i < 1000; i++) seen.add(V.pickNext(50, {}, null, () => (i + 0.5) / 1000));
  for (const k of [...NEW, 'sea', 'snack']) assert.ok(seen.has(k), k);
  const members = {};
  for (const id of V.MEMBERS) members[id] = { freq: 'off' };
  assert.equal(V.pickNext(50, { members }, null), null);
  members.dounai = { freq: 'more' };
  assert.equal(V.pickNext(50, { members }, null, () => 0.3), 'dounai');
  assert.equal(V.weights(50, { members }).snack, 0);
  assert.equal(V.memberScale({ members: { naishu: { scale: 1.2 } } }, 'naishu'), 1.2);
  assert.equal(V.memberScale({}, 'naishu'), 1);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'naiwa-set24-'));
  try {
    const { Store } = require('../src/main/store');
    const st = new Store(dir);
    st.set({ guest: { members: { naishu: { freq: 'less' } } } });
    st.set({ guest: { members: { naishu: { scale: 0.8 } } } });
    assert.deepEqual(new Store(dir).get().guest.members.naishu, { freq: 'less', scale: 0.8 });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('2.4 点选菜单：每位新成员有自己的动作和互动', () => {
  for (const id of NEW) {
    const c = json(path.join(ROOT, 'src/characters', id, 'character.json'));
    const acts = GP.menuItems(id, c.clips).flatMap((m) => (m.items || []).map((i) => i.act));
    assert.ok(acts.includes('clip:signature'), id);
    assert.ok(acts.includes('play:with_' + id), id);
    assert.deepEqual(GP.parse('play:with_' + id, id), { kind: 'play', name: 'with_' + id });
    assert.equal(GP.parse('play:with_' + id, 'sigma'), null);
  }
});

test('2.4 成就：第一次见到每位新成员分别解锁', () => {
  let st = {};
  for (const id of NEW) {
    assert.ok(!Ach.check(st, {}, {}).includes('meet_' + id));
    st = Ach.bump(st, 'meet_' + id);
    assert.ok(Ach.check(st, {}, {}).includes('meet_' + id));
  }
  assert.ok(Ach.check(st, {}, {}).includes('meet_family24'));
});

for (const kind of [...NEW, 'sea', 'snack']) {
  test(`2.4 来访模拟：${kind} 完整进场、互动、告别离开`, async () => {
    const sim = createSim();
    let done = false, result;
    sim.visits.begin(kind).then((r) => { done = true; result = r; });
    await sim.run(120000, () => done);
    assert.ok(done, '来访结束');
    assert.equal(result, true);
    assert.deepEqual(sim.sb.errors, []);
    for (const id of V.KIND_CHARS[kind]) {
      const gid = 'g_' + id;
      const c = json(path.join(ROOT, 'src/characters', id, 'character.json'));
      const clips = sim.cmds.filter((m) => m.gid === gid && m.op === 'play').map((m) => m.clip);
      assert.ok(clips.includes(c.clips.signature), id + ' signature');
      assert.ok(clips.includes('leave'), id + ' leave');
    }
    assert.equal(sim.layer.guests.size, 0);
  });
}

test('2.4 拖动新客人会暂停，松手后继续；点菜单能触发互动', async () => {
  const sim = createSim();
  let done = false;
  sim.visits.begin('nairenyu').then(() => { done = true; });
  await sim.run(30000, () => sim.cmds.some((m) => m.op === 'play' && m.clip === 'splash'));
  const gid = 'g_nairenyu';
  assert.ok(sim.visits.hold(gid, true));
  const t = sim.guest(gid).t;
  await sim.run(2000);
  assert.equal(sim.guest(gid).t, t);
  assert.ok(!sim.cmds.some((m) => m.op === 'fx' && m.kind === 'splash'));
  sim.visits.hold(gid, false);
  await sim.run(2000);
  assert.ok(sim.cmds.some((m) => m.op === 'fx' && m.kind === 'splash'));
  sim.visits.choose(gid, 'play:with_nairenyu');
  await sim.run(1500);
  sim.visits.choose(gid, 'leave');
  await sim.run(60000, () => done);
  assert.ok(done);
  assert.deepEqual(sim.sb.errors, []);
  const src = fs.readFileSync(path.join(ROOT, 'src/renderer/pet/visits.js'), 'utf8');
  assert.ok(!/new BrowserWindow|window\.open\(/.test(src));
});

test('2.4 渲染进程和主进程脚本语法全部正确', () => {
  const { execFileSync } = require('child_process');
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(d, e.name);
    return e.isDirectory() ? walk(p) : e.name.endsWith('.js') ? [p] : [];
  });
  for (const f of walk(path.join(ROOT, 'src'))) {
    const s = fs.readFileSync(f, 'utf8');
    const isModule = /^\s*(import|export)\s/m.test(s);
    execFileSync(process.execPath, ['--check', `--input-type=${isModule ? 'module' : 'commonjs'}`], { input: s, stdio: ['pipe', 'pipe', 'pipe'] });
  }
});
