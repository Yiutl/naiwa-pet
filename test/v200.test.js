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
    assert.ok(bad <= 2 || n === 'pushup', `${n} 有 ${bad} 格离群`);   // 2.1 俯卧撑：侧身趴着，眼睛只是大概位置（不挂任何配饰，见 v210 测试）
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

// ---------- M2 舞台模式（内存方案 1） ----------
const Stage = require('../src/main/stage.js');
test('M2 舞台：工作区全宽、底边对齐奶蛙、高度够放大的客人', () => {
  const r = Stage.stageRect({ x: 1382, y: 600, width: 420, height: 480 }, { x: 0, y: 0, width: 1920, height: 1040 }, 1, 1);
  assert.deepEqual(r, { x: 0, y: 560, width: 1920, height: 520 });
  const r2 = Stage.stageRect({ x: 100, y: 300, width: 630, height: 720 }, { x: -1920, y: 0, width: 1920, height: 1080 }, 1.5, 1.4);
  assert.equal(r2.x, -1920); assert.equal(r2.y + r2.height, 1020); assert.equal(r2.height, Math.round(520 * 1.5 * 1.4));
  assert.equal(Stage.stageRect({ x: 0, y: 0, width: 420, height: 480 }, { x: 0, y: 0, width: 800, height: 600 }, 1, 0.6).height, 520, '客人缩小也不会比原来矮');
});
test('M2 舞台：奶蛙在舞台里不出界；贴边 / 拖拽 / 隐藏 / 截图模式不进舞台', () => {
  const rect = { x: 0, y: 560, width: 1920, height: 520 }, size = { w: 420, h: 480 };
  assert.deepEqual(Stage.clampOff({ x: 5000, y: 999 }, rect, size), { x: 1920 - 294, y: 40 });
  assert.deepEqual(Stage.clampOff({ x: -999, y: -5 }, rect, size), { x: -126, y: 0 });
  assert.ok(Stage.canStage({ visible: true }));
  for (const k of ['edge', 'dragging', 'eating', 'shot']) assert.ok(!Stage.canStage({ visible: true, [k]: true }), k);
  assert.ok(!Stage.canStage({ visible: false }));
});
test('M2 不再有客人窗口：主进程没有 GuestHost，导演的 gcmd 交给本窗口的客人层', () => {
  const main = read('src/main/main.js'), st = read('src/renderer/pet/stage.js'), html = read('src/renderer/pet/index.html');
  assert.ok(!/GuestHost|preload-guest/.test(main));
  assert.ok(/ipcMain\.handle\('pet:stage'/.test(main) && /function petBounds/.test(main));
  assert.ok(/NaiwaGuestStage\.create/.test(st) && /api\.stage\(true\)/.test(st));
  assert.ok(html.indexOf('id="gc"') < html.indexOf('id="stage"'), '客人画布在奶蛙后面');
  assert.ok(html.includes('../guest/guest.js') && html.includes('guestplay.js'));
  // 拖奶蛙 / 隐藏 / 改大小 / 换屏都会先收场
  assert.ok(/stageOff\('drag'\)/.test(main) && /stageOff\('hidden'\)/.test(main) && /stageOff\('scale'\)/.test(main) && /stageOff\('display'\)/.test(main));
  // 鼠标坐标先换成奶蛙本体坐标
  const pet = read('src/renderer/pet/pet.js');
  assert.ok(/function hitE\(e\)/.test(pet) && !/hitAt\(e\.clientX, e\.clientY\)/.test(pet));
});
test('M2 客人层：工厂化、能点中客人、能拖、用户偏移在下一次走路时并入', () => {
  global.window = global.window || {};
  delete require.cache[require.resolve('../src/renderer/guest/guest.js')];
  require('../src/renderer/guest/guest.js');
  assert.equal(typeof window.NaiwaGuestStage.create, 'function');
  const src = read('src/renderer/guest/guest.js');
  assert.ok(/function hit\(x, y\)/.test(src) && /function nudge\(gid, dx\)/.test(src));
  assert.ok(/if \(user\.has\(g\.gid\)\) \{ g\.x = gx\(g\); user\.delete\(g\.gid\); \}/.test(src));
  assert.ok(/bubblesEl\.style\.setProperty\('--k'/.test(src), '不改奶蛙页面的 --k');
  assert.ok(/d\.gk/.test(src) && /alpha/.test(src));
});
test('M2 客人设置默认值', () => {
  const s = read('src/main/store.js');
  assert.ok(/guest: \{ scale: 1, opacity: 1, freq: 'follow', members: \{\} \}/.test(s));
  assert.ok(/freqOf\(\)/.test(read('src/renderer/pet/visits.js')));
});

// ---------- M3 属性数据：饱食度 / 成就 / 统计 ----------
const Sat = require('../src/shared/satiety.js'), Ach = require('../src/shared/achievements.js');
const H = 3600000;
test('M3 饱食度：按墙钟每小时 −4，最低 0；时钟回拨不加', () => {
  const s = { value: 70, last: 1 };
  assert.equal(Sat.current(s, 1 + 5 * H).value, 50);
  assert.equal(Sat.current(s, 100 * H).value, 0);
  assert.equal(Sat.current({ value: 70, last: 0 }, 5 * H).value, 70, '没记录过时间 = 从现在开始算');
  assert.equal(Sat.current({ value: 70, last: 10 * H }, 5 * H).value, 70);
  assert.equal(Sat.current(null, 123).value, Sat.DEFAULT);
  assert.equal(Sat.level(10), 'starving'); assert.equal(Sat.level(30), 'hungry'); assert.equal(Sat.level(60), 'ok'); assert.equal(Sat.level(80), 'full');
});
test('M3 投喂：按食物加；95 以上拒绝（只结算衰减）；不超过 100', () => {
  const r = Sat.feed({ value: 20, last: 0 }, 'melon', 0);
  assert.equal(r.state.value, 45); assert.equal(r.gained, 25); assert.ok(!r.refused); assert.equal(r.level, 'ok');
  assert.equal(Sat.feed({ value: 90, last: 0 }, 'bottle', 0).state.value, 100);
  const no = Sat.feed({ value: 96, last: 0 }, 'cookie', 0); assert.ok(no.refused); assert.equal(no.state.value, 96);
  assert.equal(Sat.feed({ value: 50, last: 0 }, 'unknown', 0).gained, Sat.FOODS.cookie);
  assert.equal(Sat.hoursUntilHungry({ value: 75, last: 0 }, 0), 10);
});
test('M3 统计：事件计数 + 一起过的天数（同一天只算一次）', () => {
  const d1 = new Date(2026, 11, 10, 10).getTime(), d2 = new Date(2026, 11, 11, 9).getTime();
  let st = Ach.bump({}, 'feed', d1); st = Ach.bump(st, 'guestFeed', d1); st = Ach.bump(st, 'pat', d1); st = Ach.bump(st, 'nope', d2);
  assert.equal(st.feeds, 2); assert.equal(st.pats, 1); assert.equal(st.days, 2);
  assert.deepEqual(Object.keys(Ach.stats({})).sort(), [...Ach.STAT_KEYS, 'lastDay'].sort());
});
test('M3 成就：达到门槛才解锁，已解锁的不重复；名字有奶蛙味', () => {
  assert.deepEqual(Ach.check({}, {}, {}), []);
  assert.deepEqual(Ach.check({ feeds: 1 }, {}, {}), ['first_feed']);
  assert.deepEqual(Ach.check({ feeds: 1 }, {}, { first_feed: 1 }), []);
  assert.ok(Ach.check({}, { affection: 70 }, {}).includes('aff_65'));
  assert.ok(Ach.check({ hi5s: 10, hugs: 10 }, {}, {}).includes('guest_20'));
  const ids = Ach.LIST.map((a) => a.id); assert.equal(new Set(ids).size, ids.length); assert.ok(ids.length >= 15);
  assert.ok(Ach.LIST.some((a) => a.name === '饭呢。') && Ach.LIST.some((a) => a.name === '哟齁齁齁'));
  assert.equal(Ach.info('starved').name, '饭呢。');
});
test('M3 接线：主进程投喂先结算饱食度；亲密度事件同时记统计 / 成就；默认值', () => {
  const m = read('src/main/main.js'), st = read('src/main/store.js');
  assert.ok(/function feedPet\(food, by\)/.test(m) && /ipcMain\.handle\('pet:feed'/.test(m));
  assert.ok(/Ach\.bump\(s\.stats, e, now\)/.test(m) && /sendPet\('pet:achv'/.test(m));
  assert.ok(/satiety: \{ value: 70, last: 0 \}/.test(st) && /stats: \{\}/.test(st) && /achievements: \{\}/.test(st));
  const p = read('src/renderer/pet/pet.js');
  assert.ok(/api\.feed\(\{ food, by: opt\.by \|\| null \}\)/.test(p) && /function feedAnim\(food, r, opt = \{\}\)/.test(p));
  assert.ok(!/feed: 'feed', punch/.test(p), '投喂的亲密度改由主进程结算（太饱不加）');
  const A = require('../src/shared/affection.js');
  const a = A.apply({ value: 50, last: 0, neglect: 0, day: '', dayGain: 0 }, 'hug', Date.now()); assert.equal(a.value, 52);
});

// ---------- M4 设置页重排 ----------
test('M4 独立的「奶蛙」属性页：亲密度（从工资条搬过来）+ 饱食度 + 投喂按钮 + 成就 + 统计', () => {
  const h = read('src/renderer/panel/index.html'), js = read('src/renderer/panel/panel.js');
  assert.ok(h.includes('data-tab="pet"') && h.includes('id="view-pet"'));
  const wage = h.slice(h.indexOf('id="view-wage"'), h.indexOf('id="view-pet"'));
  assert.ok(!wage.includes('id="aff"'), '工资条里不再放亲密度');
  const pv = h.slice(h.indexOf('id="view-pet"'), h.indexOf('id="view-settings"'));
  for (const id of ['id="aff"', 'id="sat"', 'id="feedRow"', 'id="achvGrid"', 'id="statList"']) assert.ok(pv.includes(id), id);
  for (const f of ['bottle', 'cookie', 'melon']) assert.ok(pv.includes(`data-food="${f}"`));
  assert.ok(h.includes('shared/satiety.js') && h.includes('shared/achievements.js'));
  assert.ok(/function fillPet\(\)/.test(js) && /Sat\.current\(settings\.satiety/.test(js) && /Ach\.LIST/.test(js));
  assert.ok(/ipcMain\.on\('panel:feed'/.test(read('src/main/main.js')) && /createPanel\('pet'\)/.test(read('src/main/main.js')));
});
test('M4 设置：贴边隐藏开关（R3）+ 客人大小 / 透明度 / 频率', () => {
  const h = read('src/renderer/panel/index.html'), js = read('src/renderer/panel/panel.js');
  assert.ok(h.includes('id="s-edge"') && /edgeHide: e\.target\.checked/.test(js) && /\$\('s-edge'\)\.checked = settings\.edgeHide !== false/.test(js));
  for (const id of ['s-gscale', 's-galpha', 's-gfreq']) assert.ok(h.includes(`id="${id}"`), id);
  assert.ok(/api\.set\(\{ guest: patch \}\)/.test(js));
  assert.ok(/sendPet\('pet:stageOpts', s\.guest\)/.test(read('src/main/main.js')), '改客人设置时舞台上的客人立刻跟着变');
});

// ---------- M5 行为：蹭蹭 / 求摸 / 红温 / 讨饭 ----------
const Mood = require('../src/shared/mood.js');
test('M5 心情决策：饿了先讨饭（饿扁了更勤），高亲密度隔一阵求摸，低亲密度有概率红温', () => {
  const MIN = 60000, now = 100 * MIN;
  assert.equal(Mood.next({ now, sat: 30, aff: 50, last: {} }), 'beg');
  assert.equal(Mood.next({ now, sat: 30, aff: 50, last: { beg: now - 5 * MIN } }), null);
  assert.equal(Mood.next({ now, sat: 10, aff: 50, last: { beg: now - 5 * MIN } }), 'beg', '饿扁了 5 分钟一次');
  assert.equal(Mood.next({ now, sat: 30, aff: 50, last: { beg: now - 13 * MIN, snooze: now - 13 * MIN } }), null, '说了等会儿就多等 8 分钟');
  assert.equal(Mood.next({ now, sat: 30, aff: 50, last: { beg: now - 21 * MIN, snooze: now - 21 * MIN } }), 'beg');
  assert.equal(Mood.next({ now, sat: 30, aff: 90, last: { ask: now - 99 * MIN } }), 'beg', '饿了先讨饭，不撒娇');
  assert.equal(Mood.next({ now, sat: 60, aff: 90, last: { ask: now - 26 * MIN } }), 'askPat');
  assert.equal(Mood.next({ now, sat: 60, aff: 90, last: { ask: now - 10 * MIN } }), null);
  assert.equal(Mood.next({ now, sat: 60, aff: 90, last: {} }), null, '刚启动不马上求');
  assert.equal(Mood.next({ now, sat: 60, aff: 10, last: {}, rng: () => 0.1 }), 'red');
  assert.equal(Mood.next({ now, sat: 60, aff: 10, last: {}, rng: () => 0.9 }), null);
  assert.equal(Mood.next({ now, sat: 60, aff: 10, last: { red: now - MIN }, rng: () => 0 }), null);
  assert.equal(Mood.next({ now, sat: 60, aff: 50, last: {}, rng: () => 0 }), null, '普通交情不闹');
  const g = Mood.nextAskGap(() => 0.5); assert.ok(g >= 25 * MIN && g <= 45 * MIN);
});
test('M5 蹭蹭：高亲密度 + 停留 1.2 秒 + 冷却 90 秒；低亲密度点头多半红温', () => {
  assert.ok(Mood.nuzzleOk({ aff: 70, hoverMs: 1300, now: 1e6, last: 0 }));
  assert.ok(!Mood.nuzzleOk({ aff: 60, hoverMs: 3000, now: 1e6, last: 0 }));
  assert.ok(!Mood.nuzzleOk({ aff: 90, hoverMs: 800, now: 1e6, last: 0 }));
  assert.ok(!Mood.nuzzleOk({ aff: 90, hoverMs: 3000, now: 1e6, last: 1e6 - 30000 }));
  assert.equal(Mood.headReaction(10, () => 0.1), 'angry'); assert.equal(Mood.headReaction(50, () => 0.1), 'sideEye');
});
test('M5 接线：讨饭 / 求摸用两个按钮的气泡；蹭蹭往鼠标那边、记亲密度；红温冒气 + 脸红；成就等说完话再报', () => {
  const p = pet();
  assert.ok(/function askChoice\(title, yesLabel, noLabel/.test(p) && /askChoice\(line\(starving \? 'starving' : 'hungry'\) \|\| '饭呢。', '投喂', '等会儿'\)/.test(p));
  assert.ok(/askChoice\(line\('ask:pat'\) \|\| '摸一下。就一下。', '摸摸', '不要'\)/.test(p));
  assert.ok(/function nuzzle\(\)/.test(p) && /api\.affect\('nuzzle'\)/.test(p) && /mirror: dir < 0/.test(p));
  assert.ok(/function redFace\(\)/.test(p) && /drawSteam/.test(p) && /drawFlush/.test(p));
  assert.ok(/if \(!SHOT\) moodTick\(\);/.test(p) && /achvQueue/.test(p));
  assert.ok(/say: null \}\);\n  const ok = await askChoice/.test(p), '求的时候动作不自带台词（不会把按钮盖掉）');
  const html = read('src/renderer/pet/index.html'); assert.ok(html.includes('shared/mood.js') && html.includes('shared/satiety.js'));
});
test('M5 台词：讨饭 / 饿扁 / 蹭蹭 / 求摸 / 红温都有，而且是奶蛙的调调（短、平）', () => {
  const L = JSON.parse(read('src/shared/lines.json')).lines;
  for (const on of ['hungry', 'starving', 'beg:later', 'feed:full', 'nuzzle', 'ask:pat', 'ask:no', 'ask:yes', 'mood:low']) {
    const ls = L.filter((l) => l.on === on); assert.ok(ls.length >= 3, on);
    for (const l of ls) assert.ok(l.t.length <= 18, l.t);
  }
  assert.ok(L.some((l) => l.on === 'hungry' && l.t === '饭呢。'));
});

// ---------- M6 来访点选 + 新互动 ----------
const GP = require('../src/shared/guestplay.js');
test('M6 客人菜单：每个客人有自己的动作 + 和奶蛙的互动 + 送客；双人精灵只能分开 / 送客', () => {
  const chars = {}; for (const id of ['naizhu', 'naitao', 'sigma']) chars[id] = JSON.parse(read(`src/characters/${id}/character.json`));
  for (const id of Object.keys(chars)) {
    const m = GP.menuItems(id, chars[id].clips);
    const acts = m.flatMap((x) => (x.items ? x.items.map((i) => i.act) : x.act ? [x.act] : []));
    assert.ok(acts.includes('leave'), id);
    for (const a of acts) assert.ok(GP.parse(a, id), `${id} ${a}`);
    for (const [n] of GP.ACTS[id]) assert.ok(chars[id].clips[n], `${id} 没有动作 ${n}`);
    assert.ok(acts.some((a) => a.startsWith('play:')), id);
  }
  assert.deepEqual(GP.menuItems('couple').map((x) => x.act).filter(Boolean), ['split', 'leave']);
  assert.equal(GP.parse('play:flick', 'naizhu'), null, '奶猪不弹脑门');
  assert.equal(GP.parse('clip:hammer', 'sigma'), null, '武器不在点选菜单里');
  assert.equal(GP.parse('rm -rf', 'sigma'), null);
  assert.ok(Object.keys(GP.PLAYS).length >= 6 && GP.IDLE_MS >= 15000);
});
test('M6 新互动台词：每个客人的互动都有自己的台词', () => {
  for (const [id, keys] of Object.entries({ naizhu: ['chosen', 'hi5', 'hug', 'feed', 'nap', 'drag'], naitao: ['chosen', 'hi5', 'hug', 'feed', 'mabu', 'mabuWin', 'mabuLose', 'drag'], sigma: ['chosen', 'hi5', 'flickFrog', 'mabu', 'mabuWin', 'mabuLose', 'drag'] })) {
    const c = JSON.parse(read(`src/characters/${id}/character.json`));
    for (const k of keys) assert.ok(Array.isArray(c.lines[k]) && c.lines[k].length >= 2, `${id}.${k}`);
  }
});
test('M6 接管：点了客人 → 剧本停下不清场 → 归位（拆双人、解冻、不靠）→ 按点的做 → 没人点 20 秒后自己走', () => {
  const v = visits();
  assert.ok(/function choose\(gid, act\)/.test(v) && /cur\.takeReq = req; cur\.aborted = true;/.test(v));
  assert.ok(/e === ABORT && cur && cur\.takeReq && !cur\.hard/.test(v) && /await interactive\(L, k\)/.test(v));
  assert.ok(/async function normalize\(L, k\)/.test(v) && /cid === 'couple'/.test(v) && /op: 'freeze', gid, on: false/.test(v));
  assert.ok(/performance\.now\(\) > c\.inter\.until/.test(v) && /GP\.IDLE_MS/.test(v));
  assert.ok(/cur\.hard = true/.test(v), '拖拽 / 隐藏这类硬中止不会被接管吞掉');
  for (const n of Object.keys(GP.PLAYS)) assert.ok(new RegExp(`async ${n}\\(gid, cid`).test(v), n);
  assert.ok(/h\.frogFeed && h\.frogFeed\(\{ food: pick/.test(v), '客人喂奶蛙也走饱食度');
  assert.ok(/if \(q\.name !== 'feed'\) h\.affect/.test(v), '喂食不重复加亲密度');
  const g = read('src/renderer/guest/guest.js'); assert.ok(/kind === 'stars'/.test(g) && /kind === 'zzz'/.test(g));
  const p = pet(); assert.ok(/function onGuestClick\(g\)/.test(p) && /visits\.menuFor\(g\.gid\)/.test(p) && /api\.onGuestChoose/.test(p));
  const m = main(); assert.ok(/function guestMenu\(g\)/.test(m) && /sendPet\('guest:choose'/.test(m));
});
