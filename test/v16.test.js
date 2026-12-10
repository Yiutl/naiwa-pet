// v1.6：奶猪＆奶桃亲密互动 + 西格玛武器 的数据 / 设置 / 脚本约束
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const Aff = require('../src/shared/affection.js'), Chars = require('../src/shared/characters.js');
const Store = require('../src/main/store.js').Store || require('../src/main/store.js');
const ROOT = path.join(__dirname, '..', 'src', 'characters');
const J = (id, f) => JSON.parse(fs.readFileSync(path.join(ROOT, id, f), 'utf8'));
const couple = J('couple', 'character.json'), cs = J('couple', 'sprites/sprites.json'), sigma = J('sigma', 'character.json'), ss = J('sigma', 'sprites/sprites.json');

test('couple：双人包通过校验，6 个亲密 clip + idle 都在，且每个 clip 配了奶猪 / 奶桃各自的台词', () => {
  assert.strictEqual(couple.kind, 'duo');
  assert.deepStrictEqual(Chars.validate(couple, cs), []);
  const clips = ['cuddle', 'kiss', 'carry', 'sit', 'hip', 'blanket'];
  for (const c of clips) {
    assert.ok(cs.actions[couple.clips[c]], c);
    assert.ok(couple.lines[c + '_peach'].length >= 3 && couple.lines[c + '_pig'].length >= 2, c + ' 台词');
  }
  assert.ok(couple.lines.dazed_peach.length && couple.lines.dazed_pig.length && couple.lines.frog_peek.length && couple.lines.frog_side.length);
  assert.strictEqual(cs.stand, 218);   // 和单人奶猪同比例
});
test('couple：台词只有暧昧 / 卡通，不含露骨词', () => {
  const bad = /裸|性交|做爱|生殖|阴|乳|精液|插入|高潮|\bsex\b|nude|naked|penis|vagina|boob/i;
  for (const v of Object.values(couple.lines)) for (const t of v) assert.ok(!bad.test(t), t);
  for (const v of Object.values(sigma.lines)) for (const t of v) assert.ok(!bad.test(t) && !/血|砍|杀|死/.test(t), t);
});
test('couple：标记点（亲到 / 撞到 / 盖被 / 掀被）都落在 clip 时长内', () => {
  for (const [name, a] of Object.entries(cs.actions)) { if (!a.marks) continue; for (const [m, t] of Object.entries(a.marks)) assert.ok(t >= 0 && t <= a.dur + 0.01, `${name}.${m}=${t} dur=${a.dur}`); }
  assert.ok(cs.actions.kiss.marks.kiss > 0 && cs.actions.hip.marks.bump > 0 && cs.actions.blanket.marks.pop < cs.actions.blanket.marks.out);
});
test('sigma：6 个新武器 / 蓄力 clip + 命中时间点 + 枪口 / 手的位置', () => {
  assert.deepStrictEqual(Chars.validate(sigma, ss), []);
  const w = ['hammer', 'slipper', 'bazooka', 'nunchaku', 'combo', 'aura'];
  for (const c of w) { assert.ok(ss.actions[sigma.clips[c]], c); assert.ok(sigma.lines['weapon_' + c].length >= 2, c); }
  assert.ok(sigma.lines.avenge.length && sigma.lines.hit.length);
  const a = ss.actions;
  assert.ok(a.hammer.marks.hit > 1 && a.hammer.hit.length === 2);
  assert.ok(a.slipper.marks.release > 1 && a.slipper.tip);
  assert.ok(a.bazooka.marks.fire > 1 && a.bazooka.muzzle);
  assert.ok(a.combo.marks.jab1 < a.combo.marks.jab2 && a.combo.marks.jab2 < a.combo.marks.hit);
  assert.ok(a.nunchaku.marks.hit > 1);
  for (const n of w) for (const [m, t] of Object.entries(a[n].marks || {})) assert.ok(t <= a[n].dur + 0.01, `${n}.${m}`);
});
test('sigma：武器概率：低亲密度多半掏武器，高亲密度很少；西格玛只打画出来的光标（脚本里没有任何真实鼠标 API）', () => {
  const p = sigma.visit.weapons; assert.ok(p.low > p.mid && p.mid > p.high && p.low >= 0.6 && p.high <= 0.2);
  for (const f of ['src/renderer/pet/visits.js', 'src/renderer/guest/guest.js']) {
    const s = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
    assert.ok(!/moveMouse|setCursorPos|mouse_event|SetCursor|robot|nut-js|sendInput/i.test(s), f);
  }
  // 2.0：不再有单独的客人窗口（舞台模式画在桌宠窗口里，空白处照样逐像素点穿）
  const g = fs.readFileSync(path.join(__dirname, '..', 'src/main/guests.js'), 'utf8');
  assert.ok(!/BrowserWindow/.test(g) && !fs.existsSync(path.join(__dirname, '..', 'src/main/preload-guest.js')));
});
test('亲密度：intimate 小幅加分；设置默认「奶家人亲密互动」开，旧存档自动补上', () => {
  const s = Aff.apply(Aff.init(), 'intimate', Date.now()); assert.strictEqual(s.value, 41);
  const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'naiwa-t16-'));
  fs.writeFileSync(path.join(dir, 'naiwa-settings.json'), JSON.stringify({ freq: 'full', visits: false }));
  const st = new Store(dir).get(); assert.strictEqual(st.intimate, true); assert.strictEqual(st.visits, false);
});
test('面板：亲密互动开关存在并读写 settings.intimate', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'src/renderer/panel/index.html'), 'utf8'), js = fs.readFileSync(path.join(__dirname, '..', 'src/renderer/panel/panel.js'), 'utf8');
  assert.ok(html.includes('id="s-intimate"') && html.includes('奶家人亲密互动')); assert.ok(js.includes("intimate: e.target.checked") && js.includes('settings.intimate !== false'));
});
test('奶桃 1.6 更骚：吐舌 / 舔唇挑眉 / 招摇待机 三个 clip + 台词，且仍是卡通暧昧不露骨', () => {
  const c = J('naitao', 'character.json'), sp = J('naitao', 'sprites/sprites.json');
  assert.deepStrictEqual(Chars.validate(c, sp), []);
  for (const k of ['tease', 'lick', 'sassy']) { assert.ok(sp.actions[c.clips[k]], k); assert.ok(c.lines[k].length >= 4, k); }
  assert.ok(sp.actions.sassy.loop && sp.actions.idle.seq.length >= 30, '待机循环没被裁');
  assert.ok(c.personality.sassy >= 0.9);
  const bad = /裸|性交|做爱|生殖|阴|乳|精液|插入|高潮/;
  for (const v of Object.values(c.lines)) for (const t of v) assert.ok(!bad.test(t), t);
});
