/* 奶蛙桌宠 · 日本法定假日（算法生成，含春分/秋分、振替休日、国民の休日；有效范围 1990–2099） */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NaiwaJP = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const pad = (n) => String(n).padStart(2, '0');
  const key = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
  /** 第 n 个星期 w（0=周日）在 y 年 m 月的日期 */
  function nthDow(y, m, n, w) {
    const first = new Date(y, m - 1, 1).getDay();
    return 1 + ((w - first + 7) % 7) + (n - 1) * 7;
  }
  // 春分 / 秋分（国立天文台公式，1980–2099）
  function equinox(y, spring) {
    const base = spring ? 20.8431 : 23.2488;
    return Math.floor(base + 0.242194 * (y - 1980) - Math.floor((y - 1980) / 4));
  }

  /** 某年的全部假日 Map<'YYYY-MM-DD', 名称>（含振替与国民の休日） */
  function yearHolidays(y) {
    const h = new Map();
    const add = (m, d, name) => h.set(key(y, m, d), name);
    add(1, 1, '元日');
    add(1, nthDow(y, 1, 2, 1), '成人の日');
    add(2, 11, '建国記念の日');
    if (y >= 2020) add(2, 23, '天皇誕生日');
    add(3, equinox(y, true), '春分の日');
    add(4, 29, '昭和の日');
    add(5, 3, '憲法記念日');
    add(5, 4, 'みどりの日');
    add(5, 5, 'こどもの日');
    add(7, nthDow(y, 7, 3, 1), '海の日');
    if (y >= 2016) add(8, 11, '山の日');
    add(9, nthDow(y, 9, 3, 1), '敬老の日');
    add(9, equinox(y, false), '秋分の日');
    add(10, nthDow(y, 10, 2, 1), 'スポーツの日');
    add(11, 3, '文化の日');
    add(11, 23, '勤労感謝の日');
    // 国民の休日：前后都是假日的平日（周日除外，周日会走振替）
    const keys = [...h.keys()];
    for (const k of keys) {
      const d = new Date(k + 'T00:00:00');
      const n = new Date(d.getTime() + 2 * 86400000);
      const mid = new Date(d.getTime() + 86400000);
      if (n.getFullYear() === y && h.has(key(n.getFullYear(), n.getMonth() + 1, n.getDate())) && !h.has(key(mid.getFullYear(), mid.getMonth() + 1, mid.getDate())) && mid.getDay() !== 0 && mid.getDay() !== 6) {
        h.set(key(mid.getFullYear(), mid.getMonth() + 1, mid.getDate()), '国民の休日');
      }
    }
    // 振替休日：假日落在周日 → 之后第一个非假日（同年内；跨年的 1/1 不会碰到周日后移到次年）
    for (const k of [...h.keys()].sort()) {
      const d = new Date(k + 'T00:00:00');
      if (d.getDay() !== 0 || h.get(k) === '振替休日') continue;
      let t = new Date(d.getTime() + 86400000);
      while (h.has(key(t.getFullYear(), t.getMonth() + 1, t.getDate()))) t = new Date(t.getTime() + 86400000);
      h.set(key(t.getFullYear(), t.getMonth() + 1, t.getDate()), '振替休日');
    }
    return h;
  }
  const cache = {};
  function holidayName(date) {
    const d = date instanceof Date ? date : new Date(date);
    const y = d.getFullYear();
    if (y < 1990 || y > 2099) return null;
    const m = cache[y] || (cache[y] = yearHolidays(y));
    return m.get(key(y, d.getMonth() + 1, d.getDate())) || null;
  }
  const isHoliday = (date) => !!holidayName(date);
  /** 台词里用的称呼：「元日」「振替休日」…… */
  return { holidayName, isHoliday, yearHolidays };
});
