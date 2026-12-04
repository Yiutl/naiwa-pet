/* 奶蛙桌宠 · 回收站肚子：把回收站里的东西（个数 / 体积）折算成肚子饱腹等级 0–3 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NaiwaBelly = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const MB = 1024 * 1024, GB = 1024 * MB;
  const LABEL = ['空空的', '有点撑', '很撑', '快炸了'];
  /** 0 空；1 少量（<10 个且 <200MB）；2 中等（<60 个且 <3GB）；3 很满。个数和体积取较大的那一档 */
  function level(count, bytes) {
    count = Math.max(0, Number(count) || 0); bytes = Math.max(0, Number(bytes) || 0);
    if (count === 0) return 0;
    const a = count < 10 ? 1 : count < 60 ? 2 : 3;
    const b = bytes < 200 * MB ? 1 : bytes < 3 * GB ? 2 : 3;
    return Math.max(a, b);
  }
  /** 肚子放大倍数（在奶白色肚皮范围内重绘放大，不改轮廓） */
  const SCALE = [1, 1.06, 1.12, 1.19];
  function fmtSize(bytes) {
    bytes = Math.max(0, Number(bytes) || 0);
    if (bytes >= GB) return (bytes / GB).toFixed(1) + ' GB';
    if (bytes >= 10 * MB) return Math.round(bytes / MB) + ' MB';
    if (bytes >= MB) return (bytes / MB).toFixed(1) + ' MB';
    if (bytes >= 1024) return Math.round(bytes / 1024) + ' KB';
    return bytes + ' B';
  }
  /** 单个文件 >100MB 会噎住 */
  const CHOKE_BYTES = 100 * MB;
  return { level, SCALE, LABEL, fmtSize, CHOKE_BYTES };
});
