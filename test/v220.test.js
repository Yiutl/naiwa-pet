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

// ---------------- F9 剪贴板 ----------------
const S = require('../src/shared/sense');
test('剪贴板分类：链接 / 邮箱 / 数字 / 路径 / 代码 / 长文 / 图片；普通短句不反应', () => {
  const c = (text, image) => S.classify({ text, image });
  assert.equal(c('https://example.com/a?b=1'), 'url');
  assert.equal(c('  www.example.co.jp  '), 'url');
  assert.equal(c('看看这个 https://example.com'), null, '带字的不算纯链接');
  assert.equal(c('someone@example.com'), 'email');
  for (const n of ['12345', '3.14', '¥12,800', '1,234,567', '-42', '99%', '6.02e23', '3万']) assert.equal(c(n), 'number', n);
  assert.equal(c('C:\\Users\\me\\Desktop\\a.txt'), 'path');
  assert.equal(c('\\\\server\\share\\x'), 'path');
  assert.equal(c('/usr/local/bin'), 'path');
  assert.equal(c('function f(a) {\n  return a + 1;\n}'), 'code');
  assert.equal(c('const x = await fetch(url);\nif (x.ok) {\n  console.log(x);\n}'), 'code');
  assert.equal(c('def f(x):\n    return x * 2\n\nprint(f(3))'), 'code');
  assert.equal(c('<div class="a"><span>hi</span></div>'), 'code');
  assert.equal(c('SELECT * FROM t WHERE id = 1;'), 'code');
  assert.equal(c('今天天气不错；我们去吃饭吧。'), null, '一行中文带分号不是代码');
  assert.equal(c('啊'.repeat(400)), 'long');
  assert.equal(c('', true), 'image');
  assert.equal(c('  ', false), null);
  assert.equal(c('好的，收到'), null);
});

test('剪贴板：第一次只记基准；内容变了才反应；至少隔 1 分钟；同一类 5 分钟内不重复；指纹不含原文', () => {
  const st = S.clipWatch(), MIN = 60000;
  const fp = (t) => S.fingerprint(t, '');
  assert.equal(S.clipFeed(st, fp('https://a.example'), 'url', 0), null, '刚打开时剪贴板里的东西不算');
  assert.equal(S.clipFeed(st, fp('https://a.example'), 'url', 5000), null, '没变');
  assert.equal(S.clipFeed(st, fp('12345'), 'number', 10000), 'number');
  assert.equal(S.clipFeed(st, fp('https://b.example'), 'url', 20000), null, '1 分钟内不再说');
  assert.equal(S.clipFeed(st, fp('https://c.example'), 'url', 80000), 'url');
  assert.equal(S.clipFeed(st, fp('678'), 'number', 150000), null, '同一类 5 分钟内不重复');
  assert.equal(S.clipFeed(st, fp('9999'), 'number', 10000 + 5 * MIN + 1), 'number');
  const secret = 'my-password-is-hunter2';
  assert.ok(!S.fingerprint(secret).includes('hunter2'));
  assert.notEqual(S.fingerprint(secret), S.fingerprint(secret + '!'));
});

test('主进程剪贴板监听：默认关不读剪贴板；打开后只把类型发给奶蛙，不带内容；老板键 / 隐藏时不读', () => {
  const Sense = require('../src/main/sense');
  let reads = 0, text = 'https://first.example', quiet = false, sets = { sense: { cpu: false } };
  const sent = [];
  const clipboard = { availableFormats: () => ['text/plain'], readText: () => { reads++; return text; } };
  const mk = () => Sense.create({ settings: () => sets, nowMs: () => now, sendPet: (ch, d) => sent.push([ch, d]), quiet: () => quiet, clipboard });
  let now = 1e6;
  const a = mk(); a.start(); a._tickClip; // 默认关：start 不读
  assert.equal(reads, 0, '默认关');
  sets = { sense: { clipboard: true, cpu: false } };
  const b = mk(); b.start();
  const r0 = reads; assert.ok(r0 >= 1, '打开时先记基准');
  text = 'function a() {\n  return 1;\n}'; now += 120000; b._tickClip();
  assert.deepEqual(sent.pop(), ['pet:sense', { kind: 'clip', clip: 'code' }]);
  assert.ok(!JSON.stringify(sent).includes('return 1'));
  quiet = true; const r1 = reads; b._tickClip(); assert.equal(reads, r1, '老板键 / 隐藏时不读');
  sets = { sense: { clipboard: false, cpu: false } }; b.settingsChanged(); a.stop(); b.stop();
  const src = read('src/main/sense.js');
  assert.ok(!/console\.log\([^)]*text/.test(src), '不把剪贴板内容写进日志');
});

// ---------------- F11 CPU / 电量 ----------------
test('CPU：用 os.cpus 时间差算占用；连续 3 次 ≥85% 才「烫」，20 分钟内不重复；烫过后降到 40% 以下说「凉快了」', () => {
  const t = (u, i) => ({ times: { user: u, nice: 0, sys: 0, idle: i, irq: 0 } });
  assert.equal(Math.round(S.cpuUsage([t(0, 0), t(0, 0)], [t(90, 10), t(80, 20)])), 85);
  assert.equal(S.cpuUsage(null, [t(1, 1)]), null);
  const st = S.cpuWatch(), MIN = 60000;
  assert.equal(S.cpuFeed(st, 95, 0), null); assert.equal(S.cpuFeed(st, 95, 5000), null);
  assert.equal(S.cpuFeed(st, 95, 10000), 'cpuHot');
  for (let i = 0; i < 6; i++) assert.equal(S.cpuFeed(st, 99, 15000 + i * 5000), null, '20 分钟内不再烫');
  assert.equal(S.cpuFeed(st, 30, 60000), 'cpuCool');
  assert.equal(S.cpuFeed(st, 20, 65000), null);
  for (let i = 0; i < 3; i++) S.cpuFeed(st, 95, 21 * MIN + i * 5000);
  assert.equal(st.lastHot, 21 * MIN + 10000);
  const st2 = S.cpuWatch(); S.cpuFeed(st2, 95, 0); S.cpuFeed(st2, 60, 5000); assert.equal(S.cpuFeed(st2, 95, 10000), null, '中间掉下来就重新数');
  const src = read('src/main/sense.js');
  assert.ok(src.includes('os.cpus()') && src.includes('S.CPU.SAMPLE_MS'), '主进程 5 秒采一次 os.cpus');
});

test('电量：台式机（一直充电中 100%）永远不触发；笔记本 拔电 → 低电量 → 快没电 → 插电；插拔抖动 15 秒内只说一次', () => {
  const desk = S.batteryWatch();
  for (let i = 0; i < 50; i++) assert.equal(S.batteryFeed(desk, { level: 1, charging: true }, i * 60000), null);
  const odd = S.batteryWatch();   // 有的台式机报「没在充电、100%」且不变
  for (let i = 0; i < 20; i++) assert.equal(S.batteryFeed(odd, { level: 1, charging: false }, i * 60000), null);
  const st = S.batteryWatch(); let now = 0;
  assert.equal(S.batteryFeed(st, { level: 0.8, charging: true }, now), null);
  assert.equal(S.batteryFeed(st, { level: 0.8, charging: false }, now += 60000), 'unplug');
  assert.equal(S.batteryFeed(st, { level: 0.5, charging: false }, now += 60000), null);
  assert.equal(S.batteryFeed(st, { level: 0.19, charging: false }, now += 60000), 'low');
  assert.equal(S.batteryFeed(st, { level: 0.15, charging: false }, now += 60000), null, '低电量只说一次');
  assert.equal(S.batteryFeed(st, { level: 0.09, charging: false }, now += 60000), 'critical');
  assert.equal(S.batteryFeed(st, { level: 0.09, charging: true }, now += 60000), 'plug');
  assert.equal(S.batteryFeed(st, { level: 0.09, charging: false }, now += 3000), null, '刚插上就拔（抖动）');
  assert.equal(S.batteryFeed(st, { level: 0.09, charging: true }, now += 3000), null);
  const low = S.batteryWatch();
  assert.equal(S.batteryFeed(low, { level: 0.05, charging: false }, 0), 'critical', '一启动就快没电：直接说');
  assert.deepEqual(S.cfgOf({}), { cpu: true, battery: true, clipboard: false }, '剪贴板默认关');
});

// ---------------- F8 接进 T0 ----------------
test('会议提醒走 T0：到点发 pet:remind（带标题和时间）；老板键 / 人不在 / 来客人时先憋着；贴边只探头；「等会儿」开会前 1 分钟再叫', () => {
  const Timers = require('../src/main/timers');
  const MIN = 60000; let now = Date.parse('2026-12-11T00:55:00Z');
  const start = Date.parse('2026-12-11T01:00:00Z');
  const occ = [{ key: 'm|' + start, uid: 'm', title: '评审会', start, end: start + 30 * MIN, allDay: false }];
  const sent = []; let ctx = { hidden: false, stage: false, edge: false, working: true }, idle = 0, boss = false;
  const t = Timers.create({ settings: () => ({ meetings: { lead: 5 }, reminders: { water: { on: false }, sit: { on: false } } }), nowMs: () => now, sendPet: (ch, d) => sent.push([ch, d]), ctx: () => ctx, idleMs: () => idle, onChange() {}, meetings: { occurrences: () => occ } });
  t.setRenderer({ busy: false });
  t.setBoss(true); t.tick(); assert.equal(sent.length, 0, '老板键');
  t.setBoss(false); idle = 5 * MIN; t.tick(); assert.equal(sent.length, 0, '人不在');
  idle = 0; ctx = { ...ctx, stage: true }; t.tick(); assert.equal(sent.length, 0, '来客人');
  ctx = { ...ctx, stage: false, edge: true }; t.tick();
  assert.equal(sent.length, 1); assert.equal(sent[0][1].action, 'peek');
  assert.equal(sent[0][1].meeting.title, '评审会');
  sent.length = 0;
  const t2 = Timers.create({ settings: () => ({ meetings: { lead: 5 }, reminders: { water: { on: false }, sit: { on: false } } }), nowMs: () => now, sendPet: (ch, d) => sent.push([ch, d]), ctx: () => ({ hidden: false, stage: false, edge: false, working: false }), idleMs: () => 0, onChange() {}, meetings: { occurrences: () => occ } });
  t2.setRenderer({ busy: false }); t2.tick();
  const m = sent[0][1];
  assert.deepEqual(m.kinds, ['meeting']); assert.equal(m.action, 'fire', '下班时间也提醒会议');
  assert.equal(m.meeting.at, '10:00'); assert.equal(m.meeting.min, 5);
  now += MIN; t2.tick(); assert.equal(sent.length, 1, '只提一次');
  t2.ack('meeting', 'snooze', { key: m.meeting.key, start: m.meeting.start });
  now = start - 1 * MIN; t2.tick(); assert.equal(sent.length, 2, '开会前 1 分钟再叫');
  const t3 = Timers.create({ settings: () => ({ meetings: { on: false } }), nowMs: () => now, sendPet: (ch, d) => sent.push([ch, d]), ctx: () => ({}), idleMs: () => 0, onChange() {}, meetings: { occurrences: () => occ } });
  t3.setRenderer({}); const n = sent.length; t3.tick(); assert.equal(sent.length, n, '关掉就不提醒');
});

test('2.2 接线：台词齐全（会议台词都带标题和时间）、面板有会议 / 系统感知设置、订阅链接不进日志、默认值', () => {
  const L = JSON.parse(read('src/shared/lines.json')).lines;
  const trig = ['sense:cpuHot', 'sense:cpuCool', 'sense:unplug', 'sense:low', 'sense:critical', 'sense:plug', 'clip:url', 'clip:code', 'clip:number', 'clip:image', 'clip:long', 'clip:path', 'clip:email', 'remind:meeting', 'remind:meeting:now', 'remind:meeting:peek', 'remind:meeting:later', 'remind:meeting:done'];
  for (const tr of trig) assert.ok(L.filter((x) => x.on === tr).length >= 2, tr);
  for (const x of L.filter((y) => ['remind:meeting', 'remind:meeting:now', 'remind:meeting:peek'].includes(y.on))) assert.ok(x.t.includes('{title}') && x.t.includes('{at}'), x.t);
  const html = read('src/renderer/panel/index.html');
  for (const id of ['s-meet', 's-meet-lead', 'm-title', 'm-at', 'm-repeat', 'm-add', 'm-ics', 'm-up', 's-cpu', 's-batt', 's-clip']) assert.ok(html.includes(`id="${id}"`), id);
  const mm = read('src/main/meetings.js');
  assert.ok(!/console\.(log|warn)\([^)]*(icsUrl|c\.icsUrl|\burl\b|\bu\b)/.test(mm), '不打印订阅链接');
  const { DEFAULTS } = require('../src/main/store');
  assert.deepEqual(DEFAULTS.sense, { cpu: true, battery: true, clipboard: false });
  assert.equal(DEFAULTS.meetings.lead, 5);
  const Mode = require('../src/shared/mode');
  assert.equal(Mode.fill('「{title}」{at}，{min}分钟', { title: '周会', at: '10:00', min: 5 }), '「周会」10:00，5分钟');
  const pet = read('src/renderer/pet/pet.js');
  assert.ok(pet.includes('function hurry(') && pet.includes("createSense({"));
  assert.ok(read('src/renderer/pet/index.html').includes('shared/sense.js'));
});

test('电量：低电提示之后马上插上电，照样开心（插拔抖动只和上一次插拔比）', () => {
  const S = require('../src/shared/sense');
  const st = S.batteryWatch();
  S.batteryFeed(st, { level: 0.55, charging: true }, 0);
  assert.equal(S.batteryFeed(st, { level: 0.55, charging: false }, 20000), 'unplug');
  assert.equal(S.batteryFeed(st, { level: 0.18, charging: false }, 30000), 'low');
  assert.equal(S.batteryFeed(st, { level: 0.18, charging: true }, 38000), 'plug');
  assert.equal(S.batteryFeed(st, { level: 0.18, charging: false }, 40000), null, '2 秒内又拔掉：抖动不说');
});
