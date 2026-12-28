// 奶家人客人层（2.0：画在奶蛙自己的窗口里，不再单开窗口）。所有坐标都是屏幕 DIP，进来时减去舞台矩形的 x / y。
// window.NaiwaGuestStage.create({ canvas, bubbles, emit }) → { init, cmd, hit, setOpts, ... }
(function () {
  'use strict';
  function create(opts) {
  const api = { event: (d) => { try { opts.emit(d); } catch (e) { console.error(e); } } };
  const cv = opts.canvas, ctx = cv.getContext('2d', { willReadFrequently: true });
  const bubblesEl = opts.bubbles;
  let chars = {}, k = 1, kp = 1, sizes = {}, alpha = 1, rect = { x: 0, y: 0, width: 800, height: 520 }, debug = false, running = false;
  const user = new Map();           // gid -> { dx }：用户拖过的客人（相对导演给的位置的偏移）
  const sheets = {};                 // cid -> { file -> HTMLImageElement }
  const guests = new Map();          // gid -> guest
  let fxs = [];
  const FPS = 12;
  const FADE = 0.14;
  const now = () => performance.now() / 1000;
  const FOOT = () => rect.height - 12 * kp;
  const lx = (x) => x - rect.x;
  const gx = (g) => g.x + (user.get(g.gid) || 0);   // 画的位置 = 导演位置 + 用户拖的偏移

  function fit() {
    const dpr = window.devicePixelRatio || 1;
    const w = Math.round(rect.width * dpr), h = Math.round(rect.height * dpr);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    cv.style.width = rect.width + 'px'; cv.style.height = rect.height + 'px';
    bubblesEl.style.setProperty('--k', k);
    return dpr;
  }

  function loadChars(ids) {
    return Promise.all(ids.map(async (id) => {
      const c = chars[id]; if (!c || sheets[id]) return;
      sheets[id] = {};
      await Promise.all(Object.values(c.sprites.actions).map((a) => new Promise((res) => {
        const im = new Image(); im.onload = () => res(); im.onerror = () => { console.error('sprite load failed', c.base + a.file); res(); };
        im.src = a.url || (c.base + a.file); sheets[id][a.file] = im;
      })));
    }));
  }

  function actionOf(g, name) { return chars[g.cid].sprites.actions[name]; }
  function setClip(g, name, o = {}) {
    const a = actionOf(g, name); if (!a) return;
    if (g.clip && g.clip !== name) { g.prev = { clip: g.clip, t: g.t, at: now() }; }
    g.clip = name; g.t = 0; g.rate = o.rate || 1; g.loop = o.loop == null ? !!a.loop : !!o.loop; g.frozen = !!o.freeze; g.ended = false;
  }
  function frameOf(g, clip, t) {
    const a = actionOf(g, clip); const n = a.seq.length;
    let i = Math.floor(t * (a.fps || FPS));
    const loop = clip === g.clip ? g.loop : true;
    if (loop) i = ((i % n) + n) % n; else i = Math.min(n - 1, i);
    return a.seq[i];
  }
  const sizeOf = (g) => {
    const v = Number(g && sizes[g.cid]);
    return v > 0 && Number.isFinite(v) ? Math.max(0.7, Math.min(1.3, v)) : 1;
  };
  function drawSprite(g, clip, t, a0) {
    const base = k; k = base * sizeOf(g);
    try { drawSpriteAt(g, clip, t, a0); } finally { k = base; }
  }
  function drawSpriteAt(g, clip, t, a0) {
    if (g.held && clip === g.clip) { clip = 'idle'; t = 0; }   // 2.1 拿在手里：定在待机的第一格（客人没有“被拎着”的精灵），配合下面的晃动
    const c = chars[g.cid], a = c.sprites.actions[clip], K = a.sheetScale || c.sprites.sheetScale;
    const im = sheets[g.cid] && sheets[g.cid][a.file]; if (!im || !im.complete || !im.naturalWidth) return;
    const cell = frameOf(g, clip, t);
    const sx = (cell % a.cols) * a.fw, sy = Math.floor(cell / a.cols) * a.fh;
    const [BX, BY] = c.sprites.baseline;
    ctx.save();
    ctx.globalAlpha = a0 * alpha;
    ctx.translate(lx(gx(g)), FOOT());
    if (g.held) {   // 被拎起来：离地一点，以头顶为支点左右晃
      const ht = now() - g.held.t0, st = c.sprites.stand * k, up = Math.min(1, ht / 0.12);
      ctx.translate(0, -14 * k * up - st * 0.92);
      ctx.rotate(Math.sin(ht * 9) * 0.09 * up + (g.held.vx || 0));
      ctx.translate(0, st * 0.92);
    }
    if (g.lean) { ctx.translate((g.lean.dx || 0) * g.face * k, 0); ctx.rotate((g.lean.angle || 0) * g.face); }
    ctx.scale(g.face * k * (g.sq ? g.sq.x : 1), k * (g.sq ? g.sq.y : 1));
    ctx.drawImage(im, sx, sy, a.fw, a.fh, a.ox / K - BX, a.oy / K - BY, a.fw / K, a.fh / K);
    ctx.restore();
  }

  function heart(x, y, s, a) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.globalAlpha = a;
    ctx.fillStyle = '#FF6F91'; ctx.strokeStyle = '#B83A5E'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(0, 6); ctx.bezierCurveTo(-14, -4, -7, -14, 0, -6); ctx.bezierCurveTo(7, -14, 14, -4, 0, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  function doc(x, y, s, rot, a) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s); ctx.globalAlpha = a;
    ctx.fillStyle = '#FFFDF2'; ctx.strokeStyle = '#3A3418'; ctx.lineWidth = 2; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(-12, -15); ctx.lineTo(4, -15); ctx.lineTo(12, -7); ctx.lineTo(12, 15); ctx.lineTo(-12, 15); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-6, -2); ctx.lineTo(6, -2); ctx.moveTo(-6, 4); ctx.lineTo(6, 4); ctx.moveTo(-6, 10); ctx.lineTo(2, 10); ctx.stroke();
    ctx.restore();
  }
  // 幽灵光标：只是画上去的一个箭头，被弹飞。真实鼠标一动不动。
  function ghostCursor(x, y, rot, s, a) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s); ctx.globalAlpha = a;
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.6; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 17); ctx.lineTo(4.5, 13); ctx.lineTo(7.5, 20); ctx.lineTo(10.2, 18.8); ctx.lineTo(7.3, 12.2); ctx.lineTo(13, 12); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  function burst(x, y, u, a) {
    ctx.save(); ctx.translate(x, y); ctx.globalAlpha = a * (1 - u); ctx.strokeStyle = '#3A3418'; ctx.lineWidth = 2.4 * k; ctx.lineCap = 'round';
    for (let i = 0; i < 8; i++) { const an = i * Math.PI / 4, r0 = (6 + 10 * u) * k, r1 = (14 + 22 * u) * k; ctx.beginPath(); ctx.moveTo(Math.cos(an) * r0, Math.sin(an) * r0); ctx.lineTo(Math.cos(an) * r1, Math.sin(an) * r1); ctx.stroke(); }
    ctx.restore();
  }
  function lockOn(x, y, ts, hold) {   // 红色准星：被盯上了
    const p = 0.5 + 0.5 * Math.sin(ts * 14), r = (20 + 6 * p) * k * (1 - 0.25 * Math.min(1, ts / hold));
    ctx.save(); ctx.translate(x + 4 * k, y + 8 * k); ctx.strokeStyle = '#E23B3B'; ctx.lineWidth = 2 * k; ctx.globalAlpha = Math.min(1, ts * 5) * 0.9;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; ctx.beginPath(); ctx.moveTo(Math.cos(a) * (r - 6 * k), Math.sin(a) * (r - 6 * k)); ctx.lineTo(Math.cos(a) * (r + 7 * k), Math.sin(a) * (r + 7 * k)); ctx.stroke(); }
    ctx.restore();
  }
  function puff(x, y, r, a, col) { ctx.save(); ctx.globalAlpha = Math.max(0, a); ctx.fillStyle = col; ctx.strokeStyle = 'rgba(58,52,24,.55)'; ctx.lineWidth = 1.4 * k; ctx.beginPath(); ctx.arc(x, y, Math.max(0.1, r), 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore(); }
  function shock(x, y, u) {            // 大锤砸地：冲击环 + 灰尘团 + 放射线
    const e = 1 - Math.pow(1 - u, 2);
    ctx.save(); ctx.translate(x, y); ctx.globalAlpha = 1 - u; ctx.strokeStyle = '#3A3418'; ctx.lineWidth = 3 * k * (1 - u * 0.6);
    ctx.beginPath(); ctx.ellipse(0, 0, 30 * k + 150 * k * e, 8 * k + 34 * k * e, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = (1 - u) * 0.9; ctx.lineCap = 'round';
    for (let i = 0; i < 7; i++) { const a = -Math.PI * (0.1 + 0.8 * i / 6), r0 = (26 + 40 * e) * k, r1 = (44 + 80 * e) * k; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0 * 0.7); ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1 * 0.7); ctx.stroke(); }
    ctx.restore();
    for (let i = 0; i < 5; i++) { const sg = i % 2 ? 1 : -1, d = (0.3 + 0.2 * i) * e; puff(x + sg * (30 + 120 * d) * k, y - (6 + 26 * e * (1 - i * 0.1)) * k, (8 + 10 * e) * k, 0.9 - u, '#E8DFC8'); }
  }
  function poof(x, y, u) {             // 1.7.0 被子收尾：一团白烟罩住换人
    const e = 1 - Math.pow(1 - u, 2);
    for (let i = 0; i < 9; i++) {
      const an = i / 9 * Math.PI * 2 + 0.4, r = (30 + 46 * e) * k;
      puff(x + Math.cos(an) * r * 1.25, y + Math.sin(an) * r * 0.75, (26 + 22 * e - 14 * u * u) * k, (1 - u) * 1.15, '#FFF8EC');
    }
    puff(x, y, (40 + 30 * e) * k, (1 - u) * 1.1, '#FFFDF6');
  }
  function boom(x, y, u, size) {       // 卡通爆炸：白芯 + 黄橙爆团 + 黑色放射线 + 往上飘的灰烟
    const e = 1 - Math.pow(1 - u, 2.4), R = (26 + 62 * e) * k * size;
    ctx.save(); ctx.translate(x, y);
    if (u < 0.75) {
      ctx.globalAlpha = Math.min(1, (1 - u) * 1.6); ctx.lineJoin = 'round'; ctx.strokeStyle = '#3A3418'; ctx.lineWidth = 2.4 * k;
      const star = (r, col) => { ctx.fillStyle = col; ctx.beginPath(); for (let i = 0; i < 16; i++) { const rr = i % 2 ? r * 0.62 : r, a = i * Math.PI / 8 + u; i ? ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); ctx.stroke(); };
      star(R, '#FF8A1F'); star(R * 0.72, '#FFD23F'); star(R * 0.4, '#FFFBE0');
    }
    ctx.restore();
    for (let i = 0; i < 5; i++) { const a = -Math.PI * (0.15 + 0.7 * i / 4), d = e * (50 + 20 * i) * k * size; puff(x + Math.cos(a) * d, y + Math.sin(a) * d - u * 30 * k, (10 + 9 * e) * k * size, 0.85 - u * 0.85, i % 2 ? '#8E8A80' : '#B9B5A8'); }
  }
  function smoke(x, y, u, dir) {       // 枪口烟
    for (let i = 0; i < 4; i++) { const e = Math.min(1, u * 1.2 + i * 0.05); puff(x + dir * (14 + 30 * e + i * 9) * k, y - (6 + 26 * e) * k + i * 4 * k, (9 + 12 * e + i * 3) * k, 1 - u, i % 2 ? '#F4F1EA' : '#DAD6CB'); }
  }
  function proj(f, u) {                // 飞行物：拖鞋（抛物线 + 旋转）/ 火箭（直线 + 尾烟）
    const x0 = lx(f.x0), y0 = f.y0 - rect.y, x1 = lx(f.x1), y1 = f.y1 - rect.y;
    if (f.what === 'rocket') {
      const x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u, an = Math.atan2(y1 - y0, x1 - x0);
      for (let i = 1; i <= 5; i++) { const uu = Math.max(0, u - i * 0.035); puff(x0 + (x1 - x0) * uu, y0 + (y1 - y0) * uu, (6 + i * 2) * k, 0.8 - i * 0.14, '#F4F1EA'); }
      ctx.save(); ctx.translate(x, y); ctx.rotate(an); ctx.scale(k, k); ctx.strokeStyle = '#3A3418'; ctx.lineWidth = 1.6; ctx.lineJoin = 'round';
      ctx.fillStyle = '#6B7A3A'; ctx.beginPath(); ctx.roundRect(-18, -5, 26, 10, 3); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#E8541E'; ctx.beginPath(); ctx.moveTo(8, -5); ctx.lineTo(20, 0); ctx.lineTo(8, 5); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#E8541E'; ctx.beginPath(); ctx.moveTo(-18, -5); ctx.lineTo(-24, -10); ctx.lineTo(-12, -5); ctx.moveTo(-18, 5); ctx.lineTo(-24, 10); ctx.lineTo(-12, 5); ctx.fill();
      ctx.restore();
    } else {
      const x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u - Math.sin(u * Math.PI) * 70 * k;
      ctx.save(); ctx.translate(x, y); ctx.rotate(u * 14 * (f.dir || 1)); ctx.scale(k, k); ctx.strokeStyle = '#3A3418'; ctx.lineWidth = 1.8; ctx.lineJoin = 'round';
      ctx.fillStyle = '#FF86AE'; ctx.beginPath(); ctx.ellipse(0, 0, 21, 10, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#FFD3E2'; ctx.beginPath(); ctx.ellipse(-4, 0, 11, 6, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
  }
  function stars(x, y, u) {            // 2.0 击掌：小星星往外蹦
    for (let i = 0; i < 6; i++) {
      const an = -Math.PI / 2 + (i - 2.5) * 0.55, r = (14 + 46 * (1 - Math.pow(1 - u, 2))) * k;
      const px = x + Math.cos(an) * r, py = y + Math.sin(an) * r + u * u * 20 * k, s = (1 - u * 0.6) * k * 6;
      ctx.save(); ctx.translate(px, py); ctx.rotate(u * 4 + i); ctx.globalAlpha = Math.max(0, 1 - u * 1.1);
      ctx.fillStyle = i % 2 ? '#FFD23F' : '#FFF3A8'; ctx.strokeStyle = '#3A3418'; ctx.lineWidth = 1.2 * k;
      ctx.beginPath(); for (let j = 0; j < 10; j++) { const rr = j % 2 ? s * 0.45 : s, a = j * Math.PI / 5; j ? ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
    }
  }
  function zzz(x, y, u) {              // 2.0 一起趴：Zzz 往上飘
    ctx.save(); ctx.fillStyle = '#3A3418'; ctx.textAlign = 'center';
    for (let i = 0; i < 3; i++) {
      const uu = (u * 1.4 - i * 0.22); if (uu < 0 || uu > 1) continue;
      ctx.globalAlpha = Math.min(1, (1 - uu) * 2.2);
      ctx.font = `700 ${Math.round((11 + i * 4) * k)}px sans-serif`;
      ctx.fillText('Z', x + (i * 10 + Math.sin(uu * 5) * 4) * k, y - uu * 50 * k - i * 8 * k);
    }
    ctx.restore();
  }
  function sweat(x, y, u) {
    ctx.save(); ctx.translate(x, y + u * 10 * k); ctx.globalAlpha = Math.min(1, u * 6, (1 - u) * 3);
    ctx.fillStyle = '#9ad7ff'; ctx.strokeStyle = '#3a79a8'; ctx.lineWidth = 1.6; ctx.scale(k, k);
    ctx.beginPath(); ctx.moveTo(0, -9); ctx.bezierCurveTo(8, 2, 6, 9, 0, 9); ctx.bezierCurveTo(-6, 9, -8, 2, 0, -9); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  function mouthPt(g) {
    const c = chars[g.cid], a = actionOf(g, g.clip) || {}; const [BX, BY] = c.sprites.baseline;
    const m = a.mouth || (c.sprites.actions.eat && c.sprites.actions.eat.mouth) || (c.sprites.actions.kiss && c.sprites.actions.kiss.mouth) || [BX, BY - c.sprites.stand * 0.8];
    return { x: gx(g) + (m[0] - BX) * g.face * k * sizeOf(g), y: FOOT() + (m[1] - BY) * k * sizeOf(g) };
  }
  function tipPt(g) {
    const c = chars[g.cid], a = c.sprites.actions.flick || {}; const [BX, BY] = c.sprites.baseline;
    const m = a.tip || [BX + 90, BY - c.sprites.stand * 0.8];
    return { x: gx(g) + (m[0] - BX) * g.face * k, y: FOOT() + (m[1] - BY) * k };
  }
  function ptOfClip(g, clip, pt, fallback) {
    const c = chars[g.cid], a = c.sprites.actions[clip] || {}; const [BX, BY] = c.sprites.baseline;
    const m = a[pt] || fallback || [BX + 90, BY - c.sprites.stand * 0.6];
    return { x: gx(g) + (m[0] - BX) * g.face * k, y: FOOT() + (m[1] - BY) * k };
  }
  function headY(g) {
    const c = chars[g.cid], a = actionOf(g, g.clip); const [, BY] = c.sprites.baseline;
    return FOOT() + (Math.min(a.top, c.sprites.actions.idle.top) - BY) * k * sizeOf(g);
  }

  // 1.7.0：所有客人的气泡一起排版，互相避让，也避开奶蛙自己的气泡（frogBub，另一个窗口传来的屏幕坐标）
  let frogBub = null, extraBubbles = null;
  const Lay = window.NaiwaBubbleLayout;
  function layoutBubbles() {
    const items = [];
    for (const g of guests.values()) {
      if (!g.bubs) continue;
      for (const b of g.bubs.values()) {
        const el = b.el, bw = el.offsetWidth, bh = el.offsetHeight;
        const hx = lx(gx(g)) + (b.dx || 0) * k * g.face;
        items.push({ b, w: bw, h: bh, hx, x: hx - bw / 2, y: headY(g) - bh - 12 * k, born: b.born || 0 });
      }
    }
    if (!items.length) return;
    const fixed = frogBub ? [{ x: frogBub.x - rect.x, y: frogBub.y - rect.y, w: frogBub.w, h: frogBub.h }] : [];
    if (extraBubbles) for (const b of extraBubbles()) fixed.push({ x: b.x - rect.x, y: b.y - rect.y, w: b.w, h: b.h });
    Lay.layout(items, fixed, { width: rect.width, height: rect.height, gap: 6 * k, pad: 4 });
    for (const it of items) {
      const el = it.b.el;
      el.style.translate = `${Math.round(it.x)}px ${Math.round(it.y)}px`;
      el.style.setProperty('--tail', Math.round(Math.max(14, Math.min(it.w - 14, it.hx - it.x))) + 'px');
      el.classList.toggle('lifted', !!it.moved);
    }
  }

  let last = now(), idleClear = true;
  function frame() {
    const t = now(), dtR = t - last, dt = Math.min(0.05, dtR); last = t;   // 精灵时间走墙钟（和特效对齐，掉帧也不落后）；走路 / 滑动用限幅后的 dt
    const dpr = fit();
    for (const g of guests.values()) {
      if (g.held) {   // 2.1：被拖着时剧本的走路 / 滑动 / 动作全部暂停，松手再接着来
        g.held.vx *= 0.85;
        if (g.bubs) for (const [sl, b] of g.bubs) if (b.until && t > b.until) { b.el.remove(); g.bubs.delete(sl); }
        continue;
      }
      if (g.walk) {
        const d = g.walk.to - g.x, step = g.walk.speed * k * dt;
        if (Math.abs(d) <= step) { g.x = g.walk.to; const w = g.walk; g.walk = null; setClip(g, 'idle'); api.event({ type: 'arrived', gid: g.gid }); if (w.then) w.then(); }
        else { g.x += Math.sign(d) * step; g.face = d > 0 ? 1 : -1; }
      }
      if (g.slide) { const s = g.slide, u = Math.min(1, (t - s.t0) / s.dur); g.x = s.from + (s.to - s.from) * (1 - Math.pow(1 - u, 3)); if (u >= 1) g.slide = null; }
      if (!g.frozen) g.t += Math.min(1.5, dtR) * g.rate;
      const a = actionOf(g, g.clip);
      if (a && !g.loop && !g.ended && g.t * (a.fps || FPS) >= a.seq.length - 1) { g.ended = true; api.event({ type: 'clipEnd', gid: g.gid, clip: g.clip }); }
      if (g.bubs) for (const [sl, b] of g.bubs) if (b.until && t > b.until) { b.el.remove(); g.bubs.delete(sl); }
    }
    fxs = fxs.filter((f) => t - f.t0 < f.dur + (f.delay || 0));
    const draw = guests.size > 0 || fxs.length > 0 || ghosts.size > 0;
    if (draw || !idleClear) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, rect.width, rect.height);
      idleClear = !draw;
      const list = [...guests.values()].sort((a, b) => (a.z || 0) - (b.z || 0));
      for (const g of list) {
        if (g.prev) { const u = (t - g.prev.at) / FADE; if (u >= 1) g.prev = null; else drawSprite(g, g.prev.clip, g.prev.t, 1); }   // 旧动作保持不透明，新动作淡入盖上去（不会出现半透明的“露底”）
        const fa = g.fadeIn ? Math.min(1, (t - g.fadeIn.t0) / g.fadeIn.dur) : 1;
        if (g.fadeIn && fa >= 1) g.fadeIn = null;
        drawSprite(g, g.clip, g.t, (g.prev ? Math.min(1, (t - g.prev.at) / FADE) : 1) * fa);
      }
      for (const g of [...ghosts]) {   // 淡出中的已移除客人（被子收尾）
        const u = (t - g.fadeOut.t0) / g.fadeOut.dur;
        if (u >= 1) { ghosts.delete(g); continue; }
        drawSprite(g, g.clip, g.t, 1 - u);
      }
      layoutBubbles();
      for (const f of fxs) drawFx(f, t);
    }
    if (running) requestAnimationFrame(frame); else { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); }
  }
  function drawFx(f, t) {
    const u = (t - f.t0 - (f.delay || 0)) / f.dur; if (u < 0) return;
    const g = f.gid ? guests.get(f.gid) : null;
    if (f.kind === 'hearts') {
      const src = g ? mouthPt(g) : { x: f.x, y: f.y - rect.y };
      const tx0 = f.toX != null ? f.toX : src.x + (g ? g.face : 1) * 120 * k;
      src.x = lx(src.x);
      for (let i = 0; i < f.n; i++) {
        const uu = (u * 1.3 - i * 0.12); if (uu < 0 || uu > 1) continue;
        const tx = lx(tx0);
        const x = src.x + (tx - src.x) * uu + Math.sin((uu + i) * 6) * 8 * k, y = src.y - uu * 90 * k - Math.sin(uu * Math.PI) * 24 * k;
        heart(x, y, (0.9 + 0.3 * (i % 2)) * k, Math.min(1, (1 - uu) * 2.5));
      }
    } else if (f.kind === 'sweat' && g) { const m = mouthPt(g); sweat(lx(gx(g)) + 34 * k * g.face, headY(g) + 26 * k, u); void m; }
    else if (f.kind === 'file' && g) { // 文件飞进嘴里
      const m = mouthPt(g), uu = Math.min(1, u / 0.8), e = 1 - Math.pow(1 - uu, 3);
      const fx0 = lx(f.fromX), fy0 = f.fromY - rect.y, x = fx0 + (lx(m.x) - fx0) * e, y = fy0 + (m.y - fy0) * e - Math.sin(e * Math.PI) * 50 * k;
      if (u < 0.85) doc(x, y, (1.3 - 0.9 * e) * k, e * 9, 1);
    } else if (f.kind === 'ghost') {
      // 光标先在原地抖一下（被盯上；武器攻击时画个红色准星），再被打飞：沿 dir 方向飞出并旋转、变小、淡出。真实鼠标一动不动。
      const ts = t - f.t0 - (f.delay || 0), hold = f.hold;
      const x0 = lx(f.x), y0 = f.y - rect.y;
      if (ts < hold) {
        let bx = 0;
        for (const b of f.bumps || []) { const w = ts - b; if (w >= 0 && w < 0.3) bx += -f.dir * 16 * k * Math.sin(w / 0.3 * Math.PI); }
        const tx = x0 + bx + Math.sin(ts * 90) * 1.5;
        if (f.lock) lockOn(x0, y0, ts, hold);
        ghostCursor(tx, y0, 0, 1, 1);
      } else {
        const v = (ts - hold) / f.fly, e = 1 - Math.pow(1 - Math.min(1, v), 2.2);
        if (f.style === 'blast') ghostCursor(x0 + f.dir * (30 + 230 * e), y0 - 420 * e + 120 * e * e, f.dir * v * 22, 1 - 0.55 * v, Math.max(0, 1 - v * v));
        else ghostCursor(x0 + f.dir * (40 + 360 * e), y0 - 70 * e + 260 * e * e * 0.5, f.dir * v * 9, 1 - 0.5 * v, 1 - v);
      }
    } else if (f.kind === 'burst') burst(lx(f.x), f.y - rect.y, Math.min(1, u), 1);
    else if (f.kind === 'shock') shock(lx(f.x), f.y - rect.y, Math.min(1, u));
    else if (f.kind === 'poof') poof(lx(f.x), f.y - rect.y, Math.min(1, u));
    else if (f.kind === 'boom') boom(lx(f.x), f.y - rect.y, Math.min(1, u), f.size || 1);
    else if (f.kind === 'smoke') smoke(lx(f.x), f.y - rect.y, Math.min(1, u), f.dir || 1);
    else if (f.kind === 'proj') proj(f, Math.min(1, u));
    else if (f.kind === 'stars') stars(lx(f.x), f.y - rect.y, Math.min(1, u));
    else if (f.kind === 'zzz' && g) zzz(lx(gx(g)) + 30 * k * g.face, headY(g) + 10 * k, u);
    else if (f.kind === 'splash' && g) {   // 2.4 奶人鱼泼水
      const m = mouthPt(g), x0 = lx(m.x), y0 = m.y, x1 = lx(f.toX), y1 = f.toY - rect.y;
      ctx.save();
      for (let i = 0; i < 12; i++) {
        const uu = (u - i * 0.025) / 0.62;
        if (uu <= 0) continue;
        let x, y, a = 1;
        if (uu < 1) { x = x0 + (x1 - x0) * uu; y = y0 + (y1 - y0) * uu - Math.sin(uu * Math.PI) * (35 + (i % 4) * 12) * k; }
        else { const v = Math.min(1, (uu - 1) * 1.6); x = x1 + ((i % 5) - 2) * 15 * k * v; y = y1 + (v * v * 100 - (i % 3) * 18 * v) * k; a = 1 - v; }
        ctx.globalAlpha = Math.max(0, a) * alpha;
        ctx.fillStyle = '#8ED8FF'; ctx.strokeStyle = '#3E9BCB'; ctx.lineWidth = 1.4 * k;
        ctx.beginPath(); ctx.ellipse(x, y, (4 + i % 3) * k, (6 + i % 3) * k, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      ctx.restore();
    } else if (f.kind === 'snack' && g) {   // 2.4 奶鼠偷零食
      const m = mouthPt(g), uu = Math.min(1, u / 0.65), e = uu * uu;
      const x0 = lx(f.fromX), y0 = f.fromY - rect.y;
      const x = x0 + (lx(m.x) - x0) * e, y = y0 + (m.y - y0) * e - Math.sin(uu * Math.PI) * 40 * k;
      ctx.save(); ctx.globalAlpha = alpha * (u > 0.85 ? Math.max(0, (1 - u) / 0.15) : 1);
      ctx.fillStyle = '#C98B45'; ctx.strokeStyle = '#6B4520'; ctx.lineWidth = 1.6 * k;
      ctx.beginPath(); ctx.arc(x, y, 13 * k, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#5A3820';
      for (const [dx, dy] of [[-4, -4], [5, -2], [-1, 5]]) { ctx.beginPath(); ctx.arc(x + dx * k, y + dy * k, 2.3 * k, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    } else if (f.kind === 'think' && g) {   // 2.4 豆奶思考中
      const x = lx(gx(g)) + 45 * k * g.face, y = headY(g) + 12 * k;
      ctx.save(); ctx.globalAlpha = alpha * Math.min(1, (1 - u) * 4);
      ctx.font = `700 ${Math.round(16 * k)}px sans-serif`; ctx.textAlign = 'center';
      ctx.fillStyle = '#6E4A2E'; ctx.strokeStyle = '#FFF8E2'; ctx.lineWidth = 3 * k;
      const txt = ['?', '…', '!', '01'][Math.min(3, Math.floor(u * 4))];
      ctx.strokeText(txt, x, y); ctx.fillText(txt, x, y);
      ctx.restore();
    }
    else if (f.kind === 'ghostline') { /* 预留 */ }
  }

  function say(g, text, ms, o = {}) {
    if (!g.bubs) g.bubs = new Map();
    const slot = o.slot || 'c', old = g.bubs.get(slot); if (old) old.el.remove();
    const el = document.createElement('div'); el.className = 'b'; el.textContent = text;
    const c = chars[g.cid]; el.style.setProperty('--ink', o.ink || c.ink || '#3A3418'); el.style.setProperty('--paper', o.paper || c.paper || '#FFF8E2');
    bubblesEl.appendChild(el); g.bubs.set(slot, { el, until: ms > 0 ? now() + ms / 1000 : 0, dx: o.dx || 0, born: ++bornSeq });
  }
  let bornSeq = 0;
  const ghosts = new Set();
  function hushAll(g) { if (g.bubs) { for (const b of g.bubs.values()) b.el.remove(); g.bubs.clear(); } }

  const OPS = {
    load: async (c) => { await loadChars(c.cids); api.event({ type: 'loaded', cids: c.cids }); },
    rect: (c) => { rect = c.rect; },
    spawn: (c) => {
      const g = { gid: c.gid, cid: c.cid, x: c.x, face: c.face || 1, clip: null, t: 0, rate: 1, loop: true, z: c.z || 0 };
      if (c.fadeIn) g.fadeIn = { t0: now(), dur: c.fadeIn };
      guests.set(c.gid, g); setClip(g, c.clip || 'idle');
    },
    play: (c) => { const g = guests.get(c.gid); if (!g) return; if (c.face) g.face = c.face; setClip(g, c.clip, c); },
    // 2.1：拖客人 = 拎起来。on：暂停剧本里的走路 / 动作，画成定格 + 晃；off：把拖动的偏移并进位置，从新位置接着走（走路的目标不变 → 自动重新找路）
    hold: (c) => {
      const g = guests.get(c.gid); if (!g) return;
      if (c.on) { if (!g.held) { g.held = { t0: now(), vx: 0 }; g.prev = null; } return; }
      if (!g.held) return;
      g.x = gx(g); user.delete(g.gid); g.held = null;
      if (c.to != null && g.walk) g.walk.to = c.to;
      if (g.walk) { g.face = g.walk.to > g.x ? 1 : -1; if (g.clip !== 'walk') setClip(g, 'walk', { rate: g.rate }); }
      api.event({ type: 'released', gid: g.gid, x: g.x, walking: !!g.walk });
    },
    face: (c) => { const g = guests.get(c.gid); if (g) g.face = c.face; },
    walk: (c) => {
      const g = guests.get(c.gid); if (!g) return;
      if (user.has(g.gid)) { g.x = gx(g); user.delete(g.gid); }
      const st = chars[g.cid].sprites.stand;
      g.walk = { to: c.to, speed: c.speed }; g.face = c.to > g.x ? 1 : -1;
      setClip(g, 'walk', { rate: Math.max(0.6, Math.min(2.2, c.speed / (st * 0.34))) });
      g.stopClip = c.endClip;
    },
    slide: (c) => { const g = guests.get(c.gid); if (g && user.has(g.gid)) { g.x = gx(g); user.delete(g.gid); } if (g) g.slide = { from: g.x, to: c.to, dur: c.dur || 0.5, t0: now() }; },
    say: (c) => { const g = guests.get(c.gid); if (g) say(g, c.text, c.ms == null ? 2200 : c.ms, c); },
    hush: (c) => { const g = guests.get(c.gid); if (g) hushAll(g); },
    lean: (c) => { const g = guests.get(c.gid); if (g) g.lean = c.angle || c.dx ? { angle: c.angle || 0, dx: c.dx || 0 } : null; },
    freeze: (c) => { const g = guests.get(c.gid); if (g) g.frozen = !!c.on; },
    z: (c) => { const g = guests.get(c.gid); if (g) g.z = c.z; },
    fx: (c) => {
      const f = { ...c, t0: now(), dur: c.dur || 1.2 };
      const g0 = c.gid ? guests.get(c.gid) : null;
      if (c.kind === 'burst' && c.gid && g0) { const p = tipPt(g0); f.x = p.x; f.y = p.y + rect.y; }
      if (c.from && g0) { const p = ptOfClip(g0, c.clip, c.from); f.x0 = p.x; f.y0 = p.y + rect.y; }   // 弹道起点 = 当前精灵里的“枪口 / 手”
      if (c.at && g0) { const p = ptOfClip(g0, c.clip, c.at, [chars[g0.cid].sprites.baseline[0] - 30, chars[g0.cid].sprites.baseline[1]]); f.x = p.x; f.y = p.y + rect.y; }
      if (c.kind === 'ghost') { f.hold = c.hold == null ? 0.26 : c.hold; f.fly = c.fly || 0.94; f.dur = f.hold + f.fly; }
      fxs.push(f);
    },
    remove: (c) => { const g = guests.get(c.gid); if (!g) return; hushAll(g); guests.delete(c.gid); if (c.fade) { g.fadeOut = { t0: now(), dur: c.fade }; g.frozen = true; ghosts.add(g); } },
    clear: () => { for (const g of guests.values()) hushAll(g); guests.clear(); ghosts.clear(); fxs = []; frogBub = null; user.clear(); },
    frogBub: (c) => { frogBub = c.r || null; },
  };
  function cmd(c) { try { const r = OPS[c.op] && OPS[c.op](c); if (r && r.catch) r.catch((e) => console.error(e)); } catch (e) { console.error('op', c.op, e); } }
  /** 舞台打开 / 换矩形：d = { chars, k(奶蛙), gk(客人大小倍数), alpha, rect, debug } */
  function init(d) {
    if (d.chars) { chars = {}; for (const c of d.chars) chars[c.id] = c; }
    setOpts(d); rect = d.rect || rect; debug = !!d.debug; fit();
    cv.hidden = false; bubblesEl.hidden = false;
    if (!running) { running = true; last = now(); requestAnimationFrame(frame); }
  }
  function setOpts(d) {
    if (d.k) kp = d.k;
    k = kp * Math.max(0.6, Math.min(1.6, d.gk || 1));
    if (d.alpha != null) alpha = Math.max(0.2, Math.min(1, d.alpha));
    if (d.sizes) sizes = d.sizes;
  }
  function stop() { cmd({ op: 'clear' }); running = false; cv.hidden = true; bubblesEl.hidden = true; }
  /** 屏幕坐标 (x, y) 上是哪个客人（画布 alpha + 包围盒），没有就 null */
  function hit(x, y) {
    if (!running || !guests.size) return null;
    const px = x - rect.x, py = y - rect.y;
    if (px < 0 || py < 0 || px >= rect.width || py >= rect.height) return null;
    const dpr = window.devicePixelRatio || 1;
    const a = ctx.getImageData(Math.floor(px * dpr), Math.floor(py * dpr), 1, 1).data[3];
    if (a < 40) return null;
    let best = null, bd = 1e9;
    for (const g of guests.values()) {
      const c = chars[g.cid], st = c.sprites.stand * k * sizeOf(g), half = st * 0.42, cx = lx(gx(g));
      if (px < cx - half || px > cx + half || py < FOOT() - st * 1.15 || py > FOOT() + 8 * k) continue;
      const d = Math.abs(px - cx) - (g.z || 0) * 0.01; if (d < bd) { bd = d; best = g; }
    }
    return best ? { gid: best.gid, cid: best.cid } : null;
  }
  function nudge(gid, dx) {
    const g = guests.get(gid); if (!g) return;
    const lim = rect.width, base = g.x, cur = user.get(gid) || 0;
    const v = Math.max(-lim, Math.min(lim, cur + dx));
    // 不拖出舞台：画的位置留在 [40, 宽 - 40] 里
    const x = Math.max(rect.x + 40 * kp, Math.min(rect.x + rect.width - 40 * kp, base + v));
    user.set(gid, x - base);
    if (g.held) g.held.vx = Math.max(-0.25, Math.min(0.25, (g.held.vx || 0) - dx * 0.004));   // 甩的方向带一点惯性摆
  }
  function heldOf(gid) { const g = guests.get(gid); return !!(g && g.held); }
  function posOf(gid) { const g = guests.get(gid); return g ? { x: gx(g), foot: rect.y + FOOT(), face: g.face, cid: g.cid } : null; }
  return { init, cmd, setOpts, stop, hit, nudge, posOf, heldOf, setExtraBubbles: (f) => { extraBubbles = f; }, get running() { return running; }, guests, get fxs() { return fxs; } };
  }
  window.NaiwaGuestStage = { create };
})();
