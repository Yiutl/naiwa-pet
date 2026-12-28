// v2.1.0：拖客人修复（拎起来 = 剧本暂停，松手接着演）+ 定时器 / 提醒 / 摸鱼档案 / 老板键 / 新衣服 / 新动作
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const { createSim } = require('./helpers/stage-sim');

const drag = async (s, gid, dx, ms) => { const n = 12; for (let i = 0; i < n; i++) { s.layer.nudge(gid, dx / n); await s.run(ms / n); } };

test('拖客人 ①：走路中被拎起 → 不再边走边滑、动画定住；松手从新位置重新走到奶蛙身边，照常互动', async () => {
  const s = createSim();
  const done = s.visits.begin('pig');
  assert.ok(await s.run(15000, () => { const g = s.guest('g_pig'); return g && g.walk && g.x < 1700; }), '奶猪在走进来');
  const walkTo = s.cmds.find((c) => c.op === 'walk' && c.gid === 'g_pig').to;
  assert.ok(s.visits.hold('g_pig', true));
  const g = s.guest('g_pig'), x0 = g.x, t0 = g.t, cmds0 = s.cmds.length;
  await drag(s, 'g_pig', -620, 3000);   // 拎着往奶蛙另一边拖
  assert.strictEqual(g.x, x0, '拎着的时候剧本里的走路不推进（不会边走边滑）');
  assert.strictEqual(g.t, t0, '拎着的时候走路动画定住');
  assert.ok(Math.abs(s.layer.posOf('g_pig').x - (x0 - 620)) < 1, '画的位置跟着手走');
  assert.ok(!s.evts.some((e) => e.type === 'arrived'), '拎着不算走到了');
  assert.strictEqual(s.cmds.slice(cmds0).filter((c) => c.op !== 'hold').length, 0, '拎着的时候导演不往下演');
  await s.run(20000);   // 拎很久也不会超时把剧本跳过去
  assert.strictEqual(s.cmds.slice(cmds0).filter((c) => c.op !== 'hold').length, 0, '拎很久剧本也不跳步');
  const dropX = s.layer.posOf('g_pig').x;
  s.visits.hold('g_pig', false);
  assert.ok(Math.abs(g.x - dropX) < 1e-6, '松手：位置就是放下的地方（不会弹回去）');
  assert.ok(g.walk && Math.abs(g.walk.to - walkTo) < 1, '松手：从新位置接着走向原来的站位');
  assert.strictEqual(g.clip, 'walk');
  assert.ok(s.evts.some((e) => e.type === 'released' && e.gid === 'g_pig'));
  assert.ok(await s.run(30000, () => s.evts.some((e) => e.type === 'arrived' && e.gid === 'g_pig')), '走回奶蛙身边');
  const nArr = s.cmds.length;
  await s.run(4000);
  assert.ok(s.cmds.slice(nArr).some((c) => c.op === 'say' && c.gid === 'g_pig'), '到了照常打招呼（互动没有被跳过）');
  assert.ok(s.visits.visiting, '没有被当成送客');
  assert.ok(await s.run(90000, () => !s.visits.visiting));
  assert.strictEqual(await done, true, '整场来访正常演完');
  assert.deepStrictEqual(s.sb.errors, []);
});

test('拖客人 ②：点了互动、正走向奶蛙时被拖走 → 松手按新位置重新找路，互动照做；互动进行中被拎也是暂停再继续；拖不算送客', async () => {
  const s = createSim();
  s.visits.begin('pig');
  assert.ok(await s.run(30000, () => s.evts.some((e) => e.type === 'arrived' && e.gid === 'g_pig')));
  await s.run(3000);
  s.visits.choose('g_pig', 'play:hug');
  const c0 = s.cmds.length;
  assert.ok(await s.run(8000, () => s.cmds.slice(c0).some((c) => c.op === 'walk' && c.gid === 'g_pig')), '接管后走向奶蛙');
  await s.run(150);
  const g = s.guest('g_pig');
  assert.ok(g.walk, '还在走（接近阶段）');
  s.visits.hold('g_pig', true);
  await drag(s, 'g_pig', -(g.x - 860), 1500);   // 拖到奶蛙左边去
  await s.run(25000);   // 拎着超过 20 秒的“没人理就走”，也不会走
  assert.ok(s.visits.visiting && s.visits.interactive, '拎着不算不理、更不算送客');
  assert.ok(!s.cmds.slice(c0).some((c) => c.op === 'fx' && c.kind === 'hearts'), '拎着的时候没有跳过接近、直接抱');
  s.visits.hold('g_pig', false);
  const rel = s.cmds.filter((c) => c.op === 'hold' && !c.on).pop();
  assert.ok(rel && Math.abs(rel.to - (s.frogX - 64)) < 1, `松手重新找路：改站到奶蛙左边（${rel && rel.to}）`);
  assert.ok(g.walk && g.walk.to < s.frogX);
  const c1 = s.cmds.length;
  assert.ok(await s.run(15000, () => s.cmds.slice(c1).some((c) => c.op === 'fx' && c.kind === 'hearts')), '走到了照样抱（互动没被跳过）');
  assert.ok(Math.abs(g.x - (s.frogX - 64)) < 2, '站在新的一边');
  // 抱着的时候被拎起来：动作暂停，松手接着把它做完
  await s.run(400);
  s.visits.hold('g_pig', true);
  const c2 = s.cmds.length;
  await drag(s, 'g_pig', -40, 600); await s.run(6000);
  assert.ok(!s.cmds.slice(c2).some((c) => c.op === 'lean' && c.angle === 0), '拎着：抱的这一步停着不往下走');
  s.visits.hold('g_pig', false);
  assert.ok(await s.run(6000, () => s.cmds.slice(c2).some((c) => c.op === 'lean' && c.angle === 0)), '松手：把这一步做完');
  assert.ok(s.visits.interactive, '做完还在（没被当成送客）');
  assert.deepStrictEqual(s.sb.errors, []);
});

test('拖客人：接线 —— 移动超过 6px 才算拎，松手 / 光标离开 / 失焦都放下；不拖只点照样出菜单', () => {
  const pet = read('src/renderer/pet/pet.js'), g = read('src/renderer/guest/guest.js'), v = read('src/renderer/pet/visits.js');
  assert.ok(/Math\.abs\(e\.screenX - gdown\.sx\) > 6\) \{ gdown\.moved = true; if \(visits\) visits\.hold\(gdown\.gid, true\)/.test(pet));
  assert.ok(pet.includes("addEventListener('mouseleave', () => { hoverStart = 0; dropGuest();") && pet.includes("addEventListener('blur', () => { dropGuest(); })"));
  assert.ok(pet.includes('if (!g.moved) onGuestClick(g)'));
  assert.ok(g.includes("if (g.held && clip === g.clip) { clip = 'idle'; t = 0; }"), '拎着画待机第一格 + 晃');
  assert.ok(v.includes('if (held.size) c.inter.until'));
});

// ---------- T0 计时提醒 ----------
const R = require('../src/shared/reminders');
const MIN = 60000;
const CTX = { boss: false, hidden: false, stage: false, edge: false, busy: false, sleeping: false, idleMs: 0, working: true };
const cfgD = () => R.cfgOf({ reminders: { water: { on: true, every: 60 }, sit: { on: true, every: 50 } } });

test('提醒：到点才响；两条快到期的合并成一次；两次之间至少隔 1 分钟；回话后按间隔 / 稍后重排', () => {
  const cfg = cfgD(), t0 = 1e12, st = R.create(t0); R.reschedule(st, cfg, t0, null);
  assert.strictEqual(R.tick(st, cfg, t0 + 49 * MIN, CTX), null);
  const r = R.tick(st, cfg, t0 + 50 * MIN, CTX);
  assert.deepStrictEqual(r, { kinds: ['sit'], action: 'fire' });
  assert.strictEqual(st.due.sit, null, '等回话');
  R.ack(st, cfg, t0 + 51 * MIN, 'sit', 'snooze');
  assert.strictEqual(st.due.sit, t0 + 51 * MIN + R.SNOOZE.sit);
  // 喝水 60 分钟到；久坐 66 分钟到 → 差 6 分钟，不合并；改成差 1 分钟就合并
  st.due.sit = t0 + 61 * MIN;
  const m = R.tick(st, cfg, t0 + 60 * MIN, CTX);
  assert.deepStrictEqual(m.kinds.sort(), ['sit', 'water'], '2 分钟内都到期 → 合并');
  R.ack(st, cfg, t0 + 60 * MIN, 'water', 'done'); R.ack(st, cfg, t0 + 60 * MIN, 'sit', 'done');
  assert.strictEqual(st.due.water, t0 + 120 * MIN); assert.strictEqual(st.due.sit, t0 + 110 * MIN);
  st.due.water = t0 + 60.5 * MIN;
  assert.strictEqual(R.tick(st, cfg, t0 + 60.6 * MIN, CTX), null, '离上一次不到 1 分钟');
  assert.ok(R.tick(st, cfg, t0 + 61.1 * MIN, CTX));
});
test('提醒勿扰：老板键 / 隐藏推迟；不在上班不响（番茄钟例外）；人走开久坐清零；来访 / 忙稍后；贴边只探头', () => {
  const cfg = cfgD();
  assert.strictEqual(R.gate('water', { ...CTX, boss: true }, cfg), 'defer');
  assert.strictEqual(R.gate('water', { ...CTX, hidden: true }, cfg), 'defer');
  assert.strictEqual(R.gate('water', { ...CTX, working: false }, cfg), 'skip');
  assert.strictEqual(R.gate('pomoFocusEnd', { ...CTX, working: false }, cfg), 'fire');
  assert.strictEqual(R.gate('sit', { ...CTX, idleMs: 6 * MIN }, cfg), 'skip');
  assert.strictEqual(R.gate('water', { ...CTX, idleMs: 3 * MIN }, cfg), 'defer');
  assert.strictEqual(R.gate('water', { ...CTX, stage: true }, cfg), 'retry');
  assert.strictEqual(R.gate('sit', { ...CTX, busy: true }, cfg), 'retry');
  assert.strictEqual(R.gate('sit', { ...CTX, edge: true }, cfg), 'peek');
  assert.strictEqual(R.gate('water', { ...CTX, sleeping: true }, cfg), 'fire', '睡着也提醒（渲染进程轻轻叫醒）');
  const t0 = 1e12, st = R.create(t0); R.reschedule(st, cfg, t0, null);
  const r = R.tick(st, cfg, t0 + 50 * MIN, { ...CTX, idleMs: 8 * MIN });
  assert.strictEqual(r, null); assert.ok(st.due.sit >= t0 + 50 * MIN + 42 * MIN - 1, '起来过了：从离开那刻重新算');
  const e = R.tick(st, cfg, t0 + 60 * MIN, { ...CTX, edge: true });
  assert.strictEqual(e.action, 'peek');
});
test('提醒：渲染进程 3 分钟没回话 → 自动按“稍后”重排（不会卡死）；关掉 / 改间隔会重排', () => {
  const cfg = cfgD(), t0 = 1e12, st = R.create(t0); R.reschedule(st, cfg, t0, null);
  R.tick(st, cfg, t0 + 50 * MIN, CTX);
  assert.strictEqual(st.due.sit, null);
  R.tick(st, cfg, t0 + 54 * MIN, CTX);
  assert.strictEqual(st.due.sit, t0 + 54 * MIN + R.SNOOZE.sit);
  const off = R.cfgOf({ reminders: { water: { on: false }, sit: { on: true, every: 30 } } });
  R.reschedule(st, off, t0 + 55 * MIN, cfg);
  assert.strictEqual(st.due.water, null); assert.strictEqual(st.due.sit, t0 + 85 * MIN);
  assert.deepStrictEqual(R.cfgOf({ reminders: { water: { every: 7 } } }).water.every, 60, '不在选项里的间隔回到默认');
});
test('番茄钟：专注 → 休息 → 完成；老板键期间到点也照样切换，回来补一句', () => {
  const cfg = R.cfgOf({ reminders: { pomo: { focus: 25, rest: 5 } } }), t0 = 1e12, st = R.create(t0);
  R.pomoStart(st, cfg, t0);
  assert.strictEqual(R.fmtLeft(R.pomoLeft(st, t0 + 60000)), '24:00');
  const a = R.tick(st, cfg, t0 + 25 * MIN, { ...CTX, working: false });
  assert.deepStrictEqual(a.kinds, ['pomoFocusEnd']); assert.strictEqual(st.pomo.phase, 'rest');
  const b = R.tick(st, cfg, t0 + 30 * MIN, { ...CTX, boss: true });
  assert.strictEqual(b, null); assert.strictEqual(st.pomo.phase, 'done'); assert.strictEqual(st.missed, 'pomoRestEnd');
  const Tm = read('src/main/timers.js');
  assert.ok(Tm.includes('if (st.missed && !ctx.boss && !ctx.hidden)') && Tm.includes('late: true'));
  assert.ok(Tm.includes('if (!ready) return;'), '渲染进程报到之前不发（启动时发出去会丢）');
});
test('老板键：全局快捷键一键藏奶蛙 + 客人 + 面板，提醒推迟；可在设置里换键 / 关掉', () => {
  const m = read('src/main/main.js');
  assert.ok(m.includes("stageOff('boss')") && m.includes('pet.hide()') && m.includes("sendPet('pet:boss', true)"));
  assert.ok(m.includes('globalShortcut.register(want, () => toggleBoss())'));
  assert.deepStrictEqual(R.BOSS_KEYS[0], 'Control+Alt+B');
  assert.strictEqual(R.cfgOf({ reminders: { bossKey: { on: true, key: 'Ctrl+Q' } } }).bossKey.key, 'Control+Alt+B', '不认识的键回默认');
  const html = read('src/renderer/panel/index.html');
  for (const id of ['s-water', 's-water-every', 's-sit', 's-sit-every', 's-onlywork', 's-focus', 's-rest2', 's-bosskey', 's-dash', 'pomoBtn']) assert.ok(html.includes(`id="${id}"`), id);
});

// ---------- 摸鱼按日归档 ----------
test('摸鱼档案：一天的记录 → 摘要（忘了点摸完截到下班）；只留 400 天；近 7 天 / 月合计', () => {
  const A = require('../src/shared/moyu-archive');
  const cfg = { ...require('../src/main/store').DEFAULTS.salary, monthlySalary: 22000 };
  const at = (h, m) => new Date(2026, 11, 9, h, m).getTime();
  const s = A.summarize(cfg, { date: '2026-12-09', sessions: [{ start: at(10, 0), end: at(10, 30) }], activeStart: at(17, 0) });
  assert.strictEqual(s.n, 2); assert.strictEqual(s.sec, 90 * 60, '30 分钟 + 截到 18:00 的 60 分钟');
  assert.ok(s.pay > 0);
  let arch = {}; for (let i = 0; i < 405; i++) arch = A.record(arch, `2025-${String(1 + (i % 12)).padStart(2, '0')}-${String(1 + Math.floor(i / 12)).padStart(2, '0')}`, { n: 1, sec: 60, paid: 60, pay: 1 });
  assert.ok(Object.keys(arch).length <= A.MAX_DAYS);
  const r = A.recent({ '2026-12-08': { n: 2, sec: 600, pay: 3 } }, '2026-12-10', 7, { n: 1, sec: 60, pay: 0.5 });
  assert.strictEqual(r.length, 7); assert.strictEqual(r[0].sec, 60); assert.strictEqual(r[2].sec, 600); assert.strictEqual(r[1].sec, 0);
  const mo = A.month({ '2026-12-08': { n: 2, sec: 600, pay: 3 }, '2026-11-30': { n: 9, sec: 9, pay: 9 } }, '2026-12', { n: 1, sec: 60, pay: 0.5 }, '2026-12-10');
  assert.deepStrictEqual(mo, { days: 2, n: 3, sec: 660, pay: 3.5 });
  assert.ok(read('src/main/main.js').includes('Arch.record(s.moyuArchive, s.moyu.date, sum)'), '跨天时把昨天存档');
});

// ---------- 运动 / 冲刺 / 新精灵 ----------
test('久坐提醒：奶蛙先做 2 个新动作（俯卧撑 / 引体向上 / 拉伸操），缺新精灵就用老动作；新动作都有精灵和眼睛锚点', async () => {
  const M = JSON.parse(read('src/renderer/pet/sprites/manifest.js').replace(/^\/\/.*\n/, '').replace(/^export default /, '').trim().replace(/;$/, ''));
  const { pickExercises, EXERCISES, EXERCISE_FALLBACK, NO_HAT } = await import('../src/renderer/pet/remind.js');
  for (const n of [...EXERCISES, 'dash', 'dashRun']) {
    const a = M.actions[n]; assert.ok(a, n);
    assert.ok(fs.existsSync(path.join(ROOT, 'src/renderer/pet/sprites', a.file2)), n + ' 2x');
    assert.ok(fs.existsSync(path.join(ROOT, 'art/fallback-lq/pet-2x', n + '.webp')), n + ' 保底版');
    assert.strictEqual(a.eyes.length, a.cells);
  }
  assert.ok(M.actions.dashRun.loop && !M.actions.dash.loop);
  const two = pickExercises((n) => !!M.actions[n], () => 0.3);
  assert.strictEqual(two.length, 2); assert.ok(two.every((n) => EXERCISES.includes(n))); assert.notStrictEqual(two[0], two[1]);
  assert.ok(pickExercises((n) => EXERCISE_FALLBACK.includes(n)).every((n) => EXERCISE_FALLBACK.includes(n)), '旧精灵也能做');
  assert.ok(NO_HAT.has('pushup') && NO_HAT.has('dash'));
  const p = read('src/renderer/pet/pet.js');
  const hat = p.slice(p.indexOf('const HAT_OK'), p.indexOf('function drawOutfit'));
  for (const n of NO_HAT) assert.ok(!new RegExp(`'${n}'`).test(hat.split('\n')[0] + hat.split('\n')[1] + hat.split('\n')[2]), n + ' 不戴帽子');
  assert.ok(p.includes("const BODY_SKIP = new Set(['pushup'])"));
});
test('下班冲刺：下班那一刻（开着、没贴边、没来访）提着公文包冲出屏幕再走回来；高清包缺新动作时用自带的顶上', () => {
  const p = read('src/renderer/pet/pet.js');
  assert.ok(p.includes("settings.reminders.dash === false) && dash()) return;"));
  assert.ok(/function canDash\(\) \{ return !SHOT && !!M\.actions\.dash && !!M\.actions\.dashRun && !edgeState && !visiting && !eatMode && !resting/.test(p));
  assert.ok(p.includes("api.event && api.event('dash')"));
  const H = require('../src/main/hd-sprites');
  assert.ok(H.bundledFallback('pet/2x/pushup.webp'));
  assert.strictEqual(H.bundledFallback('pet/2x/../../main/main.js'), null);
  assert.strictEqual(H.bundledFallback('characters/sigma/sprites/x.webp'), null);
});

// ---------- 衣服 ----------
test('衣服：分类（黄身体 / 奶白肚皮 / 橄榄手脚）；西装盖住领口以下、头和手不动；背心在肚皮上；人字拖找到两只脚', () => {
  const F = require('../src/shared/outfit-fit');
  assert.strictEqual(F.classify(255, 202, 84), F.YELLOW);
  assert.strictEqual(F.classify(247, 211, 168), F.CREAM);
  assert.strictEqual(F.classify(218, 167, 100), F.CREAM, '背光的下半个肚皮');
  assert.strictEqual(F.classify(127, 98, 42), F.OLIVE);
  assert.strictEqual(F.classify(20, 20, 20), F.NONE);
  // 合成一只“奶蛙”：d=20，眼睛中点 (50, 30)；身体黄、肚皮白、两只手、两只脚
  const W = 100, H = 200, src = new Uint8ClampedArray(W * H * 4);
  const put = (x0, y0, x1, y1, c) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * W + x) * 4; src.set([...c, 255], i); } };
  put(20, 15, 80, 175, [255, 202, 84]); put(32, 75, 68, 130, [247, 211, 168]); put(28, 80, 38, 92, [127, 98, 42]); put(62, 80, 72, 92, [127, 98, 42]);
  put(24, 160, 44, 176, [127, 98, 42]); put(56, 160, 76, 176, [127, 98, 42]);
  const g = { mx: 50, my: 30, ux: 1, uy: 0, d: 20 };
  const A = (o, x, y) => o.data[(y * W + x) * 4 + 3];
  const suit = F.paintBody(src, W, H, g, 'suit');
  assert.strictEqual(A(suit, 50, 30), 0, '脸不动'); assert.ok(A(suit, 50, 100) > 200, '肚子穿上外套'); assert.ok(A(suit, 25, 150) > 200, '身体侧面也是');
  assert.strictEqual(A(suit, 33, 86), 0, '手露在外面');
  assert.ok(suit.data[(150 * W + 50) * 4 + 2] > suit.data[(150 * W + 50) * 4], '外套是藏青色');
  const tank = F.paintBody(src, W, H, g, 'laoguang');
  assert.ok(A(tank, 50, 100) > 200, '肚皮上是白背心'); assert.ok(tank.data[(100 * W + 50) * 4 + 2] > 200);
  assert.strictEqual(A(tank, 22, 60), 0, '手臂（两侧）不穿'); assert.strictEqual(A(tank, 50, 172), 0, '腿不穿');
  assert.strictEqual(tank.feet.length, 2, '两只脚 → 两只人字拖');
  const geo = F.headGeo(src, W, H, g);
  assert.ok(geo.crown > 0.7 && geo.crown < 0.8, '头顶在眼睛上方 0.75 眼距'); assert.ok(Math.abs(geo.half - 1.5) < 0.1);
  const ft = F.hatFit({ crown: geo.crown, half: 0.95 }); assert.ok(ft.dy < 0 && ft.sx > 1, '头更高更宽 → 帽子往上挪、放宽');
  assert.deepStrictEqual(F.hatFit(null), { dy: 0, sx: 1 });
  assert.ok(F.hatFit({ crown: 1.1, half: 0.76 }).dy >= -0.23 * 33, '头顶连着手 / 单杠时限幅');
});
test('衣服：西装 / 老广进衣柜（托盘菜单、面板）；换上会说一句并记成就；圣诞帽不改；渲染按格缓存（按字节限额）', () => {
  const O = require('../src/shared/outfit');
  assert.ok(O.OUTFITS.find((o) => o.id === 'suit' && o.body) && O.OUTFITS.find((o) => o.id === 'laoguang' && o.body));
  assert.strictEqual(O.resolve('suit', new Date()), 'suit');
  const L = JSON.parse(read('src/shared/lines.json')).lines;
  for (const o of ['suit', 'laoguang']) assert.ok(L.filter((l) => l.on === 'outfit' && l.outfit === o).length >= 3, o + ' 台词');
  for (const t of ['remind:water', 'remind:sit', 'exercise:pushup', 'exercise:pullup', 'exercise:bend', 'remind:pomoFocusEnd', 'remind:pomoRestEnd', 'dash', 'boss:back']) assert.ok(L.some((l) => l.on === t), t);
  const p = read('src/renderer/pet/pet.js');
  assert.ok(p.includes("if (id !== 'santa') {") && p.includes('Fit.hatFit('), '除了圣诞帽都按头重新放');
  assert.ok(p.includes("api.event('dressUp')") && p.includes('FIT_BUDGET = 64e6'));
  assert.ok(read('src/renderer/pet/index.html').includes('shared/outfit-fit.js'));
  const html = read('src/renderer/panel/index.html');
  assert.ok(html.includes('value="suit"') && html.includes('value="laoguang"'));
});

test('高清包升级：userData 里是旧包（没有 2.1 新动作）+ 有 2.1 的 zip → 解压换新；同一个旧 zip 不会每次启动重解', () => {
  const os = require('os'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
  const Hd = require('../src/main/hd-sprites');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'naiwa-hd21-'));
  const mk = (root, files) => { for (const f of files) { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), 'x'); } };
  const app = { getPath: (n) => (n === 'exe' ? path.join(dir, 'app', 'NaiwaPet.exe') : dir) };
  mk(path.join(dir, 'sprites-hd'), ['pet/2x/idle.webp']);                       // 2.0 的旧包
  const prevCwd = process.cwd(); process.chdir(dir);
  try {
    assert.equal(Hd.maybeInstall(app), path.resolve(dir, 'sprites-hd'), '没有 zip → 继续用旧包');
    assert.equal(Hd.isFresh(path.join(dir, 'sprites-hd')), false);
    const src = path.join(dir, 'zsrc'); mk(path.join(src, 'sprites-hd'), ['pet/2x/idle.webp', 'pet/2x/pushup.webp', 'characters/naidan/sprites/sprites.json']);
    execFileSync('python3', ['-c', 'import shutil,sys; shutil.make_archive(sys.argv[1], "zip", sys.argv[2], "sprites-hd")', path.join(dir, 'NaiwaPet-HD-Sprites-2.1.0'), src]);
    const r = Hd.maybeInstall(app);
    assert.equal(r, path.join(dir, 'sprites-hd'));
    assert.ok(Hd.isFresh(r), '解压后是新包');
    // 旧 zip 场景：签名一致就不重解
    fs.rmSync(path.join(dir, 'sprites-hd', 'characters', 'naidan', 'sprites', 'sprites.json'));
    const t0 = fs.statSync(path.join(dir, 'sprites-hd', 'pet', '2x', 'idle.webp')).mtimeMs;
    assert.equal(Hd.maybeInstall(app), path.resolve(dir, 'sprites-hd'));
    assert.ok(!Hd.isFresh(path.join(dir, 'sprites-hd')), '同一个 zip 已解过 → 不再重解');
    assert.equal(fs.statSync(path.join(dir, 'sprites-hd', 'pet', '2x', 'idle.webp')).mtimeMs, t0);
  } finally { process.chdir(prevCwd); fs.rmSync(dir, { recursive: true, force: true }); }
});
