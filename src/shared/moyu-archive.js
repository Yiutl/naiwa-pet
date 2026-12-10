/* 奶蛙桌宠 · 2.1：摸鱼按日归档（以后的月度报告从这里取数）
 * 存档格式：settings.moyuArchive = { 'YYYY-MM-DD': { n 次数, sec 摸鱼秒数, paid 带薪摸鱼秒数, pay 摸到的钱（按当天时薪） } }
 * 只存本地，最多留 MAX_DAYS 天。 */
(function (root, factory) {
  const api = factory(root.NaiwaSalary || (typeof require === 'function' ? require('./salary') : null));
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NaiwaMoyuArchive = api;
})(typeof self !== 'undefined' ? self : this, function (Salary) {
  const MAX_DAYS = 400;
  function endOfDay(dateKey) { const [y, m, d] = dateKey.split('-').map(Number); return new Date(y, m - 1, d, 23, 59, 59, 999).getTime(); }
  /** 一天的摸鱼记录 → 摘要。没结束的那段按当天 24 点截断 */
  function summarize(cfg, moyu) {
    if (!moyu || !moyu.date) return null;
    const end = endOfDay(moyu.date);
    const sessions = (moyu.sessions || []).slice();
    if (moyu.activeStart) {   // 忘了点“摸完了”：截到下班时间（已经过了下班才开始的就截到 24 点）
      const [hh, mm] = String((cfg && cfg.workEnd) || '18:00').split(':').map(Number);
      const [y, m, d] = moyu.date.split('-').map(Number); const we = new Date(y, m - 1, d, hh || 0, mm || 0).getTime();
      sessions.push({ start: moyu.activeStart, end: moyu.activeStart < we ? we : Math.max(moyu.activeStart, end) });
    }
    if (!sessions.length) return null;
    const r = Salary.compute(cfg, end, { sessions });
    return { n: sessions.length, sec: Math.round(r.moyuSec), paid: Math.round(r.moyuPaidSec), pay: Math.round(r.perSecond * r.moyuPaidSec * 100) / 100 };
  }
  function record(archive, dateKey, entry) {
    const out = { ...(archive || {}) };
    if (entry) out[dateKey] = entry;
    const keys = Object.keys(out).sort();
    while (keys.length > MAX_DAYS) delete out[keys.shift()];
    return out;
  }
  /** 最近 n 天（含今天，按日期倒序），没摸的日子补 0 */
  function recent(archive, todayKey, n, today) {
    const [y, m, d] = todayKey.split('-').map(Number);
    const out = [];
    for (let i = 0; i < n; i++) {
      const t = new Date(y, m - 1, d - i);
      const k = Salary.dateKey(t.getTime());
      const e = i === 0 && today ? today : (archive && archive[k]);
      out.push({ date: k, n: e ? e.n : 0, sec: e ? e.sec : 0, pay: e ? e.pay : 0 });
    }
    return out;
  }
  /** 某个月合计（'YYYY-MM'） */
  function month(archive, ym, today, todayKey) {
    const t = { days: 0, n: 0, sec: 0, pay: 0 };
    const all = { ...(archive || {}) }; if (today && todayKey) all[todayKey] = today;
    for (const [k, e] of Object.entries(all)) if (k.startsWith(ym) && e && e.sec > 0) { t.days++; t.n += e.n; t.sec += e.sec; t.pay += e.pay; }
    t.pay = Math.round(t.pay * 100) / 100;
    return t;
  }
  return { MAX_DAYS, summarize, record, recent, month, endOfDay };
});
