/* 奶蛙桌宠 · 串门：谁来、什么时候来（纯函数，可单测） */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NaiwaVisit = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const NEW = ['nairenyu', 'naishu', 'naihema', 'dounai', 'naigou', 'naidan'];
  const MEMBERS = ['naizhu', 'naitao', 'sigma', ...NEW];
  const MEMBER_LABEL = { naizhu: '奶猪', naitao: '奶桃', sigma: '西格玛奶蛙', nairenyu: '奶人鱼', naishu: '奶鼠', naihema: '奶河马', dounai: '豆奶', naigou: '奶狗', naidan: '奶蛋' };
  const KINDS = ['pig', 'couple', 'sigma', ...NEW, 'sea', 'snack', 'dogegg'];   // pig=奶猪；couple=奶猪+奶桃；sigma=西格玛；sea / snack = 2.4 双人来访
  const KIND_LABEL = { pig: '奶猪', couple: '奶猪和奶桃', sigma: '西格玛奶蛙', nairenyu: '奶人鱼', naishu: '奶鼠', naihema: '奶河马', dounai: '豆奶', sea: '奶人鱼和奶河马', snack: '奶鼠和豆奶', dogegg: '奶狗和奶蛋' };
  const KIND_CHARS = { pig: ['naizhu'], couple: ['naizhu', 'naitao'], sigma: ['sigma'], nairenyu: ['nairenyu'], naishu: ['naishu'], naihema: ['naihema'], dounai: ['dounai'], sea: ['naihema', 'nairenyu'], snack: ['naishu', 'dounai'], naigou: ['naigou'], naidan: ['naidan'], dogegg: ['naigou', 'naidan'] };
  const MEMBER_FREQ = { off: 0, less: 0.4, normal: 1, more: 2.5 };
  /** 亲密度 → 各组合的权重。西格玛主要在 <30 来；奶猪、奶桃（和奶猪一起）亲密度越高越常来。 */
  function weights(value, guest) {
    const v = Math.max(0, Math.min(100, Number(value) || 0));
    const w = {
      pig: 2 + v / 25,
      couple: v < 30 ? 0.3 : 0.5 + (v - 30) / 25,
      sigma: v < 30 ? 5 : v < 60 ? 0.6 : 0.15,
      nairenyu: 2.2, naishu: 2.2, naihema: 2.2, dounai: 2.2, naigou: 2.2, naidan: 2.2, dogegg: 0.8,
      sea: 0.8, snack: 0.8,
    };
    const m = (guest && guest.members) || {};
    for (const k of KINDS) for (const id of KIND_CHARS[k]) {
      const f = m[id] && m[id].freq;
      if (f != null && Object.prototype.hasOwnProperty.call(MEMBER_FREQ, f)) w[k] *= MEMBER_FREQ[f];
    }
    return w;
  }
  function memberScale(guest, id) {
    const m = guest && guest.members && guest.members[id];
    const v = Number(m && m.scale);
    return v > 0 && Number.isFinite(v) ? Math.max(0.7, Math.min(1.3, v)) : 1;
  }
  /** 自动来访：按设置挑；刚来过的降低权重，让奶家人轮着来 */
  function pickNext(value, guest, last, rng = Math.random, avail = KINDS) {
    const w = weights(value, guest);
    const ks = avail.filter((k) => w[k] > 0);
    if (!ks.length) return null;
    let sum = 0;
    for (const k of ks) { if (k === last && ks.length > 1) w[k] *= 0.15; sum += w[k]; }
    let r = rng() * sum;
    for (const k of ks) { r -= w[k]; if (r < 0) return k; }
    return ks[ks.length - 1];
  }
  function pickKind(value, rng = Math.random, avail = KINDS) {
    const w = weights(value); const ks = avail.filter((k) => w[k] > 0);
    if (!ks.length) return null;
    let sum = 0; for (const k of ks) sum += w[k];
    let r = rng() * sum;
    for (const k of ks) { r -= w[k]; if (r <= 0) return k; }
    return ks[ks.length - 1];
  }
  /** 串门间隔（秒区间），跟着“活跃度”走；亲密度高一点来得勤一点 */
  const GAP_S = { adhd: [90, 180], full: [180, 360], normal: [360, 840], light: [900, 1800], none: [2700, 5400] };
  function nextDelayMs(freq, value, rng = Math.random) {
    const g = GAP_S[freq] || GAP_S.normal;
    const mul = 1.15 - Math.max(0, Math.min(100, value || 0)) / 100 * 0.35;     // 0→1.15，100→0.8
    return Math.round((g[0] + (g[1] - g[0]) * rng()) * mul * 1000);
  }
  /** 能不能现在来：开关开着、没人在串门、奶蛙闲着 */
  function canStart(c) { return !!(c.enabled && !c.visiting && c.idleish && !c.hidden && !c.eatMode && !c.resting); }
  return { KINDS, KIND_LABEL, KIND_CHARS, NEW, MEMBERS, MEMBER_LABEL, MEMBER_FREQ, GAP_S, weights, memberScale, pickKind, pickNext, nextDelayMs, canStart };
});
