const test = require('node:test');
const assert = require('node:assert');
const S = require('../src/shared/salary.js');

const base = { monthlySalary: 21750, workDaysPerMonth: 21.75, workStart: '09:00', workEnd: '18:00',
  lunchEnabled: true, lunchStart: '12:00', lunchEnd: '13:00', workdays: [1, 2, 3, 4, 5] };
const at = (h, m = 0, s = 0) => new Date(2026, 11, 2, h, m, s).getTime(); // 2026-12-02 周三
const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

test('日薪 = 月薪 / 计薪天数', () => {
  const r = S.compute(base, at(10), {});
  close(r.dailyWage, 1000);
  assert.strictEqual(r.totalWorkSec, 8 * 3600);
  close(r.perSecond, 1000 / 28800);
});

test('上班前：0 元，距离上班倒计时', () => {
  const r = S.compute(base, at(8, 30), {});
  assert.strictEqual(r.status, 'before');
  close(r.earned, 0);
  assert.strictEqual(r.untilStartSec, 1800);
});

test('上午 10:30 已赚 1.5 小时', () => {
  const r = S.compute(base, at(10, 30), {});
  assert.strictEqual(r.status, 'working');
  close(r.earned, 1000 * 1.5 / 8);
  assert.strictEqual(r.remainingSec, 7.5 * 3600);
});

test('午休期间工资不涨', () => {
  const a = S.compute(base, at(12, 10), {}), b = S.compute(base, at(12, 50), {});
  assert.strictEqual(a.status, 'lunch');
  close(a.earned, b.earned);
  close(a.earned, 1000 * 3 / 8);
});

test('关闭午休：按 9 小时算', () => {
  const r = S.compute({ ...base, lunchEnabled: false }, at(13), {});
  assert.strictEqual(r.totalWorkSec, 9 * 3600);
  close(r.earned, 1000 * 4 / 9);
});

test('下班后赚满一天', () => {
  const r = S.compute(base, at(20), {});
  assert.strictEqual(r.status, 'after');
  close(r.earned, 1000);
  close(r.progress, 1);
});

test('周末不计薪', () => {
  const sat = new Date(2026, 11, 5, 11).getTime();
  const r = S.compute(base, sat, {});
  assert.strictEqual(r.status, 'off');
  close(r.earned, 0);
});

test('摸鱼：只按带薪时间算钱，午休摸鱼不算', () => {
  const moyu = { sessions: [{ start: at(11, 30), end: at(12, 30) }], activeStart: at(14) };
  const r = S.compute(base, at(14, 30), moyu);
  assert.strictEqual(r.moyuSec, 3600 + 1800);
  assert.strictEqual(r.moyuPaidSec, 1800 + 1800);
  close(r.moyuEarned, 1000 / 28800 * 3600);
  assert.ok(r.moyuActive);
});

test('夜班跨零点', () => {
  const cfg = { ...base, workStart: '22:00', workEnd: '06:00', lunchEnabled: false, workdays: [0,1,2,3,4,5,6] };
  const r = S.compute(cfg, at(2), {}); // 12/2 02:00 属于 12/1 的夜班
  assert.strictEqual(r.status, 'working');
  close(r.earned, 1000 * 4 / 8);
  assert.strictEqual(r.remainingSec, 4 * 3600);
});

test('非法输入不会崩', () => {
  const r = S.compute({ ...base, workStart: 'abc' }, at(10), {});
  assert.strictEqual(r.valid, false);
  const z = S.compute({ ...base, monthlySalary: '' }, at(10), {});
  close(z.earned, 0);
});

test('格式化', () => {
  assert.strictEqual(S.fmtDuration(3725), '1:02:05');
  assert.strictEqual(S.fmtMoney(1234.5), '1,234.50');
  assert.strictEqual(S.dateKey(at(1)), '2026-12-02');
});
