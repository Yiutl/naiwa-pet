/* 奶蛙桌宠 · 2.2 F8：ICS（iCalendar）解析 + 重复规则展开（纯函数，主进程用，测试直接跑）
 * 支持：折行、转义、VEVENT（忽略 VALARM / VTIMEZONE 内容）、DTSTART / DTEND / DURATION、
 *   时间三种写法：UTC（…Z）、带 TZID（IANA 名，或 Outlook 的 Windows 时区名）、浮动时间（按本机时区）；全天事件（VALUE=DATE）。
 *   RRULE：FREQ=DAILY/WEEKLY/MONTHLY/YEARLY，INTERVAL，COUNT，UNTIL，BYDAY（含 2MO / -1FR），BYMONTHDAY，BYMONTH，WKST。
 *   EXDATE、RECURRENCE-ID（改期 / 单次取消）、STATUS:CANCELLED。
 * 重复按事件自己的时区在「墙上时间」里展开，再换成 UTC 毫秒（跨夏令时也对）。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NaiwaIcs = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const DAY = 86400000;
  const WD = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  // Outlook 发布的日历常用 Windows 时区名（只列常见的；认不出就按本机时区）
  const WIN_TZ = {
    'Tokyo Standard Time': 'Asia/Tokyo', 'Korea Standard Time': 'Asia/Seoul', 'China Standard Time': 'Asia/Shanghai',
    'Taipei Standard Time': 'Asia/Taipei', 'Singapore Standard Time': 'Asia/Singapore', 'India Standard Time': 'Asia/Kolkata',
    'SE Asia Standard Time': 'Asia/Bangkok', 'AUS Eastern Standard Time': 'Australia/Sydney', 'New Zealand Standard Time': 'Pacific/Auckland',
    'GMT Standard Time': 'Europe/London', 'Greenwich Standard Time': 'Atlantic/Reykjavik', 'W. Europe Standard Time': 'Europe/Berlin',
    'Romance Standard Time': 'Europe/Paris', 'Central Europe Standard Time': 'Europe/Budapest', 'Central European Standard Time': 'Europe/Warsaw',
    'E. Europe Standard Time': 'Europe/Chisinau', 'FLE Standard Time': 'Europe/Kiev', 'Russian Standard Time': 'Europe/Moscow',
    'Eastern Standard Time': 'America/New_York', 'Central Standard Time': 'America/Chicago', 'Mountain Standard Time': 'America/Denver',
    'Pacific Standard Time': 'America/Los_Angeles', 'US Mountain Standard Time': 'America/Phoenix', 'Alaskan Standard Time': 'America/Anchorage',
    'Hawaiian Standard Time': 'Pacific/Honolulu', 'Atlantic Standard Time': 'America/Halifax', 'E. South America Standard Time': 'America/Sao_Paulo',
    'UTC': 'UTC', 'Coordinated Universal Time': 'UTC',
  };

  // ---------- 时区 ----------
  const fmtCache = new Map();
  function validTz(tz) {
    if (!tz) return false;
    if (fmtCache.has(tz)) return true;
    try {
      fmtCache.set(tz, new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }));
      return true;
    } catch (_) { return false; }
  }
  /** TZID → IANA 名；认不出返回 null（= 浮动时间，按本机时区） */
  function resolveTz(tzid) {
    if (!tzid) return null;
    let t = String(tzid).replace(/^"|"$/g, '').trim();
    if (WIN_TZ[t]) return WIN_TZ[t];
    if (validTz(t)) return t;
    const m = /([A-Za-z_]+\/[A-Za-z_+\-]+(?:\/[A-Za-z_+\-]+)?)$/.exec(t);   // "/mozilla.org/20050126_1/Europe/Berlin" 之类
    if (m && validTz(m[1])) return m[1];
    const g = /^(?:GMT|UTC)\s*([+-])(\d{1,2})(?::?(\d{2}))?$/i.exec(t);   // "GMT+09:00"
    if (g && !g[3]) { const n = Number(g[2]); const etc = `Etc/GMT${g[1] === '+' ? '-' : '+'}${n}`; if (validTz(etc)) return etc; }
    return null;
  }
  /** 某个 UTC 时刻在 tz 里比 UTC 快多少毫秒 */
  function tzOffset(ms, tz) {
    if (!validTz(tz)) return 0;
    const p = {}; for (const x of fmtCache.get(tz).formatToParts(new Date(ms))) p[x.type] = x.value;
    const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
    return asUtc - Math.floor(ms / 1000) * 1000;
  }
  /** 墙上时间 w = {y,mo,d,h,mi,s}（mo 从 1 开始）→ UTC 毫秒。utc：写的就是 UTC；tz：IANA；都没有：本机时区 */
  function wallToMs(w, tz, utc) {
    if (utc) return Date.UTC(w.y, w.mo - 1, w.d, w.h || 0, w.mi || 0, w.s || 0);
    if (!tz) return new Date(w.y, w.mo - 1, w.d, w.h || 0, w.mi || 0, w.s || 0).getTime();
    const guess = Date.UTC(w.y, w.mo - 1, w.d, w.h || 0, w.mi || 0, w.s || 0);
    let t = guess - tzOffset(guess, tz);
    const o2 = tzOffset(t, tz);
    if (guess - o2 !== t) { const t2 = guess - o2; if (tzOffset(t2, tz) === o2) t = t2; }   // 夏令时边界再校一次
    return t;
  }
  /** UTC 毫秒 → 某时区的墙上时间 */
  function msToWall(ms, tz, utc) {
    let d;
    if (utc) d = new Date(ms);
    else if (!tz) { const x = new Date(ms); return { y: x.getFullYear(), mo: x.getMonth() + 1, d: x.getDate(), h: x.getHours(), mi: x.getMinutes(), s: x.getSeconds() }; }
    else d = new Date(ms + tzOffset(ms, tz));
    return { y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes(), s: d.getUTCSeconds() };
  }

  // ---------- 解析 ----------
  function unescapeText(v) { return String(v).replace(/\\([\\;,nN])/g, (_m, c) => (c === 'n' || c === 'N' ? '\n' : c)); }
  function parseLine(line) {
    // NAME;P1=V1;P2="a:b":VALUE —— 冒号可能出现在带引号的参数里
    let i = 0, inQ = false;
    for (; i < line.length; i++) { const c = line[i]; if (c === '"') inQ = !inQ; else if (c === ':' && !inQ) break; }
    const head = line.slice(0, i), value = line.slice(i + 1);
    const parts = []; let cur = ''; inQ = false;
    for (const c of head) { if (c === '"') inQ = !inQ; if (c === ';' && !inQ) { parts.push(cur); cur = ''; } else cur += c; }
    parts.push(cur);
    const params = {};
    for (const p of parts.slice(1)) { const k = p.indexOf('='); if (k > 0) params[p.slice(0, k).toUpperCase()] = p.slice(k + 1).replace(/^"|"$/g, ''); }
    return { name: parts[0].toUpperCase(), params, value };
  }
  /** "20261210T093000Z" / "20261210T093000" / "20261210" → { w, utc, allDay } */
  function parseDateVal(v, params) {
    const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(String(v).trim());
    if (!m) return null;
    const allDay = !m[4] || (params && params.VALUE === 'DATE');
    return { w: { y: +m[1], mo: +m[2], d: +m[3], h: allDay ? 0 : +m[4], mi: allDay ? 0 : +m[5], s: allDay ? 0 : +(m[6] || 0) }, utc: !!m[7], allDay };
  }
  function parseDuration(v) {
    const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(String(v).trim());
    if (!m) return null;
    const ms = ((+m[2] || 0) * 7 * DAY) + ((+m[3] || 0) * DAY) + ((+m[4] || 0) * 3600000) + ((+m[5] || 0) * 60000) + ((+m[6] || 0) * 1000);
    return m[1] === '-' ? -ms : ms;
  }
  function parseRrule(v) {
    const r = { freq: null, interval: 1, count: null, until: null, byday: [], bymonthday: [], bymonth: [], wkst: 1 };
    for (const kv of String(v).split(';')) {
      const [k, val] = kv.split('='); if (!val) continue;
      const K = k.toUpperCase();
      if (K === 'FREQ') r.freq = val.toUpperCase();
      else if (K === 'INTERVAL') r.interval = Math.max(1, parseInt(val, 10) || 1);
      else if (K === 'COUNT') r.count = Math.max(1, parseInt(val, 10) || 1);
      else if (K === 'UNTIL') r.until = parseDateVal(val, {});
      else if (K === 'BYDAY') r.byday = val.split(',').map((x) => { const m = /^([+-]?\d{1,2})?(SU|MO|TU|WE|TH|FR|SA)$/i.exec(x.trim()); return m ? { n: m[1] ? parseInt(m[1], 10) : 0, wd: WD.indexOf(m[2].toUpperCase()) } : null; }).filter(Boolean);
      else if (K === 'BYMONTHDAY') r.bymonthday = val.split(',').map((x) => parseInt(x, 10)).filter((x) => x && Math.abs(x) <= 31);
      else if (K === 'BYMONTH') r.bymonth = val.split(',').map((x) => parseInt(x, 10)).filter((x) => x >= 1 && x <= 12);
      else if (K === 'WKST') { const i = WD.indexOf(val.toUpperCase()); if (i >= 0) r.wkst = i; }
    }
    return ['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'].includes(r.freq) ? r : null;
  }

  /** ICS 文本 → 事件列表 [{ uid, title, start:{w,utc,allDay}, tz, durMs, rrule, exdates:[ms], recurrenceId:ms|null, cancelled }] */
  function parse(text) {
    const raw = String(text || '').replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
    const events = []; let ev = null, depth = 0;
    for (const line of raw) {
      if (!line) continue;
      const up = line.toUpperCase();
      if (up === 'BEGIN:VEVENT') { ev = { props: [] }; depth = 0; continue; }
      if (!ev) continue;
      if (up.startsWith('BEGIN:')) { depth++; continue; }   // VALARM 之类
      if (up.startsWith('END:')) { if (depth) { depth--; continue; } if (up === 'END:VEVENT') { const e = build(ev.props); if (e) events.push(e); ev = null; } continue; }
      if (depth) continue;
      ev.props.push(parseLine(line));
    }
    return events;
  }
  function build(props) {
    const get = (n) => props.find((p) => p.name === n);
    const ds = get('DTSTART'); if (!ds) return null;
    const start = parseDateVal(ds.value, ds.params); if (!start) return null;
    const tz = start.utc ? null : resolveTz(ds.params.TZID);
    const s0 = wallToMs(start.w, tz, start.utc);
    let durMs = start.allDay ? DAY : 0;
    const de = get('DTEND'), du = get('DURATION');
    if (de) { const e = parseDateVal(de.value, de.params); if (e) durMs = wallToMs(e.w, e.utc ? null : resolveTz(de.params.TZID) || tz, e.utc) - s0; }
    else if (du) { const d = parseDuration(du.value); if (d != null) durMs = d; }
    const exdates = [];
    for (const p of props.filter((x) => x.name === 'EXDATE')) {
      const ptz = resolveTz(p.params.TZID) || tz;
      for (const v of p.value.split(',')) { const d = parseDateVal(v, p.params); if (d) exdates.push(wallToMs(d.w, d.utc ? null : ptz, d.utc)); }
    }
    const rid = get('RECURRENCE-ID');
    let recurrenceId = null;
    if (rid) { const d = parseDateVal(rid.value, rid.params); if (d) recurrenceId = wallToMs(d.w, d.utc ? null : resolveTz(rid.params.TZID) || tz, d.utc); }
    const rr = get('RRULE');
    const sum = get('SUMMARY'), st = get('STATUS'), uid = get('UID');
    return {
      uid: uid ? uid.value : 'ev-' + s0, title: sum ? unescapeText(sum.value).trim() : '', start, tz, durMs: Math.max(0, durMs),
      rrule: rr ? parseRrule(rr.value) : null, exdates, recurrenceId, cancelled: !!(st && /CANCELLED/i.test(st.value)),
    };
  }

  // ---------- 重复展开 ----------
  const dnum = (y, mo, d) => Date.UTC(y, mo - 1, d) / DAY;            // 日期 → 天序号（只做日期运算）
  const fromD = (n) => { const x = new Date(n * DAY); return { y: x.getUTCFullYear(), mo: x.getUTCMonth() + 1, d: x.getUTCDate() }; };
  const wday = (n) => ((n % 7) + 4 + 7) % 7;                            // 1970-01-01 是周四
  const dim = (y, mo) => new Date(Date.UTC(y, mo, 0)).getUTCDate();
  /** 某月里符合 BYDAY（含序号）的日子 */
  function monthByDay(y, mo, byday) {
    const n = dim(y, mo), out = [];
    for (const b of byday) {
      const days = []; for (let d = 1; d <= n; d++) if (wday(dnum(y, mo, d)) === b.wd) days.push(d);
      if (!b.n) out.push(...days);
      else { const d = b.n > 0 ? days[b.n - 1] : days[days.length + b.n]; if (d) out.push(d); }
    }
    return out;
  }
  function monthDays(y, mo, r, d0) {
    let days;
    if (r.bymonthday.length) { const n = dim(y, mo); days = r.bymonthday.map((x) => (x > 0 ? x : n + 1 + x)).filter((x) => x >= 1 && x <= n); if (r.byday.length) { const ok = new Set(monthByDay(y, mo, r.byday)); days = days.filter((x) => ok.has(x)); } }
    else if (r.byday.length) days = monthByDay(y, mo, r.byday);
    else days = d0 <= dim(y, mo) ? [d0] : [];                           // 31 号在小月里跳过（RFC 5545 的做法）
    return [...new Set(days)].sort((a, b) => a - b);
  }
  /**
   * 一个事件在 [from, to) 里的所有发生（只到开始时间落在窗口里的；也带上开始前已开始、还没结束的）。
   * 返回 [{ start, end }]（UTC 毫秒），EXDATE 已去掉。MAX 保护：最多算 MAX_ITER 个候选。
   */
  const MAX_ITER = 20000;
  function expandOne(ev, from, to) {
    const { w } = ev.start, tz = ev.tz, utc = ev.start.utc;
    const toMs = (dn, t) => { const dd = fromD(dn); return wallToMs({ ...dd, h: t.h, mi: t.mi, s: t.s }, tz, utc); };
    const s0 = wallToMs(w, tz, utc);
    const ex = new Set(ev.exdates);
    const out = [];
    const push = (ms) => { if (!ex.has(ms) && ms + Math.max(ev.durMs, 1) > from && ms < to) out.push({ start: ms, end: ms + ev.durMs }); };
    const r = ev.rrule;
    if (!r) { push(s0); return out; }
    const untilMs = r.until ? wallToMs(r.until.w, r.until.utc ? null : tz, r.until.utc) + (r.until.allDay ? DAY - 1 : 0) : Infinity;
    const d0 = dnum(w.y, w.mo, w.d);
    let n = 0, iter = 0;
    const emit = (dn) => {                                                // 返回 false = 停
      if (dn < d0) return true;
      const ms = toMs(dn, w);
      if (ms > untilMs) return false;
      n++; if (r.count && n > r.count) return false;
      if (ms - ev.durMs >= to) return false;
      push(ms); return true;
    };
    const lead = ev.durMs + DAY * 2;                                       // 往前多看一点（时区差 + 跨天的会）
    if (r.freq === 'DAILY') {
      let k = 0;
      if (!r.count) k = Math.max(0, Math.floor((Math.floor((from - lead) / DAY) - d0) / r.interval));   // 没有 COUNT：直接跳到窗口附近
      for (; iter++ < MAX_ITER; k++) {
        const dn = d0 + k * r.interval;
        if (r.bymonth.length && !r.bymonth.includes(fromD(dn).mo)) { if (toMs(dn, w) >= to) break; continue; }
        if (r.byday.length && !r.byday.some((b) => b.wd === wday(dn))) { if (toMs(dn, w) >= to) break; continue; }
        if (!emit(dn)) break;
      }
    } else if (r.freq === 'WEEKLY') {
      const days = r.byday.length ? r.byday.map((b) => b.wd) : [wday(d0)];
      const wk0 = d0 - ((wday(d0) - r.wkst + 7) % 7);                     // DTSTART 所在周的第一天
      let k = 0;
      if (!r.count) k = Math.max(0, Math.floor((Math.floor((from - lead) / DAY) - wk0) / (7 * r.interval)));
      const order = days.map((wd) => (wd - r.wkst + 7) % 7).sort((a, b) => a - b);
      outer: for (; iter < MAX_ITER; k++) {
        const ws = wk0 + k * 7 * r.interval;
        for (const off of order) { iter++; if (!emit(ws + off)) break outer; }
      }
    } else if (r.freq === 'MONTHLY') {
      let k = 0;
      if (!r.count) { const f = msToWall(from - lead, tz, utc); k = Math.max(0, Math.floor(((f.y - w.y) * 12 + (f.mo - w.mo)) / r.interval)); }
      outer: for (; iter < MAX_ITER; k++) {
        const mm = (w.mo - 1) + k * r.interval, y = w.y + Math.floor(mm / 12), mo = (mm % 12) + 1;
        if (r.bymonth.length && !r.bymonth.includes(mo)) { iter++; if (Date.UTC(y, mo - 1, 1) - DAY * 2 > to) break; continue; }
        const ds = monthDays(y, mo, r, w.d);
        if (!ds.length) { iter++; if (Date.UTC(y, mo - 1, 1) - DAY * 2 > to) break; continue; }
        for (const d of ds) { iter++; if (!emit(dnum(y, mo, d))) break outer; }
      }
    } else if (r.freq === 'YEARLY') {
      let k = 0;
      if (!r.count) { const f = msToWall(from - lead, tz, utc); k = Math.max(0, Math.floor((f.y - w.y) / r.interval)); }
      outer: for (; iter < MAX_ITER; k++) {
        const y = w.y + k * r.interval;
        const months = r.bymonth.length ? r.bymonth : [w.mo];
        let any = false;
        for (const mo of months) {
          const rr = (r.byday.length || r.bymonthday.length) ? r : { ...r, byday: [], bymonthday: [] };
          for (const d of monthDays(y, mo, rr, w.d)) { any = true; iter++; if (!emit(dnum(y, mo, d))) break outer; }
        }
        if (!any) iter++;
        if (Date.UTC(y, 0, 1) - DAY * 2 > to) break;
      }
    }
    return out;
  }
  /**
   * 所有事件 → [from, to) 里的发生，按开始时间排序。
   * 返回 [{ key, uid, title, start, end, allDay }]。改期（RECURRENCE-ID）替换原来那次；取消的去掉。
   */
  function expand(events, from, to) {
    const overrides = new Map();   // uid → Map(原时间 → 改后的事件)
    for (const e of events) if (e.recurrenceId != null) { if (!overrides.has(e.uid)) overrides.set(e.uid, new Map()); overrides.get(e.uid).set(e.recurrenceId, e); }
    const out = [];
    for (const e of events) {
      if (e.recurrenceId != null || e.cancelled) continue;
      const ov = overrides.get(e.uid);
      for (const o of expandOne(e, from - (e.durMs || 0), to)) {   // 改期前的原时间可能在窗口外：放宽一点
        const x = ov && ov.get(o.start);
        if (x) continue;                                             // 这一次被改了 / 取消了：由下面的覆盖项负责
        if (o.start + Math.max(e.durMs, 1) > from && o.start < to) out.push({ key: e.uid + '|' + o.start, uid: e.uid, title: e.title, start: o.start, end: o.end, allDay: e.start.allDay });
      }
    }
    for (const [uid, m] of overrides) for (const x of m.values()) {
      if (x.cancelled) continue;
      const s = wallToMs(x.start.w, x.tz, x.start.utc);
      if (s + Math.max(x.durMs, 1) > from && s < to) out.push({ key: uid + '|' + s, uid, title: x.title, start: s, end: s + x.durMs, allDay: x.start.allDay });
    }
    return out.sort((a, b) => a.start - b.start);
  }

  return { parse, expand, expandOne, resolveTz, wallToMs, msToWall, tzOffset, parseRrule, parseDuration, parseDateVal, WIN_TZ };
});
