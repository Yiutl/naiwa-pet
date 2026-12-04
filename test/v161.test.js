// v1.6.1：恢复 1.4/1.5 清晰度 + 高清精灵包探测
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), os = require('os');
const Hd = require('../src/main/hd-sprites');
const Guests = require('../src/main/guests');
const ROOT = path.join(__dirname, '..');

test('奶蛙 2x 已从 backup-2x-q86 还原（与备份同样大小）', () => {
  const a = path.join(ROOT, 'src/renderer/pet/sprites/2x');
  const b = path.join(ROOT, 'art/backup-2x-q86');
  const files = fs.readdirSync(b).filter((f) => f.endsWith('.webp'));
  assert.ok(files.length >= 30);
  for (const f of files) {
    assert.strictEqual(fs.statSync(path.join(a, f)).size, fs.statSync(path.join(b, f)).size, f);
  }
});

test('guest 精灵为原始分辨率（sheetScale 1.5）且不再降到 8fps，源树是高清版', () => {
  for (const id of ['couple', 'naitao', 'sigma', 'naizhu']) {
    const sp = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/characters', id, 'sprites/sprites.json'), 'utf8'));
    assert.ok(Math.abs(sp.sheetScale - 1.5) < 0.001, id + ' sheetScale ' + sp.sheetScale);
    for (const [n, a] of Object.entries(sp.actions)) {
      const fps = a.fps || sp.fps || 12;
      assert.strictEqual(fps, 12, id + '/' + n + ' fps=' + fps);
      assert.ok(fs.existsSync(path.join(ROOT, 'src/characters', id, 'sprites', a.file)), a.file);
    }
  }
});

test('高清包探测：能认出 sprites-hd，也能容忍多包一层目录', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'naiwa-hd-'));
  const pack = path.join(dir, 'sprites-hd');
  fs.mkdirSync(path.join(pack, 'pet', '2x'), { recursive: true });
  fs.writeFileSync(path.join(pack, 'pet', '2x', 'idle.webp'), 'x');
  assert.ok(Hd.looksLikePack(pack));
  assert.strictEqual(Hd.unwrap(pack), pack);
  assert.strictEqual(Hd.unwrap(dir), pack);
  const wrapped = path.join(dir, 'NaiwaPet-HD-Sprites-1.6.1');
  fs.mkdirSync(wrapped);
  fs.cpSync(pack, path.join(wrapped, 'sprites-hd'), { recursive: true });
  assert.ok(Hd.unwrap(wrapped).endsWith('sprites-hd'));
  fs.rmSync(dir, { recursive: true, force: true });
});

test('高清包：findHdRoot 认 userData/sprites-hd 和 NAIWA_HD；loadCharacters 改走高清 json 和 naiwa-hd 协议', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'naiwa-hd2-'));
  const pack = path.join(dir, 'sprites-hd');
  const cid = 'couple';
  fs.mkdirSync(path.join(pack, 'characters', cid, 'sprites'), { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'src/characters', cid, 'sprites/sprites.json'), path.join(pack, 'characters', cid, 'sprites', 'sprites.json'));
  fs.writeFileSync(path.join(pack, 'characters', cid, 'sprites', 'idle.webp'), 'x');
  fs.mkdirSync(path.join(pack, 'pet', '2x'), { recursive: true });
  fs.writeFileSync(path.join(pack, 'pet', '2x', 'idle.webp'), 'x');
  const fakeApp = { getPath: (n) => (n === 'userData' ? dir : path.join(dir, n)), getPathOf: () => dir };
  // exe path isn't used if userData hits first
  const found = Hd.findHdRoot({ getPath: (n) => { if (n === 'userData') return dir; if (n === 'exe') return path.join(dir, 'NaiwaPet.exe'); return dir; } });
  assert.strictEqual(found, pack);
  Hd._setRootForTest(pack);
  const st = Hd.status();
  assert.strictEqual(st.active, true);
  assert.strictEqual(st.petBase, 'naiwa-hd://pack/pet/');
  const bundled = path.join(ROOT, 'src/characters');
  const r = Hd.charSpriteDir(bundled, 'couple');
  assert.ok(r.base.startsWith('naiwa-hd://pack/characters/couple/sprites/'));
  const chars = Guests.loadCharacters(bundled, Hd.charSpriteDir);
  const couple = chars.find((c) => c.id === 'couple');
  assert.ok(couple);
  assert.strictEqual(couple.sprites.sheetScale, 1.5);
  assert.strictEqual(couple.base, r.base);
  Hd._resetForTest();
  const r2 = Hd.charSpriteDir(bundled, 'couple');
  assert.ok(r2.base.startsWith('file:'));
  fs.rmSync(dir, { recursive: true, force: true });
});

test('1.6.1 运行时走高清前缀；安装包仍带压缩保底；主进程注册 naiwa-hd 协议', () => {
  const pet = fs.readFileSync(path.join(ROOT, 'src/renderer/pet/pet.js'), 'utf8');
  assert.ok(pet.includes('init.hdPetBase') && pet.includes('sheetUrl') && pet.includes('naiwa-hd://pack/pet/'));
  const main = fs.readFileSync(path.join(ROOT, 'src/main/main.js'), 'utf8');
  assert.ok(main.includes("registerSchemesAsPrivileged") && main.includes("Hd.activate") && main.includes('hdPetBase'));
  const html = fs.readFileSync(path.join(ROOT, 'src/renderer/panel/index.html'), 'utf8');
  const js = fs.readFileSync(path.join(ROOT, 'src/renderer/panel/panel.js'), 'utf8');
  assert.ok(html.includes('id="hd-hint"') && js.includes('hdSprites') && js.includes('NaiwaPet-HD-Sprites'));
  assert.ok(fs.existsSync(path.join(ROOT, 'art/fallback-lq/pet-2x/idle.webp')));
  assert.ok(fs.existsSync(path.join(ROOT, 'art/fallback-lq/characters/couple/sprites/sprites.json')));
  const lq = JSON.parse(fs.readFileSync(path.join(ROOT, 'art/fallback-lq/characters/couple/sprites/sprites.json'), 'utf8'));
  assert.ok(lq.sheetScale < 1.4, 'fallback is the 1.6.0 downscaled set');
});

test('高清包不会调用真实鼠标 API（回归）', () => {
  for (const f of ['src/main/hd-sprites.js', 'src/renderer/pet/pet.js', 'src/renderer/guest/guest.js', 'src/renderer/pet/visits.js']) {
    const s = fs.readFileSync(path.join(ROOT, f), 'utf8');
    assert.ok(!/moveMouse|setCursorPos|mouse_event|SetCursor|sendInput/i.test(s), f);
  }
});
