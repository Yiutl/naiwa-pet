// 设置持久化：userData/naiwa-settings.json
const fs = require('fs');
const path = require('path');

const FREQ_PRESETS = {
  adhd:   { label: 'ADHD奶蛙（停不下来）', gap: [0.6, 2.2], walk: 0.45, nap: 0.02 },
  full:   { label: '全糖奶蛙', gap: [2.5, 6], walk: 0.35, nap: 0.05 },
  normal: { label: '正常奶蛙', gap: [7, 15], walk: 0.3, nap: 0.1 },
  light:  { label: '微糖奶蛙', gap: [16, 32], walk: 0.25, nap: 0.2 },
  none:   { label: '无糖奶蛙（基本在睡）', gap: [40, 90], walk: 0.1, nap: 0.65 },
};

const DEFAULTS = {
  opacity: 1,
  scale: 1,
  hidden: false,
  freq: 'normal',
  launchAtStartup: false,
  contextMenu: true,
  showWageChip: false,
  mute: true,            // 2.3 F15：奶蛙语音默认静音（在设置里打开）
  voiceInit: false,
  restMinutes: 5,        // 多久没人理就去睡觉（分钟，0 = 不睡）
  wear: true,            // 上班挂工牌 / 摸鱼戴墨镜
  outfit: 'auto',        // 衣柜：auto / none / 某套衣服的 id
  skipEatConfirm: false, // 拖文件喂奶蛙时不再确认
  bellyHint: true,
  dance: { on: false, sensitivity: 'normal' },   // 2.5 F4：默认关闭，用户开启后才分析系统声音
  crowd: { count: 1, distinct: true },          // 2.5 F14：同屏奶蛙数量（含主奶蛙）
  visits: true,          // v1.5：奶家人串门
  intimate: true,        // v1.6：奶家人亲密互动（奶猪＆奶桃的暧昧小剧场）
  edgeHide: true,        // v1.7：拖到左 / 右 / 上边松手就贴边隐藏
  guest: { scale: 1, opacity: 1, freq: 'follow', members: {} },   // 2.0：客人单独的大小 / 透明度 / 来访频率（follow = 跟活跃度）
  edge: null,            // v1.7：贴边状态 { side: left|right|top, along, wa }（重启后保持）
  pos: null,             // v1.7：上次的位置 { x, y }（窗口左上角，DIP）
  affection: { value: 40, last: 0, neglect: 0, day: '', dayGain: 0 },   // v1.5：亲密度 0–100
  satiety: { value: 70, last: 0 },   // 2.0：饱食度 0–100（见 shared/satiety.js）
  stats: {},             // 2.0：互动统计（见 shared/achievements.js）
  achievements: {},      // 2.0：已解锁成就 id → 解锁时间
  reminders: {           // 2.1：提醒（间隔单位：分钟；规则见 shared/reminders.js）
    water: { on: true, every: 60 },
    sit: { on: true, every: 50 },
    onlyWork: true,
    pomo: { focus: 25, rest: 5 },
    bossKey: { on: true, key: 'Control+Alt+B' },
    dash: true,
  },
  meetings: { on: true, lead: 5, list: [], icsUrl: '' },   // 2.2 F8：会议提醒（手动会议 + ICS 订阅；见 shared/meetings.js）
  sense: { cpu: true, battery: true, clipboard: false },    // 2.2 F11 / F9：CPU / 电量反应；剪贴板默认关
  moyuArchive: {},
  lastReportPrompt: '',  // 2.3 F13：上次提示过月度报告的月份 'YYYY-MM'       // 2.1：摸鱼按日归档 { 'YYYY-MM-DD': { n, sec, paid, pay } }
  salary: {
    monthlySalary: 10000,
    workDaysPerMonth: 21.75,
    workStart: '09:00',
    workEnd: '18:00',
    lunchEnabled: true,
    lunchStart: '12:00',
    lunchEnd: '13:00',
    workdays: [1, 2, 3, 4, 5],
    jpHoliday: true,       // 按日本法定假日休息
  },
  moyu: { date: '', sessions: [], activeStart: null },
  firstRunDone: false,
};

function isObj(v) { return v && typeof v === 'object' && !Array.isArray(v); }
function merge(base, patch) {
  const out = Array.isArray(base) ? base.slice() : { ...base };
  for (const k of Object.keys(patch || {})) {
    if (isObj(patch[k]) && isObj(base[k])) out[k] = merge(base[k], patch[k]);
    else out[k] = patch[k];
  }
  return out;
}

class Store {
  constructor(dir) {
    this.file = path.join(dir, 'naiwa-settings.json');
    let data = {};
    try { data = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch (_) { /* 首次运行 */ }
    this.data = merge(DEFAULTS, data);
    if (!FREQ_PRESETS[this.data.freq]) this.data.freq = 'normal';
    if (!this.data.voiceInit) { this.data.mute = true; this.data.voiceInit = true; }
  }
  get() { return this.data; }
  set(patch) {
    this.data = merge(this.data, patch);
    this.save();
    return this.data;
  }
  save() {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const tmp = this.file + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf8');
      fs.renameSync(tmp, this.file);
    } catch (e) { console.error('[naiwa] save settings failed', e); }
  }
}

module.exports = { Store, DEFAULTS, FREQ_PRESETS, merge };
