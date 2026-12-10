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
