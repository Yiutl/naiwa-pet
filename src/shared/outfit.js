/* 奶蛙桌宠 · 衣柜：按日期自动挑衣服 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NaiwaOutfit = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const OUTFITS = [
    { id: 'santa', name: '圣诞帽' },
    { id: 'newyear', name: '正月（福字头巾）' },
    { id: 'sakura', name: '樱花' },
    { id: 'straw', name: '夏日草帽' },
    { id: 'halloween', name: '万圣节南瓜帽' },
    { id: 'cap', name: '棒球帽' },
    { id: 'suit', name: '西装（领带）', body: true },        // 2.1：身体换色（shared/outfit-fit.js）
    { id: 'laoguang', name: '老广（白背心 + 人字拖）', body: true },
  ];
  const BY_ID = Object.fromEntries(OUTFITS.map((o) => [o.id, o]));
  /** 日期 → 当季衣服 id（没有特别节日返回 null） */
  function byDate(date) {
    const d = date instanceof Date ? date : new Date(date);
    const m = d.getMonth() + 1, day = d.getDate();
    if (m === 12 && day >= 1 && day <= 26) return 'santa';
    if ((m === 12 && day >= 27) || (m === 1 && day <= 7)) return 'newyear';
    if ((m === 3 && day >= 20) || (m === 4 && day <= 20)) return 'sakura';
    if (m === 10 && day >= 15) return 'halloween';
    if ((m === 7 && day >= 1) || m === 8) return 'straw';
    return null;
  }
  /** setting: 'auto' | 'none' | id */
  function resolve(setting, date) {
    if (setting === 'none') return null;
    if (BY_ID[setting]) return setting;
    return byDate(date);
  }
  return { OUTFITS, byDate, resolve };
});
