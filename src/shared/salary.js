/* 奶蛙桌宠 · 摸鱼工资计算（主进程 / 渲染进程 / 单元测试共用） */
(function (root, factory) {
  const JP = (typeof module === 'object' && module.exports) ? require('./jp') : root.NaiwaJP;
  const api = factory(JP);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NaiwaSalary = api;
})(typeof self !== 'undefined' ? self : this, function (JP) {
  const DAY = 86400000;

  function parseHM(s) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || '').trim());
    if (!m) return null;
    const h = +m[1], mi = +m[2];
    if (h > 23 || mi > 59) return null;
    return h * 60 + mi;
  }

  function atMinutes(baseDate, minutes) {
    const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate(), 0, 0, 0, 0);
    d.setMinutes(minutes);
    return d.getTime();
  }

  function overlap(a0, a1, b0, b1) {
    return Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
  }

  /** 某天开始的上班时间窗（支持跨零点的夜班），返回毫秒时间戳 */
  function windowFor(dayDate, cfg) {
    const s = parseHM(cfg.workStart), e = parseHM(cfg.workEnd);
    if (s == null || e == null || s === e) return null;
    const start = atMinutes(dayDate, s);
    let end = atMinutes(dayDate, e);
    if (end <= start) end += DAY;
    let lunch = null;
    if (cfg.lunchEnabled) {
      const ls = parseHM(cfg.lunchStart), le = parseHM(cfg.lunchEnd);
      if (ls != null && le != null && ls !== le) {
        let l0 = atMinutes(dayDate, ls);
        if (l0 < start) l0 += DAY;
        let l1 = atMinutes(dayDate, le);
        while (l1 <= l0) l1 += DAY;
        l0 = Math.max(l0, start); l1 = Math.min(l1, end);
        if (l1 > l0) lunch = [l0, l1];
      }
    }
    return { start, end, lunch };
  }

  /** [t0,t1] 中真正算工资的秒数（扣除午休） */
  function paidSeconds(win, t0, t1) {
    if (!win || t1 <= t0) return 0;
    let ms = overlap(t0, t1, win.start, win.end);
    if (win.lunch) ms -= overlap(t0, t1, win.lunch[0], win.lunch[1]);
    return Math.max(0, ms) / 1000;
  }

  function pickWindow(now, cfg) {
    const today = new Date(now);
    const yesterday = new Date(now - DAY);
    const wy = windowFor(yesterday, cfg);
    if (wy && now < wy.end) return { win: wy, day: yesterday }; // 夜班还没下班
    return { win: windowFor(today, cfg), day: today };
  }

  /** 开了「按日本法定假日休息」(cfg.jpHoliday，默认开) 时返回假日名，否则 null */
  function holidayOf(day, cfg) {
    if (!JP || cfg.jpHoliday === false) return null;
    return JP.holidayName(day);
  }
  function isWorkday(day, cfg) {
    if (holidayOf(day, cfg)) return false;
    const list = Array.isArray(cfg.workdays) ? cfg.workdays : [1, 2, 3, 4, 5];
    return list.includes(day.getDay());
  }

  /**
   * 计算今天的工资情况。
   * @param cfg {monthlySalary, workDaysPerMonth, workStart, workEnd, lunchEnabled, lunchStart, lunchEnd, workdays}
   * @param now 毫秒时间戳
   * @param moyu {sessions:[{start,end}], activeStart}
   */
  function compute(cfg, now, moyu) {
    now = typeof now === 'number' ? now : Date.now();
    const salary = Math.max(0, Number(cfg.monthlySalary) || 0);
    const days = Number(cfg.workDaysPerMonth) > 0 ? Number(cfg.workDaysPerMonth) : 21.75;
    const dailyWage = salary / days;
    const { win, day } = pickWindow(now, cfg);
    const out = {
      valid: !!win, workday: false, dailyWage, perSecond: 0, totalWorkSec: 0,
      workedSec: 0, remainingSec: 0, untilStartSec: 0, earned: 0, progress: 0,
      status: 'invalid', holiday: null, moyuSec: 0, moyuPaidSec: 0, moyuEarned: 0, moyuActive: false,
    };
    if (!win) return out;
    out.holiday = holidayOf(day, cfg);
    out.workday = isWorkday(day, cfg);
    out.totalWorkSec = paidSeconds(win, win.start, win.end);
    out.perSecond = out.totalWorkSec > 0 ? dailyWage / out.totalWorkSec : 0;

    // 摸鱼：总时长 + 落在带薪时间里的部分
    const sessions = (moyu && Array.isArray(moyu.sessions)) ? moyu.sessions.slice() : [];
    if (moyu && moyu.activeStart) { sessions.push({ start: moyu.activeStart, end: now }); out.moyuActive = true; }
    for (const s of sessions) {
      const a = Number(s.start), b = Number(s.end);
      if (!(b > a)) continue;
      out.moyuSec += (b - a) / 1000;
      out.moyuPaidSec += paidSeconds(win, a, b);
    }

    if (!out.workday) {
      out.status = 'off';
      return out;
    }
    out.workedSec = paidSeconds(win, win.start, Math.min(now, win.end));
    out.earned = out.perSecond * out.workedSec;
    out.progress = out.totalWorkSec > 0 ? out.workedSec / out.totalWorkSec : 0;
    out.moyuEarned = out.perSecond * out.moyuPaidSec;
    if (now < win.start) { out.status = 'before'; out.untilStartSec = (win.start - now) / 1000; out.remainingSec = (win.end - now) / 1000; }
    else if (now >= win.end) { out.status = 'after'; out.remainingSec = 0; }
    else {
      out.remainingSec = (win.end - now) / 1000;
      out.status = (win.lunch && now >= win.lunch[0] && now < win.lunch[1]) ? 'lunch' : 'working';
    }
    return out;
  }

  function fmtDuration(sec) {
    sec = Math.max(0, Math.floor(sec));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function fmtMoney(v, digits) {
    const d = digits == null ? 2 : digits;
    return (Number(v) || 0).toLocaleString('zh-CN', { minimumFractionDigits: d, maximumFractionDigits: d });
  }

  function dateKey(t) {
    const d = new Date(t);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  return { parseHM, compute, fmtDuration, fmtMoney, dateKey, paidSeconds, windowFor };
});
