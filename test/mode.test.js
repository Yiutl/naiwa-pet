const test = require('node:test');
const assert = require('node:assert');
const Mode = require('../src/shared/mode');
const TABLE = require('../src/shared/lines.json');

const CFG = { monthlySalary: 21750, workDaysPerMonth: 21.75, workStart: '09:00', workEnd: '18:00', lunchEnabled: true, lunchStart: '12:00', lunchEnd: '13:00', workdays: [1, 2, 3, 4, 5] };
const NIGHT = { ...CFG, workStart: '22:00', workEnd: '06:00', lunchEnabled: true, lunchStart: '02:00', lunchEnd: '02:30' };
// 2026-12-02 是周三
const at = (d, hm) => { const [h, m] = hm.split(':').map(Number); return new Date(2026, 11, d, h, m, 0).getTime(); };
const noMoyu = { sessions: [], activeStart: null };

test('上班 / 摸鱼 / 下班 基本判断', () => {
  assert.strictEqual(Mode.detect(CFG, at(2, '10:00'), noMoyu).mode, 'work');
  assert.strictEqual(Mode.detect(CFG, at(2, '10:00'), { sessions: [], activeStart: at(2, '09:50') }).mode, 'moyu');
  assert.strictEqual(Mode.detect(CFG, at(2, '08:00'), noMoyu).mode, 'off');
  assert.strictEqual(Mode.detect(CFG, at(2, '08:00'), noMoyu).status, 'before');
  assert.strictEqual(Mode.detect(CFG, at(2, '19:00'), noMoyu).mode, 'off');
  assert.strictEqual(Mode.detect(CFG, at(2, '18:00'), noMoyu).status, 'after');
  assert.strictEqual(Mode.detect(CFG, at(2, '17:59'), noMoyu).mode, 'work');
});
test('午休算下班模式（就算开着摸鱼）', () => {
  const r = Mode.detect(CFG, at(2, '12:30'), { sessions: [], activeStart: at(2, '11:50') });
  assert.strictEqual(r.mode, 'off'); assert.strictEqual(r.status, 'lunch');
  assert.strictEqual(Mode.detect(CFG, at(2, '13:00'), noMoyu).mode, 'work');
});
test('非工作日 = 下班模式，摸鱼开关也不算', () => {
  assert.strictEqual(Mode.detect(CFG, at(5, '10:00'), noMoyu).mode, 'off');       // 周六
  assert.strictEqual(Mode.detect(CFG, at(6, '10:00'), { sessions: [], activeStart: at(6, '09:00') }).mode, 'off'); // 周日
  assert.strictEqual(Mode.detect({ ...CFG, workdays: [0, 6] }, at(6, '10:00'), noMoyu).mode, 'work');
});
test('夜班跨零点', () => {
  assert.strictEqual(Mode.detect(NIGHT, at(2, '23:00'), noMoyu).mode, 'work');
  assert.strictEqual(Mode.detect(NIGHT, at(3, '01:00'), noMoyu).mode, 'work');      // 周四凌晨，属于周三的班
  assert.strictEqual(Mode.detect(NIGHT, at(3, '02:10'), noMoyu).status, 'lunch');
  assert.strictEqual(Mode.detect(NIGHT, at(3, '07:00'), noMoyu).mode, 'off');
  // 周五晚上的班延续到周六早上：周六 03:00 仍然在上班
  assert.strictEqual(Mode.detect(NIGHT, at(5, '03:00'), noMoyu).mode, 'work');
  // 周六晚上不开班
  assert.strictEqual(Mode.detect(NIGHT, at(5, '23:00'), noMoyu).mode, 'off');
});
test('一天分段', () => {
  const p = (hm) => Mode.dayPart(new Date(at(2, hm)));
  assert.deepStrictEqual(['02:00', '06:30', '10:00', '12:10', '15:00', '18:30', '21:00', '23:30'].map(p), ['深夜', '早上', '上午', '午饭', '下午', '傍晚', '晚上', '深夜']);
});
test('情境变量', () => {
  const c = Mode.context(CFG, at(2, '17:40'), { sessions: [{ start: at(2, '10:00'), end: at(2, '10:30') }], activeStart: null });
  assert.strictEqual(c.mode, 'work'); assert.strictEqual(Math.round(c.leftMin), 20);
  assert.strictEqual(Math.round(c.moyuMin), 30);
  assert.ok(c.earned > 900 && c.earned < 1000, c.earned);
  assert.strictEqual(c.dow, 3); assert.strictEqual(c.weekend, false);
});

test('台词表：至少 80 句，字段合法', () => {
  assert.ok(TABLE.lines.length >= 80, TABLE.lines.length);
  for (const l of TABLE.lines) {
    assert.ok(typeof l.t === 'string' && l.t.length > 0);
    for (const k of ['leftMin', 'pct', 'moyuMin', 'hour', 'earned', 'untilStartMin']) if (l[k]) assert.ok(Array.isArray(l[k]) && l[k].length === 2, l.t);
  }
  const ctx = Mode.context(CFG, at(2, '10:00'), noMoyu);
  for (const l of TABLE.lines) assert.ok(!/\{\w+\}/.test(Mode.fill(l.t, ctx)), '未替换的变量: ' + l.t);
});
test('台词按条件挑选', () => {
  const rng = () => 0.5;
  const pickAll = (ctx, trig) => Mode.candidates(TABLE, ctx, trig).map((l) => l.t);
  const fri = Mode.context(CFG, at(4, '15:30'), noMoyu);  // 周五下午
  assert.ok(pickAll(fri, 'idle').includes('周五下午，心已经下班了。'));
  assert.ok(!pickAll(fri, 'idle').some((t) => t.startsWith('嘘。在摸')));
  const mon = Mode.context(CFG, at(7, '10:00'), noMoyu);
  assert.ok(pickAll(mon, 'idle').includes('周一。不想说话。'));
  assert.ok(!pickAll(mon, 'idle').includes('周五。坚持住。'));
  const near = Mode.context(CFG, at(2, '17:55'), noMoyu);
  assert.ok(pickAll(near, 'idle').includes('倒数。别接新活。'));
  const moyu = Mode.context(CFG, at(2, '11:00'), { sessions: [], activeStart: at(2, '09:00') });
  const ml = pickAll(moyu, 'idle');
  assert.ok(ml.includes('{moyu}了。这已经是带薪休假。') && !ml.includes('刚开摸。别慌。'));
  assert.ok(!ml.includes('上班。'));
  const night = Mode.context(CFG, at(2, '01:30'), noMoyu);
  assert.strictEqual(night.mode, 'off');
  assert.ok(pickAll(night, 'idle').includes('熬夜会变成奶蛙。'));
  const sat = Mode.context(CFG, at(5, '15:00'), noMoyu);
  assert.ok(pickAll(sat, 'idle').includes('{week}。不认识老板。'));
  assert.strictEqual(Mode.pickLine(TABLE, sat, 'idle', { rng: () => 0 }).text.includes('{'), false);
  const lunch = Mode.context(CFG, at(2, '12:20'), noMoyu);
  assert.ok(pickAll(lunch, 'idle').includes('午休。饭呢。'));
  assert.ok(pickAll(Mode.context(CFG, at(2, '18:00'), noMoyu), 'enter:off').includes('下班！！哟齁齁齁'));
  assert.ok(Mode.pickLine(TABLE, fri, 'click', { rng }));
  assert.strictEqual(Mode.pickLine(TABLE, fri, 'no-such-trigger', { rng }), null);
});
test('台词：模板变量替换', () => {
  const c = Mode.context(CFG, at(2, '10:30'), { sessions: [], activeStart: at(2, '10:00') });
  assert.strictEqual(Mode.fill('赚了¥{earned}，摸了{moyu}，还剩{left}', c), '赚了¥187.50，摸了30分钟，还剩7小时30分');
  assert.strictEqual(Mode.fill('{time} {week} {unknown}', c), '10:30 周三 {unknown}');
});
test('台词：不重复最近说过的', () => {
  const c = Mode.context(CFG, at(2, '10:00'), noMoyu);
  const all = Mode.candidates(TABLE, c, 'click').map((l) => l.t);
  const recent = all.slice(0, all.length - 1);
  for (let i = 0; i < 20; i++) assert.strictEqual(Mode.pickLine(TABLE, c, 'click', { recent }).raw, all[all.length - 1]);
});
test('条件越具体越容易被选中', () => {
  const table = { lines: [{ t: 'a', mode: 'work' }, { t: 'b', mode: 'work', dow: 3, part: '上午' }] };
  const c = Mode.context(CFG, at(2, '10:00'), noMoyu);
  let b = 0; for (let i = 0; i < 1000; i++) if (Mode.pickLine(table, c, 'idle', { rng: () => i / 1000 }).raw === 'b') b++;
  assert.ok(b > 600, b);
});

test('休息计时', () => {
  assert.strictEqual(Mode.restDue(0, 4 * 60000, 5), false);
  assert.strictEqual(Mode.restDue(0, 5 * 60000, 5), true);
  assert.strictEqual(Mode.restDue(0, 999 * 60000, 0), false);    // 关闭
  const r = Mode.createRest(0);
  assert.strictEqual(r.tick(60000, 1, false), 'rest');
  assert.strictEqual(r.resting, true);
  assert.strictEqual(r.tick(120000, 1, false), null);              // 只触发一次
  assert.strictEqual(r.wake(130000), true);
  assert.strictEqual(r.tick(150000, 1, false), null);
  r.poke(170000);
  assert.strictEqual(r.tick(220000, 1, false), null);
  assert.strictEqual(r.tick(230000, 1, true), null);               // 忙着（拖拽/吃文件）不睡
  assert.strictEqual(r.tick(230001, 1, false), 'rest');
  const r3 = Mode.createRest(0);
  assert.strictEqual(r3.tick(179999, 3, false), null);
  assert.strictEqual(r3.tick(180000, 3, false), 'rest');
  assert.strictEqual(r3.wake(190000), true); assert.strictEqual(r3.wake(190001), false);
});
test('每个模式的动作权重都能用', () => {
  for (const m of ['work', 'moyu', 'off']) assert.ok(Object.keys(Mode.WEIGHTS[m]).length >= 8);
  assert.ok(Mode.WEIGHTS.moyu.shh > Mode.WEIGHTS.work.shh || !Mode.WEIGHTS.work.shh);
  assert.ok(Mode.WEIGHTS.off.runFall > (Mode.WEIGHTS.work.runFall || 0));
});
