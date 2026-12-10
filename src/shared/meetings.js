/* 奶蛙桌宠 · 2.2 F8：会议提醒（纯函数）。来源：面板里手动加的会议 + ICS 订阅（shared/ics.js 解析）。
 * 提前 lead 分钟提醒一次；点「等会儿」就在开会前 1 分钟再叫一次；会开始 GRACE 之后就不提了。
 * 全天事件不提醒（那是假期 / 生日，不是会）。 */
(function (root, factory) {
  const api = factory(typeof module === 'object' && module.exports ? require('./ics') : root.NaiwaIcs);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NaiwaMeetings = api;
})(typeof self !== 'undefined' ? self : this, function (ICS) {
  const MIN = 60000;
  const LEAD = [1, 3, 5, 10, 15, 30];
  const REPEAT = ['none', 'daily', 'weekdays', 'weekly'];
  const GRACE = 2 * MIN;           // 开始后 2 分钟内还没提醒到（比如被老板键挡着）就补一句
  const SNOOZE_BEFORE = 1 * MIN;   // 「等会儿」→ 开会前 1 分钟再叫
  const MAX_MANUAL = 50;

  function cfgOf(s) {
    const m = (s && s.meetings) || {};
    const lead = LEAD.includes(Number(m.lead)) ? Number(m.lead) : 5;
    const list = Array.isArray(m.list) ? m.list.filter(validManual).slice(0, MAX_MANUAL) : [];
    const url = typeof m.icsUrl === 'string' ? m.icsUrl.trim() : '';
    return { on: m.on !== false, lead, list, icsUrl: normUrl(url) };
  }
  function normUrl(u) {
    if (!u) return '';
    const x = u.replace(/^webcals?:\/\//i, 'https://');
    return /^https?:\/\/[^\s]+$/i.test(x) ? x : '';
  }
  /** 手动会议：{ id, title, at: 'YYYY-MM-DDTHH:mm'（本机时间）, repeat, dur(分钟) } */
  function validManual(x) {
    return !!(x && typeof x.title === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(String(x.at || '')));
  }
  function manualToEvents(list) {
    const out = [];
    for (const x of list || []) {
      if (!validManual(x)) continue;
      const [d, t] = x.at.split('T'); const [y, mo, dd] = d.split('-').map(Number); const [h, mi] = t.split(':').map(Number);
      const rep = REPEAT.includes(x.repeat) ? x.repeat : 'none';
      const rrule = rep === 'none' ? null : ICS.parseRrule(rep === 'daily' ? 'FREQ=DAILY' : rep === 'weekdays' ? 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR' : 'FREQ=WEEKLY');
      out.push({ uid: 'manual-' + (x.id || x.at), title: x.title.trim().slice(0, 60) || '会议', start: { w: { y, mo, d: dd, h, mi, s: 0 }, utc: false, allDay: false }, tz: null, durMs: (Number(x.dur) || 30) * MIN, rrule, exdates: [], recurrenceId: null, cancelled: false });
    }
    return out;
  }

  /** 提醒状态（只放内存）：fired: Map(key → 'done' | 下次再叫的时间) */
  function create() { return { fired: new Map() }; }

  /** 现在该提醒的会（按开始时间排）：occs 来自 ICS.expand */
  function due(st, occs, now, lead) {
    const out = [];
    for (const o of occs) {
      if (o.allDay) continue;
      if (now < o.start - lead * MIN || now >= o.start + GRACE) continue;
      const f = st.fired.get(o.key);
      if (f === 'done' || (typeof f === 'number' && now < f)) continue;
      out.push(o);
    }
    return out;
  }
  /** 提醒发出去了 → 先当作 done；用户点「等会儿」再改成开会前 1 分钟 */
  function markFired(st, o) { st.fired.set(o.key, 'done'); }
  function snooze(st, key, start, now) {
    const at = start - SNOOZE_BEFORE;
    if (at > now + 30000) st.fired.set(key, at); else st.fired.set(key, 'done');
  }
  /** 清掉早就过去的记录 */
  function prune(st, now) { for (const k of st.fired.keys()) { const s = Number(k.split('|').pop()); if (s && s < now - DAY_MS) st.fired.delete(k); } }
  const DAY_MS = 86400000;

  /** 给气泡用：「10:30」/「明天 10:30」；minsLeft：还有几分钟（已开始 = 0） */
  function fmtAt(start, now) {
    const d = new Date(start), n = new Date(now);
    const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    const sameDay = d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
    return sameDay ? hm : `${d.getMonth() + 1}/${d.getDate()} ${hm}`;
  }
  function minsLeft(start, now) { return Math.max(0, Math.ceil((start - now) / MIN)); }

  return { LEAD, REPEAT, GRACE, SNOOZE_BEFORE, MAX_MANUAL, cfgOf, normUrl, validManual, manualToEvents, create, due, markFired, snooze, prune, fmtAt, minsLeft };
});
