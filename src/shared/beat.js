/* 奶蛙桌宠 · 2.5 F4：低频能量突增检测节拍，估算 BPM（纯逻辑，可单测） */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NaiwaBeat = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const SENS = {
    low: { label: '低', floor: 0.42, ratio: 1.35, rise: 0.10 },
    normal: { label: '中', floor: 0.28, ratio: 1.22, rise: 0.065 },
    high: { label: '高', floor: 0.14, ratio: 1.12, rise: 0.035 },
  };
  function cfg(s) {
    const d = (s && s.dance) || {};
    return { on: d.on === true, sensitivity: Object.prototype.hasOwnProperty.call(SENS, d.sensitivity) ? d.sensitivity : 'normal' };
  }
  function parseBpm(v) {
    const n = Number(v);
    return Number.isFinite(n) && n >= 40 && n <= 240 ? n : 0;
  }
  /** 勿扰：老板键 / 隐藏 / 睡觉 / 贴边 / 客人 / 吃文件 / 拖动 / 提醒 / 番茄钟专注期间都不跳 */
  function blocked(c) {
    if (!c) return 'notReady';
    for (const key of ['boss', 'hidden', 'sleeping', 'edge', 'visiting', 'eating', 'dragging', 'remind', 'focus', 'frozen', 'airborne']) if (c[key]) return key;
    return '';
  }
  function lowEnergy(data, sampleRate, fftSize) {
    if (!data || !data.length) return 0;
    const hz = (sampleRate || 48000) / (fftSize || data.length * 2);
    const lo = Math.max(1, Math.floor(40 / hz)), hi = Math.min(data.length - 1, Math.max(lo, Math.ceil(250 / hz)));
    let sum = 0;
    for (let i = lo; i <= hi; i++) sum += data[i] / 255;
    return sum / (hi - lo + 1);
  }
  function createDetector() {
    let hist = [], intervals = [], recent = [], last = -1e9, prev = 0, bpm = 0;
    function record(now) {
      const gap = now - last;
      if (gap >= 260 && gap <= 1500) {
        intervals.push(gap); if (intervals.length > 8) intervals.shift();
        const sorted = intervals.slice().sort((a, b) => a - b);
        const mid = Math.floor(sorted.length / 2);
        const med = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
        bpm = Math.round(60000 / med);
      } else if (gap > 1500) { intervals = []; bpm = 0; }
      last = now;
      recent.push(now); recent = recent.filter((t) => now - t <= 3500);
    }
    function push(energy, now, sensitivity) {
      const p = SENS[sensitivity] || SENS.normal;
      hist.push({ e: energy, t: now });
      while (hist.length && now - hist[0].t > 1200) hist.shift();
      const before = hist.length > 1 ? hist.slice(0, -1) : [];
      const avg = before.length ? before.reduce((a, b) => a + b.e, 0) / before.length : 0;
      const rise = energy - prev;
      prev = energy;
      if (energy >= p.floor && energy >= avg * p.ratio && rise >= p.rise && now - last >= 270) { record(now); return true; }
      return false;
    }
    function active(now) {
      recent = recent.filter((t) => now - t <= 3500);
      return recent.length >= 3 && now - last < 1800;
    }
    function reset() { hist = []; intervals = []; recent = []; last = -1e9; prev = 0; bpm = 0; }
    return { push, record, active, reset, get bpm() { return bpm; }, get last() { return last; }, get recent() { return recent.length; } };
  }
  /** 节拍脉冲：0..1，拍点最大，随后衰减 */
  function pulse(now, lastBeat, bpm) {
    if (!Number.isFinite(lastBeat) || lastBeat < 0) return 0;
    const period = 60000 / (bpm || 120);
    const u = Math.max(0, (now - lastBeat) / period);
    return u >= 1 ? 0 : Math.pow(1 - u, 2);
  }
  return { SENS, cfg, parseBpm, blocked, lowEnergy, createDetector, pulse };
});
