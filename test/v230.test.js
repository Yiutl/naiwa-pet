process.env.TZ = 'Asia/Tokyo';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const Report = require('../src/shared/report');
const Meetings = require('../src/main/meetings');
const SenseMain = require('../src/main/sense');

test('F13 月报：有归档 + 当天实时摸鱼时的汇总、峰值天、占比和评级', () => {
  const settings = {
    salary: { monthlySalary: 20000, workDaysPerMonth: 20, workStart: '09:00', workEnd: '18:00', lunchEnabled: true, lunchStart: '12:00', lunchEnd: '13:00', workdays: [1, 2, 3, 4, 5], jpHoliday: false },
    moyuArchive: {
      '2026-12-01': { n: 2, sec: 1800, paid: 1800, pay: 62.5 },
      '2026-12-10': { n: 4, sec: 7200, paid: 7200, pay: 250 },
      '2026-11-28': { n: 1, sec: 900, paid: 900, pay: 30 },
    },
    stats: { feeds: 25, pomos: 6, visits: 8, exercises: 4 },
    achievements: { first_feed: 1, pomo_1: 1 },
    affection: { value: 78 },
  };
  const now = new Date(2026, 11, 24, 15, 0, 0).getTime();
  const r = Report.build(settings, '2026-12', now, { n: 1, sec: 3600, paid: 3600, pay: 125 });
  assert.equal(r.ym, '2026-12');
  assert.equal(r.moyuDays, 3);
  assert.equal(r.moyuCount, 7);
  assert.equal(r.moyuSec, 12600);
  assert.equal(r.moyuPay, 437.5);
  assert.equal(r.bestDay.date, '2026-12-10');
  assert.equal(r.daily.length, 31);
  assert.ok(r.workDays >= 17 && r.workDays <= 19, '截至 12/24 的工作日数量');
  assert.ok(r.moyuPct > 0 && r.moyuPct < 100);
  assert.ok(r.grade && r.verdict);
  assert.equal(r.achUnlocked, 2);
  assert.ok(r.tags.includes('头号饲养员'));
  assert.ok(r.tags.includes('番茄大户'));
});

test('F13 月报：一秒没摸给纯牛马判词；重度摸鱼给 EX 判词', () => {
  const base = { salary: { monthlySalary: 10000, workDaysPerMonth: 21.75, workStart: '09:00', workEnd: '18:00', lunchEnabled: true, lunchStart: '12:00', lunchEnd: '13:00', workdays: [1, 2, 3, 4, 5], jpHoliday: false }, moyuArchive: {} };
  const now = new Date(2026, 11, 10, 15, 0, 0).getTime();
  const zero = Report.build(base, '2026-12', now);
  assert.equal(zero.moyuSec, 0);
  assert.match(zero.grade, /纯牛马/);

  const heavy = Report.build({ ...base, moyuArchive: { '2026-12-01': { n: 5, sec: 28800, paid: 28800, pay: 500 }, '2026-12-02': { n: 5, sec: 28800, paid: 28800, pay: 500 }, '2026-12-03': { n: 5, sec: 28800, paid: 28800, pay: 500 }, '2026-12-04': { n: 5, sec: 28800, paid: 28800, pay: 500 } } }, '2026-12', now);
  assert.match(heavy.grade, /EX/);
});

test('F13 月底触发判断：最后两天提示本月，月初三天且上月有记录提示上月，月中不提示', () => {
  const arch = { '2026-11-20': { n: 1, sec: 600, paid: 600, pay: 10 } };
  assert.equal(Report.monthEndTarget(arch, new Date(2026, 11, 15).getTime()), null);
  assert.equal(Report.monthEndTarget(arch, new Date(2026, 11, 30).getTime()), '2026-12');
  assert.equal(Report.monthEndTarget(arch, new Date(2026, 11, 31).getTime()), '2026-12');
  assert.equal(Report.monthEndTarget(arch, new Date(2026, 11, 2).getTime()), '2026-11');
  assert.equal(Report.monthEndTarget({}, new Date(2026, 11, 2).getTime()), null);
});

test('2.2 小修：ICS 报错翻译成易懂中文', () => {
  assert.equal(Meetings.friendlyError({ name: 'AbortError' }), '连接超时了');
  assert.match(Meetings.friendlyError(new Error('net::ERR_CONNECTION_CLOSED')), /连不上/);
  assert.match(Meetings.friendlyError(new Error('net::ERR_NAME_NOT_RESOLVED')), /找不到这个网址/);
  assert.match(Meetings.friendlyError(new Error('net::ERR_CERT_AUTHORITY_INVALID')), /证书/);
  assert.match(Meetings.friendlyError(new Error('HTTP 403')), /没有权限/);
  assert.match(Meetings.friendlyError(new Error('HTTP 404')), /404/);
  assert.equal(Meetings.friendlyError(new Error('这个链接不是日历（.ics）')), '这个链接不是日历（.ics）');
});

test('2.2 小修：连续复制两张不同的图片能分别触发（受冷却约束），不存原图', () => {
  let now = 1000, imgBytes = Buffer.alloc(256, 1);
  const sent = [];
  const cb = {
    availableFormats: () => ['image/png'],
    readText: () => '',
    readImage: () => ({ isEmpty: () => false, getSize: () => ({ width: 100, height: 100 }), toBitmap: () => imgBytes }),
  };
  const s = SenseMain.create({ settings: () => ({ sense: { cpu: false, clipboard: true } }), nowMs: () => now, sendPet: (ch, d) => sent.push([ch, d]), quiet: () => false, clipboard: cb });
  s.start(); // 基准：第一张图
  assert.equal(sent.length, 0);
  // 2 分钟后换成第二张不同像素的图
  now += 2 * 60000;
  imgBytes = Buffer.alloc(256, 2);
  s._tickClip();
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0], ['pet:sense', { kind: 'clip', clip: 'image' }]);
  // 再过 6 分钟换成第三张图：也应触发
  now += 6 * 60000;
  imgBytes = Buffer.alloc(256, 3);
  s._tickClip();
  assert.equal(sent.length, 2);
  s.stop();
});

test('F15 语音：默认静音；老配置 mute:false 升级后一次性迁为静音，用户手动打开后持久保留', () => {
  const fs = require('fs'), os = require('os'), path = require('path');
  const { Store, DEFAULTS } = require('../src/main/store');
  assert.equal(DEFAULTS.mute, true);

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'naiwa-v23-'));
  try {
    // 模拟 2.2 老配置（mute: false，无 voiceInit）
    fs.writeFileSync(path.join(dir, 'naiwa-settings.json'), JSON.stringify({ mute: false }), 'utf8');
    const st1 = new Store(dir);
    assert.equal(st1.get().mute, true, '升级首次应自动静音，避免突然出声');
    assert.equal(st1.get().voiceInit, true);
    // 用户主动打开语音
    st1.set({ mute: false, voiceInit: true });
    const st2 = new Store(dir);
    assert.equal(st2.get().mute, false, '用户打开后重启应保留');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }

  // 4 段合成音频都存在且很小（总共 < 32KB）
  let total = 0;
  for (const name of ['laugh.ogg', 'happy.ogg', 'eat.ogg', 'hurry.ogg']) {
    const f = path.join(__dirname, '..', 'src', 'renderer', 'pet', 'audio', name);
    assert.ok(fs.existsSync(f), '缺少音频 ' + name);
    const sz = fs.statSync(f).size;
    assert.ok(sz > 500 && sz < 16000, `${name} 体积异常: ${sz}`);
    total += sz;
  }
  assert.ok(total < 32000, '总音效体积应 <32KB');
});

test('2.3 成就扩充：共 36 个，覆盖会议 / CPU / 电量 / 剪贴板 / 月报 / 语音 / 摸鱼时长 / 百日 / 磕到了', () => {
  const Ach = require('../src/shared/achievements');
  assert.equal(Ach.LIST.length, 36);
  let st = Ach.stats({});
  st = Ach.bump(st, 'meeting', 1000);
  st = Ach.bump(st, 'cpuHot', 1000);
  st = Ach.bump(st, 'battLow', 1000);
  st = Ach.bump(st, 'clip', 1000);
  st = Ach.bump(st, 'report', 1000);
  st = Ach.bump(st, 'voice', 1000);
  st = Ach.bump(st, 'intimate', 1000, 5);
  st.days = 100;
  const got = Ach.check(st, { affection: 50, moyuSec: 36000 }, {});
  for (const id of ['meet_1', 'cpu_1', 'batt_low', 'clip_1', 'report_1', 'voice_1', 'intimate_5', 'days_100', 'moyu_1h', 'moyu_10h']) {
    assert.ok(got.includes(id), '应解锁成就 ' + id);
  }
});

test('2.3 接线检查：面板 / 预加载 / 主进程 / 渲染进程均无漏接', () => {
  const fs = require('fs'), path = require('path');
  const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
  assert.match(read('src/renderer/panel/index.html'), /shared\/report\.js/);
  assert.match(read('src/renderer/panel/index.html'), /report-draw\.js/);
  assert.match(read('src/renderer/panel/index.html'), /id="s-voice"/);
  assert.match(read('src/renderer/panel/index.html'), /id="repOpenBtn"/);
  assert.match(read('src/main/preload-panel.js'), /reportSave/);
  assert.match(read('src/main/preload-panel.js'), /voiceTest/);
  assert.match(read('src/main/preload-pet.js'), /voicePlayed/);
  assert.match(read('src/renderer/pet/pet.js'), /createVoice/);
  assert.match(read('src/renderer/pet/visits.js'), /L\.dir = dir; L\.targets\[o\.cid\] = t/);
});
