/* 奶蛙桌宠 · 2.0 心情：亲密度高了会蹭你 / 求摸，低了会红温；饿了会讨饭（纯函数，可单测） */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NaiwaMood = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const MIN = 60000;
  /** 讨饭间隔：饿了 12 分钟一次，饿扁了 5 分钟一次；被拒绝（等会儿）后加 8 分钟 */
  const BEG_GAP = { hungry: 12 * MIN, starving: 5 * MIN }, BEG_SNOOZE = 8 * MIN;
  /** 求摸：高亲密度时 25–45 分钟一次 */
  const ASK_GAP = [25 * MIN, 45 * MIN];
  /** 红温：低亲密度时闲着有概率气一下，至少隔 6 分钟 */
  const RED_GAP = 6 * MIN, RED_CHANCE = 0.35;
  /** 蹭蹭：高亲密度、鼠标停在身上 1.2 秒，至少隔 90 秒 */
  const NUZZLE_HOVER = 1200, NUZZLE_GAP = 90 * 1000;
  /**
   * 现在要不要主动做点什么。s = { now, sat(饱食度), aff(亲密度), last: { beg, ask, red, snooze }, askGap, rng }
   * 返回 'beg' | 'askPat' | 'red' | null。饿 > 求摸 > 红温（饿了谁都不想理）
   */
  function next(s) {
    const now = s.now, last = s.last || {}, rng = s.rng || Math.random;
    const lv = s.sat < 15 ? 'starving' : s.sat < 35 ? 'hungry' : null;
    if (lv) {
      const gap = BEG_GAP[lv] + (last.snooze && now - last.snooze < BEG_GAP[lv] + BEG_SNOOZE ? BEG_SNOOZE : 0);
      if (!last.beg || now - last.beg >= gap) return 'beg';
      return null;
    }
    if (s.aff >= 65) {
      const gap = s.askGap || ASK_GAP[0];
      if (!last.ask) return null;   // 刚启动不马上求（last.ask 由调用方在启动时设成 now）
      if (now - last.ask >= gap) return 'askPat';
      return null;
    }
    if (s.aff < 30 && (!last.red || now - last.red >= RED_GAP) && rng() < RED_CHANCE) return 'red';
    return null;
  }
  function nextAskGap(rng = Math.random) { return Math.round(ASK_GAP[0] + (ASK_GAP[1] - ASK_GAP[0]) * rng()); }
  function nuzzleOk(s) { return s.aff >= 65 && s.hoverMs >= NUZZLE_HOVER && (!s.last || s.now - s.last >= NUZZLE_GAP); }
  /** 低亲密度时点头：多半直接生气 */
  function headReaction(aff, rng = Math.random) { return aff < 30 && rng() < 0.6 ? 'angry' : 'sideEye'; }
  return { BEG_GAP, BEG_SNOOZE, ASK_GAP, RED_GAP, RED_CHANCE, NUZZLE_HOVER, NUZZLE_GAP, next, nextAskGap, nuzzleOk, headReaction };
});
