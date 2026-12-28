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
