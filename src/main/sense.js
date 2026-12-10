// 2.2 系统感知（主进程）：CPU 采样 + 剪贴板（默认关）。电量在渲染进程用 Battery API（事件驱动，不轮询）。
// 剪贴板只在本机判断「是什么类型」，内容读完就丢：不存盘、不写日志、不发给任何地方；只把类型名发给奶蛙窗口。
'use strict';
const os = require('os');
const S = require('../shared/sense');

function create(o) {
  // o: { settings(), nowMs(), sendPet(ch, data), quiet() → true 时不打扰（老板键 / 隐藏）, clipboard }
  let cpuTimer = null, clipTimer = null, prevCpu = null;
  const cw = S.cpuWatch();
  let clip = S.clipWatch();
  const debug = !!process.env.NAIWA_DEBUG;

  function cpuTick() {
    const cur = os.cpus();
    const pct = S.cpuUsage(prevCpu, cur); prevCpu = cur;
    const ev = S.cpuFeed(cw, pct, o.nowMs());
    if (ev && !o.quiet()) { if (debug) console.log('[sense]', ev, Math.round(pct)); o.sendPet('pet:sense', { kind: ev, cpu: Math.round(pct) }); }
  }
  function clipTick() {
    if (o.quiet()) return;
    let text = '', img = '';
    try {
      const f = o.clipboard.availableFormats();
      if (f.some((x) => /^image\//.test(x))) img = 'img' + f.length;   // 图片只看格式（读图要解码，太贵）
      if (f.some((x) => /^text\/plain/.test(x))) text = o.clipboard.readText();
    } catch (_) { return; }
    const kind = S.classify({ text, image: !!img });
    const ev = S.clipFeed(clip, S.fingerprint(text, img), kind, o.nowMs());
    text = '';                                                       // 用完就丢
    if (ev) { if (debug) console.log('[sense] clip', ev); o.sendPet('pet:sense', { kind: 'clip', clip: ev }); }
  }
  function apply() {
    const c = S.cfgOf(o.settings());
    if (c.cpu && !cpuTimer) { prevCpu = os.cpus(); cpuTimer = setInterval(cpuTick, Number(process.env.NAIWA_CPU_MS) || S.CPU.SAMPLE_MS); }
    if (!c.cpu && cpuTimer) { clearInterval(cpuTimer); cpuTimer = null; }
    if (c.clipboard && !clipTimer) { clip = S.clipWatch(); clipTick(); clipTimer = setInterval(clipTick, S.CLIP.POLL_MS); }   // 打开时先记下当前内容，不对它反应
    if (!c.clipboard && clipTimer) { clearInterval(clipTimer); clipTimer = null; clip = S.clipWatch(); }
  }
  function stop() { clearInterval(cpuTimer); clearInterval(clipTimer); cpuTimer = clipTimer = null; }
  return { start: apply, settingsChanged: apply, stop, _tickCpu: cpuTick, _tickClip: clipTick };
}
module.exports = { create };
