/* 奶蛙桌宠 · 2.3 F13：月度摸鱼报告数据整理（纯函数，主进程 / 面板 / 单测共用）
 * 数据完全来自本机 settings（moyuArchive + 当天实时摸鱼 + stats + achievements + affection），不上传。 */
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const Salary = isNode ? require('./salary') : root.NaiwaSalary;
  const Ach = isNode ? require('./achievements') : root.NaiwaAchievements;
  const Aff = isNode ? require('./affection') : root.NaiwaAffection;
  const api = factory(Salary, Ach, Aff);
  if (isNode) module.exports = api;
  else root.NaiwaReport = api;
})(typeof self !== 'undefined' ? self : this, function (Salary, Ach, Aff) {
  function pad(n) { return String(n).padStart(2, '0'); }
  function ymOf(ms) { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; }
  function prevYm(ym) {
    const [y, m] = ym.split('-').map(Number);
    return m === 1 ? `${y - 1}-12` : `${y}-${pad(m - 1)}`;
  }
  function daysIn(y, m) { return new Date(y, m, 0).getDate(); }

  /** 可选月份列表（最新在前，最多 12 个；总是含当月，若有历史也列出上月和有数据的月） */
  function availableMonths(archive, nowMs) {
    const cur = ymOf(nowMs);
    const set = new Set([cur]);
    const d = new Date(nowMs);
    if (d.getDate() <= 7) set.add(prevYm(cur));
    for (const k of Object.keys(archive || {})) if (/^\d{4}-\d{2}-\d{2}$/.test(k)) set.add(k.slice(0, 7));
    return [...set].sort().reverse().slice(0, 12);
  }

  /** 月底提示目标月：每月最后 2 天提示本月；月初 1–3 号且上月有摸鱼记录时提示上月；其余返回 null */
  function monthEndTarget(archive, nowMs) {
    const d = new Date(nowMs), y = d.getFullYear(), m = d.getMonth() + 1, day = d.getDate();
    const cur = `${y}-${pad(m)}`;
    if (day >= daysIn(y, m) - 1) return cur;
    if (day <= 3) {
      const prev = prevYm(cur);
      const hasPrev = Object.keys(archive || {}).some((k) => k.startsWith(prev) && archive[k] && archive[k].sec > 0);
      if (hasPrev) return prev;
    }
    return null;
  }

  /** 累计带薪摸鱼秒数（全历史归档 + 今天实时，用于成就判定） */
  function totalMoyuSec(archive, todaySec = 0) {
    let s = Math.max(0, Number(todaySec) || 0);
    for (const e of Object.values(archive || {})) if (e && e.sec > 0) s += Number(e.paid != null ? e.paid : e.sec) || 0;
    return Math.round(s);
  }

  /** 按月度摸鱼占比 / 时长生成奶蛙抽象判词与评级 */
  function verdictOf(m) {
    const pct = m.moyuPct, sec = m.moyuSec, days = m.moyuDays;
    if (sec <= 0) return {
      grade: 'SSS·纯牛马',
      short: '一秒没摸',
      line: '一秒都没摸。奶蛙怀疑你是公司派来卧底的。下个月好歹歇两分钟行不行。',
    };
    if (sec < 3600 && pct < 5) return {
      grade: 'A·老实人',
      short: '克制摸鱼',
      line: '摸了一点，但摸得很克制。老板看了想给你发块小红花（不加薪那种）。',
    };
    if (pct < 15) return {
      grade: 'S·摸鱼健将',
      short: '张弛有度',
      line: '干活和摸鱼拿捏得刚刚好，奶蛙蹲在你工位旁边都替你安心。哟齁齁齁。',
    };
    if (pct < 30) return {
      grade: 'SS·带薪哲学家',
      short: '带薪发呆',
      line: `这一个月有 ${days} 天在带薪思考人生。公司没亏，是你太会算时间。`,
    };
    return {
      grade: 'EX·职业摸鱼人',
      short: '工牌挂鱼竿',
      line: '摸鱼时长快赶上奶蛙的午觉了。建议把工牌摘下来直接挂鱼竿上。',
    };
  }

  function tagsOf(m, st) {
    const out = [];
    if (m.moyuPay >= 1000) out.push('千元摸鱼户');
    else if (m.moyuPay >= 200) out.push('回本小能手');
    if (m.moyuDays >= 15) out.push('全勤摸鱼');
    if (st.pomos >= 5) out.push('番茄大户');
    if (st.feeds >= 20) out.push('头号饲养员');
    if (st.visits >= 5) out.push('社交悍蛙');
    if (st.exercises >= 3) out.push('自律了一点');
    if (st.eats >= 20) out.push('无情碎纸机');
    if (!out.length) out.push('平平无奇打工人');
    return out.slice(0, 4);
  }

  /** 生成某个月的完整报告数据（不改入参） */
  function build(settings, ym, nowMs, todayLive) {
    const s = settings || {};
    const sal = s.salary || {};
    const now = typeof nowMs === 'number' ? nowMs : Date.now();
    const targetYm = /^\d{4}-\d{2}$/.test(String(ym || '')) ? ym : ymOf(now);
    const [y, mo] = targetYm.split('-').map(Number);
    const totalDays = daysIn(y, mo);
    const todayKey = Salary ? Salary.dateKey(now) : ymOf(now) + '-' + pad(new Date(now).getDate());
    const isCurrentMonth = targetYm === todayKey.slice(0, 7);
    const maxDay = isCurrentMonth ? Math.min(totalDays, new Date(now).getDate()) : totalDays;

    // 合并归档与今天实时摸鱼
    const all = { ...(s.moyuArchive || {}) };
    if (isCurrentMonth && todayLive && todayLive.sec > 0) all[todayKey] = todayLive;

    // 估算该月（截至 maxDay）的应上班天数与带薪工时
    let workDays = 0, workSec = 0;
    for (let day = 1; day <= maxDay; day++) {
      const noon = new Date(y, mo - 1, day, 12, 0, 0, 0).getTime();
      if (Salary) {
        const r = Salary.compute(sal, noon, { sessions: [] });
        if (r.workday && r.totalWorkSec > 0) { workDays++; workSec += r.totalWorkSec; }
      } else {
        const dow = new Date(y, mo - 1, day).getDay();
        if (dow >= 1 && dow <= 5) { workDays++; workSec += 8 * 3600; }
      }
    }

    const daily = [];
    let moyuDays = 0, moyuCount = 0, moyuSec = 0, moyuPaidSec = 0, moyuPay = 0;
    let bestDay = null;
    for (let day = 1; day <= totalDays; day++) {
      const date = `${targetYm}-${pad(day)}`;
      const e = all[date];
      const sec = e && e.sec > 0 ? Math.round(e.sec) : 0;
      const paid = e && e.paid != null ? Math.round(e.paid) : sec;
      const pay = e && e.pay > 0 ? Number(e.pay) : 0;
      const n = e && e.n > 0 ? Math.round(e.n) : 0;
      daily.push({ day, date, sec, pay, n });
      if (sec > 0) {
        moyuDays++; moyuCount += n; moyuSec += sec; moyuPaidSec += paid; moyuPay += pay;
        if (!bestDay || sec > bestDay.sec) bestDay = { date, day, sec, pay: Math.round(pay * 100) / 100, n };
      }
    }
    moyuPay = Math.round(moyuPay * 100) / 100;
    const moyuPct = workSec > 0 ? Math.min(100, Math.round((moyuPaidSec / workSec) * 1000) / 10) : 0;

    const st = Ach ? Ach.stats(s.stats) : (s.stats || {});
    const achMap = s.achievements || {};
    const achTotal = Ach ? Ach.LIST.length : 0;
    const achUnlocked = Ach ? Ach.LIST.filter((a) => achMap[a.id]).length : Object.keys(achMap).length;
    const affVal = Math.round((s.affection && s.affection.value) ?? 40);
    const affLabel = Aff && Aff.tier ? Aff.tier(affVal).label : (affVal >= 80 ? '铁哥们' : affVal >= 50 ? '熟了' : '普通交情');

    const core = {
      ym: targetYm, year: y, month: mo, daysInMonth: totalDays, isCurrentMonth,
      title: `${y}年${mo}月 · 奶蛙摸鱼月报`,
      workDays, workSec: Math.round(workSec),
      moyuDays, moyuCount, moyuSec, moyuPaidSec, moyuPay, moyuPct,
      bestDay, daily,
      stats: st,
      affection: { value: affVal, label: affLabel },
      achUnlocked, achTotal,
    };
    const v = verdictOf(core);
    return { ...core, grade: v.grade, short: v.short, verdict: v.line, tags: tagsOf(core, st) };
  }

  return { ymOf, prevYm, availableMonths, monthEndTarget, totalMoyuSec, verdictOf, build };
});
