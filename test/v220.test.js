// v2.2.0：系统感知——ICS 解析 / 时区 / 重复规则、会议提醒、剪贴板分类、CPU / 电量反应
process.env.TZ = 'Asia/Tokyo';   // 浮动时间（手动会议、没写时区的 ICS）按本机时区：测试固定成东京
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const ICS = require('../src/shared/ics');
const MT = require('../src/shared/meetings');
const iso = (ms) => new Date(ms).toISOString();
const cal = (...evs) => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//test//EN', ...evs.flatMap((e) => ['BEGIN:VEVENT', ...e, 'END:VEVENT']), 'END:VCALENDAR'].join('\r\n');
const Z = (s) => Date.parse(s);

test('ICS：折行、转义、VALARM 忽略、三种时间写法（UTC / TZID / 浮动）', () => {
  const t = cal(
    ['UID:u1', 'SUMMARY:季度复盘\\, 带\\;分号 和', '  折行', 'DTSTART:20261211T010000Z', 'DTEND:20261211T020000Z', 'BEGIN:VALARM', 'TRIGGER:-PT15M', 'SUMMARY:不是我', 'END:VALARM'],
    ['UID:u2', 'SUMMARY:东京站会', 'DTSTART;TZID=Asia/Tokyo:20261211T093000', 'DURATION:PT15M'],
    ['UID:u3', 'SUMMARY:浮动', 'DTSTART:20261211T140000'],
    ['UID:u4', 'SUMMARY:纽约', 'DTSTART;TZID="America/New_York":20261210T190000', 'DTEND;TZID="America/New_York":20261210T200000'],
  );
  const ev = ICS.parse(t);
  assert.equal(ev.length, 4);
  assert.equal(ev[0].title, '季度复盘, 带;分号 和 折行');
  const occ = ICS.expand(ev, Z('2026-12-10T00:00Z'), Z('2026-12-12T00:00Z'));
  const by = Object.fromEntries(occ.map((o) => [o.uid, o]));
  assert.equal(iso(by.u1.start), '2026-12-11T01:00:00.000Z');
  assert.equal(by.u1.end - by.u1.start, 3600000);
  assert.equal(iso(by.u2.start), '2026-12-11T00:30:00.000Z', '东京 9:30 = UTC 0:30');
  assert.equal(by.u2.end - by.u2.start, 15 * 60000);
  assert.equal(iso(by.u3.start), '2026-12-11T05:00:00.000Z', '浮动时间按本机（东京）');
  assert.equal(iso(by.u4.start), '2026-12-11T00:00:00.000Z', '纽约 19:00（冬令时 UTC-5）= 东京次日 9:00');
});

test('时区：Outlook 的 Windows 时区名、mozilla 前缀、认不出 → 本机；夏令时前后同一墙上时间', () => {
  assert.equal(ICS.resolveTz('Tokyo Standard Time'), 'Asia/Tokyo');
  assert.equal(ICS.resolveTz('Pacific Standard Time'), 'America/Los_Angeles');
  assert.equal(ICS.resolveTz('/mozilla.org/20050126_1/Europe/Berlin'), 'Europe/Berlin');
  assert.equal(ICS.resolveTz('Some Custom Zone'), null);
  // 洛杉矶每周一 10:00：3 月 8 日夏令时开始，UTC 时间从 18:00 变成 17:00
  const ev = ICS.parse(cal(['UID:w', 'SUMMARY:周会', 'DTSTART;TZID=Pacific Standard Time:20260302T100000', 'DTEND;TZID=Pacific Standard Time:20260302T103000', 'RRULE:FREQ=WEEKLY;BYDAY=MO;COUNT=3']));
  const o = ICS.expand(ev, Z('2026-03-01T00:00Z'), Z('2026-04-01T00:00Z')).map((x) => iso(x.start));
  assert.deepEqual(o, ['2026-03-02T18:00:00.000Z', '2026-03-09T17:00:00.000Z', '2026-03-16T17:00:00.000Z']);
  // 东京没有夏令时：往返一致
  const w = { y: 2026, mo: 12, d: 10, h: 13, mi: 29, s: 0 };
  assert.deepEqual(ICS.msToWall(ICS.wallToMs(w, 'Asia/Tokyo'), 'Asia/Tokyo'), w);
});

test('RRULE：DAILY+INTERVAL+UNTIL、WEEKLY 多天+EXDATE、MONTHLY 第 2 个周二 / 最后一个周五 / 31 号、YEARLY、COUNT', () => {
  const ex = (rule, start = '20261201T100000', extra = []) => ICS.expand(ICS.parse(cal(['UID:x', 'SUMMARY:x', `DTSTART;TZID=Asia/Tokyo:${start}`, `RRULE:${rule}`, ...extra])), Z('2026-11-30T00:00Z'), Z('2027-12-31T00:00Z')).map((o) => ICS.msToWall(o.start, 'Asia/Tokyo')).map((w) => `${w.y}-${w.mo}-${w.d}`);
  assert.deepEqual(ex('FREQ=DAILY;INTERVAL=3;UNTIL=20261212T000000Z'), ['2026-12-1', '2026-12-4', '2026-12-7', '2026-12-10']);
  assert.deepEqual(ex('FREQ=WEEKLY;BYDAY=TU,TH;COUNT=4', '20261201T100000', ['EXDATE;TZID=Asia/Tokyo:20261203T100000']), ['2026-12-1', '2026-12-8', '2026-12-10'], 'COUNT 算上被 EXDATE 去掉的那次');
  assert.deepEqual(ex('FREQ=MONTHLY;BYDAY=2TU;COUNT=3'), ['2026-12-8', '2027-1-12', '2027-2-9']);
  assert.deepEqual(ex('FREQ=MONTHLY;BYDAY=-1FR;COUNT=2'), ['2026-12-25', '2027-1-29']);
  assert.deepEqual(ex('FREQ=MONTHLY;COUNT=4', '20261231T100000').slice(0, 4), ['2026-12-31', '2027-1-31', '2027-3-31', '2027-5-31'], '小月没有 31 号就跳过');
  assert.deepEqual(ex('FREQ=YEARLY;COUNT=2', '20261215T100000'), ['2026-12-15', '2027-12-15']);
  assert.deepEqual(ex('FREQ=WEEKLY;INTERVAL=2;BYDAY=MO;COUNT=3', '20261207T100000'), ['2026-12-7', '2026-12-21', '2027-1-4']);
});

test('RRULE：很久以前开始、没有 COUNT 的每日会 → 直接跳到窗口附近；改期（RECURRENCE-ID）和单次取消', () => {
  const ev = ICS.parse(cal(
    ['UID:d', 'SUMMARY:早会', 'DTSTART;TZID=Asia/Tokyo:20150105T090000', 'DTEND;TZID=Asia/Tokyo:20150105T091500', 'RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR'],
    ['UID:d', 'SUMMARY:早会（改到下午）', 'RECURRENCE-ID;TZID=Asia/Tokyo:20261211T090000', 'DTSTART;TZID=Asia/Tokyo:20261211T150000', 'DTEND;TZID=Asia/Tokyo:20261211T151500'],
    ['UID:d', 'SUMMARY:早会', 'RECURRENCE-ID;TZID=Asia/Tokyo:20261214T090000', 'DTSTART;TZID=Asia/Tokyo:20261214T090000', 'STATUS:CANCELLED'],
    ['UID:c', 'SUMMARY:取消了', 'DTSTART:20261211T030000Z', 'STATUS:CANCELLED'],
  ));
  const t0 = Date.now();
  const occ = ICS.expand(ev, Z('2026-12-10T15:00Z'), Z('2026-12-15T15:00Z'));   // 东京 12/11 0:00 – 12/16 0:00
  assert.ok(Date.now() - t0 < 200, '展开要快');
  const s = occ.map((o) => `${ICS.msToWall(o.start, 'Asia/Tokyo').d}/${ICS.msToWall(o.start, 'Asia/Tokyo').h} ${o.title}`);
  assert.deepEqual(s, ['11/15 早会（改到下午）', '15/9 早会'], '11 号改到 15 点，14 号（周一）取消，12 / 13 是周末');
});

test('全天事件和取消的会不提醒；会议提醒：提前 N 分钟、只提一次、「等会儿」→ 开会前 1 分钟再叫、开会 2 分钟后不再补', () => {
  const ev = ICS.parse(cal(
    ['UID:h', 'SUMMARY:天皇诞生日', 'DTSTART;VALUE=DATE:20261211', 'DTEND;VALUE=DATE:20261212'],
    ['UID:m', 'SUMMARY:评审会', 'DTSTART;TZID=Asia/Tokyo:20261211T100000', 'DTEND;TZID=Asia/Tokyo:20261211T110000'],
  ));
  const start = Z('2026-12-11T01:00Z');
  const occ = ICS.expand(ev, start - 86400000, start + 86400000);
  assert.ok(occ.find((o) => o.uid === 'h').allDay);
  const st = MT.create(), lead = 5, MIN = 60000;
  assert.equal(MT.due(st, occ, start - 6 * MIN, lead).length, 0, '还早');
  const d = MT.due(st, occ, start - 5 * MIN, lead);
  assert.deepEqual(d.map((o) => o.title), ['评审会'], '全天事件不提醒');
  MT.markFired(st, d[0]);
  assert.equal(MT.due(st, occ, start - 4 * MIN, lead).length, 0, '只提一次');
  MT.snooze(st, d[0].key, d[0].start, start - 4 * MIN);
  assert.equal(MT.due(st, occ, start - 2 * MIN, lead).length, 0);
  assert.equal(MT.due(st, occ, start - 1 * MIN, lead).length, 1, '开会前 1 分钟再叫');
  const st2 = MT.create();
  assert.equal(MT.due(st2, occ, start + 1 * MIN, lead).length, 1, '被挡住了：开始后 2 分钟内补一句');
  assert.equal(MT.due(st2, occ, start + 2 * MIN, lead).length, 0);
  assert.equal(MT.fmtAt(start, start - 5 * MIN), '10:00');
  assert.equal(MT.fmtAt(start, start - 86400000), '12/11 10:00');
  assert.equal(MT.minsLeft(start, start - 4.2 * MIN), 5);
});

test('手动会议：本机时间 + 每天 / 工作日 / 每周；设置校验（提前分钟只认选项、webcal 换 https、非法链接丢掉）', () => {
  const cfg = MT.cfgOf({ meetings: { lead: 7, icsUrl: 'webcal://calendar.example.com/x/basic.ics', list: [
    { id: 'a', title: '和产品对需求', at: '2026-12-11T14:00', repeat: 'weekdays' }, { id: 'bad', title: 'x', at: '明天' },
  ] } });
  assert.equal(cfg.lead, 5);
  assert.equal(cfg.icsUrl, 'https://calendar.example.com/x/basic.ics');
  assert.equal(cfg.list.length, 1);
  assert.equal(MT.cfgOf({ meetings: { icsUrl: 'javascript:alert(1)' } }).icsUrl, '');
  const occ = ICS.expand(MT.manualToEvents(cfg.list), Z('2026-12-10T15:00Z'), Z('2026-12-17T15:00Z'));
  assert.deepEqual(occ.map((o) => new Date(o.start).getDate()), [11, 14, 15, 16, 17], '周五 + 下周一到周四');
  assert.equal(new Date(occ[0].start).getHours(), 14);
});
