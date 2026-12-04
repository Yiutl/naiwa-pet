'use strict';
const test = require('node:test');
const assert = require('node:assert');
const JP = require('../src/shared/jp');
const Mode = require('../src/shared/mode');
const Salary = require('../src/shared/salary');
const Belly = require('../src/shared/belly');
const Outfit = require('../src/shared/outfit');
const fs = require('fs');

const cfg = { monthlySalary: 20000, workStart: '09:00', workEnd: '18:00', lunchEnabled: true, lunchStart: '12:00', lunchEnd: '13:00', workdays: [1, 2, 3, 4, 5], jpHoliday: true };
const T = (s) => new Date(s).getTime();   // 本地时间

// ---------- 假日 ----------
test('假日：固定日 / 快乐星期一 / 春秋分', () => {
  assert.strictEqual(JP.holidayName(new Date(2026, 0, 1)), '元日');
  assert.strictEqual(JP.holidayName(new Date(2026, 0, 12)), '成人の日');
  assert.strictEqual(JP.holidayName(new Date(2026, 6, 20)), '海の日');
  assert.strictEqual(JP.holidayName(new Date(2026, 2, 20)), '春分の日');
  assert.strictEqual(JP.holidayName(new Date(2026, 8, 23)), '秋分の日');
  assert.strictEqual(JP.holidayName(new Date(2026, 9, 12)), 'スポーツの日');
  assert.strictEqual(JP.holidayName(new Date(2026, 1, 23)), '天皇誕生日');
  assert.strictEqual(JP.holidayName(new Date(2026, 5, 1)), null);
});
test('假日：振替休日 / 国民の休日（与内阁府公布一致的几个年份）', () => {
  assert.strictEqual(JP.holidayName(new Date(2026, 4, 6)), '振替休日');   // 2026-05-03 是周日
  assert.strictEqual(JP.holidayName(new Date(2026, 8, 22)), '国民の休日'); // 敬老の日与秋分之间
  assert.strictEqual(JP.holidayName(new Date(2025, 1, 24)), '振替休日');
  assert.strictEqual(JP.holidayName(new Date(2025, 10, 24)), '振替休日');
  assert.strictEqual(JP.holidayName(new Date(2027, 2, 22)), '振替休日');
  assert.strictEqual(JP.holidayName(new Date(2029, 3, 30)), '振替休日');
  assert.strictEqual(JP.holidayName(new Date(2030, 4, 6)), '振替休日');
});
test('假日：2025–2030 每年 16 个基础假日 + 振替 / 国民の休日', () => {
  for (let y = 2025; y <= 2030; y++) {
    const m = JP.yearHolidays(y);
    const base = [...m.values()].filter((n) => n !== '振替休日' && n !== '国民の休日').length;
    assert.strictEqual(base, 16, String(y));
  }
});
test('假日：开关控制，关了就按普通工作日；假日当天是下班模式', () => {
  const t = T('2026-05-06T10:00:00');    // 周三，振替休日
  assert.strictEqual(Mode.detect(cfg, t, null).mode, 'off');
  assert.strictEqual(Mode.context(cfg, t, null).holiday, '振替休日');
  assert.strictEqual(Mode.detect({ ...cfg, jpHoliday: false }, t, null).mode, 'work');
  assert.strictEqual(Mode.context({ ...cfg, jpHoliday: false }, t, null).holiday, null);
  assert.strictEqual(Mode.detect(cfg, T('2026-05-07T10:00:00'), null).mode, 'work');
});
test('假日：夜班按“开工那一天”算——假日前一晚的夜班照上，假日当晚不上', () => {
  const night = { ...cfg, workStart: '22:00', workEnd: '06:00', lunchEnabled: false };
  // 2026-05-05(周二，こどもの日=假日) 22:00 开始的班：不上
  assert.strictEqual(Mode.detect(night, T('2026-05-05T23:00:00'), null).mode, 'off');
  // 5/6 是振替休日，凌晨 2 点属于 5/5 开的班 → 休息
  assert.strictEqual(Mode.detect(night, T('2026-05-06T02:00:00'), null).mode, 'off');
  // 5/7(周四) 凌晨 2 点属于 5/6 开的班（振替休日）→ 休息；5/7 22:00 开始 → 上班
  assert.strictEqual(Mode.detect(night, T('2026-05-07T02:00:00'), null).mode, 'off');
  assert.strictEqual(Mode.detect(night, T('2026-05-07T23:00:00'), null).mode, 'work');
  // 假日前夜 5/1(周五，非假日) 开的班，凌晨 5/2 是周六 → 上班按“开工日周五”
  assert.strictEqual(Mode.detect(night, T('2026-05-02T02:00:00'), null).mode, 'work');
});
test('假日：lines.json 里有假日台词，且只在假日触发', () => {
  const L = JSON.parse(fs.readFileSync(__dirname + '/../src/shared/lines.json', 'utf8'));
  const c = Mode.context(cfg, T('2026-05-06T10:00:00'), null);
  const r = Mode.pickLine(L, c, 'holiday', { rng: () => 0 });
  assert.match(r.text, /振替休日/);
  const c2 = Mode.context(cfg, T('2026-05-07T10:00:00'), null);
  assert.strictEqual(Mode.pickLine(L, c2, 'holiday'), null);
});

// ---------- 倒计时 ----------
test('倒计时：>30 分钟 none；≤30 last30；≤60 秒 final', () => {
  const at = (hms) => Mode.countdown(Mode.context(cfg, T('2026-12-02T' + hms), null));   // 周三
  assert.strictEqual(at('17:00:00').phase, 'none');
  assert.strictEqual(at('17:29:59').phase, 'none');
  const a = at('17:30:00'); assert.strictEqual(a.phase, 'last30'); assert.strictEqual(a.min, 30);
  assert.strictEqual(at('17:55:00').min, 5);
  assert.strictEqual(at('17:58:59').phase, 'last30');
  const f = at('17:59:30'); assert.strictEqual(f.phase, 'final'); assert.strictEqual(f.sec, 30);
  assert.strictEqual(at('17:59:59').sec, 1);
  assert.strictEqual(at('18:00:00').phase, 'none');
});
test('倒计时：越近越勤', () => {
  assert.ok(Mode.countdownGap(1700) > Mode.countdownGap(900));
  assert.ok(Mode.countdownGap(900) > Mode.countdownGap(400));
  assert.ok(Mode.countdownGap(400) > Mode.countdownGap(100));
});
test('倒计时：休息日 / 假日 / 午休 / 下班后 / 上班前 都没有', () => {
  const ph = (s) => Mode.countdown(Mode.context(cfg, T(s), null)).phase;
  assert.strictEqual(ph('2026-12-05T17:45:00'), 'none');   // 周六
  assert.strictEqual(ph('2026-05-06T17:45:00'), 'none');   // 假日
  assert.strictEqual(ph('2026-12-02T12:45:00'), 'none');   // 午休（离下班很远）
  assert.strictEqual(ph('2026-12-02T18:10:00'), 'none');
  assert.strictEqual(ph('2026-12-02T08:40:00'), 'none');
  assert.strictEqual(Mode.countdown(Mode.context({ ...cfg, jpHoliday: false }, T('2026-05-06T17:45:00'), null)).phase, 'last30');
});
test('倒计时：夜班按 6:00 下班，跨零点也对；摸鱼中同样倒计时', () => {
  const night = { ...cfg, workStart: '22:00', workEnd: '06:00', lunchEnabled: false };
  assert.strictEqual(Mode.countdown(Mode.context(night, T('2026-12-03T05:40:00'), null)).phase, 'last30');
  assert.strictEqual(Mode.countdown(Mode.context(night, T('2026-12-03T05:59:20'), null)).sec, 40);
  assert.strictEqual(Mode.countdown(Mode.context(night, T('2026-12-02T23:40:00'), null)).phase, 'none');
  const moyu = { sessions: [], activeStart: T('2026-12-02T17:00:00') };
  const c = Mode.context(cfg, T('2026-12-02T17:50:00'), moyu);
  assert.strictEqual(c.mode, 'moyu'); assert.strictEqual(Mode.countdown(c).phase, 'last30');
});
test('倒计时台词：有 countdown / final / zero 台词，变量能填', () => {
  const L = JSON.parse(fs.readFileSync(__dirname + '/../src/shared/lines.json', 'utf8'));
  const c = Mode.context(cfg, T('2026-12-02T17:50:00'), null);
  for (let i = 0; i < 20; i++) { const r = Mode.pickLine(L, c, 'countdown'); assert.ok(r && !/\{/.test(r.text), r && r.text); }
  assert.ok(Mode.pickLine(L, c, 'countdown:final')); assert.ok(Mode.pickLine(L, c, 'countdown:zero'));
});

// ---------- 肚子 ----------
test('肚子等级：个数和体积取较大的一档', () => {
  const MB = 1048576, GB = 1024 * MB;
  assert.strictEqual(Belly.level(0, 0), 0);
  assert.strictEqual(Belly.level(0, 5 * GB), 0);
  assert.strictEqual(Belly.level(1, 10 * 1024), 1);
  assert.strictEqual(Belly.level(9, 100 * MB), 1);
  assert.strictEqual(Belly.level(10, 100 * MB), 2);
  assert.strictEqual(Belly.level(3, 500 * MB), 2);
  assert.strictEqual(Belly.level(3, 4 * GB), 3);
  assert.strictEqual(Belly.level(60, 1 * MB), 3);
  assert.strictEqual(Belly.level(-5, 'x'), 0);
  for (let i = 1; i < 4; i++) assert.ok(Belly.SCALE[i] > Belly.SCALE[i - 1]);
});
test('肚子：体积格式 / 噎住阈值', () => {
  assert.strictEqual(Belly.fmtSize(512), '512 B');
  assert.strictEqual(Belly.fmtSize(1536), '2 KB');
  assert.strictEqual(Belly.fmtSize(5 * 1048576), '5.0 MB');
  assert.strictEqual(Belly.fmtSize(250 * 1048576), '250 MB');
  assert.strictEqual(Belly.fmtSize(1.5 * 1073741824), '1.5 GB');
  assert.strictEqual(Belly.CHOKE_BYTES, 100 * 1048576);
});
test('回收站桩：NAIWA_BIN 环境变量', () => {
  const Bin = require('../src/main/recyclebin');
  process.env.NAIWA_BIN = '12,3000000'; assert.deepStrictEqual(Bin.queryStub(), { count: 12, bytes: 3000000 }); delete process.env.NAIWA_BIN;
  assert.deepStrictEqual(Bin.parse('noise\n{"ok":true,"count":4,"bytes":99}\n'), { count: 4, bytes: 99 });
  assert.strictEqual(Bin.parse('{"ok":false}'), null);
});
test('肚子台词：撑满时点肚子有专门的台词；变量能填', () => {
  const L = JSON.parse(fs.readFileSync(__dirname + '/../src/shared/lines.json', 'utf8'));
  const c = Mode.context(cfg, T('2026-12-02T10:00:00'), null); c.belly = 3; c.count = 80;
  assert.ok(Mode.candidates(L, c, 'click').some((l) => /要吐了/.test(l.t)));
  c.belly = 0; assert.ok(!Mode.candidates(L, c, 'click').some((l) => /要吐了/.test(l.t)));
  c.size = '1.2 GB'; c.count = 7; assert.match(Mode.pickLine(L, c, 'eat:burp', { rng: () => 0 }).text, /已消化 1\.2 GB/);
});

// ---------- 衣柜 ----------
test('衣柜：按日期', () => {
  const d = (m, day) => Outfit.byDate(new Date(2026, m - 1, day));
  assert.strictEqual(d(12, 3), 'santa'); assert.strictEqual(d(12, 26), 'santa');
  assert.strictEqual(d(12, 28), 'newyear'); assert.strictEqual(d(1, 3), 'newyear'); assert.strictEqual(d(1, 8), null);
  assert.strictEqual(d(3, 25), 'sakura'); assert.strictEqual(d(4, 20), 'sakura'); assert.strictEqual(d(4, 21), null);
  assert.strictEqual(d(7, 15), 'straw'); assert.strictEqual(d(8, 31), 'straw'); assert.strictEqual(d(9, 1), null);
  assert.strictEqual(d(10, 31), 'halloween'); assert.strictEqual(d(10, 14), null);
  assert.strictEqual(d(5, 20), null);
});
test('衣柜：auto / none / 指定', () => {
  const x = new Date(2026, 11, 3);
  assert.strictEqual(Outfit.resolve('auto', x), 'santa');
  assert.strictEqual(Outfit.resolve(undefined, x), 'santa');
  assert.strictEqual(Outfit.resolve('none', x), null);
  assert.strictEqual(Outfit.resolve('straw', x), 'straw');
  assert.strictEqual(Outfit.resolve('bogus', new Date(2026, 4, 20)), null);
});
test('衣柜：每套衣服都有台词', () => {
  const L = JSON.parse(fs.readFileSync(__dirname + '/../src/shared/lines.json', 'utf8'));
  const c = Mode.context(cfg, T('2026-12-02T10:00:00'), null);
  for (const o of Outfit.OUTFITS) { c.outfit = o.id; assert.ok(Mode.pickLine(L, c, 'outfit'), o.id); }
  c.outfit = 'none'; assert.ok(Mode.pickLine(L, c, 'outfit'));
});
test('台词表总量 ≥ 200', () => {
  const L = JSON.parse(fs.readFileSync(__dirname + '/../src/shared/lines.json', 'utf8'));
  assert.ok(L.lines.length >= 200, String(L.lines.length));
});

// ---------- 透明度回归（1.3.0 在真机上：改透明度后奶蛙消失、再显示后拖不动）----------
test('透明度：clamp 永远在 [0.15,1]，0 / NaN / 脏数据当 1，命中看精灵 alpha 与透明度无关', () => {
  const O = require('../src/shared/opacity');
  assert.strictEqual(O.clamp(0.5), 0.5); assert.strictEqual(O.clamp(0.01), 0.15); assert.strictEqual(O.clamp(7), 1);
  for (const bad of [0, NaN, undefined, null, 'x', -1]) assert.strictEqual(O.clamp(bad), 1, String(bad));
  assert.strictEqual(O.clamp('0.4'), 0.4);
  assert.strictEqual(O.hit(255), true); assert.strictEqual(O.hit(10), false);
  // 即使透明度最低，命中判断用的仍是未缩放的 alpha
  assert.strictEqual(O.hit(255 * O.clamp(0.15) * 0 + 255), true);
});
test('透明度：渲染端不再用 CSS opacity（回归守卫）', () => {
  const js = fs.readFileSync(__dirname + '/../src/renderer/pet/pet.js', 'utf8');
  assert.ok(!/stage\.style\.opacity\s*=\s*String/.test(js));
  assert.ok(/NaiwaOpacity\.hit\(/.test(js));
});
