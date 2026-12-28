// 奶蛙桌宠 · 桌宠窗口：2D 逐帧精灵播放、动作调度、鼠标互动、吃文件
import M from './sprites/manifest.js';
import { createVisits } from './visits.js';
import { createStage } from './stage.js';
import { createRemind } from './remind.js';
import { createSense, drawSweat } from './sense.js';
import { createDance } from './dance.js';
import { createCrowd } from './crowd.js';
import { createVoice } from './voice.js';   // 2.2 系统感知

const api = window.naiwa;
const S = window.NaiwaSalary;
const SHOT = new URLSearchParams(location.search).has('shot');
if (SHOT) document.body.classList.add('shot');

// 窗口基准尺寸（和 main.js 保持一致）；精灵舞台放在窗口底部居中，上方留给气泡
const BASE_W = 420, BASE_H = 480;          // v1.3：窗口加高 40，给举过头顶的伞留位置
const [SW, SH] = M.stage, [BX, BY] = M.baseline, STAND = M.stand, FPS = M.fps;
const STAGE_X = (BASE_W - SW) / 2, STAGE_Y = BASE_H - SH;
const GROUND_PX = BASE_H - (STAGE_Y + BY) - 2;       // 脚底到窗口底边的余量
const HEAD_LINE = BY - STAND * 0.66;                  // 这条线以上算“头”
const Mode = window.NaiwaMode, Salary = window.NaiwaSalary, Belly = window.NaiwaBelly, Outfit = window.NaiwaOutfit;
const UMB_MIN = 230;                                   // 松手时离地超过这么高（舞台像素 × 大小）就撑伞飘下来
const ALIAS = { startle: 'shock', tilt: 'tiltSmile' };

// ---------- 状态 ----------
let settings = null, presets = {};
let win = { x: 0, y: 0, width: BASE_W, height: BASE_H };
let wa = { x: 0, y: 0, width: 1920, height: 1040 };
let k = 1;                 // 缩放（设置里的大小）
let cursor = { cx: -9999, cy: -9999 };
let current = null;        // 当前动作
let eatMode = false;
let frozen = null;         // 截图模式
let sleeping = false;
let resting = false;       // v1.3 休息（长睡）
let clockOffset = 0;       // 开发 / 测试用：假时钟
let lines = { lines: [] }, recentLines = [];
let mode = null, modeCtx = null, lastMoyuStart = undefined;
const rest = Mode.createRest(Date.now());
function clockNow() { return Date.now() + clockOffset; }
let autoConfirm = '', debug = false, booted = false;
let coverUntil = 0, coverFrom = 0, swallowAnim = null;           // v1.6：捂眼（从指缝偷看）
let edgeState = null;                      // 1.7.0 贴边隐藏：{ side: left|right|top, phase: hidden|peek, workArea }
let dance = null, crowd = null, bossHidden = false, lastMainBounds = null;   // 2.5
let visits = null, visiting = false, stg = null;   // 2.0 stg：舞台模式（客人画在本窗口）      // v1.5：奶家人串门导演 / 正在串门（奶蛙不乱走）
const Aff = window.NaiwaAffection;
function affValue() { return Aff.clamp(settings && settings.affection ? settings.affection.value : Aff.DEFAULT); }
function affTier() { return Aff.tier(affValue()); }   // 钩子：后续奶蛙行为按 low / mid / high 分支
// 1.4：回收站肚子 / 衣柜 / 倒计时 / 假日
let bellyLevel = 0, bellyInfo = { count: 0, bytes: 0 }, bellyHintAt = 0;
let lastOutfit, lastHolidayKey = '';
const cd = { lastAct: 0, finalStarted: false, endAt: 0, zeroUntil: 0, phase: 'none' };

// ---------- 画布 ----------
const stage = document.getElementById('stage');
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d', { willReadFrequently: true });
const viewCanvas = document.getElementById('view'), vctx = viewCanvas.getContext('2d');
let viewAlpha = 1;
const comp = document.createElement('canvas'), cctx = comp.getContext('2d');
const fxCanvas = document.getElementById('fx');          // 道具 / 特效层（不参与命中）
const fx = fxCanvas.getContext('2d');
const fade = document.createElement('canvas');       // 动作切换时的上一帧（交叉淡化）
const fctx = fade.getContext('2d');
let fadeUntil = 0, fadeMs = 140;
let dpr = 1;
const sheets = {};          // 1x：启动时全部加载
const sheets2 = {};         // 2x：按需加载，LRU 淘汰（全部解码会占 1GB+ 内存）
let sheetPrefix = 'sprites/';  // 1.6.1：高清包就绪时改成 naiwa-hd://pack/pet/
function sheetUrl(file) { return sheetPrefix + file; }
const hiUse = new Map(), hiLoading = new Set();
const HI_PIN = new Set(['idle', 'walk', 'dangle']);
const HI_MAX = 9;
// 1.7.0 内存方案 3：装了高清包（hdOnly）就只用高清 2x 表，不再派生 1x；1x 显示时由画布高质量缩小。
// 2x 表按需解码，按“解码后字节数”做 LRU（常驻 idle/walk/dangle + 当前动作），没有高清包时才走 1x 派生的兜底路线。
let hdOnly = false;
const HI_BUDGET = 360e6;
function hiBytes(n) { const im = sheets2[n]; return im ? (im.naturalWidth || im.width) * (im.naturalHeight || im.height) * 4 : 0; }
function wantHi() { return hdOnly || ((M.scales || []).includes(2) && dpr * k > 1.05); }
function ensureHi(name) {
  const a = M.actions[name];
  if (!a || !a.file2 || !wantHi()) return;
  hiUse.set(name, performance.now());
  if (sheets2[name] || hiLoading.has(name)) return;
  hiLoading.add(name);
  const img = new Image();
  img.src = sheetUrl(a.file2);
  const done = () => { hiLoading.delete(name); };
  (img.decode ? img.decode() : new Promise((r, j) => { img.onload = r; img.onerror = j; }))
    .then(() => { done(); if (!wantHi()) return; sheets2[name] = img; dirty = true; evictHi(); })
    .catch(() => { done(); console.warn('2x sprite load failed', name); });
}
function evictHi() {
  const crowdUsed = new Set(crowd && crowd.visible ? crowd.model.list.map((c) => c.held ? 'dangle' : c.anim) : []);
  const names = Object.keys(sheets2).filter((n) => !crowdUsed.has(n) && !HI_PIN.has(n) && !(current && current.sprite === n) && !(resting && n === 'sleepLoop'));
  names.sort((a, b) => (hiUse.get(a) || 0) - (hiUse.get(b) || 0));
  if (hdOnly) {
    let total = Object.keys(sheets2).reduce((t, n) => t + hiBytes(n), 0);
    for (const n of names) { if (total <= HI_BUDGET) break; total -= hiBytes(n); sheets2[n].src = ''; delete sheets2[n]; }
    return;
  }
  if (names.length <= HI_MAX) return;
  for (const n of names.slice(0, names.length - HI_MAX)) { sheets2[n].src = ''; delete sheets2[n]; }
}
function dropHi() { for (const n of Object.keys(sheets2)) { sheets2[n].src = ''; delete sheets2[n]; } }

// 1x 精灵图：发布包里只带 2x（manifest.derive1x），启动时把 2x 逐张解码并高质量缩到一半作为 1x，
// 解码完立刻释放 2x（常驻的 idle/walk/dangle 在需要 2x 时直接留下）。这样安装包少 14MB，画质与离线缩放一致。
function loadOne(src) {
  const img = new Image();
  img.src = src;
  return (img.decode ? img.decode() : new Promise((r, j) => { img.onload = r; img.onerror = j; })).then(() => img);
}
async function deriveOne(n, a) {
  // 2.2：大表（俯卧撑 3816×7254）在并发解码时偶尔失败：多试几次，间隔拉长
  let img = null;
  for (const wait of [0, 300, 1200, 3000]) {
    if (wait) await new Promise((r) => setTimeout(r, wait));
    try { img = await loadOne(sheetUrl(a.file2)); break; } catch (e) { if (wait === 3000) throw e; }
  }
  let bm = null;
  try {
    bm = await createImageBitmap(img, { resizeWidth: Math.round(img.naturalWidth / 2), resizeHeight: Math.round(img.naturalHeight / 2), resizeQuality: 'high', premultiplyAlpha: 'premultiply' });
  } catch (_) {
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth / 2); c.height = Math.round(img.naturalHeight / 2);
    const g = c.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, c.width, c.height); bm = c;
  }
  sheets[n] = bm;
  if (HI_PIN.has(n) && wantHi() && !sheets2[n]) { sheets2[n] = img; hiUse.set(n, performance.now()); } else img.src = '';
}
const rederiving = new Set();
/** 2.2：启动时没解出来的 1x 表，用到时再派生一次（每个动作最多补一次） */
function rederive(n) {
  if (rederiving.has(n) || !M.derive1x || !M.actions[n] || !booted) return;
  rederiving.add(n);
  deriveOne(n, M.actions[n]).then(() => { dirty = true; }).catch(() => console.error('sprite rederive failed', n));
}
function loadSheets() {
  const entries = Object.entries(M.actions);
  if (hdOnly) {
    // 只解码常驻的几张 2x，其余按需（ensureHi）；不生成任何 1x
    return Promise.all([...HI_PIN].filter((n) => M.actions[n]).map((n) => loadOne(sheetUrl(M.actions[n].file2))
      .then((img) => { sheets2[n] = img; hiUse.set(n, performance.now()); })
      .catch(() => console.error('hd sprite load failed', n))));
  }
  if (!M.derive1x) {
    return Promise.all(entries.map(([n, a]) => loadOne(sheetUrl(a.file)).then((img) => { sheets[n] = img; }).catch(() => console.error('sprite load failed', n))));
  }
  // 先解常用的，其余两路并发（并发太多时 decode() 偶尔失败，失败的会再试一次）
  const order = entries.sort(([x], [y]) => (HI_PIN.has(y) ? 1 : 0) - (HI_PIN.has(x) ? 1 : 0));
  const first = order.filter(([n]) => HI_PIN.has(n)), rest = order.filter(([n]) => !HI_PIN.has(n));
  const run = (list) => list.reduce((p, [n, a]) => p.then(() => deriveOne(n, a).catch(() => console.error('sprite load failed', n))), Promise.resolve());
  return Promise.all(first.map(([n, a]) => deriveOne(n, a).catch(() => console.error('sprite load failed', n))))
    .then(() => Promise.all([0, 1].map((j) => run(rest.filter((_, i) => i % 2 === j)))));
}

// 尺寸只由“设置里的大小”决定（DIP），绝不从当前窗口像素尺寸反推 —— 否则跨 DPI / 窗口被系统改尺寸时会越拖越大。
// 画布后备缓冲 = DIP 尺寸 × devicePixelRatio；DPR 变化（拖到另一块不同缩放的屏）时重建。
let lastSizeKey = '';
function resize(force) {
  k = Math.max(0.4, Math.min(2.5, (settings && settings.scale) || 1));
  win.width = Math.round(BASE_W * k); win.height = Math.round(BASE_H * k);
  dpr = Math.max(1, Math.min(4, window.devicePixelRatio || 1));
  const key = `${win.width}x${win.height}@${dpr}`;
  if (key === lastSizeKey && !force) return;
  lastSizeKey = key;
  for (const c of [canvas, fade, fxCanvas, viewCanvas]) {
    c.width = Math.round(win.width * dpr); c.height = Math.round(win.height * dpr);
    c.style.width = win.width + 'px'; c.style.height = win.height + 'px';
  }
  document.documentElement.style.setProperty('--k', k);
  fadeUntil = 0; dirty = true;
  if (wantHi()) { for (const n of HI_PIN) ensureHi(n); if (current) ensureHi(current.sprite); } else dropHi();
  if (debug) console.log('[pet] resize', key, wantHi() ? '2x' : '1x');
}
// devicePixelRatio 变化监听（matchMedia 只对当前值有效，所以每次变化后重新挂）
function watchDpr() {
  const mq = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
  const on = () => { resize(); watchDpr(); };
  if (mq.addEventListener) mq.addEventListener('change', on, { once: true }); else mq.addListener(on);
}
window.addEventListener('resize', () => resize());

// 舞台坐标 → 窗口像素
function sx(x) { return (STAGE_X + x) * k; }
function sy(y) { return (STAGE_Y + y) * k; }

// ---------- 动作播放 ----------
// action = { name, sprite, mode: 'once'|'loop'|'hold', hold: 秒, mirror, rate, update(dt,t), onEnd, fx(t) → {rot, sqx, sqy, dx, dy} }
function start(action) {
  if (current && current.onAbort && current !== action) current.onAbort();
  // 记住上一帧，做一个很短的淡出
  const nextSp = action.sprite || action.name, prevSp = current && current.sprite;
  fadeMs = (nextSp === 'pullup' || prevSp === 'pullup') ? 360 : 140;
  if (!SHOT) {
    if (nextSp === 'laugh') voice.play('laugh');
    else if (nextSp === 'eat' || nextSp === 'feed') voice.play('eat');
  }
  if (current && !SHOT) { fctx.clearRect(0, 0, fade.width, fade.height); fctx.drawImage(canvas, 0, 0); fadeUntil = performance.now() + fadeMs; }
  const a = M.actions[action.sprite || action.name];
  current = { t: 0, frame: 0, phase: 'intro', pp: 1, rate: 1, mode: a && a.loop ? 'loop' : (a && a.hold ? 'hold' : 'once'), ...action, a, sprite: action.sprite || action.name };
  ensureHi(current.sprite);
  if (debug) console.log('[act]', current.name, current.sprite);
  if (crowd && crowd.visible && current.name === 'laugh') crowd.model.mainAction('laugh', { mainX: petCenterX() });
  sleeping = !!action.sleep;
  if (action.say && Math.random() < (action.sayChance ?? 0.7)) {
    const line = Array.isArray(action.say) ? pick(action.say) : action.say;
    const me = current;
    setTimeout(() => current === me && say(line, 1800), (action.sayAt ?? 0.4) * 1000);
  }
  dirty = true;
}

// 推进一帧；返回 true 表示动作播完
function advance(c, dt) {
  const a = c.a; const n = a.seq.length;
  c.t += dt;
  c.acc = (c.acc || 0) + dt * FPS * c.rate;
  let steps = Math.floor(c.acc); c.acc -= steps;
  while (steps-- > 0) {
    if (c.mode === 'loop') { c.frame = (c.frame + 1) % n; continue; }
    if (c.mode === 'once') { if (c.frame >= n - 1) return true; c.frame++; continue; }
    // hold：intro → 来回循环 → 倒放回到第一帧
    const [h0, h1] = a.hold;
    if (c.phase === 'intro') { c.frame++; if (c.frame >= h1) c.phase = 'hold'; continue; }
    if (c.phase === 'hold') {
      c.frame += c.pp; if (c.frame >= h1) c.pp = -1; if (c.frame <= h0) c.pp = 1;
      if (c.t > (c.hold ?? 4) && c.frame <= h0 + 1) c.phase = 'outro';
      continue;
    }
    if (c.phase === 'outro') { if (c.frame <= 0) return true; c.frame--; }
  }
  if (c.mode === 'loop' && c.dur != null && c.t >= c.dur) return true;
  return false;
}
function releaseHold(c) { if (c && c.mode === 'hold') c.hold = 0; }

function play(name, opts = {}) {
  name = ALIAS[name] || name;
  if (edgeState && ['walk', 'runFall', 'umbrella', 'lookout', 'rest', 'nap'].includes(name)) name = 'sideEye';   // 贴边时不乱跑
  if (resting && !opts.noWake) return wakeUp(() => play(name, { ...opts, noWake: true }), { startle: true });
  if (name === 'lookout') return lookout(opts);
  if (name === 'rest') return goRest();
  if (name === 'umbrella') { win.y = Math.max(wa.y - sy(BY - STAND) + 20 * k, groundY() - 460 * k); moveWin(); return umbrellaDrop({ x: BX, y: M.actions.dangle.grip[1] }, true); }
  if (name === 'runFall') return runFall(opts);
  if (name === 'walk') return walkTo(randomGroundX(), opts);
  if (name === 'point') return start({ name: 'point', hold: rand(2.5, 4), mirror: Math.random() < 0.5, say: opts.say ?? ['看那边。', '那是什么。'], sayChance: 0.6, onEnd: opts.onEnd || idle });
  if (name === 'nap') {
    const lazy = settings && settings.freq === 'none' ? 2.2 : 1;
    return start({ name: 'nap', hold: opts.dur || rand(8, 14) * lazy, sleep: true, onEnd: opts.onEnd || idle });
  }
  if (!M.actions[name]) return idle();
  if (name === 'squat') return start({ name: 'squat', hold: rand(3, 6), say: opts.say ?? ['……', '在想事情。', '发呆中。'], sayChance: 0.6, sayAt: 1.5, onEnd: opts.onEnd || idle, onAbort: opts.onAbort });
  const SAY = { laugh: '哟齁齁齁', sideEye: '……哦。', angry: '哼。', shrug: '那咋了。', thumb: '可以。', mabu: '哈！', chin: '饭呢。', wave: '嗨～',
    shh: '嘘。', stretch: '拉伸一下。', pose: '我摆好了。', tiltSmile: '嘿嘿。', slap: '清醒了。', selfie: '今日份奶蛙。', scratch: '嗯？', salute: '报到！' };
  start({ name, mirror: opts.mirror || false, say: opts.say !== undefined ? opts.say : SAY[name], sayChance: opts.say ? 1 : 0.45, sayAt: opts.sayAt, onEnd: opts.onEnd || idle, onAbort: opts.onAbort });
}

function idle(dur) {
  if (resting) return restLoop();
  if (edgeState) return edgeIdle();
  const p = presets[settings && settings.freq] || { gap: [7, 15] };
  const d = typeof dur === 'number' ? dur : rand(p.gap[0], p.gap[1]);
  start({ name: 'idle', dur: d, mode: 'loop', onEnd: () => next() });
  const chance = (Mode.CHAT_CHANCE[settings && settings.freq] ?? 0.2);
  if (!SHOT && Math.random() < chance) { const me = current; setTimeout(() => { if (current === me && bubble.hidden) talk('idle', 2600); }, rand(600, 3000)); }
}

// 闲着时的动作：按当前模式（上班 / 摸鱼 / 下班）的权重表挑，活跃度预设决定间隔和走路 / 打盹比例
function next() {
  if (eatMode || frozen || resting) return;
  if (edgeState) return edgeIdle();
  const p = presets[settings.freq] || { walk: 0.3, nap: 0.1 };
  const m = mode || 'off';
  if (!visiting && Math.random() < p.walk * (Mode.WALK_MUL[m] || 1)) return walkTo(randomGroundX());
  const late = modeCtx && modeCtx.part === '深夜' ? 2 : 1;
  const w = { ...Mode.WEIGHTS[m], nap: 20 * p.nap * (Mode.NAP_MUL[m] || 1) * late };
  if (visiting) { delete w.runFall; delete w.lookout; delete w.nap; }
  let sum = 0; for (const n in w) sum += w[n];
  let r = Math.random() * sum;
  for (const n in w) { r -= w[n]; if (r <= 0) return play(n); }
  play('laugh');
}

// ---------- 走路 / 跑 ----------
function groundY() { return Math.round(wa.y + wa.height - win.height + GROUND_PX * k); }
function petCenterX() { return win.x + sx(BX); }
function randomGroundX() {
  const minX = wa.x - sx(BX) + 60 * k, maxX = wa.x + wa.width - sx(BX) - 60 * k;
  let x = rand(minX, maxX);
  if (Math.abs(x - win.x) < 120) x = win.x + (Math.random() < 0.5 ? -1 : 1) * rand(160, 420);
  return Math.max(minX, Math.min(maxX, x));
}

// tx 可以是数字，也可以是函数（吃文件时目标会在走路途中被更新成真实图标位置）
// 1.7.0 锁脚：walk 片段里踩地的脚每帧往后滑 stride 像素（art/walk17.py 量的），窗口就在换帧的那一刻往前挪同样的距离，
// 脚粘在地上不打滑；踩地脚的脚底高度（plant）也逐帧对齐到基线，不再一沉一浮。速度只决定播放速率。
const WALK = M.actions.walk || {};
const STRIDE = WALK.stride || 14.5;
function walkTo(tx, opts = {}) {
  const want = (opts.speed || 112);                      // 舞台像素 / 秒（k 前）
  const rate = Math.max(0.55, Math.min(2.2, want / (STRIDE * FPS)));
  const goal = () => (typeof tx === 'function' ? tx() : { x: tx, y: opts.y });
  let dir = goal().x > win.x ? 1 : -1;
  let lastFrame = 0;
  start({
    name: 'walk', mode: 'loop', mirror: dir < 0, rate,
    fx: () => { const c = current; const cell = c && c.a && c.a.seq[c.frame]; const pl = WALK.plant && WALK.plant[cell]; return pl ? { dy: Math.max(-3, Math.min(3, BY - pl)) } : {}; },
    update: (dt) => {
      const g = goal();
      const nd = g.x > win.x ? 1 : -1;
      if (nd !== dir && Math.abs(g.x - win.x) > 2) { dir = nd; current.mirror = dir < 0; }
      const f = current.frame, adv = (f - lastFrame + WALK.seq.length) % WALK.seq.length; lastFrame = f;
      if (adv) win.x += dir * STRIDE * k * adv;
      const v = STRIDE * FPS * rate * k;
      if (g.y != null) win.y += Math.max(-v * dt, Math.min(v * dt, g.y - win.y));
      const yOk = g.y == null || Math.abs(g.y - win.y) < 1;
      const past = (dir > 0 && win.x >= g.x) || (dir < 0 && win.x <= g.x);
      if (past && yOk) { win.x = g.x; if (g.y != null) win.y = g.y; moveWin(); return true; }
      if (past) win.x = g.x;
      if (adv || g.y != null) moveWin();
    },
    onEnd: opts.onEnd || (() => idle()),
  });
}

function runFall() {
  const dir = petCenterX() - wa.x < wa.width / 2 ? 1 : -1;
  const speed = 210 * k;
  const RUN_END = 2.2;                 // 视频里前 2.2 秒在原地跑，之后摔倒
  start({
    name: 'runFall', mirror: dir < 0,
    update: (dt, t) => {
      if (t < RUN_END + 0.25) {
        const v = t < RUN_END ? speed : speed * (1 - (t - RUN_END) / 0.25);
        win.x += dir * v * dt;
        win.x = Math.max(wa.x - sx(BX) + 40 * k, Math.min(wa.x + wa.width - sx(BX) - 40 * k, win.x));
        moveWin();
      }
      if (t > 3.0 && !current.said) { current.said = true; say('哟齁齁齁', 1700); }
    },
    onEnd: () => idle(),
  });
}

// ---------- 把风（摸鱼模式）：左看一眼、右看一眼 ----------
function lookout(opts = {}) {
  const first = Math.random() < 0.5;
  start({ name: 'lookout', sprite: 'sideEye', mirror: first, onEnd: () => {
    start({ name: 'lookout', sprite: 'sideEye', mirror: !first, rate: 1.15, say: line('lookout'), sayChance: 0.9, sayAt: 0.5, onEnd: opts.onEnd || (() => idle()) });
  } });
}

// ---------- 撑伞飘落 ----------
// 松手时离地很高：撑开伞 → 慢慢飘（左右摇摆 + 轻微侧漂）→ 落地收伞、小跳一下
function umbrellaDrop(grab, fromMenu) {
  if (crowd && stg && stg.crowd) stg.closeAll();
  const g = M.actions.dangle.grip;
  const off = fromMenu ? { dx: 0, dy: 0 } : { dx: grab.x - g[0], dy: Math.min(0, grab.y - g[1]) };
  const drift = (Math.random() < 0.5 ? -1 : 1) * rand(6, 14);
  let vy = 0;
  const h0 = Math.max(1, groundY() - win.y);
  const vFloat = Math.max(70, Math.min(180, h0 / 6.5)) * k;      // 再高也大约 6~7 秒落地
  const clampX = () => { win.x = Math.max(wa.x - sx(BX) + 40 * k, Math.min(wa.x + wa.width - sx(BX) - 40 * k, win.x)); };
  const descend = (dt, v) => {
    const gy = groundY();
    vy += Math.sign(v - vy) * Math.min(Math.abs(v - vy), 600 * k * dt);
    win.y = Math.min(gy, win.y + vy * dt);
    moveWin();
    return win.y >= gy;
  };
  const land = () => {
    win.y = groundY(); clampX(); moveWin();
    start({ name: 'umbLand', rate: 1.15, say: line('land'), sayChance: 0.5, sayAt: 1.6, onEnd: () => idle(rand(2, 4)) });
  };
  const float = () => {
    let saidAt = rand(0.6, 1.6);
    start({
      name: 'umbFloat', mode: 'loop',
      fx: (t) => ({ rot: Math.sin(t * 1.7) * 0.07, dx: Math.sin(t * 0.9) * 7 }),
      update: (dt, t) => {
        win.x += (drift + Math.sin(t * 0.7) * 10) * k * dt; clampX();
        if (saidAt && t > saidAt) { saidAt = 0; talk('float', 2000); }
        if (descend(dt, vFloat)) { land(); return 'replaced'; }
      },
    });
  };
  start({
    name: 'umbOpen', rate: 1.25,
    fx: (t) => ({ dx: off.dx * Math.max(0, 1 - t * 3), dy: off.dy * Math.max(0, 1 - t * 3) }),
    update: (dt, t) => { if (descend(dt, t < 0.25 ? 260 * k : 45 * k)) { land(); return 'replaced'; } },
    onEnd: float,
  });
}

// ---------- 1.7.0 贴边隐藏（主进程管位置，这里管样子）----------
const FLIP_C = (71 + 329) / 2;   // 待机身体的竖直中线（舞台坐标）：上边贴边时绕它倒过来
function edgeIdle() { start({ name: 'idle', mode: 'loop', dur: 1e9, onEnd: () => edgeIdle() }); }
function onEdge(e) {
  const was = edgeState;
  if (!e) {
    edgeState = null; dirty = true;
    if (was) { hideBubble(); if (!drag) { idle(1.2); if (Math.random() < 0.6) setTimeout(() => !edgeState && bubble.hidden && say(line('edge:out') || '出来了。', 1600), 300); } }
    return;
  }
  edgeState = { side: e.side, phase: e.phase || 'hidden', workArea: e.workArea || (was && was.workArea) || wa };
  dirty = true;
  if (e.enter) {
    if (visits) visits.abort('edge');
    if (resting) { resting = false; sleeping = false; rest.wake(clockNow()); }
    props = []; hideBubble();
    edgeIdle();
    if (!e.restore && Math.random() < 0.7) setTimeout(() => edgeState && say(line('edge:hide') || '我先缩一下。', 1500), 320);
    return;
  }
  if (edgeState.phase === 'peek' && (!was || was.phase !== 'peek')) {
    poke();
    if (current && current.name === 'idle') start({ name: 'sideEye', onEnd: () => edgeIdle() });
    if (Math.random() < 0.45) setTimeout(() => edgeState && edgeState.phase === 'peek' && bubble.hidden && say(line('edge:peek') || '……（探头）', 1500), 250);
  } else if (edgeState.phase === 'hidden') { hideBubble(); }
}

// ---------- 休息（长时间没人理它）----------
function busyNow() { return dashing || (remind && remind.running) || !!edgeState || eatMode || cd.phase !== 'none' || !!drag || !!frozen || !!down || (current && ['fall', 'land', 'umbOpen', 'umbFloat', 'umbLand', 'eat', 'point', 'wake', 'sleepIn', 'startle', 'startleLand'].includes(current.name)); }
function goRest() {
  if (eatMode || drag) return;
  resting = true;
  hideBubble(); props = [];
  if (debug) console.log('[rest] enter');
  start({ name: 'sleepIn', say: Math.random() < 0.5 ? '……困了。' : null, sayChance: 1, sayAt: 0.3, onEnd: restLoop });
}
// 1.7.0 睡觉：定格在 sleepLoop 第 0 格（= sleepIn 最后一帧，腿不再乱动），只做呼吸起伏；嘴边吹鼻涕泡打呼噜（drawSnore）。
// 不再有“翻身”时的窗口挪动。
const SLEEP_CELL = 0;
const SNORE = { x: 58, y: 247, period: 3.6 };          // sleepLoop 第 0 格嘴边（舞台坐标，手工标注）；一呼一吸的周期（秒）
let snoreT0 = 0;
function breath(t) { return Math.sin((t / SNORE.period) * Math.PI * 2 - Math.PI / 2) * 0.5 + 0.5; }   // 0 → 1 → 0（呼气时 1）
function restLoop() {
  if (!resting) return idle();
  snoreT0 = performance.now() / 1000;
  start({
    name: 'sleepLoop', mode: 'loop', sleep: true, dur: 3600, rate: 0, frame: SLEEP_CELL,
    fx: (t) => { const b = breath(t); return { sqy: 1 + 0.016 * b, sqx: 1 - 0.006 * b }; },
    onEnd: restLoop,
  });
}
function wakeUp(then, opts = {}) {
  if (!resting) return then ? then() : idle();
  resting = false; rest.wake(clockNow()); sleeping = false;
  hideBubble();
  if (debug) console.log('[rest] wake', opts.startle ? '(startle)' : '');
  if (opts.startle) return startle(then);
  const t = line('wake');
  start({ name: 'wake', rate: 1.1, say: t, sayChance: 1, sayAt: 0.5, onEnd: () => (then ? then() : idle(rand(2, 4))) });
}
// 1.7.0 惊醒：被戳醒 / 被叫醒时——一激灵弹起来（wake 前 11 帧快放 + 抖 + 跳），头上炸“！”，鼻涕泡破掉，落地抱头（shock 后半段），再回待机
// 2.0 R6：衔接帧按剪影重合度选（art/startle20.py）：wake 第 18 帧 ↔ shock 第 7 帧 IoU 0.82（原来 10 ↔ 6 只有 0.32，会“跳”一下）
const STARTLE_END = 18, STARTLE_LAND = 7;
function startle(then) {
  const nowS = performance.now() / 1000;
  props = props.filter((p) => !p.snore);
  addProp(0.35, (c, t) => drawPop(c, SNORE.x - 10, SNORE.y - 6, t / 0.35));
  const head = () => ({ x: lastHead.x, y: lastHead.y });
  start({
    name: 'startle', sprite: 'wake', mode: 'once', rate: 3.0,
    fx: (t) => { const j = Math.max(0, 1 - t / 0.5); return { dy: -18 * Math.sin(Math.min(1, t / 0.42) * Math.PI), rot: Math.sin(t * 60) * 0.05 * j }; },
    update: (_dt, t) => {
      if (current.frame >= STARTLE_END || t > 0.95) {
        const hp = head();
        addProp(1.1, (c, tt) => drawBang(c, hp.x, hp.y - 18, tt));
        start({ name: 'startleLand', sprite: 'shock', frame: STARTLE_LAND, rate: 1.35,
          fx: (tt) => { const u = Math.max(0, 1 - tt / 0.22); return { sqy: 1 - 0.08 * u, sqx: 1 + 0.06 * u }; },
          say: line('startle') || '！！谁！', sayChance: 1, sayAt: 0.15,
          onEnd: () => (then ? then() : idle(rand(2, 4))) });
        return 'replaced';
      }
    },
  });
  void nowS;
}
function drawBang(c, x, y, t) {   // 头上炸开的“！”+ 两道惊吓线
  const u = Math.min(1, t / 0.18), a = Math.min(1, (1.1 - t) / 0.3);
  c.save(); c.globalAlpha = Math.max(0, a); c.translate(x, y - 10 * u); c.scale(0.6 + 0.4 * u, 0.6 + 0.4 * u);
  outline(c, 2.2); c.fillStyle = '#FFE14D';
  c.beginPath(); c.moveTo(-6, -40); c.lineTo(6, -40); c.lineTo(3, -12); c.lineTo(-3, -12); c.closePath(); c.fill(); c.stroke();
  c.beginPath(); c.arc(0, -4, 4.5, 0, Math.PI * 2); c.fill(); c.stroke();
  c.lineWidth = 2.4; c.beginPath(); c.moveTo(-20, -30); c.lineTo(-30, -38); c.moveTo(-22, -16); c.lineTo(-34, -16); c.moveTo(20, -30); c.lineTo(30, -38); c.moveTo(22, -16); c.lineTo(34, -16); c.stroke();
  c.restore();
}
function drawPop(c, x, y, u) {    // 鼻涕泡“啪”地破掉
  c.save(); c.translate(x, y); c.globalAlpha = Math.max(0, 1 - u); c.strokeStyle = '#7CC3E8'; c.lineWidth = 2; c.lineCap = 'round';
  for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2, r0 = 6 + 10 * u, r1 = 11 + 16 * u; c.beginPath(); c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); c.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); c.stroke(); }
  c.restore();
}
/** 睡觉时的鼻涕泡 + 飘起来的 z（舞台坐标，跟着身体呼吸缩放走） */
function drawSnore(nowS) {
  if (!resting || !lastPose || lastPose.c.name !== 'sleepLoop' || edgeState) return;
  const t = nowS - snoreT0, b = breath(t), cyc = Math.floor(t / SNORE.period);
  const ph = (t % SNORE.period) / SNORE.period;
  const s = k * dpr, { c, f } = lastPose;
  fx.save();
  fx.setTransform(s, 0, 0, s, (STAGE_X + BX + (f.dx || 0)) * s, (STAGE_Y + BY + (f.dy || 0)) * s);
  fx.scale((c.mirror ? -1 : 1) * (f.sqx || 1), f.sqy || 1); fx.translate(-BX, -BY);
  // 每第 4 口气在最大时破一次
  const popNow = cyc % 4 === 3 && ph > 0.52;
  const r = popNow ? 0 : 3 + 13 * b;
  if (r > 0.5) {
    const x = SNORE.x - r * 0.85, y = SNORE.y + r * 0.15;
    fx.globalAlpha = 0.85; fx.fillStyle = 'rgba(190,232,255,0.55)'; fx.strokeStyle = '#6FB6DE'; fx.lineWidth = 1.6;
    fx.beginPath(); fx.arc(x, y, r, 0, Math.PI * 2); fx.fill(); fx.stroke();
    fx.globalAlpha = 0.9; fx.strokeStyle = '#fff'; fx.lineWidth = 1.6; fx.beginPath(); fx.arc(x - r * 0.3, y - r * 0.3, r * 0.45, Math.PI * 1.05, Math.PI * 1.5); fx.stroke();
  }
  if (popNow && ph < 0.62) drawPop(fx, SNORE.x - 12, SNORE.y, (ph - 0.52) / 0.1);
  // 呼噜的 z：吸气时往上飘
  fx.globalAlpha = 1; fx.fillStyle = INK; fx.font = 'bold 15px "Microsoft YaHei UI","Noto Sans CJK SC",sans-serif';
  for (let i = 0; i < 3; i++) {
    const u = ((t / SNORE.period) + i / 3) % 1;
    fx.globalAlpha = Math.min(1, u * 4) * (1 - u);
    fx.save(); fx.translate(SNORE.x + 30 + u * 34 + i * 4, SNORE.y - 40 - u * 52); fx.scale(0.7 + u * 0.6, 0.7 + u * 0.6); fx.fillText('z', 0, 0); fx.restore();
  }
  fx.restore();
}
function poke() { rest.poke(clockNow()); }

// ---------- 模式（上班 / 摸鱼 / 下班）----------
// ---------- 1.4：倒计时 / 假日 / 衣柜 / 肚子 的每秒检查 ----------
const COUNTDOWN_ACTS = ['sideEye', 'sideEye', 'stretch', 'shrug', 'lookout', 'squat'];
function idleish() { return !busyNow() && !resting && !drag && !eatMode && !frozen && (!current || ['idle', 'walk'].includes(current.name)); }
function extraTick(c) {
  if (!booted || !settings) return;
  // 下班倒计时
  const cdn = Mode.countdown(c);
  cd.phase = cdn.phase;
  const nowP = performance.now();
  if (cdn.phase === 'final') cd.endAt = clockNow() + c.leftSec * 1000; else cd.finalStarted = false;
  // 2.0 R7：倒计时不再叫醒睡觉的奶蛙（下班那一刻才轻轻叫醒，见 checkMode）
  if (cdn.phase === 'final' && !cd.finalStarted && !SHOT_FREEZE()) {
    cd.finalStarted = true; cd.lastAct = nowP;
    if (idleish()) play('sideEye', { say: line('countdown:final') || '倒数！' });
  } else if (cdn.phase === 'last30' && nowP - cd.lastAct >= cdn.gap * 1000 && idleish() && !SHOT_FREEZE()) {
    cd.lastAct = nowP;
    countdownAct(c, cdn);
  }
  // 日本法定假日：每天第一次发现“今天是假日”时说一句
  const dk = c.holiday ? Salary.dateKey(clockNow()) : '';
  if (c.holiday && dk !== lastHolidayKey && !SHOT_FREEZE() && idleish()) { lastHolidayKey = dk; play('wave', { say: line('holiday') || `今天是${c.holiday}，休息。` }); }
  // 衣柜：换季 / 手动换衣服时说一句
  const o = currentOutfit() || 'none';
  if (lastOutfit === undefined) { lastOutfit = o; if (o !== 'none' && !SHOT) setTimeout(() => { if (idleish()) play('pose', { say: line('outfit') }); }, 3500); }
  else if (o !== lastOutfit) { lastOutfit = o; poke(); if (o !== 'none' && api.event) api.event('dressUp'); if (idleish() || resting) { const go = () => play('pose', { say: line('outfit') }); resting ? wakeUp(go) : go(); } }
}
function SHOT_FREEZE() { return !!frozen; }
function countdownAct(c, cdn) {
  const name = pick(c.leftSec < 360 ? ['sideEye', 'stretch', 'shrug', 'squat', 'lookout'] : COUNTDOWN_ACTS);
  addProp(2.6, (g, t) => drawAlarm(g, lastHead.x + 78, lastHead.y + 4, t, cdn.min));
  play(name, { say: line('countdown') || `还有${cdn.min}分钟。` });
}
function drawAlarm(g, x, y, t, min) {
  const u = ease(t / 0.3), a = Math.max(0, Math.min(1, (2.6 - t) / 0.4));
  g.save(); g.globalAlpha = a; g.translate(x, y); g.scale(u, u); g.rotate(Math.sin(t * 22) * 0.07 * (t < 1.6 ? 1 : 0)); outline(g, 2.2);
  g.fillStyle = '#E8473B'; for (const sgn of [-1, 1]) { g.beginPath(); g.arc(sgn * 14, -16, 6.5, 0, Math.PI * 2); g.fill(); g.stroke(); }
  g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, 19, 0, Math.PI * 2); g.fill(); g.stroke();
  g.lineWidth = 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -12); g.moveTo(0, 0); g.lineTo(8, 4); g.stroke();
  g.fillStyle = INK; g.font = 'bold 13px "Microsoft YaHei UI","Noto Sans CJK SC",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(min + '′', 0, 29);
  g.restore();
}
/** 最后 60 秒的大数字 + 0 点的爆炸星 */
function drawBigCountdown(g) {
  const nowP = performance.now(), s = k * dpr;
  let txt = null, u = 0;
  if (cd.phase === 'final') { const left = (cd.endAt - clockNow()) / 1000; if (left > 0) { txt = String(Math.ceil(left)); u = Math.ceil(left) - left; } }
  else if (nowP < cd.zeroUntil) { txt = '0'; u = 1 - (cd.zeroUntil - nowP) / 2200; }
  if (txt == null) return;
  const x = BX + 104, y = BY - STAND + 62;
  g.save(); g.setTransform(s, 0, 0, s, STAGE_X * s, STAGE_Y * s);
  const pulse = 1 + 0.22 * Math.max(0, 1 - u * 4);
  g.translate(x, y); g.scale(pulse, pulse);
  const zero = txt === '0';
  outline(g, 3);
  g.fillStyle = zero ? '#FFE14D' : '#fff'; g.beginPath(); g.arc(0, 0, 40, 0, Math.PI * 2); g.fill(); g.stroke();
  g.strokeStyle = zero ? '#E8473B' : '#E8473B'; g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (zero ? 1 : (cd.phase === 'final' ? 1 - (Math.ceil((cd.endAt - clockNow()) / 1000) - u - 0) / 60 : 1))); g.stroke();
  g.fillStyle = zero ? '#E8473B' : INK; g.font = `900 ${txt.length > 1 ? 40 : 48}px "Microsoft YaHei UI","Noto Sans CJK SC",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(txt, 0, 3);
  if (!zero) { g.font = 'bold 11px "Microsoft YaHei UI","Noto Sans CJK SC",sans-serif'; g.fillStyle = '#E8473B'; g.fillText('下班倒计时', 0, 52); }
  g.restore();
}

function checkMode(force) {
  const c = ctxNow(); if (!c) return;
  modeCtx = c;
  extraTick(c);
  const prev = mode;
  if (c.mode === prev && !force) return;
  mode = c.mode;
  document.body.dataset.mode = mode;
  if (debug) console.log('[mode]', prev, '→', mode, c.status, c.part);
  if (resting && prev && next0(prev, mode, c) && !SHOT) { wakeUp(() => play('laugh', { say: line('countdown:zero') || '下班！！哟齁齁齁' })); return; }
  if (prev == null || resting || eatMode || drag || frozen) return;
  onModeChange(prev, mode, c);
}
function next0(prev, next, c) { return next === 'off' && (prev === 'work' || prev === 'moyu') && c.status === 'after'; }
function onModeChange(prev, next, c) {
  if (next === 'off') {
    const zero = (prev === 'work' || prev === 'moyu') && c.status === 'after';
    if (zero) { cd.zeroUntil = performance.now() + 2200; cd.finalStarted = false; if (!SHOT && !(settings.reminders && settings.reminders.dash === false) && dash()) return; if (!SHOT) return play('laugh', { say: line('countdown:zero') || '下班！！哟齁齁齁' }); }
    const t = line('enter:off');
    if (c.status === 'lunch') return play('chin', { say: t || '饭呢。' });
    return play('laugh', { say: t || '下班了。' });
  }
  if (next === 'moyu') return play('shh', { say: line('enter:moyu') || '嘘。' });
  if (next === 'work' && prev === 'moyu') return play('thumb', { say: line('exit:moyu') || '收。' });
  if (next === 'work') return play(Math.random() < 0.5 ? 'stretch' : 'shrug', { say: line('enter:work') || '唉。上班了。' });
}
// 摸鱼开关变了但模式没变（比如下班时间点了“开始摸鱼”）
function onMoyuToggle(on) {
  const c = ctxNow(); if (!c) return;
  if (resting || eatMode || drag) return;
  if (on) play('shrug', { say: c.status === 'working' ? '嘘。' : (line('moyu:outside') || '不是上班时间。') });
  else play('thumb', { say: '摸完了。' });
}

function moveWin() { api.move(Math.round(win.x), Math.round(win.y), eatMode || dashing); }

// ---------- 2.1 下班公文包冲刺 ----------
let dashing = false;
const DASH_GO = 1.35;   // 冲刺起步片段里第 1.35 秒开始真正往前冲
function canDash() { return !SHOT && !!M.actions.dash && !!M.actions.dashRun && !edgeState && !visiting && !eatMode && !resting && !drag && !frozen && !dashing; }
function dash() {
  if (!canDash()) return false;
  dashing = true; hideBubble();
  const dir = petCenterX() - wa.x < wa.width / 2 ? -1 : 1;   // 往近的那条边冲
  const outX = dir > 0 ? wa.x + wa.width - sx(BX) + sx(SW) / 2 + 30 : wa.x - sx(BX) - sx(SW) / 2 - 30;
  const fast = 620 * k;
  let v = 0;
  const step = (dt) => { v = Math.min(fast, v + fast * 2.2 * dt); win.x += dir * v * dt; moveWin(); return dir > 0 ? win.x >= outX : win.x <= outX; };
  const fin = () => { dashing = false; };
  say(line('dash') || '下班！！！', 1700, { force: true });
  start({
    name: 'dash', mirror: dir < 0,
    update: (dt, t) => { if (t >= DASH_GO && step(dt)) return true; },
    onAbort: fin,
    onEnd: () => {
      if (!dashing) return;
      start({
        name: 'dashRun', mode: 'loop', mirror: dir < 0, rate: 1.15, dur: 8,
        update: (dt) => (step(dt) ? true : undefined),
        onAbort: fin,
        onEnd: async () => {
          // 冲出屏幕 → 停一会儿 → 想起来自己住这儿，从同一边走回来
          win.x = outX; moveWin(); start({ name: 'idle', mode: 'loop', dur: 1e9 });
          await wait(2600);
          if (!dashing) return;
          win.y = groundY(); moveWin();
          const inX = dir > 0 ? wa.x + wa.width - sx(BX) - rand(160, 380) * k : wa.x - sx(BX) + rand(160, 380) * k;
          walkTo(inX, { onEnd: () => { fin(); moveWin(); play('shrug', { say: line('dash:back') || '……忘了。我住这。' }); } });
          api.event && api.event('dash');
        },
      });
    },
  });
  return true;
}

// ---------- 拖拽 ----------
let drag = null;
function beginDrag(grab) {
  if (visits) visits.abort('drag');
  if (resting) { resting = false; sleeping = false; rest.wake(clockNow()); }
  poke();
  drag = { vx: 0, lastX: cursor.cx, lastT: performance.now(), grab };
  api.dragStart();
  hideBubble();
  const g = M.actions.dangle.grip;
  // 让奶蛙举起的手正好在鼠标抓住的位置
  start({ name: 'dangle', mode: 'loop', fx: () => ({ dx: grab.x - g[0], dy: Math.min(0, grab.y - g[1]), rot: Math.max(-0.25, Math.min(0.25, -drag?.vx / 4000 || 0)) }) });
}
function endDrag() {
  if (!drag) return;
  const grab = drag.grab; drag = null;
  api.dragEnd();
  setTimeout(() => fall(grab), 30);
}
function fall(grab) {
  if (edgeState) return edgeIdle();
  if (groundY() - win.y > UMB_MIN * k) return umbrellaDrop(grab);
  let vy = 0;
  const g = M.actions.dangle.grip;
  const off = { dx: grab.x - g[0], dy: Math.min(0, grab.y - g[1]) };
  const g2 = 2600 * k;
  start({
    name: 'fall', sprite: 'dangle', mode: 'loop', rate: 1.6,
    fx: (t) => ({ dx: off.dx * Math.max(0, 1 - t * 4), dy: off.dy * Math.max(0, 1 - t * 4) }),
    update: (dt) => {
      const gy = groundY();
      if (win.y >= gy) { win.y = gy; moveWin(); return true; }
      vy += g2 * dt; win.y = Math.min(gy, win.y + vy * dt); moveWin();
    },
    onEnd: () => {
      win.x = Math.max(wa.x - sx(BX) + 40 * k, Math.min(wa.x + wa.width - sx(BX) - 40 * k, win.x)); moveWin();
      // 落地：压扁一下再弹回
      start({
        name: 'land', sprite: 'idle', mode: 'loop', dur: 0.45,
        fx: (t) => { const u = Math.sin(Math.min(1, t / 0.45) * Math.PI); return { sqx: 1 + 0.16 * u, sqy: 1 - 0.2 * u }; },
        onEnd: () => (Math.random() < 0.5 ? play('laugh', { say: '哟齁齁齁' }) : idle(rand(2, 5))),
      });
    },
  });
}

// ---------- 气泡 ----------
const bubble = document.getElementById('bubble');
const bubbleText = document.getElementById('bubbleText');
const bubbleExtra = document.getElementById('bubbleExtra');
let bubbleTimer = null;
function say(text, ms = 2200, opts = {}) {
  if (frozen && !opts.force) return;
  bubbleText.textContent = text;
  bubbleExtra.innerHTML = '';
  bubble.classList.toggle('sleep', !!opts.sleep);
  bubble.classList.toggle('ask', false);
  bubble.hidden = false;
  clearTimeout(bubbleTimer);
  if (ms > 0) bubbleTimer = setTimeout(hideBubble, ms);
}
// 按当前情境从台词表里挑一句说（trigger: idle / click / hover / wake / sleep / enter:* ...）
function currentOutfit() { return settings ? Outfit.resolve(settings.outfit || 'auto', new Date(clockNow())) : null; }
function outfitName(id) { const o = Outfit.OUTFITS.find((x) => x.id === id); return o ? o.name : ''; }
function ctxNow() {
  if (!settings) return null;
  const c = Mode.context(settings.salary, clockNow(), settings.moyu);
  const o = currentOutfit();
  c.aff = affValue(); c.affTier = affTier();
  c.belly = bellyLevel; c.count = bellyInfo.count; c.outfit = o || 'none'; c.outfitName = outfitName(o);
  return c;
}
/** 带额外变量（size / count …）挑一句 */
function lineWith(trigger, extra) {
  const c = ctxNow(); if (!c) return null;
  Object.assign(c, extra || {});
  const r = Mode.pickLine(lines, c, trigger, { recent: recentLines });
  if (!r) return null;
  recentLines.push(r.raw); if (recentLines.length > 14) recentLines.shift();
  return r.text;
}
function line(trigger) {
  const c = ctxNow(); if (!c) return null;
  const r = Mode.pickLine(lines, c, trigger, { recent: recentLines });
  if (!r) return null;
  recentLines.push(r.raw); if (recentLines.length > 14) recentLines.shift();
  return r.text;
}
function talk(trigger, ms = 2400, opts = {}) { const t = line(trigger); if (t) say(t, ms, opts); return t; }
function hideBubble() { bubble.hidden = true; bubble.classList.remove('ask'); clearTimeout(bubbleTimer); if (visits && visits.visiting) visits.frogBubble(null); }
let lastHead = { x: BX, y: BY - STAND };
function placeBubble() {
  if (bubble.hidden) return;
  const hx = sx(lastHead.x), hy = sy(lastHead.y);
  const bw = bubble.offsetWidth, bh = bubble.offsetHeight;
  let x = Math.max(4, Math.min(win.width - bw - 4, hx - bw / 2));
  let y = Math.max(4, hy - bh - 12 * k);
  bubble.classList.toggle('edge', !!edgeState);
  if (edgeState) {   // 贴边：气泡放在屏幕里看得见的那一侧（窗口一部分在屏外）
    const w = edgeState.workArea || wa, vx0 = Math.max(0, w.x - win.x), vx1 = Math.min(win.width, w.x + w.width - win.x), vy0 = Math.max(0, w.y - win.y), vy1 = Math.min(win.height, w.y + w.height - win.y);
    const bodyL = sx(BX - 72), bodyR = sx(BX + 72);
    if (edgeState.side === 'left') { x = Math.max(vx0, bodyR) + 4; y = sy(BY - STAND * 0.75); }
    else if (edgeState.side === 'right') { x = Math.min(vx1, bodyL) - bw - 4; y = sy(BY - STAND * 0.75); }
    else { x = bodyR + 4; y = vy0 + 8; }
    x = Math.max(vx0 + 2, Math.min(vx1 - bw - 2, x)); y = Math.max(vy0 + 2, Math.min(vy1 - bh - 2, y));
  }
  bubble.style.translate = `${Math.round(x)}px ${Math.round(y)}px`;
  bubble.style.setProperty('--tail', Math.round(Math.max(14, Math.min(bw - 14, hx - x))) + 'px');
  if (visits && visits.visiting) visits.frogBubble({ x: win.x + x, y: win.y + y, w: bw, h: bh });
}

// ---------- 工资小条 ----------
const chip = document.getElementById('chip');
let hoverUntil = 0;
function updateChip(now) {
  const show = settings && !eatMode && !frozen?.noChip && (settings.showWageChip || now < hoverUntil || (frozen && frozen.chip)) && bubble.hidden;
  chip.hidden = !show;
  if (!show || !S) return;
  const r = S.compute(settings.salary, clockNow(), settings.moyu);
  let t = (mode ? Mode.MODE_SHORT[mode] + ' · ' : '') + (r.status === 'off' ? '今天休息' : `今天到手 ¥${S.fmtMoney(r.earned)}`);
  if (r.moyuActive) t += `  ·  摸鱼中 ${S.fmtDuration(r.moyuSec)}`;
  else if (r.status === 'working' || r.status === 'lunch') t += `  ·  下班还有 ${S.fmtDuration(r.remainingSec)}`;
  else if (r.status === 'after') t += '  ·  已下班';
  if (chip.textContent !== t) chip.textContent = t;
  chip.style.top = Math.max(4, sy(lastHead.y) - 34 * k) + 'px';
}

// ---------- 鼠标：逐像素命中 ----------
let solid = false, hoverStart = 0, hoverFired = false;
let down = null, clickTimes = [], clickTimer = null, pendingClick = null;

function flipY() { return edgeState && edgeState.side === 'top' ? sy(FLIP_C) * 2 : 0; }   // 上边贴边：整只奶蛙倒挂（以身体中线翻转）
function hitAt(x, y) {
  if (x < 0 || y < 0 || x >= win.width || y >= win.height) return null;
  const fy = flipY(); if (fy) y = fy - y;
  const px = ctx.getImageData(Math.floor(x * dpr), Math.floor(y * dpr), 1, 1).data;
  if (!window.NaiwaOpacity.hit(px[3])) return null;   // 精灵本身的 alpha，和透明度设置无关
  const stY = y / k - STAGE_Y;
  return stY < HEAD_LINE ? 'head' : 'belly';
}
let plainT = 0;
function setSolid(v) { if (v !== solid) { solid = v; api.setIgnore(!v); } }
// 2.0：舞台模式下窗口坐标要先换成奶蛙本体坐标；客人也能点 / 拖
function lp(e) { return stg && stg.active ? stg.local(e.clientX, e.clientY) : { x: e.clientX, y: e.clientY }; }
function hitE(e) { const p = lp(e); return hitAt(p.x, p.y); }
let gdown = null;
function guestAtE(e) { return stg && stg.active ? stg.guestAt(e.clientX, e.clientY) : null; }

window.addEventListener('mousemove', (e) => {
  const part = hitE(e);
  const overUi = !!(e.target && e.target.closest && e.target.closest('.hit'));
  const overCrowd = !part && !drag && !down && crowd ? (crowd.pressed || crowd.at(e.clientX, e.clientY)) : null;
  if (crowd && crowd.pressed) crowd.move(e);
  const overGuest = !part && !overCrowd && !drag && !down && (gdown || guestAtE(e));
  if (gdown) {   // 2.1：拖客人 = 拎起来（剧本暂停、不再边走边滑），松手接着演
    const dx = e.screenX - gdown.lx;
    if (!gdown.moved && Math.abs(e.screenX - gdown.sx) > 6) { gdown.moved = true; if (visits) visits.hold(gdown.gid, true); }
    if (gdown.moved && dx) { stg.layer.nudge(gdown.gid, dx); gdown.lx = e.screenX; }
  }
  setSolid(!!part || overUi || !!drag || !!down || !!overGuest || !!overCrowd);
  const now = performance.now();
  if (!solid && now - plainT > 200) { plainT = now; api.plainHover && api.plainHover(); }   // R1
  if (part) {
    hoverUntil = now + 2500;
    if (!hoverStart) hoverStart = now;
    if (!resting && Math.random() < 0.05) poke();
    if (!hoverFired && current && current.name === 'idle' && !eatMode && !resting && !visiting && window.NaiwaMood.nuzzleOk({ aff: affValue(), hoverMs: now - hoverStart, now: Date.now(), last: moodLast.nuzzle })) { hoverFired = true; poke(); nuzzle(); }   // 2.0 高亲密度：蹭蹭
    if (!hoverFired && now - hoverStart > 2600 && current && current.name === 'idle' && !eatMode && !resting) { hoverFired = true; poke(); play('tiltSmile', { say: line('hover') || '嘿嘿。' }); }
  } else { hoverStart = 0; hoverFired = false; }
  if (down && !drag && !eatMode && Math.hypot(e.screenX - down.sx, e.screenY - down.sy) > 6) beginDrag(down.grab);
});
function dropGuest() { const g = gdown; gdown = null; if (g && g.moved && visits) visits.hold(g.gid, false); return g; }   // 松手 / 光标离开窗口 / 失焦：都要放下，不能一直拎着
window.addEventListener('mouseleave', () => { hoverStart = 0; dropGuest(); if (crowd) crowd.reset(); if (!drag) setSolid(false); });
window.addEventListener('blur', () => { dropGuest(); });
window.addEventListener('blur', () => { if (crowd) crowd.reset(); });
window.addEventListener('mousedown', (e) => {
  if (e.button !== 0) return;
  const part = hitE(e);
  if (!part) {
    if (crowd && crowd.press(e)) { setSolid(true); return; }
    const g = guestAtE(e); if (g) gdown = { ...g, sx: e.screenX, lx: e.screenX, moved: false }; return;
  }
  poke();
  const p = lp(e);
  down = { sx: e.screenX, sy: e.screenY, part, grab: { x: p.x / k - STAGE_X, y: p.y / k - STAGE_Y } };
});
window.addEventListener('mouseup', (e) => {
  if (e.button !== 0) return;
  if (crowd && crowd.pressed) { crowd.up(); setSolid(!!hitE(e) || !!crowd.at(e.clientX, e.clientY) || !!guestAtE(e)); return; }
  if (gdown) { const g = dropGuest(); if (!g.moved) onGuestClick(g); return; }
  const d = down; down = null;
  if (drag) return endDrag();
  if (d && !eatMode) onClick(d.part);
});
window.addEventListener('contextmenu', (e) => {
  if (hitE(e)) { e.preventDefault(); api.contextMenu(); }
  else if (crowd && crowd.at(e.clientX, e.clientY)) { e.preventDefault(); api.contextMenu(); }
  else { const g = guestAtE(e); if (g) { e.preventDefault(); onGuestClick(g); } }
});

// ---------- 2.0 心情：蹭蹭 / 求摸 / 红温 / 讨饭 ----------
const moodLast = { beg: 0, ask: Date.now(), red: 0, snooze: 0, nuzzle: 0 };
let askGap = window.NaiwaMood.nextAskGap();
function satNow() { return window.NaiwaSatiety.current(settings && settings.satiety, clockNow()).value; }
/** 气泡里两个按钮；返回 true / false / null（超时） */
function askChoice(title, yesLabel, noLabel, ms = 15000) {
  return new Promise((resolve) => {
    bubbleText.textContent = title; bubbleExtra.innerHTML = '';
    const row = document.createElement('div'); row.className = 'btns';
    const yes = document.createElement('button'); yes.className = 'hit yes'; yes.textContent = yesLabel;
    const no = document.createElement('button'); no.className = 'hit no'; no.textContent = noLabel;
    row.append(yes, no); bubbleExtra.append(row);
    bubble.classList.add('ask'); bubble.classList.remove('sleep');
    bubble.hidden = false; clearTimeout(bubbleTimer);
    let done = false;
    const fin = (v) => { if (done) return; done = true; clearTimeout(to); hideBubble(); setSolid(false); resolve(v); };
    const to = setTimeout(() => fin(null), ms);
    yes.onclick = () => fin(true); no.onclick = () => fin(false);
    if (autoConfirm) setTimeout(() => (autoConfirm === 'no' ? no : yes).click(), 1800);   // 自动化测试用
  });
}
const achvQueue = [];
function moodTick() {
  if (achvQueue.length && bubble.hidden && !eatMode && !drag && (!current || ['idle', 'walk'].includes(current.name) || Date.now() - achvQueue[0].t > 20000)) {   // 成就：等奶蛙说完话再报
    const a = achvQueue.shift(); say(`……得了个东西。\n「${a.name}」`, 3200, { force: true }); return;
  }
  if (!settings || !idleish() || visiting || edgeState || !bubble.hidden || (current && current.name !== 'idle')) return;
  const now = Date.now();
  const what = window.NaiwaMood.next({ now, sat: satNow(), aff: affValue(), last: moodLast, askGap });
  if (what === 'beg') beg(now);
  else if (what === 'askPat') askPat(now);
  else if (what === 'red') { moodLast.red = now; redFace(); }
  else if (what === null && affValue() < 30) moodLast.red = Math.max(moodLast.red, now - window.NaiwaMood.RED_GAP + 60000);   // 掷过骰子没中：一分钟后再掷
}
async function beg(now) {
  moodLast.beg = now; poke();
  const sat = satNow(), starving = sat < 15;
  play(starving ? 'chin' : 'tiltSmile', { say: null });
  const ok = await askChoice(line(starving ? 'starving' : 'hungry') || '饭呢。', '投喂', '等会儿');
  if (ok) interact('feed', { food: 'random' });
  else if (ok === false) { moodLast.snooze = Date.now(); play('shrug', { say: line('beg:later') || '……哦。' }); }
}
async function askPat(now) {
  moodLast.ask = now; askGap = window.NaiwaMood.nextAskGap(); poke();
  play('wave', { say: null });
  const ok = await askChoice(line('ask:pat') || '摸一下。就一下。', '摸摸', '不要');
  if (ok) { interact('pat'); setTimeout(() => { if (bubble.hidden) say(line('ask:yes') || '……嗯。', 1800); }, 3800); }
  else if (ok === false) play('sideEye', { say: line('ask:no') || '……哦。' });
}
/** 高亲密度：往鼠标那边蹭两下 + 冒心 */
function nuzzle() {
  moodLast.nuzzle = Date.now();
  const dir = cursor && cursor.cx > -9000 && cursor.cx < petCenterX() ? -1 : 1;
  hideBubble(); props = [];
  addProp(2.2, (c, t) => drawHearts(c, BX + dir * 46, 96, t), 0.25);
  start({
    name: 'nuzzle', sprite: 'tiltSmile', mode: 'once', mirror: dir < 0,
    fx: (t) => { const w = Math.max(0, Math.sin(Math.min(1, t / 1.6) * Math.PI)); return { rot: dir * 0.07 * w * Math.sin(t * 10), dx: dir * 10 * w, sqx: 1 + 0.03 * w, sqy: 1 - 0.03 * w }; },
    say: line('nuzzle') || '蹭。', sayChance: 1, sayAt: 0.3, onEnd: () => idle(),
  });
  api.affect('nuzzle');
}
/** 低亲密度：红温（气鼓鼓 + 头顶冒气 + 脸红） */
function redFace() {
  hideBubble(); props = [];
  addProp(2.4, (c, t) => drawSteam(c, BX, BY - STAND - 6, t));
  addProp(2.4, (c, t) => drawFlush(c, lastHead.x, lastHead.y + 46, t));
  play('angry', { say: line('mood:low') || '哼。' });
}
function drawSteam(c, x, y, t) {
  c.save();
  for (let i = 0; i < 4; i++) {
    const tt = (t * 1.3 + i * 0.3) % 1.2, u = tt / 1.2, sd = i % 2 ? 1 : -1;
    c.globalAlpha = Math.max(0, 0.9 - u) * Math.min(1, (2.4 - t) * 2);
    c.fillStyle = '#FFFFFF'; outline(c, 1.4);
    c.beginPath(); c.arc(x + sd * (24 + u * 16), y - u * 40, 6 + u * 8, 0, Math.PI * 2); c.fill(); c.stroke();
  }
  c.globalAlpha = Math.min(1, t * 4, (2.4 - t) * 2); c.strokeStyle = '#E23B3B'; c.lineWidth = 3; c.lineCap = 'round';
  const mx = x + 36, my = y + 10;   // 怒筋
  for (const [a, b] of [[[-8, -2], [-2, -2]], [[2, -8], [2, -2]], [[8, 2], [2, 2]], [[-2, 8], [-2, 2]]]) { c.beginPath(); c.moveTo(mx + a[0], my + a[1]); c.lineTo(mx + b[0], my + b[1]); c.stroke(); }
  c.restore();
}
function drawFlush(c, x, y, t) {
  c.save(); c.globalAlpha = 0.45 * Math.min(1, t * 3, (2.4 - t) * 2);
  const g = c.createRadialGradient(x, y, 4, x, y, 70); g.addColorStop(0, 'rgba(255,60,60,0.9)'); g.addColorStop(1, 'rgba(255,60,60,0)');
  c.fillStyle = g; c.beginPath(); c.ellipse(x, y, 70, 34, 0, 0, Math.PI * 2); c.fill(); c.restore();
}

// 2.0：点客人 → 弹菜单（导演决定有哪些选项）
function onGuestClick(g) {
  if (!visits || !g) return;
  const m = visits.menuFor(g.gid);
  if (m) api.guestMenu({ gid: g.gid, title: m.title, items: m.items });
}
let clickMuteUntil = 0;
function onClick(part) {
  const now = performance.now();
  if (now < clickMuteUntil) return;
  clickTimes = clickTimes.filter((t) => now - t < 1500); clickTimes.push(now);
  poke();
  if (resting) { clickTimes = []; clickMuteUntil = now + 1600; return wakeUp(null, { startle: true }); }
  if (current && ['wake', 'sleepIn', 'startle', 'startleLand'].includes(current.name)) return;
  if (sleeping) { clickTimes = []; return play('shock', { say: line('wake') || '！！' }); }
  clearTimeout(clickTimer);
  if (clickTimes.length >= 4) { // 连点：气鼓鼓 / 抱头
    clickTimes = []; pendingClick = null; clickMuteUntil = now + 1500;
    return play(Math.random() < 0.6 ? 'angry' : 'shock', { say: '哼。' });
  }
  const isDouble = !!pendingClick;
  pendingClick = part;
  clickTimer = setTimeout(() => {
    const p = pendingClick; pendingClick = null;
    if (isDouble) return play('mabu', { say: Math.random() < 0.5 ? '哈！' : null });
    if (p === 'belly' && bellyLevel >= 3 && settings.bellyHint !== false) return play('shock', { say: line('belly:hint') || '肚子……满了。右键「吐出来」。' });
    if (p === 'belly') return play('laugh', { say: Math.random() < 0.6 ? '哟齁齁齁' : (line('click') || '哟齁齁齁') });
    if (p === 'head' && window.NaiwaMood.headReaction(affValue()) === 'angry') return redFace();   // 2.0 低亲密度：点头就红温
    if (p === 'head') return play('sideEye', { say: Math.random() < 0.45 ? '……哦。' : (line('click') || '……哦。') });
    return play(pick(['thumb', 'wave', 'laugh']));
  }, 270);
}

// ---------- 吃文件 ----------
const fileIcon = document.getElementById('fileIcon');
const P = M.actions.point, E = M.actions.eat;
let eatReq = null;
// 根据文件位置（真实图标或鼠标位置）算奶蛙窗口该站在哪
function eatStand(req) {
  const side = req.side === 'left' ? 1 : -1;       // 从左边进来 → 文件在它右手边
  const half = req.rect ? Math.max(26, req.rect.width / 2 + 8) : 26;
  const tipX = side > 0 ? P.tip[0] + half / k : SW - P.tip[0] - half / k, tipY = P.tip[1];
  const target = { x: sx(tipX), y: sy(tipY) };
  const w = req.workArea || wa;
  const minY = w.y - sy(BY - STAND) + 8;
  const maxY = w.y + w.height - win.height + GROUND_PX * k;
  return { side, x: req.x - target.x, y: Math.max(minY, Math.min(maxY, req.y - target.y)) };
}
async function eatFlow(req) {
  if (visits) visits.abort('eat');
  if (crowd && stg && stg.crowd) { if (stg.active && !visiting) stg.closeAll(); else crowd.suspend(); }
  eatMode = true; eatReq = req;
  if (resting) { resting = false; sleeping = false; rest.wake(clockNow()); }
  poke();
  hideBubble();
  if (drag) { drag = null; api.dragEnd(); }
  wa = req.workArea || wa;
  const st0 = eatStand(req);
  const side0 = st0.side;
  const startX = side0 > 0 ? wa.x - sx(BX) - sx(SW) / 2 : wa.x + wa.width - sx(BX) + sx(SW) / 2;
  win.x = startX; win.y = st0.y; moveWin();
  const dist = Math.abs(st0.x - startX);
  const speed = Math.max(170, dist / 4.5) / k;
  if (debug) console.log('[eat] start', req.src, req.locating ? '(locating…)' : '', JSON.stringify(st0));
  await new Promise((res) => walkTo(() => eatStand(eatReq), { speed, onEnd: res }));
  // 等一下定位结果（最多再等 1 秒）
  for (let i = 0; i < 10 && req.locating; i++) await wait(100);
  const st = eatStand(req);
  if (Math.abs(st.x - win.x) > 2 || Math.abs(st.y - win.y) > 2) await new Promise((res) => walkTo(() => eatStand(eatReq), { speed, onEnd: res }));
  const side = st.side;
  // 指一指 + 问
  fileIcon.style.left = Math.round(req.x - win.x) + 'px';
  fileIcon.style.top = Math.round(req.y - win.y) + 'px';
  fileIcon.classList.toggle('folder', !!req.isDir);
  fileIcon.classList.toggle('real', !!req.rect);
  fileIcon.style.transform = 'translate(-50%,-50%)';
  fileIcon.hidden = false;
  start({ name: 'point', hold: 9999, mirror: side < 0 });
  if (!req.exists) {
    say('……找不到这个。', 2600, { force: true });
    await wait(2800);
    await endPoint();
    return leave(side, '……');
  }
  const ok = await ask(req);
  await endPoint();
  if (!ok) {
    fileIcon.hidden = true;
    await playAsync('shrug', { say: '那算了。' });
    return leave(side);
  }
  const res = await eatAnim(req);
  if (!res.ok) {
    say('吃不下：' + (res.error || '没吃进去'), 4200, { force: true });
    await playAsync('shock', { say: null });
    await wait(1500);
  }
  return leave(side);
}
function onEatTarget(t) {
  if (!eatReq || !eatMode) return;
  eatReq.locating = false;
  if (!t.found) { if (debug) console.log('[eat] icon not found, using cursor'); return; }
  Object.assign(eatReq, { x: t.x, y: t.y, rect: t.rect, workArea: t.workArea, side: t.side, src: t.src });
  if (debug) console.log('[eat] real icon', t.src, Math.round(t.x), Math.round(t.y), t.side);
}
function endPoint() {
  return new Promise((res) => { if (!current || current.name !== 'point') return res(); current.onEnd = res; releaseHold(current); });
}

function ask(req, title) {
  return new Promise((resolve) => {
    bubbleText.textContent = title || '是这个吗？';
    bubbleExtra.innerHTML = '';
    const name = document.createElement('div'); name.className = 'fname'; name.textContent = (req.isDir ? '📁 ' : '') + req.name; name.title = req.path;
    const row = document.createElement('div'); row.className = 'btns';
    const yes = document.createElement('button'); yes.className = 'hit yes'; yes.textContent = '确定';
    const no = document.createElement('button'); no.className = 'hit no'; no.textContent = '算了';
    row.append(yes, no); bubbleExtra.append(name, row);
    bubble.classList.add('ask'); bubble.classList.remove('sleep');
    bubble.hidden = false; clearTimeout(bubbleTimer);
    const done = (v) => { clearTimeout(to); hideBubble(); setSolid(false); resolve(v); };
    const to = setTimeout(() => done(false), 30000);
    yes.onclick = () => done(true);
    no.onclick = () => done(false);
    if (autoConfirm) setTimeout(() => (autoConfirm === 'no' ? no : yes).click(), 1200); // 自动化测试用
    console.log('[eat] asking', req.name);
  });
}

async function eatAnim(req, trashP, opts = {}) {
  const trash = trashP || api.eatConfirm(req.path); // 一边张嘴一边去回收站
  let result = null; trash.then((r) => { result = r; });
  const from = { x: parseFloat(fileIcon.style.left), y: parseFloat(fileIcon.style.top) };
  fileIcon.classList.remove('real');   // 真实图标上只画了虚线圈；开吃时换成飞进嘴里的小文件
  const mouth = { x: sx(E.mouth[0]), y: sy(E.mouth[1]) };
  const openT = E.mouthFrame / FPS;           // 嘴张到最大的时刻
  const T0 = Math.max(0.2, openT - 0.45), T1 = openT + 0.15;
  return new Promise((resolve) => {
    let aborted = false;
    start({
      name: 'eat',
      update: (dt, t) => {
        if (t > T0 && t < T1) { // 吸进嘴里
          const u = smooth((t - T0) / (T1 - T0));
          fileIcon.style.left = (from.x + (mouth.x - from.x) * u) + 'px';
          fileIcon.style.top = (from.y + (mouth.y - from.y) * u) + 'px';
          fileIcon.style.transform = `translate(-50%,-50%) scale(${1 - 0.85 * u}) rotate(${u * 540}deg)`;
        } else if (t >= T1) fileIcon.hidden = true;
        if (t > T1 && result && !result.ok && !aborted) { // 没删成功：吐出来
          aborted = true; fileIcon.hidden = false; fileIcon.style.transform = 'translate(-50%,-50%)';
          fileIcon.style.left = from.x + 'px'; fileIcon.style.top = from.y + 'px';
          return true;
        }
        if (opts.chew && t > T1 + 0.5 && !current.chewed) { current.chewed = true; say(line('eat:chew') || '嚼嚼。', 1800, { force: true }); }
        if (!opts.chew && t > 4.2 && !current.burped) { current.burped = true; say('嗝。', 1600, { force: true }); }
      },
      onEnd: async () => {
        if (!result) result = await trash;
        if (result && result.ok) api.affect('eat');
        if (aborted || !result.ok) { setTimeout(() => { fileIcon.hidden = true; }, 2500); }
        resolve(result);
      },
    });
  });
}


// ---------- 1.4：把文件 / 文件夹拖到奶蛙身上喂它（永远只进回收站）----------
let dropping = false;
async function dropFlow(paths, pt) {
  if (dropping || eatMode || drag || !paths || !paths.length) return;
  dropping = true;
  try {
    poke();
    if (resting) await new Promise((r) => wakeUp(r, { startle: true }));
    eatMode = true; hideBubble(); props = [];
    const items = (await api.eatStat(paths)).filter((i) => i.exists);
    if (!items.length) { say('……找不到这个。', 2400, { force: true }); await wait(2400); return; }
    const total = items.reduce((a, i) => a + i.bytes, 0);
    const req = { name: items.length === 1 ? items[0].name : `${items.length} 个项目（${Belly.fmtSize(total)}）`, isDir: items.length === 1 && items[0].isDir, path: items[0].path };
    start({ name: 'idle', mode: 'loop', dur: 9999 });
    const px = pt && Number.isFinite(pt.x) ? pt.x : win.width / 2, py = pt && Number.isFinite(pt.y) ? pt.y : win.height * 0.55;
    fileIcon.style.left = px + 'px'; fileIcon.style.top = py + 'px'; fileIcon.style.transform = 'translate(-50%,-50%)';
    fileIcon.classList.toggle('folder', req.isDir); fileIcon.classList.remove('real'); fileIcon.hidden = false;
    let ok = true;
    if (!(settings && settings.skipEatConfirm) || autoConfirm === 'no') ok = await ask(req, lineWith('eat:ask') || '吃这个？');
    if (!ok) {
      fileIcon.hidden = true;
      await playAsync('shrug', { say: line('eat:refuse') || '那算了。' });
      return;
    }
    const trashAll = Promise.all(items.map((i) => api.eatConfirm(i.path))).then((rs) => { const bad = rs.find((r) => !r.ok); return bad ? { ok: false, error: bad.error } : { ok: true }; });
    const res = await eatAnim(req, trashAll, { chew: true });
    if (!res.ok) { say('吃不下：' + (res.error || '没吃进去'), 4200, { force: true }); await playAsync('shock', { say: null }); await wait(1500); return; }
    if (items.some((i) => i.bytes > Belly.CHOKE_BYTES) || total > Belly.CHOKE_BYTES) {   // 大文件：噎住
      if (debug) console.log('[drop] choke');
      addProp(2.3, (g, t) => drawDizzy(g, lastHead.x, lastHead.y - 16, t));
      await playAsync('shock', { say: line('eat:choke') || '咳——！！' });
      await wait(250);
      api.affect('eatBig');
      if (visits && settings.visits !== false && !SHOT && !visits.visiting) { try { await visits.helpEat(); } catch (e) { console.error(e); } }
    }
    const size = Belly.fmtSize(total);
    if (debug) console.log('[drop] eaten', items.length, size);
    await playAsync('tiltSmile', { say: lineWith('eat:burp', { size, count: bellyInfo.count + items.length }) || `已消化 ${size}。` });
  } finally {
    fileIcon.hidden = true; eatMode = false; dropping = false; hideBubble();
    if (!current || current.name === 'idle') idle(rand(2, 4));
  }
}

async function leave(side, line) {
  if (line) say(line, 1500, { force: true });
  const edgeX = side > 0 ? wa.x - sx(BX) - sx(SW) / 2 - 10 : wa.x + wa.width - sx(BX) + sx(SW) / 2 + 10;
  await new Promise((res) => walkTo(edgeX, { y: win.y, speed: 160, onEnd: res }));
  // 从同一边沿着屏幕底部走回来
  win.y = groundY();
  win.x = edgeX; moveWin();
  const inX = side > 0 ? wa.x - sx(BX) + rand(140, 420) * k : wa.x + wa.width - sx(BX) - rand(140, 420) * k;
  await new Promise((res) => walkTo(inX, { onEnd: res }));
  eatMode = false;
  fileIcon.hidden = true;
  api.eatDone();
  idle(rand(2, 5));
}

function playAsync(name, opts = {}) { return new Promise((res) => play(name, { ...opts, onEnd: res })); }
/** 2.1：播一个动作，播完 / 被别的动作打断 / 超时都会 resolve（提醒流程用，不会卡死） */
function playA(name, opts = {}) {
  return new Promise((res) => {
    let done = false; const fin = () => { if (!done) { done = true; clearTimeout(to); res(); } };
    const to = setTimeout(fin, 20000);
    play(name, { ...opts, onEnd: () => { fin(); }, onAbort: fin });
  });
}
let remind = null, lastStateKey = '';
let sense = null;   // 2.2 系统感知（renderer/pet/sense.js）
const voice = createVoice({ muted: () => !settings || settings.mute !== false, quiet: () => resting || !!(settings && settings.hidden), onPlayed: (k) => api.voicePlayed && api.voicePlayed(k) });   // 2.3 F15
/** 2.2 会议快开始了：吓一跳（！+ 闹钟 + 汗）→ 原地小碎步跑两秒 → 站好。返回 Promise（演完 / 被打断都会 resolve） */
function hurry(min) {
  if (!SHOT) voice.play('hurry');
  return new Promise((res) => {
    let done = false; const fin = () => { if (done) return; done = true; clearTimeout(to); res(); };
    const to = setTimeout(fin, 6000);
    hideBubble(); props = []; poke();
    addProp(1.1, (c, t) => drawBang(c, lastHead.x, lastHead.y - 8, t));
    addProp(3.4, (c, t) => drawAlarm(c, lastHead.x - 64, lastHead.y + 20, t, min != null ? min : ''), 0.15);
    addProp(3.4, (c, t) => drawSweat(c, lastHead, t, 3.4));
    const run = () => start({ name: 'hurryRun', sprite: 'walk', mode: 'loop', rate: 2.6, dur: 1.8, fx: (t) => ({ dx: Math.sin(t * 16) * 5, dy: -Math.abs(Math.sin(t * 16)) * 3 }), onEnd: () => { if (current) current.onAbort = null; idle(rand(1.5, 2.5)); fin(); }, onAbort: fin });
    if (M.actions.shock) start({ name: 'hurry', sprite: 'shock', mode: 'once', onEnd: () => { if (current) current.onAbort = null; run(); }, onAbort: fin });
    else run();
  });
}
function reportState() {
  if (!api.state) return;
  const st = { busy: !!(busyNow() || drag || eatMode), sleeping: !!(resting || sleeping) };
  const key = st.busy + '/' + st.sleeping; if (key === lastStateKey) return; lastStateKey = key; api.state(st);
}
function placePill() {
  const el = document.getElementById('pomoPill'); if (!el || el.hidden) return;
  el.style.top = Math.max(4, sy(lastHead.y) - (chip.hidden ? 34 : 62) * k) + 'px';
}
function wait(ms) { return new Promise((r) => setTimeout(r, ms)); }

// ---------- 互动（右键菜单） ----------
// 每个互动 = 一段专门生成的奶蛙反应动画 + 代码画的道具/特效（画在 fx 层，不参与点击命中）+ 一句冷淡台词
let props = [];                       // { t0, dur, draw(ctx, t) }  t = 秒（相对 t0）
function addProp(dur, draw, delay = 0) { props.push({ t0: performance.now() / 1000 + delay, dur, draw }); }
const ease = (x) => 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 3);
const lerp = (a, b, u) => a + (b - a) * u;
const INK = '#3A3418';

// 2.0 投喂动画（r = 主进程的饱食度结算；null = 旧版 / 出错，照常吃）
function feedAnim(food, r, opt = {}) {
  if (eatMode || drag) return;
  if (r && r.refused) return play('sideEye', { say: line('feed:full') || pick(['饱了。', '……不吃。', '肚子说不要。']) });
  const F = M.actions.feed;
  const tMouth = F.mouthFrame / FPS, m = { x: F.mouth[0], y: F.mouth[1] };
  const from = opt.from === 'left' ? { x: 14, y: 60 } : opt.from === 'right' ? { x: SW - 14, y: 60 } : { x: SW - 18, y: -10 };
  addProp(tMouth + 0.05, (c, t) => {
    const u = ease(t / tMouth);
    const x = lerp(from.x, m.x, u), y = lerp(from.y, m.y, u) - Math.sin(u * Math.PI) * 60;
    drawFood(c, food, x, y, 1.5 - 0.8 * u, t * 7);
  });
  addProp(2.2, (c, t) => drawHearts(c, BX, 70, t), tMouth + 0.6);
  const was = r ? r.value - r.gained : 50;
  const says = r && r.level === 'full' ? ['……饱了。', '撑。', '肚子圆了。'] : was < 35 ? ['饭。终于。', '……活过来了。', '再来。'] : { bottle: ['咕嘟。', '奶。'], cookie: ['咔嚓。', '还有吗。'], melon: ['西瓜。好。', '籽也吃了。'] }[food];
  start({ name: 'feed', say: says, sayChance: 1, sayAt: tMouth + 0.9, onEnd: () => idle() });
}
function interact(name, opt = {}) {
  if (eatMode || drag) return;
  poke();
  if (resting) return wakeUp(() => interact(name, opt), { startle: true });
  hideBubble(); props = [];
  if (debug) console.log('[interact]', name, opt.food || '');
  { const ev = { punch: 'punch', pat: 'pat', tickle: 'tickle', photo: 'photo' }[name]; if (ev) api.affect(ev); }
  const F = M.actions.feed;
  switch (name) {
    case 'feed': {   // 2.0：先问主进程饱食度（太饱就不吃），再播
      const food = opt.food && opt.food !== 'random' ? opt.food : pick(['bottle', 'cookie', 'melon']);
      const go = (r) => feedAnim(food, r, opt);
      if (api.feed) api.feed({ food, by: opt.by || null }).then(go, () => go(null)); else go(null);
      break;
    }
    case 'punch': {
      const hit = 0.42, face = { x: 212, y: 118 };
      addProp(0.75, (c, t) => {
        let x;
        if (t < hit) x = lerp(SW + 60, face.x + 34, ease(t / hit));
        else x = lerp(face.x + 34, SW + 70, ease((t - hit) / 0.33));
        drawGlove(c, x, face.y, -1);
      });
      addProp(0.32, (c, t) => drawBurst(c, face.x + 6, face.y - 4, t / 0.32), hit);
      addProp(2.1, (c, t) => drawDizzy(c, BX, 78, t), hit + 0.5);
      start({
        name: 'punch',
        fx: (t) => { const u = t > hit ? Math.max(0, 1 - (t - hit) / 0.35) : 0; return { dx: -14 * u, sqx: 1 + 0.08 * u, sqy: 1 - 0.1 * u }; },
        say: '……', sayChance: 1, sayAt: 1.4,
        onEnd: () => {
          if (visits && settings.visits !== false && !SHOT) setTimeout(() => { visits.avenge().catch((e) => console.error(e)); }, 1200);   // 1.6：西格玛可能冲来报仇
          return Math.random() < 0.6 ? play('angry', { say: '哼。记住你了。' }) : play('mabu', { say: '还手！' });
        },
      });
      break;
    }
    case 'pat': {
      const P2 = M.actions.pat;
      addProp(3.6, (c, t) => {
        const a = Math.min(1, t / 0.3, (3.6 - t) / 0.3);
        const cell = P2.seq[Math.min(P2.seq.length - 1, current && current.name === 'pat' ? current.frame : 0)];
        const top = P2.tops[cell];
        drawHand(c, BX + Math.sin(t * 7) * 16, top - 30 + Math.abs(Math.sin(t * 7)) * 10, Math.sin(t * 7) * 0.15, a);
      }, 0.1);
      addProp(2.4, (c, t) => drawHearts(c, BX + 40, 90, t), 1.0);
      start({ name: 'pat', hold: 2.6, say: pick(['……再摸一下。', '嗯。', '可以，继续。']), sayChance: 1, sayAt: 3.4, onEnd: () => idle() });
      break;
    }
    case 'poke': {
      const hit = 0.62, belly = { x: 214, y: 222 };
      addProp(1.0, (c, t) => {
        const x = t < hit ? lerp(SW + 40, belly.x + 8, ease(t / hit)) : lerp(belly.x + 8, SW + 50, ease((t - hit - 0.12) / 0.3));
        drawFinger(c, x, belly.y);
      });
      addProp(0.25, (c, t) => drawRipple(c, belly.x - 6, belly.y, t / 0.25), hit);
      start({ name: 'poke', say: '哟齁齁齁', sayChance: 1, sayAt: 0.9, onEnd: () => idle() });
      break;
    }
    case 'tickle': {
      const dur = (M.actions.tickle.seq.length) / FPS;
      addProp(dur - 0.6, (c, t) => {
        const a = Math.min(1, t / 0.25, (dur - 0.6 - t) / 0.25);
        drawFeather(c, 238 + Math.sin(t * 16) * 10, 222 + Math.cos(t * 11) * 14, -0.6 + Math.sin(t * 16) * 0.35, a);
      });
      start({ name: 'tickle', say: pick(['别、别挠。', '哈……不行。']), sayChance: 1, sayAt: 0.8, onEnd: () => idle() });
      break;
    }
    case 'photo': {
      const flash = 1.75;
      addProp(2.6, (c, t) => drawCamera(c, SW - 34, 26, t, flash));
      addProp(0.45, (c, t) => { c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = Math.max(0, 1 - t / 0.45) * 0.85; c.fillStyle = '#fff'; c.fillRect(0, 0, fxCanvas.width, fxCanvas.height); c.restore(); }, flash);
      start({ name: 'pose', say: '我摆好了。', sayChance: 1, sayAt: 0.7, onEnd: () => idle() });
      break;
    }
    case 'lull': {
      addProp(9, (c, t) => drawMoon(c, 60, 40, t));
      start({ name: 'nap', hold: 8, sleep: true, onEnd: () => idle() });
      say('……那就睡会儿。', 1800);
      break;
    }
    default: return play(name);
  }
}

// 把 #c（奶蛙）+ #fx（道具）合成到可见的 #view，透明度在这里乘
function present() {
  vctx.setTransform(1, 0, 0, 1, 0, 0);
  vctx.clearRect(0, 0, viewCanvas.width, viewCanvas.height);
  const fy = flipY(); if (fy) vctx.setTransform(1, 0, 0, -1, 0, fy * dpr);
  if (viewAlpha >= 0.999) { vctx.drawImage(canvas, 0, 0); vctx.drawImage(fxCanvas, 0, 0); vctx.setTransform(1, 0, 0, 1, 0, 0); return; }
  // 先在不透明的中间画布上叠好（肚子 / 道具会和身体重叠），再整体乘一次透明度，避免重叠处变实
  if (comp.width !== viewCanvas.width || comp.height !== viewCanvas.height) { comp.width = viewCanvas.width; comp.height = viewCanvas.height; }
  cctx.setTransform(1, 0, 0, 1, 0, 0); cctx.clearRect(0, 0, comp.width, comp.height);
  cctx.drawImage(canvas, 0, 0); cctx.drawImage(fxCanvas, 0, 0);
  vctx.globalAlpha = viewAlpha; vctx.drawImage(comp, 0, 0); vctx.globalAlpha = 1;
  vctx.setTransform(1, 0, 0, 1, 0, 0);
}
function drawProps(nowS) {
  fx.setTransform(1, 0, 0, 1, 0, 0);
  fx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);
  drawBelly();
  drawOutfit();
  drawWear();
  drawCover();
  drawSnore(nowS);
  drawBigCountdown(fx);
  if (dance && dance.dancing && !edgeState) {
    fx.save(); fx.setTransform(dpr, 0, 0, dpr, 0, 0);
    dance.drawNotes(fx, sx(lastHead.x), sy(lastHead.y), k);
    fx.restore();
  }
  if (!props.length) return;
  const s = k * dpr;
  props = props.filter((p) => nowS - p.t0 < p.dur);
  for (const p of props) {
    const t = nowS - p.t0;
    if (t < 0) continue;
    fx.save();
    fx.setTransform(s, 0, 0, s, STAGE_X * s, STAGE_Y * s);
    p.draw(fx, t);
    fx.restore();
  }
}


// ---- 1.4：回收站肚子（把奶白肚皮那一块按等级放大重绘，边缘羽化，不动轮廓）----
const BELLY_OK = new Set(['idle', 'sideEye', 'shh', 'thumb', 'tiltSmile', 'shrug', 'wave', 'salute', 'squat']);
const bcv = document.createElement('canvas'), bctx = bcv.getContext('2d');
function poseMatrix(c, f) {
  const s = k * dpr;
  const m = new DOMMatrix().translate((STAGE_X + BX + (f.dx || 0)) * s, (STAGE_Y + BY + (f.dy || 0)) * s);
  if (f.rot) m.rotateSelf(f.rot * 180 / Math.PI);
  m.scaleSelf((c.mirror ? -1 : 1) * (f.sqx || 1) * s, (f.sqy || 1) * s).translateSelf(-BX, -BY);
  return m;
}
function drawBelly() {
  const lvl = frozen ? frozen.belly : bellyLevel;
  if (!lastPose || !lvl || eatMode || resting) return;
  const { c, cell, f } = lastPose;
  if (!BELLY_OK.has(c.sprite) || (f.rot && Math.abs(f.rot) > 0.3) || !c.a.tops) return;
  const top = c.a.tops[cell], bot = c.a.bots[cell], cx = c.a.cxs[cell];
  if (top == null || bot == null || bot - top < 200) return;           // 只在站着的帧上画
  const H = bot - top, g = Belly.SCALE[Math.min(3, lvl)];
  const m = poseMatrix(c, f);
  const ctr = m.transformPoint(new DOMPoint(cx, top + H * 0.52));
  const rx = H * 0.27 * k * dpr * (f.sqx || 1), ry = H * 0.2 * k * dpr * (f.sqy || 1);
  const W = Math.ceil(rx * 2 * 1.5), Hh = Math.ceil(ry * 2 * 1.5);
  bcv.width = W; bcv.height = Hh;
  bctx.setTransform(1, 0, 0, 1, 0, 0); bctx.clearRect(0, 0, W, Hh);
  // 从主画布取这一块，以中心为原点放大
  bctx.translate(W / 2, Hh / 2); bctx.scale(g, g);
  bctx.drawImage(canvas, ctr.x - W / 2 / g, ctr.y - Hh / 2 / g, W / g, Hh / g, -W / 2 / g, -Hh / 2 / g, W / g, Hh / g);
  bctx.setTransform(1, 0, 0, 1, 0, 0);
  bctx.globalCompositeOperation = 'destination-in';
  const gr = bctx.createRadialGradient(W / 2, Hh / 2, 0, W / 2, Hh / 2, 1); // 椭圆羽化遮罩
  bctx.save(); bctx.translate(W / 2, Hh / 2); bctx.scale(rx, ry); bctx.translate(-W / 2 / rx, -Hh / 2 / ry);
  const g2 = bctx.createRadialGradient(W / 2 / rx, Hh / 2 / ry, 0, W / 2 / rx, Hh / 2 / ry, 1);
  void gr; g2.addColorStop(0, 'rgba(0,0,0,1)'); g2.addColorStop(0.62, 'rgba(0,0,0,1)'); g2.addColorStop(1, 'rgba(0,0,0,0)');
  bctx.fillStyle = g2; bctx.fillRect(0, 0, W / rx, Hh / ry); bctx.restore();
  bctx.globalCompositeOperation = 'source-over';
  fx.setTransform(1, 0, 0, 1, 0, 0);
  fx.drawImage(bcv, ctr.x - W / 2, ctr.y - Hh / 2);
}

// ---- 1.4：衣柜（帽子 / 头饰，跟着每帧检测到的眼睛走；没检测到眼睛的帧就不画，和墨镜一样）----
// 1.7.0：manifest 里每个动作的每一格都有 eyes（art/eyes17.py：检测 + 头部模板跟踪补全），白名单只按“姿势适不适合戴”来定
const HAT_OK = new Set(['pullup', 'bend', 'idle', 'walk', 'sideEye', 'shh', 'thumb', 'tiltSmile', 'chin', 'squat', 'wave', 'salute', 'point', 'shrug', 'dangle', 'laugh', 'mabu', 'stretch', 'pose',
  'nap', 'pat', 'poke', 'tickle', 'angry', 'shock', 'feed', 'eat', 'selfie', 'scratch', 'punch', 'slap',
  'umbOpen', 'umbFloat', 'umbLand', 'wake']);   // 2.0 R4：撑伞、起床 / 惊醒也戴着
// ---- 2.1 衣服贴合（shared/outfit-fit.js）：每一格精灵按像素分出身体 / 肚皮 / 手脚，西装和背心给身体换色，人字拖按脚画；帽子按量出来的头顶 / 头宽放 ----
const Fit = window.NaiwaOutfitFit;
const BODY_SKIP = new Set(['pushup']);   // 侧身趴着：眼睛锚点不可靠 → 只在开头 / 结尾站着的格（眼睛是检测出来的 d）穿着，趴下那段先不画
const bodySkip = (c, cell) => BODY_SKIP.has(c.sprite) && ((c.a && c.a.eyesSrc) || '')[cell] !== 'd';
const fitCv = document.createElement('canvas'), fitCtx = fitCv.getContext('2d', { willReadFrequently: true });
const fitCache = new Map();               // `${动作}|${格}|${倍数}|${衣服}` → { geo, ov, feet }（LRU）
const FIT_BUDGET = 64e6;   // 衣服层缓存按字节算（一格 2x 大约 0.2–0.6MB）；只量头的条目几乎不占内存
let fitBytes = 0;
const entBytes = (e) => (e && e.ov ? e.ov.cv.width * e.ov.cv.height * 4 : 64);
function bodyOutfit() {
  if (!settings || eatMode) return null;
  const id = frozen ? frozen.outfit || null : currentOutfit();
  return id && Fit.BODY.has(id) ? id : null;
}
function cellGeom(a, cell, r) {
  const e = eyesAt(a, cell); if (!e) return null;
  const [lx, ly, rx, ry] = e, d = Math.max(20, Math.hypot(rx - lx, ry - ly));
  const g = { mx: ((lx + rx) / 2 - a.ox) * r, my: ((ly + ry) / 2 - a.oy) * r, ux: (rx - lx) / d, uy: (ry - ly) / d, d: d * r };
  const side = a.eyeSide && a.eyeSide[cell];
  if (side) g.side = ((side[0] - a.ox) * r - g.mx) / g.d;   // 侧身：看得见的那只眼偏向哪边 = 脸朝哪边
  return g;
}
function cellFit(c, cell, img, r, id) {
  const key = `${c.sprite}|${cell}|${r}|${id || '-'}`;
  let e = fitCache.get(key);
  if (e) { fitCache.delete(key); fitCache.set(key, e); return e; }
  const a = c.a; const g = cellGeom(a, cell, r); if (!g || !img) return null;
  const W = a.fw * r, H = a.fh * r;
  if (fitCv.width !== W || fitCv.height !== H) { fitCv.width = W; fitCv.height = H; } else fitCtx.clearRect(0, 0, W, H);
  fitCtx.drawImage(img, (cell % a.cols) * W, Math.floor(cell / a.cols) * H, W, H, 0, 0, W, H);
  let src; try { src = fitCtx.getImageData(0, 0, W, H).data; } catch (_) { return null; }
  e = { geo: Fit.headGeo(src, W, H, g), ov: null, feet: [], g };
  if (id && Fit.BODY.has(id) && !bodySkip(c, cell)) {
    const p = Fit.paintBody(src, W, H, g, id);
    e.feet = id === 'laoguang' ? p.feet : [];
    if (p.box) {
      const [x0, y0, x1, y1] = p.box, cv = document.createElement('canvas'); cv.width = x1 - x0; cv.height = y1 - y0;
      const cc = cv.getContext('2d'); cc.putImageData(new ImageData(p.data, W, H), -x0, -y0, x0, y0, x1 - x0, y1 - y0);
      if (id === 'suit') { cc.globalCompositeOperation = 'source-atop'; cc.translate(g.mx - x0, g.my - y0); cc.rotate(Math.atan2(g.uy, g.ux)); cc.scale(g.d, g.d); drawSuitFront(cc, g.side); }
      e.ov = { cv, x0, y0 };
    }
  }
  fitCache.set(key, e); fitBytes += entBytes(e);
  while ((fitBytes > FIT_BUDGET || fitCache.size > 2000) && fitCache.size > 1) { const k0 = fitCache.keys().next().value; fitBytes -= entBytes(fitCache.get(k0)); fitCache.delete(k0); }
  return e;
}
/** 衬衫 V 领 + 领带 + 西装领 + 扣子（U / V 局部坐标，眼距 = 1；只画在外套像素上 → 手挡在前面也没问题） */
function drawSuitFront(c, side) {
  const sx = side != null ? 0.55 : 1, ox = side != null ? Math.max(-0.9, Math.min(0.9, side * 1.5)) : 0;
  c.translate(ox, 0); c.scale(sx, 1);
  c.lineJoin = 'round'; c.lineCap = 'round';
  c.fillStyle = '#F7F5EF'; c.beginPath(); c.moveTo(-0.46, 0.9); c.lineTo(0.46, 0.9); c.lineTo(0, 2.75); c.closePath(); c.fill();   // 衬衫
  c.fillStyle = '#5A6C9C';   // 西装领（比外套亮一点）
  for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * 0.46, 0.9); c.lineTo(s * 0.74, 1.55); c.lineTo(s * 0.5, 1.7); c.lineTo(s * 0.04, 2.8); c.lineTo(s * 0.06, 2.62); c.closePath(); c.fill(); }
  c.fillStyle = '#C8323C'; c.beginPath(); c.moveTo(-0.13, 1.08); c.lineTo(0.13, 1.08); c.lineTo(0.09, 1.32); c.lineTo(-0.09, 1.32); c.closePath(); c.fill();   // 领带结
  c.beginPath(); c.moveTo(-0.08, 1.3); c.lineTo(0.08, 1.3); c.lineTo(0.2, 2.55); c.lineTo(0, 2.85); c.lineTo(-0.2, 2.55); c.closePath(); c.fill();
  c.strokeStyle = 'rgba(120,20,30,.55)'; c.lineWidth = 0.035; for (const y of [1.6, 1.95, 2.3]) { c.beginPath(); c.moveTo(-0.12, y); c.lineTo(0.12, y + 0.12); c.stroke(); }
  c.strokeStyle = 'rgba(15,20,35,.7)'; c.lineWidth = 0.04; c.beginPath(); c.moveTo(0, 2.8); c.lineTo(0, 5.2); c.stroke();   // 门襟
  c.fillStyle = '#1A2033'; for (const y of [3.3, 3.95]) { c.beginPath(); c.arc(0.1, y, 0.07, 0, Math.PI * 2); c.fill(); }
  c.fillStyle = '#F7F5EF'; c.beginPath(); c.moveTo(-1.05, 1.75); c.lineTo(-0.72, 1.75); c.lineTo(-0.8, 1.95); c.closePath(); c.fill();   // 口袋巾
}
/** 人字拖：鞋底画在脚后面（destination-over），夹脚带画在脚面上 */
function drawFlipFlops(g2, ent, a, r) {
  for (const ft of ent.feet) {
    const d = ent.g.d / r, x0 = a.ox - BX + ft.x0 / r, x1 = a.ox - BX + ft.x1 / r, yb = a.oy - BY + ft.y1 / r, w = x1 - x0;
    g2.save(); g2.globalCompositeOperation = 'destination-over';
    g2.fillStyle = '#2F7FD0'; g2.beginPath(); g2.roundRect(x0 - w * 0.08, yb - d * 0.12, w * 1.16, d * 0.2, d * 0.1); g2.fill();
    g2.fillStyle = '#F2EFE4'; g2.beginPath(); g2.roundRect(x0 - w * 0.06, yb - d * 0.14, w * 1.12, d * 0.1, d * 0.05); g2.fill();
    g2.restore();
    const cx = (x0 + x1) / 2, yt = yb - (ft.y1 - ft.y0) / r * 0.55;
    g2.strokeStyle = '#2F7FD0'; g2.lineWidth = Math.max(1.2, d * 0.09); g2.lineCap = 'round';
    g2.beginPath(); g2.moveTo(x0 + w * 0.12, yb - d * 0.1); g2.quadraticCurveTo(cx, yt - d * 0.05, x1 - w * 0.12, yb - d * 0.1); g2.stroke();
    g2.lineWidth = Math.max(1, d * 0.06); g2.beginPath(); g2.moveTo(cx, yt); g2.lineTo(cx, yb - d * 0.08); g2.stroke();
  }
}
function drawBodyOutfit(g2, c, cell, img, r, id) {
  const ent = cellFit(c, cell, img, r, id); if (!ent) return;
  const a = c.a;
  if (ent.ov) g2.drawImage(ent.ov.cv, a.ox - BX + ent.ov.x0 / r, a.oy - BY + ent.ov.y0 / r, ent.ov.cv.width / r, ent.ov.cv.height / r);
  if (ent.feet.length) drawFlipFlops(g2, ent, a, r);
}
function drawOutfit() {
  if (!settings || !lastPose || eatMode || resting) return;
  const id = frozen && frozen.outfit ? frozen.outfit : currentOutfit();
  if (!id || (frozen && !frozen.outfit) || Fit.BODY.has(id)) return;
  const { c, cell, f } = lastPose;
  if (!HAT_OK.has(c.sprite) || (f.rot && Math.abs(f.rot) > 0.45) || !c.a.eyes) return;
  const e = eyesAt(c.a, cell); if (!e) return;
  const s = k * dpr;
  fx.save();
  fx.setTransform(s, 0, 0, s, (STAGE_X + BX + (f.dx || 0)) * s, (STAGE_Y + BY + (f.dy || 0)) * s);
  if (f.rot) fx.rotate(f.rot);
  fx.scale((c.mirror ? -1 : 1) * (f.sqx || 1), f.sqy || 1);
  fx.translate(-BX, -BY);
  const [lx, ly, rx, ry] = e, d = Math.max(26, Math.hypot(rx - lx, ry - ly));
  fx.translate((lx + rx) / 2, (ly + ry) / 2); fx.rotate(Math.atan2(ry - ly, rx - lx) * 0.8); fx.scale(d / 33, d / 33);   // 之后一律用“眼距=33”的局部坐标
  fx.translate(0, 10);
  if (id !== 'santa') {   // 2.1：除了圣诞帽，按这一格量出来的头顶高度 / 头宽重新放（侧身、仰头、低头都贴着头）
    const ent = lastPose.img ? cellFit(c, cell, lastPose.img, lastPose.r, null) : null;
    const ft = Fit.hatFit(ent && ent.geo);
    fx.translate(0, ft.dy); fx.scale(ft.sx, 1);
  }
  drawHat(fx, id);
  fx.restore();
}
function drawHat(c, id) {
  // 局部坐标：原点 = 两眼中点，眼距 33；头顶约在 y=-19，头宽约 58
  outline(c, 1.9);
  const bumpy = (n, r, cx, cy) => { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; c.beginPath(); c.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, r * 0.62, 0, Math.PI * 2); c.fill(); c.stroke(); } };
  if (id === 'santa') {
    c.fillStyle = '#E23B3B';
    c.beginPath(); c.moveTo(-28, -17); c.quadraticCurveTo(-24, -52, 4, -58); c.quadraticCurveTo(26, -52, 34, -20); c.quadraticCurveTo(2, -26, -28, -17); c.closePath(); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(4, -58); c.quadraticCurveTo(26, -64, 30, -42); c.lineWidth = 8; c.strokeStyle = '#E23B3B'; c.stroke();
    outline(c, 1.9); c.fillStyle = '#fff'; c.beginPath(); c.arc(31, -41, 7, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = '#fff'; c.beginPath(); c.roundRect(-32, -25, 70, 12, 6); c.fill(); c.stroke();
  } else if (id === 'newyear') {
    c.fillStyle = '#D62E2E'; c.beginPath(); c.moveTo(-29, -15); c.quadraticCurveTo(2, -27, 33, -15); c.lineTo(33, -6); c.quadraticCurveTo(2, -18, -29, -6); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(2, -15, 9, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = '#D62E2E'; c.font = 'bold 12px "Microsoft YaHei UI","Noto Sans CJK SC",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('福', 2, -14.5);
    c.strokeStyle = '#D9A400'; c.lineWidth = 2; c.beginPath(); c.moveTo(33, -11); c.lineTo(41, -2); c.moveTo(33, -11); c.lineTo(43, -8); c.stroke();
  } else if (id === 'sakura') {
    const fl = (x, y, r, rot) => { c.save(); c.translate(x, y); c.rotate(rot); c.fillStyle = '#FFC1D3'; for (let i = 0; i < 5; i++) { c.rotate(Math.PI * 2 / 5); c.beginPath(); c.ellipse(0, -r * 0.62, r * 0.46, r * 0.62, 0, 0, Math.PI * 2); c.fill(); c.stroke(); } c.fillStyle = '#F4789C'; c.beginPath(); c.arc(0, 0, r * 0.24, 0, Math.PI * 2); c.fill(); c.restore(); };
    fl(-12, -22, 11, 0.2); fl(8, -26, 9, 1); fl(22, -19, 7, 0.5);
    c.fillStyle = '#FFC1D3'; for (const [x, y] of [[-26, -8], [30, 2]]) { c.beginPath(); c.ellipse(x, y, 3.2, 5, 0.7, 0, Math.PI * 2); c.fill(); c.stroke(); }
  } else if (id === 'straw') {
    c.fillStyle = '#E8C66A'; c.beginPath(); c.ellipse(2, -19, 46, 11, -0.05, 0, Math.PI * 2); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(-20, -21); c.quadraticCurveTo(-20, -48, 2, -48); c.quadraticCurveTo(24, -48, 24, -21); c.quadraticCurveTo(2, -14, -20, -21); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#E8473B'; c.beginPath(); c.moveTo(-20, -26); c.quadraticCurveTo(2, -19, 24, -26); c.lineTo(24, -20); c.quadraticCurveTo(2, -13, -20, -20); c.closePath(); c.fill(); c.stroke();
    c.strokeStyle = 'rgba(120,90,20,.55)'; c.lineWidth = 1; for (let i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(i * 10 + 2, -17); c.lineTo(i * 9 + 2, -10); c.stroke(); }
  } else if (id === 'halloween') {
    c.fillStyle = '#F28A1E'; c.beginPath(); c.ellipse(2, -34, 27, 20, 0, 0, Math.PI * 2); c.fill(); c.stroke();
    c.beginPath(); c.ellipse(-12, -34, 10, 19, 0, 0, Math.PI * 2); c.stroke(); c.beginPath(); c.ellipse(16, -34, 10, 19, 0, 0, Math.PI * 2); c.stroke();
    c.fillStyle = '#4C8F3A'; c.beginPath(); c.roundRect(-2, -58, 8, 9, 2); c.fill(); c.stroke();
    c.fillStyle = '#3A3418'; c.beginPath(); c.moveTo(-12, -38); c.lineTo(-6, -38); c.lineTo(-9, -32); c.closePath(); c.fill(); c.beginPath(); c.moveTo(10, -38); c.lineTo(16, -38); c.lineTo(13, -32); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(-10, -26); c.lineTo(-5, -23); c.lineTo(2, -26); c.lineTo(9, -23); c.lineTo(14, -26); c.stroke();
  } else if (id === 'cap') {
    c.fillStyle = '#3D7BD9'; c.beginPath(); c.moveTo(-26, -17); c.quadraticCurveTo(-24, -50, 2, -50); c.quadraticCurveTo(26, -50, 29, -17); c.quadraticCurveTo(2, -22, -26, -17); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#2F63B5'; c.beginPath(); c.moveTo(24, -22); c.quadraticCurveTo(46, -24, 44, -15); c.quadraticCurveTo(34, -13, 24, -16); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(2, -38, 3.5, 0, Math.PI * 2); c.fill();
  }
  void bumpy;
}

// ---- 模式小道具：上班挂工牌，摸鱼戴墨镜（跟着每帧检测到的眼睛位置走）----
const BADGE_OK = new Set(['idle', 'walk', 'sideEye', 'salute', 'tiltSmile', 'thumb', 'wave', 'point', 'shrug', 'laugh', 'shh', 'chin', 'pose', 'stretch', 'nap', 'pat',
  'poke', 'tickle', 'angry', 'shock', 'feed', 'eat', 'selfie', 'scratch', 'punch', 'slap', 'squat', 'mabu', 'umbFloat', 'umbLand', 'wake']);
const GLASSES_OK = new Set(['idle', 'walk', 'sideEye', 'shh', 'thumb', 'tiltSmile', 'chin', 'squat', 'wave', 'salute', 'point', 'shrug', 'dangle', 'laugh', 'nap', 'pat',
  'poke', 'tickle', 'angry', 'shock', 'feed', 'eat', 'selfie', 'scratch', 'stretch', 'pose', 'punch', 'slap', 'mabu', 'umbFloat', 'umbLand', 'wake']);
function eyesAt(a, cell) {
  // 2.0 R4：眼距明显离群的格（检测 / 跟踪失误）先剔掉，再插值，帽子 / 墨镜 / 工牌就不会突然跳一下
  if (!a || !a.eyes || !a.eyes.length) return null;
  if (!a.eyesOk) a.eyesOk = window.NaiwaEyes.sanitize(a.eyes);
  return window.NaiwaEyes.at(a.eyesOk, cell);
}
function drawWear() {
  if (!settings || settings.wear === false || !lastPose || eatMode || resting || frozen && !frozen.wear) return;
  const m = frozen && frozen.wear ? frozen.wear : mode;
  if (m !== 'work' && m !== 'moyu') return;
  const { c, cell, f } = lastPose;
  if (m === 'work' && !BADGE_OK.has(c.sprite)) return;
  if (m === 'moyu' && !GLASSES_OK.has(c.sprite)) return;
  const e = eyesAt(c.a, cell); if (!e) return;
  const s = k * dpr;
  fx.save();
  fx.setTransform(s, 0, 0, s, (STAGE_X + BX + (f.dx || 0)) * s, (STAGE_Y + BY + (f.dy || 0)) * s);
  if (f.rot) fx.rotate(f.rot);
  fx.scale((c.mirror ? -1 : 1) * (f.sqx || 1), f.sqy || 1);
  fx.translate(-BX, -BY);
  if (m === 'moyu') { if (c.a.eyeSide && c.a.eyeSide[cell]) drawGlassesSide(fx, c.a.eyeSide[cell], e); else drawGlasses(fx, e); } else drawBadge(fx, e);
  fx.restore();
}
function drawCover() {   // 看到奶猪＆奶桃亲热：两只手捂眼，右手留一条指缝
  const nowT = performance.now();
  if (nowT > coverUntil || !lastPose || eatMode || resting) return;
  const { c, cell, f } = lastPose;
  if (!c.a.eyes) return;
  const e = eyesAt(c.a, cell); if (!e) return;
  const u = Math.min(1, (nowT - coverFrom) / 220, (coverUntil - nowT) / 220 + 0.001);
  const s = k * dpr;
  fx.save();
  fx.setTransform(s, 0, 0, s, (STAGE_X + BX + (f.dx || 0)) * s, (STAGE_Y + BY + (f.dy || 0)) * s);
  if (f.rot) fx.rotate(f.rot);
  fx.scale((c.mirror ? -1 : 1) * (f.sqx || 1), f.sqy || 1);
  fx.translate(-BX, -BY);
  const [lx, ly, rx, ry] = e, d = Math.max(24, Math.hypot(rx - lx, ry - ly)), r = d * 0.46;
  fx.globalAlpha = Math.min(1, Math.max(0, u));
  [[lx, ly, false], [rx, ry, true]].forEach(([x, y, peek], i) => {
    const yy = y + (1 - Math.max(0, u)) * d * 0.6;
    fx.save(); fx.translate(x + (i ? 2 : -2), yy); fx.rotate(i ? 0.18 : -0.18); outline(fx, 1.8);
    fx.fillStyle = '#7C8442';
    fx.beginPath(); fx.ellipse(0, 0, r * 1.05, r * 0.82, 0, 0, Math.PI * 2); fx.fill(); fx.stroke();
    fx.lineWidth = 1.3; fx.beginPath(); for (const o of [-0.5, -0.17, 0.17, 0.5]) { fx.moveTo(o * r, -r * 0.1); fx.lineTo(o * r * 1.05, -r * 0.78); } fx.stroke();
    if (peek) { fx.globalCompositeOperation = 'destination-out'; fx.beginPath(); fx.ellipse(r * 0.02, -r * 0.3, r * 0.48, r * 0.075, 0, 0, Math.PI * 2); fx.fill(); }
    fx.restore();
  });
  fx.restore();
}
function drawGlasses(c, e) {
  const [lx, ly, rx, ry] = e; const d = Math.hypot(rx - lx, ry - ly), r = Math.max(7, Math.min(15, d * 0.36));
  c.save(); c.translate((lx + rx) / 2, (ly + ry) / 2); c.rotate(Math.atan2(ry - ly, rx - lx));
  outline(c, 1.6);
  c.beginPath(); c.moveTo(-d / 2 + r * 0.95, -r * 0.25); c.quadraticCurveTo(0, -r * 0.75, d / 2 - r * 0.95, -r * 0.25); c.stroke();
  for (const x of [-d / 2, d / 2]) {
    c.fillStyle = 'rgba(18,18,24,0.94)'; c.beginPath(); c.ellipse(x, 0, r * 1.12, r * 0.88, 0, 0, Math.PI * 2); c.fill(); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 1.3; c.beginPath(); c.arc(x - r * 0.25, -r * 0.2, r * 0.55, Math.PI * 1.1, Math.PI * 1.45); c.stroke();
    outline(c, 1.6);
  }
  c.beginPath(); c.moveTo(-d / 2 - r * 1.1, -r * 0.2); c.lineTo(-d / 2 - r * 1.1 - 5, -r * 0.55); c.moveTo(d / 2 + r * 1.1, -r * 0.2); c.lineTo(d / 2 + r * 1.1 + 5, -r * 0.55); c.stroke();
  c.restore();
}
function drawGlassesSide(c, v, e) {   // 侧身（walk）：一片镜片盖住看得见的那只眼，镜腿往后脑勺拉
  const [x, y] = v; const d = Math.hypot(e[2] - e[0], e[3] - e[1]), r = Math.max(7, Math.min(13, d * 0.33));
  c.save(); c.translate(x, y); outline(c, 1.6);
  c.beginPath(); c.moveTo(-r * 1.0, -r * 0.2); c.lineTo(-r * 1.0 - d * 0.55, -r * 0.45); c.stroke();
  c.fillStyle = 'rgba(18,18,24,0.94)'; c.beginPath(); c.ellipse(r * 0.15, 0, r * 1.05, r * 0.86, 0, 0, Math.PI * 2); c.fill(); c.stroke();
  c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 1.3; c.beginPath(); c.arc(-r * 0.1, -r * 0.2, r * 0.5, Math.PI * 1.1, Math.PI * 1.45); c.stroke();
  c.restore();
}
function drawBadge(c, e) {
  const [lx, ly, rx, ry] = e; const mx = (lx + rx) / 2, my = (ly + ry) / 2, d = Math.max(24, rx - lx);
  const cy = my + d * 1.75, w = 17, h = 22;
  c.save();
  c.strokeStyle = '#3D7BD9'; c.lineWidth = 2.6; c.lineCap = 'round';
  c.beginPath(); c.moveTo(lx + d * 0.05, my + d * 0.62); c.quadraticCurveTo(mx - d * 0.15, cy - h * 0.2, mx - 2, cy - h / 2); c.stroke();
  c.beginPath(); c.moveTo(rx - d * 0.05, my + d * 0.62); c.quadraticCurveTo(mx + d * 0.15, cy - h * 0.2, mx + 2, cy - h / 2); c.stroke();
  c.translate(mx, cy); c.rotate(0.06); outline(c, 1.5);
  c.fillStyle = '#FFFFFF'; c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, 2.5); c.fill(); c.stroke();
  c.fillStyle = '#3D7BD9'; c.fillRect(-w / 2 + 0.8, -h / 2 + 0.8, w - 1.6, 4.5);
  c.fillStyle = '#F8D060'; c.beginPath(); c.roundRect(-w / 2 + 3, -h / 2 + 7, 6, 7, 1.5); c.fill();
  c.strokeStyle = 'rgba(58,52,24,.55)'; c.lineWidth = 1.1;
  c.beginPath(); c.moveTo(1, -h / 2 + 8.5); c.lineTo(w / 2 - 2.5, -h / 2 + 8.5); c.moveTo(1, -h / 2 + 12); c.lineTo(w / 2 - 3.5, -h / 2 + 12); c.moveTo(-w / 2 + 3, h / 2 - 4); c.lineTo(w / 2 - 3, h / 2 - 4); c.stroke();
  c.restore();
}

// ---- 代码画的道具（舞台坐标，线条用奶蛙同款墨色）----
function outline(c, w = 2.2) { c.lineWidth = w; c.strokeStyle = INK; c.lineJoin = 'round'; c.lineCap = 'round'; }
function drawFood(c, type, x, y, sc, rot) {
  c.save(); c.translate(x, y); c.rotate(rot * 0.3); c.scale(sc, sc); outline(c);
  if (type === 'bottle') {
    c.fillStyle = '#fff'; c.beginPath(); c.roundRect(-11, -8, 22, 34, 7); c.fill(); c.stroke();
    c.fillStyle = '#FFE9A8'; c.fillRect(-9.5, 6, 19, 18.5);
    c.fillStyle = '#7FC6E8'; c.beginPath(); c.roundRect(-13, -14, 26, 8, 3); c.fill(); c.stroke();
    c.fillStyle = '#F5B7A8'; c.beginPath(); c.ellipse(0, -20, 6, 8, 0, 0, Math.PI * 2); c.fill(); c.stroke();
  } else if (type === 'cookie') {
    c.fillStyle = '#D9A15B'; c.beginPath(); c.arc(0, 0, 17, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = '#5A3A1E'; for (const [a, b] of [[-6, -5], [5, -8], [7, 4], [-4, 7], [0, 0]]) { c.beginPath(); c.arc(a, b, 2.4, 0, Math.PI * 2); c.fill(); }
  } else {
    c.fillStyle = '#5DAA4A'; c.beginPath(); c.moveTo(-22, -6); c.quadraticCurveTo(0, 22, 22, -6); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#F3F0D0'; c.beginPath(); c.moveTo(-19, -6); c.quadraticCurveTo(0, 17, 19, -6); c.closePath(); c.fill();
    c.fillStyle = '#EE4B5A'; c.beginPath(); c.moveTo(-17, -6); c.quadraticCurveTo(0, 13, 17, -6); c.closePath(); c.fill();
    c.fillStyle = '#2A2A2A'; for (const [a, b] of [[-8, -2], [0, 2], [8, -2]]) { c.beginPath(); c.ellipse(a, b, 1.4, 2.2, 0, 0, Math.PI * 2); c.fill(); }
  }
  c.restore();
}
function drawGlove(c, x, y, dir) {
  c.save(); c.translate(x, y); c.scale(-dir, 1); outline(c, 2.4);
  c.fillStyle = '#E8473B'; c.beginPath(); c.ellipse(0, 0, 22, 18, 0, 0, Math.PI * 2); c.fill(); c.stroke();
  c.beginPath(); c.ellipse(-8, 10, 9, 7, 0.4, 0, Math.PI * 2); c.fill(); c.stroke();
  c.fillStyle = '#fff'; c.beginPath(); c.roundRect(14, -12, 18, 24, 4); c.fill(); c.stroke();
  c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.ellipse(-6, -8, 8, 4, -0.3, 0, Math.PI * 2); c.fill();
  c.strokeStyle = 'rgba(58,52,24,.5)'; c.lineWidth = 2; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(42 + i * 9, -10 + i * 10); c.lineTo(62 + i * 9, -10 + i * 10); c.stroke(); }
  c.restore();
}
function drawBurst(c, x, y, u) {
  c.save(); c.translate(x, y); const r = 18 + 22 * ease(u); c.globalAlpha = 1 - Math.max(0, u - 0.6) / 0.4; outline(c, 2.4);
  c.fillStyle = '#FFE14D'; c.beginPath();
  for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2, rr = i % 2 ? r * 0.55 : r; c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  c.closePath(); c.fill(); c.stroke();
  c.fillStyle = INK; c.font = 'bold 15px "Microsoft YaHei UI","Noto Sans CJK SC",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('砰', 0, 1);
  c.restore();
}
function star(c, x, y, r) { c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.closePath(); }
function drawDizzy(c, x, y, t) {
  c.save(); outline(c, 1.8); c.globalAlpha = Math.min(1, (2.1 - t) / 0.3);
  for (let i = 0; i < 3; i++) { const a = t * 5 + i * Math.PI * 2 / 3; c.fillStyle = '#FFE14D'; star(c, x + Math.cos(a) * 34, y + Math.sin(a) * 9 - 6, 7); c.fill(); c.stroke(); }
  c.restore();
}
function drawHand(c, x, y, rot, a) {
  c.save(); c.globalAlpha = a; c.translate(x, y); c.rotate(rot); c.scale(1.5, 1.5); outline(c, 1.6); c.fillStyle = '#FFE3C7';
  c.beginPath(); c.roundRect(-18, -14, 36, 24, 10); c.fill(); c.stroke();
  for (let i = 0; i < 4; i++) { c.beginPath(); c.roundRect(-17 + i * 9, 4, 8, 16, 4); c.fill(); c.stroke(); }
  c.beginPath(); c.roundRect(14, -10, 16, 8, 4); c.fill(); c.stroke();
  c.fillStyle = '#E8D0B4'; c.fillRect(-14, -30, 28, 18); c.strokeRect(-14, -30, 28, 18);
  c.restore();
}
function drawFinger(c, x, y) {
  c.save(); c.translate(x, y); outline(c, 2.2); c.fillStyle = '#FFE3C7';
  c.beginPath(); c.roundRect(-2, -6, 30, 12, 6); c.fill(); c.stroke();           // 食指
  c.beginPath(); c.roundRect(22, -13, 30, 28, 10); c.fill(); c.stroke();         // 拳头
  c.fillStyle = '#E8D0B4'; c.fillRect(50, -11, 24, 24); c.strokeRect(50, -11, 24, 24);
  c.restore();
}
function drawRipple(c, x, y, u) {
  c.save(); outline(c, 2); c.globalAlpha = 1 - u;
  for (const r of [8, 16]) { c.beginPath(); c.arc(x, y, r + u * 10, Math.PI * 0.6, Math.PI * 1.4); c.stroke(); }
  c.restore();
}
function drawFeather(c, x, y, rot, a) {
  c.save(); c.globalAlpha = a; c.translate(x, y); c.rotate(rot); outline(c, 1.8);
  c.fillStyle = '#FFFFFF'; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(14, -10, 46, -4); c.quadraticCurveTo(16, 10, 0, 0); c.fill(); c.stroke();
  c.strokeStyle = '#B9B39A'; for (let i = 1; i < 6; i++) { c.beginPath(); c.moveTo(i * 7, -1); c.lineTo(i * 7 + 5, -6 + (i % 2) * 11); c.stroke(); }
  c.strokeStyle = INK; c.beginPath(); c.moveTo(-14, 3); c.lineTo(44, -3); c.stroke();
  c.restore();
}
function drawHearts(c, x, y, t) {
  c.save();
  for (let i = 0; i < 3; i++) {
    const tt = t - i * 0.35; if (tt < 0) continue;
    const u = tt / 1.4; if (u > 1) continue;
    c.globalAlpha = 1 - u; const hx = x + Math.sin(tt * 4 + i) * 10 + (i - 1) * 22, hy = y - u * 50, r = 7;
    c.fillStyle = '#FF7A8A'; outline(c, 1.8);
    c.beginPath(); c.moveTo(hx, hy + r); c.bezierCurveTo(hx - r * 2, hy - r * 0.2, hx - r * 0.6, hy - r * 1.6, hx, hy - r * 0.5);
    c.bezierCurveTo(hx + r * 0.6, hy - r * 1.6, hx + r * 2, hy - r * 0.2, hx, hy + r); c.fill(); c.stroke();
  }
  c.restore();
}
function drawCamera(c, x, y, t, flash) {
  c.save(); c.globalAlpha = Math.min(1, t / 0.25, (2.6 - t) / 0.3); c.translate(x, y); outline(c, 2.2);
  c.fillStyle = '#4A4A4A'; c.beginPath(); c.roundRect(-22, -14, 44, 30, 6); c.fill(); c.stroke();
  c.fillStyle = '#6B6B6B'; c.fillRect(-8, -19, 16, 6); c.strokeRect(-8, -19, 16, 6);
  c.fillStyle = '#9fd3f0'; c.beginPath(); c.arc(0, 1, 9, 0, Math.PI * 2); c.fill(); c.stroke();
  if (t > flash && t < flash + 0.6) { c.fillStyle = INK; c.font = 'bold 13px "Microsoft YaHei UI","Noto Sans CJK SC",sans-serif'; c.textAlign = 'center'; c.fillText('咔嚓', 0, 34); }
  c.restore();
}
function drawMoon(c, x, y, t) {
  c.save(); c.globalAlpha = Math.min(1, t / 0.5, (9 - t) / 0.6); outline(c, 2);
  // 月牙：外圆弧 + 内圆弧
  c.fillStyle = '#FFE9A8'; c.beginPath();
  c.arc(x, y, 18, Math.PI * 0.3, Math.PI * 1.7, false);
  c.arc(x + 9, y - 4, 15, Math.PI * 1.55, Math.PI * 0.45, true);
  c.closePath(); c.fill(); c.stroke();
  c.fillStyle = INK; c.font = 'bold 13px sans-serif';
  for (let i = 0; i < 3; i++) { const u = ((t * 0.5 + i / 3) % 1); c.globalAlpha = (1 - u) * Math.min(1, (9 - t) / 0.6); c.fillText('z', x + 18 + u * 26, y + 10 - u * 30 - i * 2); }
  c.restore();
}

// ---------- 绘制 ----------
let dirty = true, lastKey = '', lastPose = null;
function draw(now) {
  const c = frozen || current;
  if (!c || !c.a) return;
  if (hdOnly ? !sheets2[c.sprite] : !sheets[c.sprite]) { if (hdOnly) ensureHi(c.sprite); else rederive(c.sprite); return; }   // 还在解码：保留上一帧画面
  const a = c.a;
  const cell = a.seq[Math.max(0, Math.min(a.seq.length - 1, c.frame))];
  const f = c.fx ? c.fx(c.t || 0) : {};
  const fading = now < fadeUntil;
  const hi = hdOnly ? sheets2[c.sprite] : (wantHi() ? sheets2[c.sprite] : null);
  const img = hi || sheets[c.sprite], r0 = hi ? 2 : 1;
  lastPose = { c, cell, f, img, r: r0 };
  const oid = bodyOutfit();
  const key = `${c.sprite}|${cell}|${c.mirror}|${f.rot || 0}|${f.sqx || 1}|${f.sqy || 1}|${f.dx || 0}|${f.dy || 0}|${k}|${hi ? 2 : 1}|${oid || ''}`;
  if (!dirty && !fading && key === lastKey) return;
  lastKey = key; dirty = false;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (fading) { ctx.globalAlpha = (fadeUntil - now) / fadeMs; ctx.drawImage(fade, 0, 0); ctx.globalAlpha = 1; }
  const colN = cell % a.cols, rowN = Math.floor(cell / a.cols);
  const s = k * dpr;
  // 以脚底中心为原点做镜像 / 倾斜 / 压扁
  ctx.setTransform(s, 0, 0, s, (STAGE_X + BX + (f.dx || 0)) * s, (STAGE_Y + BY + (f.dy || 0)) * s);
  if (f.rot) ctx.rotate(f.rot);
  ctx.scale((c.mirror ? -1 : 1) * (f.sqx || 1), f.sqy || 1);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  // 2x 表（站立 512px）在 DPR×大小 > 1 时使用；源矩形按 2 倍取，目标仍是 1x 舞台单位
  const r = hi ? 2 : 1;
  ctx.drawImage(hi || sheets[c.sprite], colN * a.fw * r, rowN * a.fh * r, a.fw * r, a.fh * r, a.ox - BX, a.oy - BY, a.fw, a.fh);
  if (oid) drawBodyOutfit(ctx, c, cell, img, r, oid);   // 2.1 西装 / 老广：和精灵同一个变换，直接盖在身体上
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  // 头顶位置（给气泡 / 工资条用）
  const top = a.tops[cell], cx = a.cxs[cell];
  lastHead = { x: (c.mirror ? 2 * BX - cx : cx) + (f.dx || 0), y: top + (f.dy || 0) };
}

let last = performance.now(), lastSlow = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (stg) stg.apply();
  if (!frozen && current) {
    let ended = false;
    const me = current;
    const u = current.update ? current.update(dt, current.t + dt) : undefined;
    if (u === true) ended = true;
    if (u === 'replaced' || current !== me) { ended = false; }
    else if (current && advance(current, dt)) ended = true;
    if (ended && current) { const c = current; current = null; c.onEnd && c.onEnd(); if (!current) idle(); }
  }
  if (booted && dance) dance.tick(now);
  if (dance && current && current.name === 'dance') {
    const f = dance.frameInfo(), a = current.a;
    if (a) current.frame = Math.min(a.seq.length - 1, Math.floor((((f.beats + f.frac) / 4) % 1) * a.seq.length));
  }
  draw(now);
  drawProps(now / 1000);
  if (booted && crowd) crowd.frame(dt, now);
  present();
  placeBubble();
  updateChip(now);
  placePill();
  if (sleeping && bubble.hidden && !frozen && !edgeState && Math.random() < dt * (resting ? 0.035 : 0.25)) say(resting ? (line('sleep') || '……呼——噗。') : 'Zzz…', 2200, { sleep: true });
  if (now - lastSlow > 1000 && booted) {
    lastSlow = now;
    checkMode();
    if (!SHOT && !resting && rest.tick(clockNow(), settings.restMinutes, busyNow()) === 'rest') goRest();
    if (busyNow()) poke();
    if (!SHOT && visits && settings.visits !== false) visits.tick();
    if (!SHOT) moodTick();
    if (remind) remind.render();
    if (sense && !SHOT) sense.tick();
    reportState();
  }
  requestAnimationFrame(frame);
}

// ---------- 工具 ----------
function rand(a, b) { return a + Math.random() * (b - a); }
function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
function smooth(x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }

function applySettings(s) {
  const ms = s && s.moyu ? s.moyu.activeStart || null : null;
  const toggled = booted && lastMoyuStart !== undefined && !!ms !== !!lastMoyuStart;
  lastMoyuStart = ms;
  const prevDance = !!(settings && settings.dance && settings.dance.on);
  const scaleChanged = booted && settings && s && settings.scale !== s.scale;
  settings = s;
  if (dance) dance.settingsChanged(prevDance);
  if (toggled) { poke(); const pm = mode; checkMode(); if (mode === pm) onMoyuToggle(!!ms); }
  if (booted) resize();
  // 主进程先发新位置、再发设置；改大小期间若有旧的移动消息，以主进程给的高度为准
  if (scaleChanged && lastMainBounds && !drag && !eatMode && !edgeState) {
    win.y = lastMainBounds.y;
    if (window.NaiwaCrowd && window.NaiwaCrowd.cfg(settings).count > 1) api.move(Math.round(win.x), Math.round(win.y), false);
  }
  viewAlpha = window.NaiwaOpacity.clamp(s.opacity); stage.style.opacity = '';   // 不再用 CSS opacity（透明窗口上会让整只消失），只在合成时乘
}

// ---------- 截图模式（开发用） ----------
api.onShot(async (cmd) => {
  if (cmd.clock) { clockOffset = Date.parse(cmd.clock) - Date.now(); checkMode(); }
  if (cmd.live) {   // 实时播放（互动 / 录 GIF 用）
    frozen = null; props = []; if (!cmd.keepBubble) hideBubble(); fileIcon.hidden = true; dirty = true;
    if (cmd.live === 'interact') interact(cmd.name, cmd);
    else if (cmd.live === 'drop') { wa = await api.workArea(); win.y = groundY() - (cmd.h || 600) * k; moveWin(); umbrellaDrop({ x: BX, y: M.actions.dangle.grip[1] }, true); }
    else if (cmd.live === 'ground') { wa = await api.workArea(); win.y = groundY(); if (cmd.x != null) win.x = cmd.x; moveWin(); idle(9999); }
    else if (cmd.live === 'rest') goRest();
    else if (cmd.live === 'click') onClick(cmd.part || 'belly');
    else if (cmd.live === 'chat') { mode = null; checkMode(); idle(9999); if (cmd.name) play(cmd.name, { say: line(cmd.trigger || 'idle') }); else talk(cmd.trigger || 'idle', cmd.ms || 3000, { force: true }); }
    else if (cmd.live === 'mode') { const pm = mode; mode = cmd.from || null; checkMode(); if (debug) console.log('[shot] mode', pm, '→', mode); }
    else play(cmd.name, cmd.say ? { say: cmd.say } : {});
    await wait(cmd.wait || 0);
    api.shotAck({ name: cmd.name });
    return;
  }
  const name = cmd.sprite || cmd.name;
  const a = M.actions[name];
  frozen = { name, sprite: name, a, frame: Math.round((cmd.f || 0) * (a.seq.length - 1)), mirror: !!cmd.mirror, chip: !!cmd.chip, noChip: !cmd.chip, wear: cmd.wear || null, outfit: cmd.outfit || null, belly: cmd.belly == null ? null : cmd.belly, t: 0, fx: cmd.fx ? () => cmd.fx : null };
  ensureHi(name);
  if (wantHi()) for (let i = 0; i < 40 && !sheets2[name]; i++) await wait(50);
  current = null; dirty = true;
  hideBubble(); fileIcon.hidden = true;
  draw(performance.now());
  if (cmd.say) say(cmd.say, 0, { force: true, sleep: name === 'nap' });
  if (cmd.ask) {
    fileIcon.style.left = cmd.ask.x + 'px'; fileIcon.style.top = cmd.ask.y + 'px'; fileIcon.hidden = false; fileIcon.style.transform = 'translate(-50%,-50%)';
    ask({ name: cmd.ask.name, path: cmd.ask.name, isDir: false });
  }
  if (cmd.fileAt) { fileIcon.hidden = false; fileIcon.style.left = cmd.fileAt.x + 'px'; fileIcon.style.top = cmd.fileAt.y + 'px'; fileIcon.style.transform = cmd.fileAt.tf || 'translate(-50%,-50%)'; }
  await wait(250);
  api.shotAck({ name: cmd.name });
});

// ---------- 启动 ----------
(async function boot() {
  const init = await api.init();
  presets = init.presets;
  autoConfirm = init.autoConfirm; debug = init.debug;
  clockOffset = init.clockOffset || 0;
  if (init.lines && Array.isArray(init.lines.lines)) lines = init.lines;
  applySettings(init.settings);
  win.x = init.bounds.x; win.y = init.bounds.y; resize(true); watchDpr();
  if (init.hdPetBase) { sheetPrefix = init.hdPetBase; hdOnly = init.hdOnly !== false; }
  const tL = performance.now();
  await loadSheets();
  console.log('sprites ready', Math.round(performance.now() - tL) + 'ms', hdOnly ? 'HD only (no 1x)' : (M.derive1x ? 'derived 1x' : '1x files'), sheetPrefix !== 'sprites/' ? 'HD pack' : 'bundled');
  wa = await api.workArea();
  if (!SHOT) { win.y = groundY(); moveWin(); }
  booted = true;
  rest.poke(clockNow());
  checkMode();
  api.onSettings(applySettings);
  api.onBounds((b) => {
    if (!b) return;
    lastMainBounds = b;
    if (!drag && !eatMode) { win.x = b.x; win.y = b.y; }
    resize();
    if (b.workArea) wa = b.workArea; else api.workArea().then((w) => { wa = w; });
  });
  api.onCursor((c) => {
    if (c.drag && drag) { const t = performance.now(); const dtt = Math.max(1, t - drag.lastT); drag.vx = drag.vx * 0.7 + ((c.cx - drag.lastX) / dtt * 1000) * 0.3; drag.lastX = c.cx; drag.lastT = t; }
    cursor = c;
    if (c.drag || (!current || (!['walk', 'runFall', 'fall', 'land', 'umbOpen', 'umbFloat', 'umbLand', 'sleepShift'].includes(current.name) && !eatMode))) { win.x = c.wx; win.y = c.wy; }
  });
  api.onInteract((a) => interact(a.name, a));
  stg = createStage({ api, debug, win: () => win, k: () => k });
  window.__stage = stg;
  visits = createVisits({
    api: { ...stg.guestApi }, debug, k: () => k, wa: () => wa, frogX: () => win.x + sx(BX), footY: () => win.y + sy(BY), stripTop: () => win.y + win.height - 520 * k,
    cursor: () => (cursor && cursor.cx > -9000 ? cursor : null), settings: () => settings, affValue,
    guestPos: (gid) => stg.layer.posOf(gid),
    idleish, eatMode: () => eatMode, resting: () => resting,
    setVisiting: (v) => { visiting = v; if (v) { poke(); dirty = true; if (dance && dance.dancing) dance.cancel(); } },
    frogSay: (t, ms) => say(t, ms || 2000, { force: true }),
    frogPlay: (n, o) => play(n, o || {}),
    affect: (e) => api.affect(e),
    weaponSeq: (init.weaponSeq || '').split(',').filter(Boolean), duoSeq: (init.duoSeq || '').split(',').filter(Boolean),
    frogFeed: (o) => interact('feed', o || {}),
    frogCover: (ms) => { coverFrom = performance.now(); coverUntil = coverFrom + ms; dirty = true; },
    // 2.4 奶河马打哈欠：奶蛙被吸进嘴里，再吐出来（只动显示用的 #view）
    frogSwallow: (dx, dy, ms) => {
      const v = document.getElementById('view');
      if (swallowAnim) { swallowAnim.cancel(); swallowAnim = null; }
      if (!ms || !v || !v.animate) return;
      v.style.transformOrigin = `${sx(BX)}px ${sy(BY - STAND * 0.5)}px`;
      const inside = `translate(${dx}px, ${dy + STAND * 0.5 * k}px) rotate(${dx < 0 ? -70 : 70}deg) scale(0.05)`;
      swallowAnim = v.animate([
        { transform: 'none', opacity: 1, offset: 0 },
        { transform: `translate(${dx * 0.5}px, ${dy * 0.4 - 30 * k}px) rotate(${dx < 0 ? -35 : 35}deg) scale(0.65)`, opacity: 1, offset: 0.2 },
        { transform: inside, opacity: 0, offset: 0.4 },
        { transform: inside, opacity: 0, offset: 0.7 },
        { transform: `translate(${dx * 0.3}px, ${-35 * k}px) rotate(0deg) scale(0.8)`, opacity: 1, offset: 0.86 },
        { transform: 'none', opacity: 1, offset: 1 },
      ], { duration: ms, easing: 'ease-in-out' });
    },
  });
  remind = createRemind({
    api, debug, has: (n) => !!M.actions[n],
    say: (t, ms, o) => say(t, ms, { force: true, ...(o || {}) }), line: (tr, ex) => (ex ? lineWith(tr, ex) : line(tr)),
    askChoice, playA, resting: () => resting, sleeping: () => sleeping,
    wake: () => new Promise((res) => { if (resting) wakeUp(() => { idle(rand(1, 2)); res(); }); else { sleeping = false; start({ name: 'idle', mode: 'loop', dur: 1.2, onEnd: () => res() }); } }),   // 轻轻叫醒（不是惊醒）
    hideBubble, pill: () => document.getElementById('pomoPill'),
    hurry,
  });
  sense = createSense({
    api, debug, S: window.NaiwaSense, settings: () => settings,
    say: (t, ms) => say(t, ms, { force: true }), line: (tr, ex) => (ex ? lineWith(tr, ex) : line(tr)),
    play: (n, o) => { poke(); play(n, o || {}); }, addProp, head: () => lastHead,
    canReact: () => idleish() && !visiting && !(current && current.name === 'walk') && !(remind && remind.running),
    edge: () => !!edgeState, sleeping: () => resting || sleeping,
    onBattLow: () => api.event && api.event('battLow'),
  });
  api.onSense && api.onSense((ev) => { if (!frozen && sense) sense.onSense(ev); });
  api.onVoiceTest && api.onVoiceTest((k) => { voice.play(k || 'laugh', true); if (!resting && !visiting && idleish()) play('laugh', { say: '哟齁齁齁！' }); });
  if (init.senseSim) sense.simulate(init.senseSim); else if (!SHOT) sense.startBattery();
  if (init.monthEndYm && !SHOT) {   // 2.3 F13：月底温和提示一次月度摸鱼报告
    const ym = init.monthEndYm;
    setTimeout(async () => {
      if (resting || visiting || !idleish() || (remind && remind.running) || edgeState) return;
      const yes = await askChoice(`月底了，给你算好了 ${ym.replace('-', '年')}月 的摸鱼月报，看一眼？`, '看看月报', '先不看', 25000);
      if (yes) api.reportOpen && api.reportOpen(ym);
      else api.reportDismiss && api.reportDismiss(ym);
    }, 8000);
  }
  if (init.pomo) remind.setPomo(init.pomo);
  api.onRemind && api.onRemind((r) => { if (frozen) return; poke(); remind.onRemind(r); });
  api.onPomo && api.onPomo((p) => remind.onPomo(p));
  api.onBoss && api.onBoss((on) => { bossHidden = !!on; if (on) { if (dance) { dance.cancel(); dance.stopCapture(); } if (crowd) crowd.reset(); } remind.onBoss(on); if (on) { hideBubble(); if (dashing) { dashing = false; idle(); } } });
  if (init.dashTest) setTimeout(() => console.log('[dash] test', dash()), Number(init.dashTest) * 1000 || 6000);
  if (init.exerciseTest) setTimeout(() => remind.onRemind({ kinds: ['sit'], action: 'fire', cfg: { sit: 50 } }), Number(init.exerciseTest) * 1000 || 6000);
  api.onAchv && api.onAchv((list) => {
  if (!SHOT) voice.play('happy');   // 2.0 成就解锁：奶蛙平淡地报一声
    for (const a of list || []) achvQueue.push({ ...a, t: Date.now() });
  });
  api.onGuestChoose && api.onGuestChoose((c) => { if (c && visits) visits.choose(c.gid, c.act); });
  api.onEdge && api.onEdge(onEdge);
  if (init.edge) onEdge({ ...init.edge, enter: true, restore: true });
  api.onVisit && api.onVisit(async (a) => {
    if (eatMode || drag || visits.visiting) { say('……客人还没走。', 1600, { force: true }); return; }
    poke(); const go = async () => {
      const kind = a.kind === 'random' || !a.kind ? window.NaiwaVisit.pickNext(affValue(), settings.guest, null) : a.kind;
      say(pick(['谁来了？', '……我去开门。', '来客人了。']), 1400, { force: true });
      if (!(await visits.begin(kind, { menu: true, intimate: !!a.intimate, weapons: !!a.weapons }))) say('……他们今天没空。', 1800, { force: true });
    };
    resting ? wakeUp(go, { startle: true }) : go();
  });
  if (init.visitTest) setTimeout(() => {   // 调试：couple+ = 强制亲密版；sigma+ = 武器日；sigma! = 报仇
    const t = init.visitTest, kind = t.replace(/[+!]$/, ''), o = { test: true };
    if (t.endsWith('+')) { o.intimate = true; o.weapons = true; } if (t.endsWith('!')) o.avenge = true;
    visits.begin(kind, o);
  }, init.visitAt || 4000);
  if (init.guestClickTest) setTimeout(() => {   // 调试：真的在客人身上按一下（走完整的命中 → 菜单链路）
    const g = [...stg.layer.guests.keys()][0], p = g && stg.layer.posOf(g); if (!p) return console.log('[guestclick] nobody');
    const r = { x: p.x - (win.x - stg.off().x), y: p.foot - 110 * k - (win.y - stg.off().y) };
    console.log('[guestclick]', g, Math.round(r.x), Math.round(r.y), JSON.stringify(stg.guestAt(r.x, r.y)));
    for (const t of ['mousedown', 'mouseup']) window.dispatchEvent(new MouseEvent(t, { clientX: r.x, clientY: r.y, screenX: r.x, screenY: r.y, button: 0, bubbles: true }));
  }, init.guestClickTest * 1000);
  if (init.guestPlayTest) init.guestPlayTest.split(',').filter(Boolean).forEach((q, i) => setTimeout(() => {   // 调试：g_pig:play:hi5,g_pig:clip:laugh,…（每 7 秒点一个）
    const m = /^([^:]+):(.+)$/.exec(q); if (m && visits) { if (debug) console.log('[guestplay]', q); visits.choose(m[1], m[2]); }
  }, (init.guestPlayAt || 12000) + i * 7000));
  if (init.guestDragTest) {   // 调试：NAIWA_GUESTDRAG=g_pig@14:-260:2.5 → 第 14 秒拎起 g_pig，2.5 秒里往左拖 260px 再松手（走完整的 hold → nudge → release）
    const [gid, rest] = init.guestDragTest.split('@'); const [at, dx, dur] = (rest || '').split(':').map(Number);
    setTimeout(() => {
      if (!visits || !visits.hold(gid, true)) return console.log('[guestdrag] no guest', gid);
      console.log('[guestdrag] hold', gid, JSON.stringify(stg.layer.posOf(gid)));
      const t0 = Date.now(), iv = setInterval(() => { const g = stg.layer.guests.get(gid); if (!g || Date.now() - t0 > 14000) return clearInterval(iv); console.log('[guestdrag] t', ((Date.now() - t0) / 1000).toFixed(1), Math.round(stg.layer.posOf(gid).x), g.clip, g.walk ? Math.round(g.walk.to) : '-', g.held ? 'held' : ''); }, 500);
      const n = 20; for (let i = 1; i <= n; i++) setTimeout(() => stg.layer.nudge(gid, (dx || 0) / n), (dur || 2) * 1000 * i / n);
      setTimeout(() => { const p0 = stg.layer.posOf(gid); visits.hold(gid, false); console.log('[guestdrag] release', gid, JSON.stringify(p0)); }, (dur || 2) * 1000 + 50);
    }, (at || 12) * 1000);
  }
  api.onReset && api.onReset(() => { if (crowd) crowd.reset(); // 窗口被隐藏 / 重新显示后：丢掉残留的按下 / 拖拽状态，重新判定点穿
    down = null; if (drag) { drag = null; api.dragEnd(); }
    solid = false; api.setIgnore(true); dirty = true;
  });
  window.__naiwaTest = {
    edge() { return edgeState ? { ...edgeState, flip: flipY() } : null; },
    hitFlipped(x, y) { return hitAt(x, y); },
    mem() { return { hdOnly, n1: Object.keys(sheets).length, n2: Object.keys(sheets2).length, bytes2: Object.keys(sheets2).reduce((t, n) => t + hiBytes(n), 0) }; },
    hitCenter() { const l = lastHead; const x = sx(l.x), y = sy(l.y + 120); return { x, y, part: hitAt(x, y), spriteA: ctx.getImageData(Math.floor(x * dpr), Math.floor(y * dpr), 1, 1).data[3], viewA: vctx.getImageData(Math.floor(x * dpr), Math.floor(y * dpr), 1, 1).data[3], alpha: viewAlpha }; },
    fakeDrag() { const h = this.hitCenter(); const mk = (t, dx) => new MouseEvent(t, { clientX: h.x + dx, clientY: h.y, screenX: 500 + dx, screenY: 500, button: 0, bubbles: true });
      window.dispatchEvent(mk('mousedown', 0)); window.dispatchEvent(mk('mousemove', 30)); const began = !!drag; window.dispatchEvent(mk('mouseup', 30)); return began; },
  };
  api.onDrop && api.onDrop(({ paths, x, y }) => { const p = stg && stg.active ? stg.local(x, y) : { x, y }; dropFlow(paths, p); });
  api.onDragState && api.onDragState((on) => { document.body.classList.toggle('dropover', !!on); });
  api.onBelly && api.onBelly((b) => {
    const prev = bellyLevel;
    bellyInfo = { count: b.count || 0, bytes: b.bytes || 0 }; bellyLevel = b.level || 0; dirty = true;
    if (booted && !eatMode && bellyLevel < prev && prev >= 2 && idleish()) play('tiltSmile', { say: line('belly:down') || '肚子轻了。' });
  });
  api.onSpit && api.onSpit(() => { if (eatMode || drag) return; poke(); const go = () => play('shock', { say: lineWith('belly:spit') || '呕——。' }); resting ? wakeUp(go, { startle: true }) : go(); });
  if (init.dropTest) setTimeout(() => dropFlow(init.dropTest.split('|'), { x: win.width * 0.5, y: win.height * 0.3 }), 4000);
  api.onPlay((a) => { if (eatMode || drag) return; poke(); play(a.name, a.say ? { say: a.say } : {}); });
  api.onClock && api.onClock((c) => { clockOffset = c.offset || 0; checkMode(); });
  api.onEatTarget(onEatTarget);
  api.onEat((req) => eatFlow(req).catch((e) => { console.error(e); eatMode = false; api.eatDone(); idle(); }));
  // ---------- 2.5 F4 节拍跳舞 / F14 多只奶蛙 ----------
  const Beat = window.NaiwaBeat, Crowd = window.NaiwaCrowd;
  const airborne = () => !!(current && ['fall', 'umbOpen', 'umbFloat', 'umbLand', 'dangle'].includes(current.name));
  dance = createDance({
    api, debugBpm: init.danceBpm || 0, platform: init.platform || '',
    settings: () => settings, current: () => current,
    affect: (e) => api.affect(e),
    idle: () => idle(rand(1.5, 3)),
    context: () => ({
      boss: bossHidden, hidden: !!(settings && settings.hidden),
      sleeping: resting || sleeping || !!(current && ['sleepIn', 'sleepLoop', 'nap', 'wake'].includes(current.name)),
      edge: !!edgeState, visiting, eating: eatMode, dragging: !!drag || !!down,
      remind: !!(remind && remind.running),
      focus: !!(remind && remind.pomo && remind.pomo.phase === 'focus'),
      frozen: !!frozen || SHOT,
      airborne: airborne() || dashing || cd.phase === 'final',
    }),
    canStart: () => !!current && ['idle', 'walk'].includes(current.name) && Math.abs(win.y - groundY()) <= Math.max(4, GROUND_PX * k + 4),
    startDance: (info) => {
      const name = M.actions.dance ? 'dance' : 'idle';
      start({
        name: 'dance', sprite: name, mode: 'loop', dur: 1e9, rate: 0,
        fx: () => {
          const f = info(), dir = f.beats % 2 ? 1 : -1;
          return { rot: dir * 0.07 * (0.3 + 0.7 * f.pulse), dy: -f.pulse * 12, sqx: 1 + 0.05 * f.pulse, sqy: 1 - 0.06 * f.pulse };
        },
      });
      return current;
    },
  });
  const once = new Set();
  crowd = createCrowd({
    M, stage: () => stg, settings: () => settings, k: () => k, dpr: () => dpr, wa: () => wa,
    mainX: () => petCenterX(), footY: () => win.y + sy(BY), alpha: () => viewAlpha,
    sleeping: () => resting || sleeping,
    dancing: () => !!(dance && dance.dancing),
    dance: () => dance ? dance.frameInfo() : { dancing: false },
    visiting: () => visiting,
    visitSide: () => (visits && visits.guestSide ? visits.guestSide() : 0),
    guests: () => {
      if (!stg || !stg.active || !visiting) return [];
      const out = [];
      for (const gid of stg.layer.guests.keys()) { const p = stg.layer.posOf(gid); if (p) out.push({ x: p.x, half: 95 * k }); }
      return out;
    },
    allowed: () => !SHOT && !frozen && !bossHidden && !(settings && settings.hidden) && !edgeState && !drag && !eatMode && !dashing && !airborne()
      && (stg && stg.active ? true : Math.abs(win.y - groundY()) <= Math.max(4, GROUND_PX * k + 4)),
    sprite: (name) => {
      if (hdOnly) { ensureHi(name); return sheets2[name] ? { img: sheets2[name], r: 2 } : null; }
      if (wantHi()) { ensureHi(name); if (sheets2[name]) return { img: sheets2[name], r: 2 }; }
      if (sheets[name]) return { img: sheets[name], r: 1 };
      rederive(name); return null;
    },
    mainIdle: () => !!current && current.name === 'idle' && !visiting && !resting,
    mainReact: (n) => play(n, { say: null }),
    fixedBubbles: () => {
      if (bubble.hidden) return [];
      const r = bubble.getBoundingClientRect(), st = stg && stg.rect;
      const ox = st ? st.x : win.x, oy = st ? st.y : win.y;
      return [{ x: ox + r.left, y: oy + r.top, w: r.width, h: r.height }];
    },
    affectOnce: (e) => {
      if (once.has(e)) return;
      once.add(e);
      const key = { crowd2: 'crowd2', crowd4: 'crowd4', crowdMeet: 'crowdMeet', crowdDrag: 'crowdDrag' }[e];
      if (key && !(settings.stats && settings.stats[key])) api.affect(e);
    },
  });
  stg.layer.setExtraBubbles && stg.layer.setExtraBubbles(() => crowd ? crowd.bubbleRects() : []);
  api.onDance && api.onDance((c) => {
    if (c && (c.op === 'trial' || c.op === 'beat') && current && !['idle', 'walk', 'dance'].includes(current.name) && !busyNow() && !resting && !sleeping && !visiting) idle(1);
    dance.command(c);
  });
  void Beat; void Crowd;
  window.__naiwa25 = { dance: () => dance.debug(), crowd: () => crowd.debug(), stage: () => stg && { active: stg.active, crowd: stg.crowd, rect: stg.rect },
    crowdModel: crowd.model, rest: () => goRest(), wake: () => wakeUp(() => idle(5)), play: (n) => play(n), visit: (kind) => visits.begin(kind, { test: true }), abortVisit: () => visits.abort('test'), choose: (g, a) => visits.choose(g, a), visiting: () => visiting };

  idle(SHOT ? 9999 : 1.5);
  requestAnimationFrame(frame);
  api.ready();
  if (debug) console.log('[pet] sprites loaded', Object.keys(sheets).length);
})();
