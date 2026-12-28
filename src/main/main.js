// 奶蛙桌宠 · 主进程
const { app, BrowserWindow, ipcMain, session, desktopCapturer, screen, Tray, Menu, globalShortcut, shell, nativeImage, protocol, net, powerMonitor, clipboard, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { Store, FREQ_PRESETS } = require('./store');
const ctxMenu = require('./contextmenu');
const Salary = require('../shared/salary');
const Belly = require('../shared/belly');
const Outfit = require('../shared/outfit');
const Bin = require('./recyclebin');
const G = require('./geometry');
const Edge = require('./edge');
const Locate = require('./locate');
const Mode = require('../shared/mode');
const Aff = require('../shared/affection');
const Sat = require('../shared/satiety');
const Ach = require('../shared/achievements');
const Visit = require('../shared/visit');
const Guests = require('./guests');
const Stage = require('./stage');
const Hd = require('./hd-sprites');
const Beat = require('../shared/beat');
const Crowd = require('../shared/crowd');
const Timers = require('./timers');
const Meetings = require('./meetings');   // 2.2 F8
const Report = require('../shared/report');   // 2.3 F13
const Sense = require('./sense');         // 2.2 F11 / F9
const Arch = require('../shared/moyu-archive');
protocol.registerSchemesAsPrivileged([
  { scheme: 'naiwa-hd', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true, bypassCSP: true } },
]);

const SHOT_DIR = process.env.NAIWA_SHOT_DIR || '';
const DEV = !app.isPackaged;
const BASE_W = 420, BASE_H = 480;
// Linux 上 forward 鼠标事件不可用，整窗可点；Windows/macOS 透明处点穿
const CLICK_THROUGH = !SHOT_DIR && process.platform !== 'linux';

// 2.0：不再打开 SwiftShader（只用 Canvas 2D；安装包里也删掉了它，见 build-res/afterpack.js）
app.commandLine.appendSwitch('lang', 'zh-CN');
if (process.platform === 'win32') app.setAppUserModelId('com.valthoniss.naiwapet');
if (SHOT_DIR) app.setPath('userData', path.join(require('os').tmpdir(), 'naiwa-shot-' + process.pid));
else if (process.env.NAIWA_USERDATA) app.setPath('userData', process.env.NAIWA_USERDATA);   // 测试用

const initialEat = ctxMenu.parseEatArg(process.argv);
if (!SHOT_DIR && !app.requestSingleInstanceLock({ eat: initialEat })) {
  app.quit();
  process.exit(0);
}

let store, pet, panel, tray, characters = [];
let timers = null, bossKeyNow = null, bossPanel = false, meetings = null, sense = null;   // 2.1：提醒调度 / 老板键
// 假时钟（测试三种模式用）：NAIWA_CLOCK=2026-12-04T17:59:30
let clockOffset = process.env.NAIWA_CLOCK ? (Date.parse(process.env.NAIWA_CLOCK) - Date.now()) || 0 : 0;
const nowMs = () => Date.now() + clockOffset;
function setClock(iso) { clockOffset = iso ? Date.parse(iso) - Date.now() : 0; for (const w of [pet, panel]) if (w && !w.isDestroyed()) w.webContents.send('clock', { offset: clockOffset }); rebuildTrayMenu(); }
// 台词表：用户数据目录里放 naiwa-lines.json 可以整张替换
let linesCache = null;
function loadLines() {
  if (linesCache) return linesCache;
  const builtin = require('../shared/lines.json');
  try {
    const f = path.join(app.getPath('userData'), 'naiwa-lines.json');
    if (fs.existsSync(f)) { const u = JSON.parse(fs.readFileSync(f, 'utf8')); if (u && Array.isArray(u.lines) && u.lines.length) { linesCache = u; return u; } }
  } catch (e) { console.warn('[naiwa] bad naiwa-lines.json', e.message); }
  linesCache = builtin; return builtin;
}
let dropHot = false, lastIgnore = true;
let cursorTimer = null, dragTimer = null, dragOffset = null;
let edge = null, edgeAnim = null, posSaveT = null, fakeCursor = null;   // fakeCursor：只给 NAIWA_EDGETEST 用   // 1.7.0 贴边隐藏状态 / 位置记忆
let stage = null;                // 2.0 内存方案 1：来访时奶蛙窗口变成整条“舞台”，{ rect, off }
let freeMove = false;            // 吃文件时允许从屏幕外走进来
let petReady = false;
const eatQueue = [];
let eating = false;
let hiddenBeforeEat = null;

const asset = (...p) => path.join(__dirname, '..', 'assets', ...p);

// ---------- 设置 ----------
function settings() { return store.get(); }
function todayMoyu() {
  const s = settings();
  const key = Salary.dateKey(nowMs());
  if (s.moyu.date !== key) {
    // 2.1：换日前把昨天（或更早那天）的摸鱼归档；没点“摸完了”的那段截到下班 / 24 点
    const sum = s.moyu.date ? Arch.summarize(s.salary, s.moyu) : null;
    if (sum) store.set({ moyuArchive: Arch.record(s.moyuArchive, s.moyu.date, sum) });
    store.set({ moyu: { date: key, sessions: [], activeStart: null } });
  }
  return store.get().moyu;
}
function broadcast() {
  todayMoyu();
  const s = settings();
  for (const w of [pet, panel]) if (w && !w.isDestroyed()) w.webContents.send('settings', s);
  rebuildTrayMenu();
}
function applySettings(prev) {
  const s = settings();
  if (pet && !pet.isDestroyed()) {
    if (!prev || prev.scale !== s.scale) resizePet();
    else if (stage && prev.guest && JSON.stringify(prev.guest) !== JSON.stringify(s.guest)) {
      sendPet('pet:stageOpts', s.guest);
      // 只有同伴时改大了客人：重开舞台，给客人留够高度
      if (stage.guest === false) {
        const go = guestOpts();
        const want = Stage.stageRect(petBounds(), stage.wa, kNow(), go.gk * Math.max(1, ...Object.values(go.sizes))).height;
        if (want > stage.rect.height + 1) stageOff('guestSize');
      }
    }
    if (!eating) { if (s.hidden || (timers && timers.boss)) { stageOff('hidden'); pet.hide(); } else if (!pet.isVisible()) pet.showInactive(); }
  }
  if (!prev || prev.launchAtStartup !== s.launchAtStartup) {
    if (process.platform === 'win32' || process.platform === 'darwin') {
      try { app.setLoginItemSettings({ openAtLogin: !!s.launchAtStartup, path: process.execPath, args: DEV ? [app.getAppPath()] : [] }); } catch (_) {}
    }
  }
  if (timers && (!prev || JSON.stringify(prev.reminders) !== JSON.stringify(s.reminders))) { timers.settingsChanged(); registerBossKey(); }
  if (meetings && (!prev || JSON.stringify(prev.meetings) !== JSON.stringify(s.meetings))) { meetings.settingsChanged(); if (panel && !panel.isDestroyed()) panel.webContents.send('meetings', meetingsInfo()); }
  if (sense && (!prev || JSON.stringify(prev.sense) !== JSON.stringify(s.sense))) sense.settingsChanged();
  if (!prev || prev.contextMenu !== s.contextMenu) {
    if (s.contextMenu) ctxMenu.register(); else ctxMenu.unregister();
  }
}
function updateSettings(patch) {
  const prev = JSON.parse(JSON.stringify(settings()));
  store.set(patch);
  applySettings(prev);
  broadcast();
  return settings();
}

function toggleMoyu() {
  const m = todayMoyu();
  const now = nowMs();
  // 奶蛙的反应（嘘 / 收 / 不是上班时间）由渲染进程按模式变化来做
  if (m.activeStart) updateSettings({ moyu: { sessions: [...m.sessions, { start: m.activeStart, end: now }], activeStart: null } });
  else updateSettings({ moyu: { activeStart: now } });
}

// ---------- 窗口 ----------
function petSize() { const k = settings().scale || 1; return { w: Math.round(BASE_W * k), h: Math.round(BASE_H * k) }; }
/** 奶蛙“本体”窗口矩形（2.0 舞台模式下是大窗口里的一块，见 stage） */
function petBounds() { if (stage) return { x: stage.rect.x + stage.off.x, y: stage.rect.y + stage.off.y, width: petSize().w, height: petSize().h }; return pet.getBounds(); }
function sendPet(ch, data) { if (pet && !pet.isDestroyed()) pet.webContents.send(ch, data); }

function createPet() {
  const { w, h } = petSize();
  const wa = screen.getPrimaryDisplay().workArea;
  const start = rememberedStart(w, h) || { x: Math.round(wa.x + wa.width * 0.72), y: wa.y + wa.height - h };
  pet = new BrowserWindow({
    width: w, height: h,
    x: start.x, y: start.y,
    transparent: !SHOT_DIR, backgroundColor: SHOT_DIR ? '#efe6cf' : '#00000000',
    frame: false, resizable: false, movable: true, hasShadow: false, skipTaskbar: true,
    alwaysOnTop: true, focusable: !!SHOT_DIR, fullscreenable: false, maximizable: false, minimizable: false,
    show: false, title: '奶蛙桌宠', icon: asset('icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload-pet.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: false, backgroundThrottling: false,
    },
  });
  lockPetSize();
  pet.setAlwaysOnTop(true, 'screen-saver');
  // 跨显示器（不同缩放）后：重新锁尺寸、夹回屏幕、通知渲染进程按新 DPR 重画
  let movedT = null;
  pet.on('moved', () => { if (dragTimer || stage) return; clearTimeout(movedT); movedT = setTimeout(() => settlePet('moved'), 250); });
  pet.on('resize', () => {
    if (placing || stage) return;
    setImmediate(() => {
      if (!pet || pet.isDestroyed() || placing) return;
      const { w, h } = petSize(); const b = pet.getBounds();
      if (G.sizeDrifted(b, { width: w, height: h }, 1)) { if (process.env.NAIWA_DEBUG) console.log('[naiwa] size drift', b.width, b.height, '→', w, h); placePet(b.x, b.y); }
    });
  });
  if (CLICK_THROUGH) pet.setIgnoreMouseEvents(true, { forward: true });
  pet.loadFile(path.join(__dirname, '..', 'renderer', 'pet', 'index.html'), { query: SHOT_DIR ? { shot: '1' } : {} });
  pet.once('ready-to-show', () => { if (!settings().hidden || SHOT_DIR) pet.showInactive(); });
  // 隐藏 / 再显示之后：清掉主进程残留的拖拽定时器，重置点穿状态，并让渲染进程丢掉按下状态
  const resetInput = () => {
    clearInterval(dragTimer); dragTimer = null; freeMove = false; dropHot = false; lastIgnore = true;
    if (pet && !pet.isDestroyed()) { if (CLICK_THROUGH) pet.setIgnoreMouseEvents(true, { forward: true }); sendPet('pet:reset', {}); }
  };
  pet.on('show', resetInput); pet.on('hide', resetInput);
  pet.on('closed', () => { pet = null; });
  if (process.env.NAIWA_DEBUG) {
    pet.webContents.on('console-message', (_e, level, msg, line, src) => console.log(`[pet:${level}] ${msg} (${src}:${line})`));
    pet.webContents.on('render-process-gone', (_e, d) => console.log('[pet] render-process-gone', d));
  }
  startCursorTicker(50);
}

// 窗口尺寸永远是固定的 DIP 值：最小 = 最大 = 目标尺寸；每次移动都显式带上宽高
function lockPetSize() {
  if (!pet) return;
  const { w, h } = petSize();
  pet.setResizable(true);            // Windows 上 resizable=false 时 setMinimumSize/setSize 偶尔不生效
  pet.setMinimumSize(w, h); pet.setMaximumSize(w, h);
  pet.setResizable(false);
}
// 身体（脚底附近）在窗口里的矩形：夹取时只保证这一块在工作区里
function petAnchor() { const k = settings().scale || 1; return { x: Math.round(140 * k), y: Math.round(280 * k), width: Math.round(140 * k), height: Math.round(190 * k) }; }
let placing = false;
function placePet(x, y, opts = {}) {
  if (stage && pet && !pet.isDestroyed()) { const { w, h } = petSize(); stage.off = Stage.clampOff({ x: x - stage.rect.x, y: y - stage.rect.y }, stage.rect, { w, h }); return petBounds(); }
  if (!pet || pet.isDestroyed() || placing) return pet && !pet.isDestroyed() ? pet.getBounds() : null;
  placing = true;
  try { return placePetInner(x, y, opts); } finally { placing = false; }
}
function placePetInner(x, y, opts) {
  const { w, h } = petSize();
  const size = { width: w, height: h };
  let p = opts.noClamp ? { x, y } : G.clampPetPosition({ x, y }, size, screen.getAllDisplays(), petAnchor(), opts.free || freeMove);
  const a = petAnchor();
  const disp = screen.getDisplayNearestPoint({ x: Math.round(p.x + a.x + a.width / 2), y: Math.round(p.y + a.y + a.height / 2) });
  const sf = disp.scaleFactor;
  const y0 = p.y;
  p = G.snapToDeviceGrid(p, sf);
  // 对齐像素格时别把窗口底边推出屏幕（见 geometry.clampPetPosition）
  const step = G.deviceGridStep(sf);
  if (!opts.noClamp && !(opts.free || freeMove) && p.y > y0 && p.y + h > disp.bounds.y + disp.bounds.height) p.y -= step;
  const nb = G.fixedBounds(p, size);
  pet.setBounds(nb);
  // Electron 已知问题：跨不同 scaleFactor 的显示器 setBounds/setPosition 后窗口尺寸被按比例改掉 → 再设一次
  let b = pet.getBounds();
  if (G.sizeDrifted(b, size)) { pet.setBounds(nb); b = pet.getBounds(); }
  return b;
}
function settlePet(why) {
  if (!pet || pet.isDestroyed()) return;
  if (stage) { if (why === 'metrics' || why === 'removed' || why === 'added') stageOff('display'); else return; }
  if (edge && !edgeAnim) {   // 贴边中：不夹回屏幕，按（可能变了的）工作区 / 大小重新贴好
    const b1 = pet.getBounds(); const d1 = screen.getDisplayMatching(b1);
    const wa1 = edgeWorkArea();
    if (wa1) edge.wa = wa1;
    edgeMove(edge.phase, 0);
    sendPet('pet:bounds', { ...pet.getBounds(), scaleFactor: d1.scaleFactor, workArea: edge.wa });
    return;
  }
  if (edge) return;
  const b0 = pet.getBounds();
  const b = placePet(b0.x, b0.y);
  const d = screen.getDisplayMatching(b);
  if (process.env.NAIWA_DEBUG) console.log('[naiwa] settle', why, JSON.stringify(b0), '→', JSON.stringify(b), 'sf', d.scaleFactor);
  sendPet('pet:bounds', { ...b, scaleFactor: d.scaleFactor, workArea: d.workArea });
}
let resizedStage = null;
function resizePet() {
  if (!pet) return;
  // 舞台关闭时已经按新尺寸恢复窗口，所以要提前记下舞台底边
  const stageBottom = stage ? stage.rect.y + stage.rect.height : null;
  stageOff('scale');
  lockPetSize();
  const { w, h } = petSize();
  const b = pet.getBounds();
  const bottom = stageBottom != null ? stageBottom : b.y + b.height;
  placePet(b.x, bottom - h);
  settlePet('resize');
  resizedStage = stageBottom != null ? { bottom: stageBottom, at: Date.now() } : null;
}

function startCursorTicker(ms) {
  clearInterval(cursorTimer);
  cursorTimer = setInterval(() => {
    if (!pet || pet.isDestroyed() || !pet.isVisible()) return;
    const c = fakeCursor || screen.getCursorScreenPoint();
    const b = petBounds();
    pet.webContents.send('cursor', { cx: c.x, cy: c.y, wx: b.x, wy: b.y });
    edgeTick(c);
  }, ms);
}

// ---------- 1.7.0 贴边隐藏 + 位置记忆 ----------
// 拖到左 / 右 / 上边松手 → 缩到屏外只露一小截；光标靠近探头，离开 1.6 秒缩回；拖走就取消；状态存进设置，重启后照样贴着
function kNow() { return settings().scale || 1; }
function waOf(b) { const a = petAnchor(); return screen.getDisplayNearestPoint({ x: Math.round(b.x + a.x + a.width / 2), y: Math.round(b.y + a.y + a.height / 2) }).workArea; }
function sameWa(a, b) { return a && b && Math.abs(a.x - b.x) < 2 && Math.abs(a.y - b.y) < 2 && Math.abs(a.width - b.width) < 2 && Math.abs(a.height - b.height) < 2; }
/** 贴边用的工作区：优先还是原来那块屏；那块屏没了就返回 null */
function edgeWorkArea() {
  if (!edge) return null;
  const ds = screen.getAllDisplays();
  const hit = ds.find((d) => sameWa(d.workArea, edge.wa)) || ds.find((d) => d.bounds.x <= edge.wa.x + 2 && d.bounds.x + d.bounds.width >= edge.wa.x + edge.wa.width - 2 && d.bounds.y <= edge.wa.y + 2 && d.bounds.y + d.bounds.height >= edge.wa.y + edge.wa.height - 2);
  return hit ? { ...hit.workArea } : null;
}
function savePos() {
  clearTimeout(posSaveT);
  posSaveT = setTimeout(() => { if (!pet || pet.isDestroyed() || edge || dragTimer) return; const b = petBounds(); store.set({ pos: { x: b.x, y: b.y } }); }, 1200);
}
/** 启动位置：记住的位置还在某块屏上就用它（贴边的话先放在贴边位置，pet:ready 后再通知渲染进程） */
function rememberedStart(w, h) {
  const st = settings();
  const ds = screen.getAllDisplays();
  if (Edge.validSaved(st.edge)) {
    const d = ds.find((dd) => sameWa(dd.workArea, st.edge.wa));
    if (d) return Edge.edgeBounds(st.edge.side, st.edge.along, d.workArea, kNow(), 'hidden');
    store.set({ edge: null });
  }
  const p = st.pos;
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return null;
  const a = petAnchor(), c = { x: p.x + a.x + a.width / 2, y: p.y + a.y + a.height / 2 };
  const d = ds.find((dd) => c.x >= dd.workArea.x && c.x < dd.workArea.x + dd.workArea.width && c.y >= dd.workArea.y - 40 && c.y < dd.workArea.y + dd.workArea.height + 40);
  if (!d) return null;
  return G.clampPetPosition({ x: p.x, y: d.workArea.y + d.workArea.height - h }, { width: w, height: h }, ds, a, false);
}
function edgeMove(phase, ms = 220) {
  if (!pet || pet.isDestroyed() || !edge) return;
  clearInterval(edgeAnim); edgeAnim = null;
  const to = Edge.edgeBounds(edge.side, edge.along, edge.wa, kNow(), phase);
  if (ms <= 0) { placePet(to.x, to.y, { noClamp: true }); return; }
  const from = pet.getBounds(), t0 = Date.now();
  edgeAnim = setInterval(() => {
    if (!pet || pet.isDestroyed() || !edge) { clearInterval(edgeAnim); edgeAnim = null; return; }
    const u = Math.min(1, (Date.now() - t0) / ms), e = 1 - Math.pow(1 - u, 3);
    placePet(Math.round(from.x + (to.x - from.x) * e), Math.round(from.y + (to.y - from.y) * e), { noClamp: true });
    if (u >= 1) { clearInterval(edgeAnim); edgeAnim = null; }
  }, 16);
}
function edgeEnter(side, along, wa, opts = {}) {
  edge = { side, along, wa: { x: wa.x, y: wa.y, width: wa.width, height: wa.height }, phase: 'hidden', lastNear: 0 };
  store.set({ edge: { side, along, wa: edge.wa } });
  if (process.env.NAIWA_DEBUG) console.log('[naiwa] edge enter', side, along, opts.restore ? '(restore)' : '');
  sendPet('pet:edge', { side, phase: 'hidden', enter: true, restore: !!opts.restore, workArea: edge.wa });
  edgeMove('hidden', opts.instant ? 0 : 280);
}
function edgeExit(why, settle) {
  if (!edge) return;
  if (process.env.NAIWA_DEBUG) console.log('[naiwa] edge exit', why);
  clearInterval(edgeAnim); edgeAnim = null; edge = null;
  store.set({ edge: null });
  sendPet('pet:edge', null);
  if (settle) settlePet('edgeOut');
}
function edgeTick(c) {
  if (!edge || dragTimer || edgeAnim || !pet || pet.isDestroyed()) return;
  const k = kNow(), vr = Edge.visibleRect(pet.getBounds(), edge.wa, k);
  const isNear = Edge.near(c, vr, (edge.phase === 'peek' ? 26 : 48) * k);
  if (Edge.step(edge, isNear, Date.now(), { retractMs: 1600 })) {
    sendPet('pet:edge', { side: edge.side, phase: edge.phase, workArea: edge.wa });
    edgeMove(edge.phase, edge.phase === 'peek' ? 220 : 340);
  }
}

function createPanel(tab, reportYm) {
  if (panel && !panel.isDestroyed()) {
    panel.webContents.send('panel:tab', tab || 'wage');
    if (reportYm != null) panel.webContents.send('report:open', reportYm);
    panel.show(); panel.focus();
    return;
  }
  const wa = screen.getPrimaryDisplay().workArea;
  const W = 440, H = 660;
  panel = new BrowserWindow({
    width: W, height: H,
    x: Math.round(wa.x + wa.width - W - 24), y: Math.round(wa.y + Math.max(16, (wa.height - H) / 2)),
    frame: false, transparent: false, backgroundColor: '#FFF6DD', resizable: false, maximizable: false,
    fullscreenable: false, title: '奶蛙桌宠 · 设置', icon: asset('icon.png'), show: false,
    webPreferences: { preload: path.join(__dirname, 'preload-panel.js'), contextIsolation: true, nodeIntegration: false, sandbox: false },
  });
  const q = { tab: tab || 'wage' }; if (reportYm != null) q.report = String(reportYm);
  panel.loadFile(path.join(__dirname, '..', 'renderer', 'panel', 'index.html'), { query: q });
  if (process.env.NAIWA_DEBUG) panel.webContents.on('console-message', (_e, lv, msg) => console.log(`[panel:${lv}]`, msg));
  panel.once('ready-to-show', () => panel.show());
  panel.on('closed', () => { panel = null; });
}

// ---------- 托盘 / 菜单 ----------
const ACTIONS = [
  ['laugh', '捧腹狂笑'], ['sideEye', '惊鸿一瞥'], ['mabu', '马步左掌右拳'], ['chin', '托腮坐下'],
  ['tiltSmile', '歪头浅笑'], ['shock', '抱头震惊'], ['thumb', '伸拇指'], ['wave', '挥手'], ['shrug', '耸肩'],
  ['runFall', '奔跑摔倒大笑'], ['nap', '打盹'], ['angry', '气鼓鼓'], ['point', '指一指'], ['walk', '溜达一圈'],
  ['shh', '嘘'], ['stretch', '单脚拉伸'], ['pose', '我摆好了'], ['slap', '扇自己'], ['selfie', '对镜自拍'],
  ['scratch', '抠头'], ['salute', '报到敬礼'], ['squat', '蹲坐发呆'],
  ['lookout', '把风（左右看）'], ['umbrella', '撑伞从天而降'], ['rest', '去睡一觉（休息）'],
];
const INTERACTIONS = [
  ['feed', '投喂'], ['punch', '打一拳'], ['pat', '摸摸头'], ['poke', '戳肚子'], ['tickle', '挠痒痒'], ['photo', '给它拍照'], ['lull', '哄睡'],
];
const FOODS = [['bottle', '奶瓶'], ['cookie', '饼干'], ['melon', '西瓜'], ['random', '随便来点']];
function actionItems() { return ACTIONS.map(([n, l]) => ({ label: l, click: () => { edgeExit('menu', true); sendPet('pet:play', { name: n }); } })); }
function interactItems() {
  return INTERACTIONS.map(([n, l]) => (n === 'feed'
    ? { label: l, submenu: FOODS.map(([f, fl]) => ({ label: fl, click: () => { edgeExit('menu', true); sendPet('pet:interact', { name: 'feed', food: f }); } })) }
    : { label: l, click: () => { edgeExit('menu', true); sendPet('pet:interact', { name: n }); } }));
}
// ---------- 衣柜 / 回收站肚子 ----------
let belly = { count: 0, bytes: 0, level: 0 };
function wardrobeItem() {
  const cur = settings().outfit || 'auto';
  const auto = Outfit.byDate(new Date(nowMs()));
  const set = (v) => { updateSettings({ outfit: v }); };
  return { label: '衣柜', submenu: [
    { label: `自动（按日期${auto ? '：' + Outfit.OUTFITS.find((o) => o.id === auto).name : '：现在没有特别的'}）`, type: 'radio', checked: cur === 'auto', click: () => set('auto') },
    ...Outfit.OUTFITS.map((o) => ({ label: o.name, type: 'radio', checked: cur === o.id, click: () => set(o.id) })),
    { label: '什么都不戴', type: 'radio', checked: cur === 'none', click: () => set('none') },
  ] };
}
function friendsItem() {
  const have = new Set(characters.map((c) => c.id));
  const ok = (k) => Visit.KIND_CHARS[k].every((id) => have.has(id));
  return { label: '叫朋友来', submenu: [
    { label: '随便来一个', enabled: characters.length > 0, click: () => { edgeExit('visit', true); sendPet('pet:visit', { kind: 'random' }); } },
    ...Visit.KINDS.map((k) => ({ label: Visit.KIND_LABEL[k], enabled: ok(k), click: () => { edgeExit('visit', true); sendPet('pet:visit', { kind: k }); } })),
    { type: 'separator' },
    { label: '奶猪和奶桃（亲密时间）', enabled: ok('couple') && have.has('couple') && settings().intimate !== false, click: () => { edgeExit('visit', true); sendPet('pet:visit', { kind: 'couple', intimate: true }); } },
    { label: '西格玛奶蛙（武器日）', enabled: ok('sigma'), click: () => { edgeExit('visit', true); sendPet('pet:visit', { kind: 'sigma', weapons: true }); } },
  ] };
}
function spitItem() {
  return { label: `吐出来（打开回收站）· 肚子${Belly.LABEL[belly.level]}`, click: () => { Bin.open(shell); sendPet('belly:spit', { level: belly.level }); setTimeout(pollBin, 6000); } };
}
let binTimer = null;
async function pollBin() {
  try {
    const r = await Bin.query();
    if (!r) return;
    const level = Belly.level(r.count, r.bytes);
    const changed = level !== belly.level || r.count !== belly.count;
    belly = { count: r.count, bytes: r.bytes, level };
    if (changed) { sendPet('belly', belly); rebuildTrayMenu(); }
    if (process.env.NAIWA_DEBUG && changed) console.log('[naiwa] belly', JSON.stringify(belly));
  } catch (_) { /* 下次再说 */ }
}
function startBinPoll() { pollBin(); binTimer = setInterval(pollBin, process.env.NAIWA_BIN_POLL_MS ? +process.env.NAIWA_BIN_POLL_MS : 60000); }

function rebuildTrayMenu() {
  if (!tray) return;
  const s = settings();
  const freqItems = Object.entries(FREQ_PRESETS).map(([k, v]) => ({
    label: v.label, type: 'radio', checked: s.freq === k, click: () => updateSettings({ freq: k }),
  }));
  const actions = actionItems();
  const moyuOn = !!(s.moyu && s.moyu.activeStart);
  const mc = modeNow();
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: `现在：${Mode.MODE_LABEL[mc.mode]}`, enabled: false },
    { type: 'separator' },
    { label: s.hidden ? '叫奶蛙出来' : '让奶蛙躲起来', accelerator: 'Ctrl+Alt+N', click: () => updateSettings({ hidden: !s.hidden }) },
    { label: moyuOn ? '摸完了（结束摸鱼）' : '开始摸鱼', accelerator: 'Ctrl+Alt+M', click: toggleMoyu },
    pomoItem(),
    { label: '摸鱼工资…', click: () => createPanel('wage') },
    { label: '奶蛙属性…', click: () => createPanel('pet') },
    { label: '设置…', click: () => createPanel('settings') },
    { type: 'separator' },
    { label: '活跃度', submenu: freqItems },
    { label: '让奶蛙做个动作', submenu: actions },
    { label: '互动', submenu: interactItems() },
    ...partyItems(),
    wardrobeItem(),
    spitItem(),
    { type: 'separator' },
    { label: '退出', click: () => app.quit() },
  ]));
  tray.setToolTip(trayTip());
}

// 2.1 番茄钟菜单：没开 → 开始；开着 → 显示剩余时间 + 停止
function pomoItem() {
  const lab = timers && timers.pomoLabel();
  const focus = timers ? timers.cfg.pomo.focus : 25;
  if (!lab) return { label: `番茄钟（专注 ${focus} 分钟）`, click: () => timers && timers.pomoStart() };
  return { label: lab, submenu: [{ label: '停止番茄钟', click: () => timers.pomoStop() }, { label: `重新开始（${focus} 分钟）`, click: () => timers.pomoStart() }] };
}
// 2.1 老板键：一下子藏掉奶蛙、客人、面板、气泡（提醒也先憋着）；再按一下恢复
function toggleBoss(force) {
  if (!timers) return;
  const on = typeof force === 'boolean' ? force : !timers.boss;
  if (on === timers.boss) return;
  timers.setBoss(on);
  if (on) {
    stageOff('boss');
    sendPet('pet:boss', true);
    if (pet && !pet.isDestroyed()) pet.hide();
    bossPanel = !!(panel && !panel.isDestroyed() && panel.isVisible());
    if (bossPanel) panel.hide();
  } else {
    if (pet && !pet.isDestroyed() && !settings().hidden) pet.showInactive();
    sendPet('pet:boss', false);
    if (bossPanel && panel && !panel.isDestroyed()) panel.showInactive();
    bossPanel = false;
  }
  if (on) affect('boss');
  if (process.env.NAIWA_DEBUG) console.log('[naiwa] boss', on);
  rebuildTrayMenu();
}
function registerBossKey() {
  if (!timers) return;
  const c = timers.cfg.bossKey;
  const want = c.on ? c.key : null;
  if (want === bossKeyNow) return;
  try { if (bossKeyNow) globalShortcut.unregister(bossKeyNow); } catch (_) {}
  bossKeyNow = null;
  if (!want) return;
  try { if (globalShortcut.register(want, () => toggleBoss())) bossKeyNow = want; else console.warn('[naiwa] boss key taken', want); } catch (e) { console.warn('[naiwa] boss key failed', e.message); }
}
function setupTimers() {
  meetings = Meetings.create({ settings, nowMs, fetch: (u, opt) => net.fetch(u, opt), onStatus: () => { if (panel && !panel.isDestroyed()) panel.webContents.send('meetings', meetingsInfo()); } });
  meetings.start();
  sense = Sense.create({ settings, nowMs, sendPet: (ch, d) => { sendPet(ch, d); if (ch === 'pet:sense' && d) { if (d.kind === 'cpuHot') affect('cpuHot'); else if (d.kind === 'clip') affect('clip'); } }, clipboard, quiet: () => !!settings().hidden || !!(timers && timers.boss) || !pet || pet.isDestroyed() || !pet.isVisible() });
  sense.start();
  timers = Timers.create({
    settings, nowMs, sendPet, meetings,
    ctx: () => { const m = modeNow(); return { hidden: !!settings().hidden, stage: !!(stage && stage.guest !== false), edge: !!edge, working: m.mode !== 'off' }; },
    idleMs: () => (process.env.NAIWA_IDLE_MS ? Number(process.env.NAIWA_IDLE_MS) : (() => { try { return powerMonitor.getSystemIdleTime() * 1000; } catch (_) { return 0; } })()),
    onChange: () => { rebuildTrayMenu(); if (panel && !panel.isDestroyed()) panel.webContents.send('pomo', timers.pomoInfo()); },
  });
  timers.start();
  registerBossKey();
  setInterval(() => { if (timers.state.pomo) rebuildTrayMenu(); }, 30000);
}
function meetingsInfo() { return meetings ? { upcoming: meetings.upcoming(nowMs()), status: meetings.status } : { upcoming: [], status: {} }; }
function modeNow() { const s = settings(); return Mode.context(s.salary, nowMs(), s.moyu); }
function trayTip() {
  const s = settings(); const c = modeNow();
  const money = c.holiday ? `今天是${c.holiday}，休息` : c.status === 'off' ? '今天休息' : `今天到手 ¥${Salary.fmtMoney(c.earned)}`;
  return `奶蛙桌宠 · ${Mode.MODE_LABEL[c.mode]}${s.hidden ? '（躲起来了）' : ''}\n${money}`;
}
function createTray() {
  try {
    const img = nativeImage.createFromPath(asset('tray.png'));
    tray = new Tray(img);
    tray.on('click', () => updateSettings({ hidden: !settings().hidden }));
    tray.on('double-click', () => createPanel('wage'));
    rebuildTrayMenu();
    let lastMode = null;
    setInterval(() => { if (!tray) return; tray.setToolTip(trayTip()); const m = modeNow().mode; if (m !== lastMode) { lastMode = m; rebuildTrayMenu(); } }, 20000);
  } catch (e) { console.warn('[naiwa] tray unavailable:', e.message); }
}

// 2.5 跳舞和多只奶蛙菜单
function partyItems() {
  const d = Beat.cfg(settings()), c = Crowd.cfg(settings());
  return [
    { label: '跟着节拍跳舞', submenu: [
      { label: '跟着节拍跳舞', type: 'checkbox', checked: d.on, click: (it) => updateSettings({ dance: { on: !!it.checked } }) },
      { type: 'separator' },
      ...Object.entries(Beat.SENS).map(([v, o]) => ({ label: '灵敏度：' + o.label, type: 'radio', checked: d.sensitivity === v, click: () => updateSettings({ dance: { sensitivity: v } }) })),
      { type: 'separator' },
      { label: '试跳一段', click: () => { edgeExit('menu', true); sendPet('pet:dance', { op: 'trial', bpm: 120 }); } },
      { label: '手动打一拍', click: () => sendPet('pet:dance', { op: 'beat' }) },
      { label: '停止试跳', click: () => sendPet('pet:dance', { op: 'stop' }) },
    ] },
    { label: '多只奶蛙', submenu: [
      ...[1, 2, 3, 4].map((n) => ({ label: n === 1 ? '1 只（只有主奶蛙）' : n + ' 只', type: 'radio', checked: c.count === n, click: () => updateSettings({ crowd: { count: n } }) })),
      { type: 'separator' },
      { label: '同伴戴小帽子、体型略有不同', type: 'checkbox', checked: c.distinct, click: (it) => updateSettings({ crowd: { distinct: !!it.checked } }) },
    ] },
  ];
}
function petContextMenu() {
  const s = settings();
  const moyuOn = !!(s.moyu && s.moyu.activeStart);
  Menu.buildFromTemplate([
    { label: '互动', enabled: false },
    ...interactItems(),
    { type: 'separator' },
    { label: moyuOn ? '摸完了' : '开始摸鱼', click: toggleMoyu },
    pomoItem(),
    { label: '摸鱼工资…', click: () => createPanel('wage') },
    { label: '奶蛙属性…', click: () => createPanel('pet') },
    { label: '设置…', click: () => createPanel('settings') },
    { label: '活跃度', submenu: Object.entries(FREQ_PRESETS).map(([k, v]) => ({ label: v.label, type: 'radio', checked: s.freq === k, click: () => updateSettings({ freq: k }) })) },
    { label: '让奶蛙做个动作', submenu: actionItems() },
    friendsItem(),
    ...partyItems(),
    wardrobeItem(),
    spitItem(),
    { type: 'separator' },
    { label: '让奶蛙躲起来', click: () => updateSettings({ hidden: true }) },
    { label: '退出', click: () => app.quit() },
  ]).popup({ window: pet });
}

// ---------- 2.0 点客人：弹菜单选动作 / 互动（菜单内容由渲染进程的导演给，主进程只负责弹） ----------
function guestMenu(g) {
  if (!g || !Array.isArray(g.items) || !g.items.length || !pet || pet.isDestroyed()) return;
  const mk = (it) => (Array.isArray(it.items)
    ? { label: String(it.label).slice(0, 40), submenu: it.items.slice(0, 20).map(mk) }
    : it.sep ? { type: 'separator' } : { label: String(it.label).slice(0, 40), enabled: it.enabled !== false, click: () => sendPet('guest:choose', { gid: String(g.gid), act: String(it.act) }) });
  Menu.buildFromTemplate([{ label: String(g.title || '客人').slice(0, 40), enabled: false }, { type: 'separator' }, ...g.items.slice(0, 20).map(mk)]).popup({ window: pet });
}

// ---------- 拖文件喂奶蛙 ----------
/** 文件 / 文件夹大小（文件夹递归，最多数 20000 个条目、1.5 秒） */
function statItem(p) {
  const out = { path: p, name: path.basename(p) || p, isDir: false, bytes: 0, exists: false };
  try {
    const st = fs.statSync(p); out.exists = true; out.isDir = st.isDirectory();
    if (!out.isDir) { out.bytes = st.size; return out; }
    const t0 = Date.now(); let n = 0; const stack = [p];
    while (stack.length && n < 20000 && Date.now() - t0 < 1500) {
      const d = stack.pop();
      let ents = []; try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { continue; }
      for (const e of ents) {
        n++; const q = path.join(d, e.name);
        if (e.isDirectory()) stack.push(q); else if (e.isFile()) { try { out.bytes += fs.statSync(q).size; } catch (_) { /* */ } }
      }
    }
  } catch (_) { /* 不存在 */ }
  return out;
}
// Windows 上窗口是“点穿”的：拖着文件靠近时没有 mousemove，所以主进程轮询鼠标，一进到奶蛙身体范围就让窗口能接收拖放

const Drop = require('./dropzone');
const dz = Drop.create();
function dropWatch() {
  if (!CLICK_THROUGH) return;
  setInterval(() => {
    if (!pet || pet.isDestroyed() || !pet.isVisible() || dragTimer) return;
    const act = Drop.tick(dz, Drop.inside(screen.getCursorScreenPoint(), petBounds(), petAnchor(), 12));
    dropHot = dz.hot;
    if (act === 'enable') pet.setIgnoreMouseEvents(false);
    else if (act === 'disable' && lastIgnore) pet.setIgnoreMouseEvents(true, { forward: true });
  }, 120);
}

// ---------- 召唤奶蛙吃掉文件 ----------
let activeEat = null;
function enqueueEat(p) {
  if (!p) return;
  const full = path.resolve(p);
  let isDir = false, exists = true;
  try { isDir = fs.statSync(full).isDirectory(); } catch (_) { exists = false; }
  const c = screen.getCursorScreenPoint();
  const d = screen.getDisplayNearestPoint(c);
  const req = { id: Date.now() + Math.random(), path: full, name: path.basename(full) || full, isDir, exists, x: c.x, y: c.y, workArea: d.workArea,
    side: c.x < d.bounds.x + d.bounds.width / 2 ? 'left' : 'right', src: 'cursor', locating: exists && (process.platform === 'win32' || !!process.env.NAIWA_FAKE_LOCATE) };
  eatQueue.push(req);
  // 同时去找真正的图标位置（桌面 / 资源管理器），找到了再告诉渲染进程改目标
  if (req.locating) {
    const t0 = Date.now();
    Locate.runHelper(full, 3000).then((r) => {
      req.locating = false;
      if (process.env.NAIWA_DEBUG) console.log('[naiwa] locate', Date.now() - t0, 'ms', JSON.stringify(r));
      if (!r.ok) { if (activeEat === req) sendPet('eat:target', { id: req.id, found: false }); return; }
      const dip = Locate.rectToDip(r.rect, screen);
      const cx = dip.x + dip.width / 2, cy = dip.y + dip.height / 2;
      const dd = screen.getDisplayNearestPoint({ x: Math.round(cx), y: Math.round(cy) });
      Object.assign(req, { x: cx, y: cy, rect: dip, workArea: dd.workArea, side: G.chooseSide(dip, dd.workArea, 300 * (settings().scale || 1)), src: r.src });
      if (activeEat === req) sendPet('eat:target', { id: req.id, found: true, x: cx, y: cy, rect: dip, workArea: dd.workArea, side: req.side, src: r.src });
    });
  }
  pumpEat();
}
function pumpEat() {
  if (eating || !petReady || !eatQueue.length) return;
  eating = true;
  edgeExit('eat');
  const req = eatQueue.shift();
  activeEat = req;
  hiddenBeforeEat = settings().hidden;
  if (!pet.isVisible()) pet.showInactive();
  sendPet('eat:request', req);
}

// ---------- IPC ----------
// 一次互动：亲密度 + 统计 + 成就（2.0）。extra = 同时要存的别的字段（饱食度等）
function affect(ev, extra = {}) {
  const now = nowMs(), s = settings(), e = String(ev);
  const next = Aff.apply(s.affection, e, now);
  const st = Ach.bump(s.stats, e, now);
  const patch = { affection: next, stats: st, ...extra };
  const curSal = Salary.compute(s.salary, now, s.moyu);
  const moyuSec = Report.totalMoyuSec(s.moyuArchive, curSal.moyuPaidSec);
  const fresh = Ach.check(st, { affection: next.value, moyuSec }, s.achievements);
  if (fresh.length) { const a = { ...(s.achievements || {}) }; for (const id of fresh) a[id] = now; patch.achievements = a; }
  if (process.env.NAIWA_DEBUG) console.log('[aff]', e, s.affection && s.affection.value, '→', next.value, fresh.length ? 'achv ' + fresh.join(',') : '');
  updateSettings(patch);
  if (fresh.length) sendPet('pet:achv', fresh.map(Ach.info));
}
/** 2.0 投喂：先结算饱食度；太饱就不吃（记一次“撑了”） */
function feedPet(food, by) {
  const now = nowMs(), r = Sat.feed(settings().satiety, food, now);
  affect(r.refused ? 'overfed' : by ? 'guestFeed' : 'feed', { satiety: r.state });
  return { ...r, value: r.state.value };
}
function affDecay() {
  const s = settings(), now = nowMs();
  const cur = s.affection, next = Aff.decay(cur, now);
  if (JSON.stringify(cur) !== JSON.stringify(next)) updateSettings({ affection: next });
  // 饱食度：按墙钟结算一次；第一次饿扁了记个成就
  const was = Sat.current(s.satiety, (Number(s.satiety && s.satiety.last) || now)).value, c = Sat.current(s.satiety, now);
  if (c.value < 15 && was >= 15) affect('starved', { satiety: c });
  else if (Math.abs(c.value - was) >= 1) updateSettings({ satiety: c });
}
// 2.5 F4：只允许桌宠窗口在用户开启跳舞后采集 Windows 系统回环音频
function canCaptureDance(sender) {
  return !!(process.platform === 'win32' && pet && !pet.isDestroyed() && sender === pet.webContents && Beat.cfg(settings()).on && !settings().hidden && !(timers && timers.boss));
}
function setupDanceCapture() {
  if (process.platform !== 'win32') return;
  try {
    session.defaultSession.setDisplayMediaRequestHandler(async (request, callback) => {
      try {
        const sender = request.frame ? require('electron').webContents.fromFrame(request.frame) : null;
        if (!canCaptureDance(sender)) return callback({});
        const src = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } });
        if (!src.length || !canCaptureDance(sender)) return callback({});
        callback({ video: src[0], audio: 'loopback' });
      } catch (_) { try { callback({}); } catch (__) {} }
    });
  } catch (e) { console.warn('[naiwa] dance capture unavailable:', e && e.message); }
}
function setupGuests() {
  characters = Guests.loadCharacters(path.join(__dirname, '..', 'characters'), Hd.charSpriteDir);
  if (process.env.NAIWA_DEBUG) console.log('[naiwa] characters:', characters.map((c) => c.id).join(','), characters[0] && characters[0].base);
}
// ---------- 2.0 舞台模式：客人和奶蛙同一个窗口 ----------
function guestOpts() {
  const g = settings().guest || {};
  const sizes = {}; for (const id of Visit.MEMBERS) sizes[id] = Visit.memberScale(g, id);
  return { gk: g.scale || 1, alpha: g.opacity == null ? 1 : g.opacity, sizes };
}
function stageOn() {
  if (stage) return { rect: stage.rect, off: stage.off, ...guestOpts() };
  if (!pet || pet.isDestroyed() || !Stage.canStage({ visible: pet.isVisible(), edge: !!edge, dragging: !!dragTimer, eating, shot: !!SHOT_DIR })) return null;
  let b = pet.getBounds();
  // 系统偶尔会在改大小后把窗口留在旧位置；重开舞台前恢复到原来的底边
  if (resizedStage) {
    const r = resizedStage; resizedStage = null;
    if (Date.now() - r.at < 5000 && Math.abs(b.y + b.height - r.bottom) > 1) {
      const { w, h } = petSize();
      placePet(b.x, r.bottom - h);
      b = pet.getBounds();
      sendPet('pet:bounds', { ...b, scaleFactor: screen.getDisplayMatching(b).scaleFactor, workArea: screen.getDisplayMatching(b).workArea });
    }
  }
  const disp = screen.getDisplayMatching(b), wa = disp.workArea;
  const go = guestOpts();
  const r0 = Stage.stageRect(b, wa, kNow(), go.gk * Math.max(1, ...Object.values(go.sizes)));
  const sn = G.snapToDeviceGrid({ x: r0.x, y: r0.y }, disp.scaleFactor);
  const rect = { x: sn.x, y: sn.y, width: r0.width, height: r0.height + (r0.y - sn.y) };
  stage = { rect, off: { x: b.x - rect.x, y: b.y - rect.y }, wa: { ...wa }, displayId: disp.id };
  placing = true;
  try {
    pet.setResizable(true); pet.setMinimumSize(rect.width, rect.height); pet.setMaximumSize(rect.width, rect.height); pet.setResizable(false);
    pet.setBounds(rect);
    if (G.sizeDrifted(pet.getBounds(), rect)) pet.setBounds(rect);
  } finally { placing = false; }
  if (process.env.NAIWA_DEBUG) console.log('[naiwa] stage on', JSON.stringify(stage));
  return { rect, off: stage.off, ...guestOpts() };
}
function stageOff(why) {
  if (!stage || !pet || pet.isDestroyed()) { stage = null; return; }
  const vb = petBounds(); stage = null;
  lockPetSize();
  const b = placePet(vb.x, vb.y) || vb;
  if (process.env.NAIWA_DEBUG) console.log('[naiwa] stage off', why, JSON.stringify(b));
  sendPet('pet:stage', { on: false, why: why || 'close' });
  const d = screen.getDisplayMatching(b);
  sendPet('pet:bounds', { ...b, scaleFactor: d.scaleFactor, workArea: d.workArea });
}
function setupIpc() {
  ipcMain.on('pet:ready', (e) => {
    petReady = true;
    const se = settings().edge;
    if (!edge && Edge.validSaved(se) && !SHOT_DIR && settings().edgeHide !== false) {
      const d = screen.getAllDisplays().find((dd) => sameWa(dd.workArea, se.wa));
      if (d) setTimeout(() => edgeEnter(se.side, se.along, d.workArea, { instant: true, restore: true }), 400); else store.set({ edge: null });
    }
    e.sender.send('settings', settings());
    e.sender.send('pet:bounds', petBounds());
    e.sender.send('belly', belly);
    pumpEat();
  });
  ipcMain.handle('pet:init', () => ({ platform: process.platform, danceBpm: Beat.parseBpm(process.env.NAIWA_DANCE_BPM), settings: settings(), bounds: petBounds(), presets: FREQ_PRESETS, shot: !!SHOT_DIR, lines: loadLines(), clockOffset, dropTest: process.env.NAIWA_DROP || '', autoConfirm: process.env.NAIWA_AUTOCONFIRM || '', visitTest: process.env.NAIWA_VISIT || '', guestPlayTest: process.env.NAIWA_GUESTPLAY || '', guestClickTest: Number(process.env.NAIWA_GUESTCLICK) || 0, visitAt: Number(process.env.NAIWA_VISIT_AT) || 0, guestPlayAt: Number(process.env.NAIWA_GUESTPLAY_AT) || 0, weaponSeq: process.env.NAIWA_WEAPONS || '', duoSeq: process.env.NAIWA_DUO || '', debug: !!process.env.NAIWA_DEBUG, hdPetBase: Hd.status().petBase, hdOnly: process.env.NAIWA_HD_ONLY !== '0', hdSprites: Hd.status().active, edge: edge ? { side: edge.side, phase: edge.phase, workArea: edge.wa } : null, pomo: timers ? timers.pomoInfo() : null, dashTest: process.env.NAIWA_DASH || '', guestDragTest: process.env.NAIWA_GUESTDRAG || '', exerciseTest: process.env.NAIWA_EXERCISE || '', senseSim: process.env.NAIWA_SENSE_SIM || '', monthEndYm: (() => { const st = settings(); const ym = process.env.NAIWA_MONTH_END || Report.monthEndTarget(st.moyuArchive, nowMs()); return (ym && st.lastReportPrompt !== ym) ? ym : ''; })() }));
  ipcMain.on('pet:plainHover', () => {   // R1：透明处的普通移动 → 撤销“接收拖放”的临时可点
    if (!pet || !CLICK_THROUGH) return;
    if (Drop.plainHover(dz) === 'disable') { dropHot = false; if (lastIgnore) pet.setIgnoreMouseEvents(true, { forward: true }); }
  });
  ipcMain.on('pet:setIgnore', (_e, ignore) => {
    if (!pet || !CLICK_THROUGH) return;
    lastIgnore = !!ignore;
    if (dropHot) return;
    if (ignore) pet.setIgnoreMouseEvents(true, { forward: true }); else pet.setIgnoreMouseEvents(false);
  });
  ipcMain.on('pet:move', (_e, { x, y, free }) => {
    if (!pet || dragTimer || edge) return;
    // 刚改完大小：忽略渲染进程还没同步的旧高度
    if (resizedStage && Date.now() - resizedStage.at < 5000 && !free && !stage) {
      y = resizedStage.bottom - petSize().h;
    }
    placePet(x, y, { free: !!free });
    if (!free) savePos();
  });
  ipcMain.handle('pet:workArea', (_e, pt) => {
    if (stage && !pt) return { ...stage.wa };
    const b = petBounds();
    const p = pt || { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    // 用身体中心判断当前在哪块屏幕上（走路/跑都限制在这块屏的工作区内）
    const a = petAnchor();
    const q = pt || { x: b.x + a.x + a.width / 2, y: b.y + a.y + a.height / 2 };
    void p;
    return screen.getDisplayNearestPoint({ x: Math.round(q.x), y: Math.round(q.y) }).workArea;
  });
  // 拖拽完全在主进程做：用光标 DIP 坐标的增量移动窗口，每步都带固定宽高，并夹在显示器工作区里
  ipcMain.on('pet:dragStart', () => {
    if (!pet) return;
    if (stage) stageOff('drag');   // 2.0：拖奶蛙 = 客人散场，窗口先变回小的
    if (edge) edgeExit('drag');   // 拖走 = 取消贴边（松手时如果还贴着边会重新贴上）
    const c = fakeCursor || screen.getCursorScreenPoint(); const b = pet.getBounds();
    dragOffset = { cx: c.x, cy: c.y, bx: b.x, by: b.y };
    let lastSf = screen.getDisplayMatching(b).scaleFactor;
    clearInterval(dragTimer);
    dragTimer = setInterval(() => {
      if (!pet || pet.isDestroyed()) return;
      const c2 = fakeCursor || screen.getCursorScreenPoint();
      const nb = placePet(dragOffset.bx + (c2.x - dragOffset.cx), dragOffset.by + (c2.y - dragOffset.cy));
      if (!nb) return;
      const d = screen.getDisplayMatching(nb);
      pet.webContents.send('cursor', { cx: c2.x, cy: c2.y, wx: nb.x, wy: nb.y, drag: true });
      if (d.scaleFactor !== lastSf) { lastSf = d.scaleFactor; sendPet('pet:bounds', { ...nb, scaleFactor: d.scaleFactor, workArea: d.workArea }); }
    }, 16);
  });
  ipcMain.on('pet:dragEnd', () => {
    clearInterval(dragTimer); dragTimer = null;
    settlePet('dragEnd');
    if (!pet || pet.isDestroyed() || eating || SHOT_DIR) return;
    const b = pet.getBounds(), wa = waOf(b), c = screen.getCursorScreenPoint();
    const side = settings().edgeHide === false ? null : Edge.detectEdge(b, wa, kNow(), c);
    if (side) edgeEnter(side, Edge.alongOf(side, b), wa); else savePos();
  });
  ipcMain.on('pet:freeMove', (_e, v) => { freeMove = !!v; if (!v) settlePet('freeMoveOff'); });
  ipcMain.on('pet:contextMenu', petContextMenu);
  ipcMain.on('pet:openPanel', (_e, tab) => createPanel(tab));
  ipcMain.handle('eat:stat', (_e, paths) => (Array.isArray(paths) ? paths : []).slice(0, 200).map(statItem));
  ipcMain.handle('eat:confirm', async (_e, p) => {
    try {
      if (!fs.existsSync(p)) return { ok: false, error: '文件已经不在了' };
      // 永远只进回收站，绝不永久删除（NAIWA_FAKE_TRASH 只给自动化测试用：移到一个临时目录）
      if (process.env.NAIWA_FAKE_TRASH) { fs.mkdirSync(process.env.NAIWA_FAKE_TRASH, { recursive: true }); fs.renameSync(p, path.join(process.env.NAIWA_FAKE_TRASH, path.basename(p))); } else
      await shell.trashItem(p);
      setTimeout(pollBin, 800);
      if (process.env.NAIWA_DEBUG) console.log('[naiwa] trashed', p);
      return { ok: true };
    } catch (err) {
      if (process.env.NAIWA_DEBUG) console.log('[naiwa] trash failed', p, err && err.message);
      return { ok: false, error: String(err && err.message || err) };
    }
  });
  ipcMain.on('eat:done', () => {
    if (process.env.NAIWA_DEBUG) console.log('[naiwa] eat flow done');
    eating = false; activeEat = null; freeMove = false;
    if (hiddenBeforeEat && pet) pet.hide();
    hiddenBeforeEat = null;
    pumpEat();
  });

  ipcMain.handle('settings:get', () => { todayMoyu(); return { settings: settings(), presets: FREQ_PRESETS, platform: process.platform, version: app.getVersion(), clockOffset, hdSprites: Hd.status().active, hdStale: Hd.status().stale, pomo: timers ? timers.pomoInfo() : null }; });
  ipcMain.handle('settings:set', (_e, patch) => updateSettings(patch));
  ipcMain.handle('moyu:toggle', () => { toggleMoyu(); return settings(); });
  ipcMain.handle('moyu:reset', () => updateSettings({ moyu: { date: Salary.dateKey(nowMs()), sessions: [], activeStart: null } }));
  ipcMain.on('panel:close', () => panel && panel.close());
  ipcMain.on('panel:minimize', () => panel && panel.minimize());
  ipcMain.on('app:quit', () => app.quit());
  ipcMain.on('pet:play', (_e, a) => sendPet('pet:play', a));
  ipcMain.on('panel:feed', (_e, food) => { if (Sat.FOODS[food] != null) { edgeExit('menu', true); sendPet('pet:interact', { name: 'feed', food }); } });
  // ----- v1.5 奶家人 -----
  ipcMain.handle('chars:get', () => characters);
  ipcMain.handle('pet:stage', (_e, on) => (on ? stageOn() : (stageOff('close'), null)));
  ipcMain.on('pet:stageOwners', (e, o) => {
    if (!pet || e.sender !== pet.webContents || !stage || !o) return;
    stage.guest = !!o.guest;
  });
  ipcMain.on('pet:dance', (e, c) => {
    if (!c || !['trial', 'beat', 'stop', 'retry'].includes(c.op)) return;
    if (c.op === 'trial') edgeExit('menu', true);
    sendPet('pet:dance', { op: c.op, bpm: Beat.parseBpm(c.bpm) || 120 });
  });
  let danceStatus = { status: 'off', dancing: false, bpm: 0 };
  ipcMain.on('dance:status', (e, d) => {
    if (!pet || e.sender !== pet.webContents || !d) return;
    danceStatus = { status: String(d.status || ''), dancing: !!d.dancing, bpm: Number(d.bpm) || 0 };
    if (panel && !panel.isDestroyed()) panel.webContents.send('dance:status', danceStatus);
  });
  ipcMain.handle('dance:status', () => danceStatus);
  ipcMain.handle('dance:source', async (e) => {
    if (!canCaptureDance(e.sender)) return null;
    try { const src = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } }); return src[0] ? src[0].id : null; }
    catch (_) { return null; }
  });
  ipcMain.on('guest:menu', (_e, g) => guestMenu(g));
  ipcMain.on('aff:event', (_e, ev) => affect(ev));
  ipcMain.handle('pet:feed', (_e, o) => feedPet(o && o.food, o && o.by));
  // ----- 2.1 提醒 / 番茄钟 / 老板键 -----
  ipcMain.on('remind:ack', (_e, a) => { if (timers && a) { timers.ack(String(a.kind), String(a.result), { key: a.key, start: a.start }); if (a.result === 'done') { const ev = { water: 'drink', sit: 'exercise', pomoFocusEnd: 'pomo', meeting: 'meeting' }[a.kind]; if (ev) affect(ev); } } });
  ipcMain.on('pet:event', (_e, ev) => { if (['dash', 'dressUp', 'battLow'].includes(ev)) affect(ev); });
  ipcMain.on('pet:state', (_e, st) => timers && timers.setRenderer(st));
  ipcMain.on('pomo:start', () => timers && timers.pomoStart());
  ipcMain.on('pomo:stop', () => timers && timers.pomoStop());
  ipcMain.on('boss:toggle', () => toggleBoss());
  // ----- 2.2 会议 -----
  ipcMain.handle('meetings:get', () => meetingsInfo());
  ipcMain.handle('meetings:refresh', async () => { if (meetings) await meetings.refresh(); return meetingsInfo(); });
  // 2.3 F13：月度摸鱼报告（本机保存 PNG / 复制到剪贴板 / 奶蛙月底提示打开）
  ipcMain.handle('report:save', async (_e, { dataUrl, name }) => {
    try {
      const m = /^data:image\/png;base64,(.+)$/.exec(String(dataUrl || ''));
      if (!m) return { ok: false, error: '无效图片' };
      const win = panel && !panel.isDestroyed() ? panel : null;
      const r = await dialog.showSaveDialog(win, { title: '保存奶蛙摸鱼月报', defaultPath: String(name || 'naiwa-report.png').replace(/[^\w.-]/g, '_'), filters: [{ name: 'PNG 图片', extensions: ['png'] }] });
      if (r.canceled || !r.filePath) return { ok: false, canceled: true };
      fs.writeFileSync(r.filePath, Buffer.from(m[1], 'base64'));
      return { ok: true, path: r.filePath };
    } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
  });
  ipcMain.handle('report:copy', (_e, dataUrl) => {
    try {
      const img = nativeImage.createFromDataURL(String(dataUrl || ''));
      if (img.isEmpty()) return { ok: false, error: '无效图片' };
      clipboard.writeImage(img);
      return { ok: true };
    } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
  });
  ipcMain.on('report:generated', () => affect('report'));
  ipcMain.on('voice:played', () => affect('voice'));
  ipcMain.on('voice:test', (_e, kind) => sendPet('pet:voiceTest', kind || 'laugh'));
  ipcMain.on('report:dismiss', (_e, ym) => { if (ym) store.set({ lastReportPrompt: String(ym) }); });
  ipcMain.on('report:openPanel', (_e, ym) => {
    if (ym) store.set({ lastReportPrompt: String(ym) });
    createPanel('wage', ym || '');
  });
}

function registerShortcuts() {
  try {
    globalShortcut.register('Control+Alt+N', () => updateSettings({ hidden: !settings().hidden }));
    globalShortcut.register('Control+Alt+M', toggleMoyu);
    globalShortcut.register('Control+Alt+Y', () => createPanel('wage'));
  } catch (_) {}
}

// ---------- 启动 ----------
app.on('second-instance', (_e, argv, _cwd, extra) => {
  const p = (extra && extra.eat) || ctxMenu.parseEatArg(argv);
  if (p) enqueueEat(p);
  else updateSettings({ hidden: false });
});

app.whenReady().then(async () => {
  store = new Store(app.getPath('userData'));
  Hd.activate(app, protocol, net);
  setupGuests();
  setupDanceCapture();
  if (SHOT_DIR) { setupIpc(); return require('./shot').run({ store, setClock, createPet, createPanel, getPet: () => pet, getPanel: () => panel, sendPet, updateSettings, enqueueEat }); }
  setupIpc();
  todayMoyu();
  affDecay(); setInterval(affDecay, 10 * 60 * 1000);
  createPet();
  setupTimers();
  createTray();
  startBinPoll();
  dropWatch();
  registerShortcuts();
  applySettings(null);
  if (process.env.NAIWA_PANEL) setTimeout(() => createPanel(process.env.NAIWA_PANEL, process.env.NAIWA_REPORT ? (process.env.NAIWA_REPORT === '1' ? '' : process.env.NAIWA_REPORT) : null), 1500);   // 调试 / 截图用
  if (process.env.NAIWA_PANEL_CLOSE) setTimeout(() => panel && !panel.isDestroyed() && panel.close(), Number(process.env.NAIWA_PANEL_CLOSE) * 1000);
  if (!settings().firstRunDone) {
    store.set({ firstRunDone: true });
    setTimeout(() => sendPet('pet:play', { name: 'wave', say: '报告！奶蛙就位。' }), 1500);
  }
  if (initialEat) enqueueEat(initialEat);
  // 显示器变化（插拔、改缩放、改分辨率）：把奶蛙找回来并按新 DPI 重画
  screen.on('display-metrics-changed', () => settlePet('metrics'));
  screen.on('display-removed', () => setTimeout(() => settlePet('removed'), 200));
  screen.on('display-added', () => setTimeout(() => settlePet('added'), 200));
  if (process.env.NAIWA_INTERACT_TEST) { // 开发用：依次触发每个右键互动
    let i = 0; const list = INTERACTIONS.map(([n]) => n);
    const tick = () => { if (i < list.length) { sendPet('pet:interact', { name: list[i++], food: 'random' }); setTimeout(tick, 6500); } };
    setTimeout(tick, 5000);
  }
  if (process.env.NAIWA_OUTFITSEQ) {   // 开发 / 录预览用："6:suit,14:laoguang" → 第 N 秒换装
    for (const it of process.env.NAIWA_OUTFITSEQ.split(',')) { const [t, id] = it.split(':'); setTimeout(() => updateSettings({ outfit: id }), Number(t) * 1000); }
  }
  if (process.env.NAIWA_OPACITYTEST) require('./opacitytest').run({ getPet: () => pet, updateSettings, settings, getDragTimer: () => dragTimer });
  if (process.env.NAIWA_DEMO17) require('./demo17').run({ getPet: () => pet, sendPet });
  if (process.env.NAIWA_EDGETEST) require('./edgetest').run({ getPet: () => pet, screen, getEdge: () => edge, settings, store, Edge, kNow, setFakeCursor: (c) => { fakeCursor = c; } });
  if (process.env.NAIWA_DRAGTEST) require('./dragtest').run({ getPet: () => pet, placePet, petSize, settlePet, screen });
});

app.on('will-quit', () => { globalShortcut.unregisterAll(); });
app.on('window-all-closed', () => { /* 桌宠常驻，靠托盘退出 */ });

