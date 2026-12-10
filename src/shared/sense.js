/* 奶蛙桌宠 · 2.2 系统感知（纯函数，测试直接跑）
 * F11 CPU：主进程每 5 秒用 os.cpus() 的累计时间差算一次占用（几乎不花 CPU），连续 3 次 ≥ HOT 才算「烫」，
 *   两次「烫」至少隔 HOT_GAP；烫过之后降到 COOL 以下说一句「凉快了」。
 * F11 电量：渲染进程 Battery API 的事件 → 拔电 / 插电 / 低电量 / 快没电。台式机（一直「充电中、100%」）永远不触发。
 * F9 剪贴板：只看「是什么类型」（长文 / 链接 / 代码 / 数字 / 图片 / 路径 / 邮箱），内容本身不存、不记、不发。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NaiwaSense = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const MIN = 60000;
  const DEFAULTS = { cpu: true, battery: true, clipboard: false };
  function cfgOf(s) { const x = (s && s.sense) || {}; return { cpu: x.cpu !== false, battery: x.battery !== false, clipboard: x.clipboard === true }; }

  // ---------- CPU ----------
  const CPU = { SAMPLE_MS: 5000, HOT: 85, COOL: 40, HOT_N: 3, HOT_GAP: 20 * MIN, COOL_WITHIN: 15 * MIN };
  /** os.cpus() 两次快照 → 0–100 的整体占用 */
  function cpuUsage(prev, cur) {
    if (!prev || !cur || prev.length !== cur.length) return null;
    let idle = 0, total = 0;
    for (let i = 0; i < cur.length; i++) {
      const a = prev[i].times, b = cur[i].times;
      const t = (b.user - a.user) + (b.nice - a.nice) + (b.sys - a.sys) + (b.idle - a.idle) + (b.irq - a.irq);
      idle += b.idle - a.idle; total += t;
    }
    return total > 0 ? Math.max(0, Math.min(100, 100 * (1 - idle / total))) : null;
  }
  function cpuWatch() { return { hotRun: 0, lastHot: -Infinity, hotAt: 0, cooled: true }; }
  /** 喂一个占用值 → 'cpuHot' | 'cpuCool' | null */
  function cpuFeed(st, pct, now) {
    if (pct == null) return null;
    if (pct >= CPU.HOT) st.hotRun++; else st.hotRun = 0;
    if (st.hotRun >= CPU.HOT_N && now - st.lastHot >= CPU.HOT_GAP) { st.lastHot = now; st.hotAt = now; st.cooled = false; st.hotRun = 0; return 'cpuHot'; }
    if (!st.cooled && pct < CPU.COOL) { st.cooled = true; if (now - st.hotAt <= CPU.COOL_WITHIN) return 'cpuCool'; }
    return null;
  }

  // ---------- 电量 ----------
  const BAT = { LOW: 0.2, CRIT: 0.1, FLAP_MS: 15000 };
  function batteryWatch() { return { seen: false, charging: null, level: null, low: false, crit: false, lastEvt: -Infinity, lastKind: '', lastPlug: -Infinity }; }
  /** b = { level: 0–1, charging } → 'unplug' | 'plug' | 'low' | 'critical' | null */
  function batteryFeed(st, b, now) {
    if (!b || typeof b.level !== 'number') return null;
    const lv = b.level, ch = !!b.charging;
    if (!st.seen) {                                                    // 第一次只记下状态（台式机就停在这里：一直充电中、100%）
      st.seen = true; st.charging = ch; st.level = lv;
      if (!ch && lv <= BAT.CRIT) { st.low = st.crit = true; return emit(st, 'critical', now); }
      if (!ch && lv <= BAT.LOW) st.low = true;
      return null;
    }
    const was = st.charging; st.charging = ch; st.level = lv;
    if (was !== ch) {
      if (ch) { st.low = st.crit = false; return emit(st, 'plug', now); }
      return emit(st, 'unplug', now);
    }
    if (!ch && lv <= BAT.CRIT && !st.crit) { st.crit = st.low = true; return emit(st, 'critical', now, true); }
    if (!ch && lv <= BAT.LOW && !st.low) { st.low = true; return emit(st, 'low', now, true); }
    return null;
  }
  function emit(st, kind, now, force) {
    // 插拔抖动（接触不良 / 刚插上就拔）：15 秒内的插拔只说一次
    // 只和上一次插拔比（低电之后马上插上电，照样开心）
    if (kind === 'plug' || kind === 'unplug') {
      const flap = !force && now - st.lastPlug < BAT.FLAP_MS; st.lastPlug = now;
      if (flap) { st.lastEvt = now; st.lastKind = kind; return null; }
    }
    st.lastEvt = now; st.lastKind = kind; return kind;
  }

  // ---------- 剪贴板 ----------
  const CLIP = { GAP: MIN, SAME_KIND_GAP: 5 * MIN, LONG: 300, POLL_MS: 2000 };
  const CODE_KW = /^\s*(function|const|let|var|def|class|import|from|export|return|if|elif|else|for|while|switch|case|public|private|protected|static|async|await|try|catch|#include|#define|package|using|namespace|fn|impl|SELECT|INSERT|UPDATE|DELETE|CREATE)\b/im;
  /** { text, image } → 'image' | 'url' | 'email' | 'number' | 'path' | 'code' | 'long' | null（普通短文字不反应） */
  function classify(x) {
    const text = typeof (x && x.text) === 'string' ? x.text : '';
    const t = text.trim();
    if (!t) return x && x.image ? 'image' : null;
    if (!/\s/.test(t) && /^(https?:\/\/|www\.)[^\s]+$/i.test(t)) return 'url';
    if (!/\s/.test(t) && /^[\w.+-]+@[\w-]+(\.[\w-]+)+$/.test(t)) return 'email';
    if (/^[-+]?[¥$€£￥]?\s?(\d{1,3}([,，]\d{3})+|\d+)([.．]\d+)?\s?(%|元|円|万|億|亿)?$/.test(t) || /^[-+]?\d+(\.\d+)?e[-+]?\d+$/i.test(t)) return 'number';
    if (!/\n/.test(t) && (/^[A-Za-z]:\\/.test(t) || /^\\\\[^\\\s]+\\/.test(t) || /^~?\/[^\s/]+(\/[^\s/]+)+\/?$/.test(t))) return 'path';
    if (codeScore(t) >= 3) return 'code';
    if (t.length >= CLIP.LONG) return 'long';
    return null;
  }
  function codeScore(t) {
    const lines = t.split('\n').slice(0, 80);
    let s = 0;
    if (CODE_KW.test(t)) s += 2;
    const ends = lines.filter((l) => /[{};]\s*$/.test(l)).length; s += Math.min(3, ends);
    if (/=>|===|!==|&&|\|\||::|->|\+\+|\+=|\)\s*\{|^\s*\}/m.test(t)) s += 1;
    const tags = (t.match(/<\/?[a-z][\w-]*(\s+[\w-]+="[^"]*")*\s*\/?>/gi) || []).length;
    if (tags) s += tags >= 2 ? 3 : 2;
    if (/^\s*(def|class|if|elif|else|for|while|try|except|with)\b[^\n]*:\s*$/m.test(t)) s += 1;   // Python 的冒号块
    const ind = lines.filter((l) => /^( {2,}|\t)\S/.test(l)).length; if (lines.length >= 3 && ind >= 2) s += 1;
    if (lines.length === 1 && s < 3) s = Math.min(s, 2);                // 一行字里带个分号不算代码
    return s;
  }
  /** 只用来判断「剪贴板变了没有」的指纹（FNV-1a，只在内存里，不能还原内容） */
  function fingerprint(text, imgTag) {
    const t = String(text || '');
    let h = 0x811c9dc5;
    const feed = (s) => { for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } };
    feed(t.slice(0, 4096)); feed(t.slice(-1024));
    return (imgTag || '') + ':' + t.length + ':' + h.toString(36);
  }
  function clipWatch() { return { fp: null, last: -Infinity, kindAt: {} }; }
  /** 剪贴板指纹变了 + 分出类型 → 要不要反应（限频：至少隔 1 分钟；同一类 5 分钟内不重复） */
  function clipFeed(st, fp, kind, now) {
    const changed = st.fp !== null && fp !== st.fp, first = st.fp === null;
    st.fp = fp;
    if (first || !changed || !kind) return null;
    if (now - st.last < CLIP.GAP) return null;
    if (now - (st.kindAt[kind] ?? -Infinity) < CLIP.SAME_KIND_GAP) return null;
    st.last = now; st.kindAt[kind] = now;
    return kind;
  }

  return { DEFAULTS, cfgOf, CPU, cpuUsage, cpuWatch, cpuFeed, BAT, batteryWatch, batteryFeed, CLIP, classify, codeScore, fingerprint, clipWatch, clipFeed };
});
