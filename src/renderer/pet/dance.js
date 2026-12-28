// 2.5 F4：跟着系统声音的节拍跳舞。只在本机实时分析，不录音、不保存、不上传。
const B = window.NaiwaBeat;
export function createDance(h) {
  const api = h.api;
  const det = B.createDetector();
  const debugBpm = B.parseBpm(h.debugBpm);
  let stream = null, ac = null, analyser = null, data = null, timer = null;
  let starting = false, token = 0, failed = false, status = 'off';
  let trialUntil = 0, trialBpm = 120, nextTrial = 0, manualUntil = 0;
  let beatAt = -1, beats = 0, dancing = false, danceAction = null, interrupted = false;
  let notes = [], sessionBeats = 0, lastStatus = '', cooldownUntil = 0;

  function report() {
    const bpm = currentBpm();
    const s = { status, dancing, bpm: dancing ? bpm : 0 };
    const key = JSON.stringify(s);
    if (key !== lastStatus) { lastStatus = key; if (api.danceStatus) api.danceStatus(s); }
  }
  function currentBpm() {
    const now = performance.now();
    if (now < trialUntil) return trialBpm;
    if (debugBpm) return debugBpm;
    return det.bpm || 120;
  }
  function stopCapture() {
    token++; starting = false;
    clearInterval(timer); timer = null;
    if (stream) { for (const t of stream.getTracks()) { try { t.onended = null; t.stop(); } catch (_) {} } stream = null; }
    if (ac) { try { ac.close().catch(() => {}); } catch (_) {} ac = null; }
    analyser = null; data = null;
  }
  async function legacyCapture() {
    const id = api.danceSource ? await api.danceSource() : null;
    if (!id) throw new Error('no screen source');
    return navigator.mediaDevices.getUserMedia({
      audio: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: id } },
      video: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: id, maxWidth: 320, maxHeight: 180, maxFrameRate: 1 } },
    });
  }
  async function startCapture() {
    if (starting || stream || failed) return;
    if (h.platform !== 'win32') { failed = true; status = 'unsupported'; report(); return; }
    starting = true; status = 'starting'; report();
    const my = ++token;
    let got = null, timeout = null;
    try {
      const md = navigator.mediaDevices;
      if (!md) throw new Error('no media devices');
      const acquire = (async () => {
        let s;
        try {
          if (!md.getDisplayMedia) throw new Error('no display media');
          s = await md.getDisplayMedia({ video: true, audio: true });
          if (!s.getAudioTracks().length) { s.getTracks().forEach((t) => t.stop()); throw new Error('no loopback audio'); }
        } catch (e) {
          if (my !== token) throw e;
          s = await legacyCapture();
        }
        if (my !== token) { s.getTracks().forEach((t) => t.stop()); throw new Error('cancelled'); }
        return s;
      })();
      got = await Promise.race([acquire, new Promise((_, rej) => { timeout = setTimeout(() => rej(new Error('capture timeout')), 8000); })]);
      clearTimeout(timeout);
      if (my !== token) { got.getTracks().forEach((t) => t.stop()); return; }
      const audio = got.getAudioTracks();
      if (!audio.length) throw new Error('no audio');
      // 只分析音频：立即停止并移除不需要的视频轨
      for (const v of got.getVideoTracks()) { v.stop(); got.removeTrack(v); }
      const AC = window.AudioContext || window.webkitAudioContext;
      ac = new AC();
      const src = ac.createMediaStreamSource(new MediaStream(audio));
      analyser = ac.createAnalyser(); analyser.fftSize = 2048; analyser.smoothingTimeConstant = 0.15;
      src.connect(analyser);   // 不接到 destination，避免回声
      data = new Uint8Array(analyser.frequencyBinCount);
      stream = got;
      if (ac.state === 'suspended') await Promise.race([ac.resume(), new Promise((r) => setTimeout(r, 1000))]);
      if (my !== token) return;
      starting = false; status = 'listening';
      audio[0].onended = () => { stopCapture(); failed = true; status = 'unavailable'; det.reset(); report(); };
      timer = setInterval(() => {
        try {
          if (!analyser) return;
          analyser.getByteFrequencyData(data);
          const now = performance.now();
          const e = B.lowEnergy(data, ac.sampleRate, analyser.fftSize);
          if (det.push(e, now, B.cfg(h.settings()).sensitivity)) {
            if (now >= trialUntil && !debugBpm) onBeat(now);
          }
        } catch (_) { stopCapture(); failed = true; status = 'unavailable'; report(); }
      }, 30);
      report();
    } catch (_) {
      clearTimeout(timeout);
      if (my !== token) return;
      if (got) { try { got.getTracks().forEach((t) => t.stop()); } catch (_) {} }
      stopCapture();
      failed = true; status = 'unavailable'; report();
    }
  }

  function onBeat(now) {
    beatAt = now; beats++;
    if (dancing) {
      sessionBeats++;
      notes.push({ born: now, side: beats % 2 ? -1 : 1, glyph: ['♪', '♫', '♩', '♬'][beats % 4], color: ['#E2543B', '#5E8C4A', '#4F86B8', '#B86FA8'][beats % 4] });
      if (notes.length > 8) notes.shift();
      if (sessionBeats === 4) h.affect('dance');
      if (sessionBeats === 32) h.affect('danceLong');
    }
  }
  function stopDance(toIdle = true) {
    const was = dancing;
    dancing = false; notes = [];
    const a = danceAction; danceAction = null;
    if (was && toIdle && a && h.current() === a) h.idle();
  }
  function settingsChanged(prevOn) {
    const c = B.cfg(h.settings());
    if (c.on !== prevOn) { failed = false; if (!c.on) { trialUntil = 0; manualUntil = 0; det.reset(); } }
  }
  function command(c) {
    if (!c) return;
    const now = performance.now();
    if (c.op === 'stop') { trialUntil = manualUntil = 0; stopDance(); report(); return; }
    if (c.op === 'trial') {
      if (B.blocked(h.context())) { h.unavailable && h.unavailable(B.blocked(h.context())); return; }
      trialBpm = B.parseBpm(c.bpm) || 120;
      trialUntil = now + (c.ms || 8000); nextTrial = now; interrupted = false; cooldownUntil = 0;
    } else if (c.op === 'beat') {
      if (B.blocked(h.context())) return;
      trialUntil = 0;
      det.record(now);
      manualUntil = now + 2500; interrupted = false; cooldownUntil = 0;
      onBeat(now);
    } else if (c.op === 'retry') { failed = false; }
  }
  function tick(now) {
    const s = h.settings(); if (!s) return;
    const c = B.cfg(s);
    const ctx = h.context();
    const block = B.blocked(ctx);
    const hard = !!(ctx.boss || ctx.hidden || ctx.sleeping || ctx.edge || ctx.frozen);
    const wantCapture = c.on && !debugBpm && !hard;
    if (wantCapture) startCapture();
    else {
      if (stream || starting) { stopCapture(); det.reset(); }
      if (!c.on) status = debugBpm ? 'debug' : 'off';
      else if (debugBpm) status = 'debug';
      else if (hard && !failed) status = 'paused';
    }

    if (hard) { trialUntil = 0; manualUntil = 0; }
    if (now < trialUntil && now >= nextTrial) {
      onBeat(now);
      const period = 60000 / trialBpm;
      nextTrial = now - nextTrial > period ? now + period : nextTrial + period;
    }
    if (debugBpm && now >= trialUntil && now >= manualUntil) {
      const period = 60000 / debugBpm;
      if (beatAt < 0 || now - beatAt >= period) {
        // 保持稳定节拍
        const t = beatAt < 0 || now - beatAt > period * 2 ? now : beatAt + period;
        onBeat(t);
      }
    }

    const manual = now < manualUntil;
    const trial = now < trialUntil;
    const auto = (c.on && !debugBpm && det.active(now)) || !!debugBpm;
    let want = !block && (trial || manual || auto);

    // 用户或别的动作打断了跳舞：等这一轮音乐停了再跳，避免抢动作
    if (dancing && danceAction && h.current() !== danceAction) {
      dancing = false; danceAction = null; notes = [];
      interrupted = true; cooldownUntil = now + 2500;
    }
    if (interrupted) {
      if (!trial && !manual && !auto) interrupted = false;
      else if (now >= cooldownUntil && h.canStart()) interrupted = false;
      else want = false;
    }
    if (want && !dancing) {
      if (h.canStart()) {
        dancing = true; sessionBeats = 0;
        danceAction = h.startDance(frameInfo);
        if (!danceAction) dancing = false;
      }
    } else if (!want && dancing) {
      stopDance(true);
    }
    if (notes.length) notes = notes.filter((n) => now - n.born < 1400);
    report();
  }
  function frameInfo() {
    const now = performance.now();
    const bpm = currentBpm();
    const period = 60000 / bpm;
    const frac = beatAt < 0 ? 0 : Math.max(0, Math.min(1, (now - beatAt) / period));
    return { now, bpm, beats, frac, pulse: B.pulse(now, beatAt, bpm), dancing };
  }
  function drawNotes(g, x, y, k) {
    if (!dancing) return;
    const now = performance.now();
    for (const n of notes) {
      const u = (now - n.born) / 1400; if (u < 0 || u > 1) continue;
      g.save();
      g.globalAlpha *= Math.min(1, u * 8) * (1 - u);
      g.font = `700 ${Math.round(30 * k)}px "Segoe UI Symbol", "Noto Sans Symbols 2", "DejaVu Sans", sans-serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      const margin = 20 * k;
      const cw = g.canvas.width / Math.max(0.01, Math.abs(g.getTransform().a) || 1);
      const px = Math.max(margin, Math.min(cw - margin, x + n.side * (65 + u * 25) * k));
      const py = Math.max(margin, y + (35 - u * 65) * k);
      g.lineWidth = 3 * k; g.strokeStyle = '#FFF8E2'; g.lineJoin = 'round';
      g.strokeText(n.glyph, px, py);
      g.fillStyle = n.color; g.fillText(n.glyph, px, py);
      g.restore();
    }
  }
  window.addEventListener('beforeunload', stopCapture);
  return { tick, command, settingsChanged, frameInfo, drawNotes, stopCapture,
    cancel() { trialUntil = manualUntil = 0; stopDance(true); },
    get dancing() { return dancing; },
    debug() { return { status, dancing, bpm: currentBpm(), beats, capturing: !!stream, starting }; } };
}
