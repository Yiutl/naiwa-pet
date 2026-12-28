// 2.5 F14：同伴奶蛙。只从主奶蛙的精灵缓存取图，画在同一个舞台窗口里。
const C = window.NaiwaCrowd, Lay = window.NaiwaBubbleLayout;
const INK = '#3A3418';

export function createCrowd(h) {
  const M = h.M;
  const model = C.create();
  const cv = document.getElementById('cc'), g = cv.getContext('2d');
  const bubbles = document.getElementById('cbubbles');
  const probe = document.createElement('canvas'); probe.width = probe.height = 1;
  const pg = probe.getContext('2d', { willReadFrequently: true });
  let down = null, visible = false, wasVisiting = false, retryAt = 0, drawn = [], lastCount = 1;
  const els = new Map();

  function env() {
    const k = h.k(), rect = h.stage().rect;
    const lo = (rect ? rect.x : h.wa().x) + 85 * k;
    const hi = (rect ? rect.x + rect.width : h.wa().x + h.wa().width) - 85 * k;
    const guests = h.guests();
    const mainX = h.mainX();
    let guestSide = 0;
    if (guests.length) {
      const avg = guests.reduce((a, b) => a + b.x, 0) / guests.length;
      guestSide = avg < mainX ? -1 : 1;
    } else if (h.visiting()) guestSide = h.visitSide();
    return { k, lo, hi: Math.max(lo, hi), mainX, guestSide,
      obstacles: guests.map((q) => ({ x: q.x, half: (q.half || 90 * k) + 75 * k })),
      sleeping: h.sleeping(), dancing: h.dance().dancing, hasDance: !!M.actions.dance,
      maxLift: Math.max(0, (rect ? rect.height : 480 * k) - 330 * k),
      onMeet: (c, near) => {
        if (near.main && h.mainIdle() && Math.random() < 0.7) h.mainReact(c.bump ? 'shock' : 'sideEye');
        h.affectOnce('crowdMeet');
      } };
  }

  function hide() {
    if (down) { model.releaseAll(); down = null; }
    if (visible || !cv.hidden) {
      cv.hidden = true; bubbles.hidden = true;
      cv.width = 1; cv.height = 1;
      bubbles.innerHTML = ''; els.clear();
    }
    visible = false; drawn = [];
  }

  function suspend() {
    const st = h.stage();
    if (!st) return;
    if (down) { model.releaseAll(); down = null; }
    st.setCrowd(false);
    hide();
  }

  function hat(c, x, y) {
    g.save(); g.translate(x, y + 3); g.rotate(-0.12); g.scale(0.78, 0.78);
    g.lineWidth = 2.4; g.strokeStyle = INK; g.lineJoin = 'round'; g.fillStyle = c.color;
    g.beginPath();
    if (c.hat === 'party') {
      g.moveTo(-20, 0); g.lineTo(3, -39); g.lineTo(21, 0); g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.arc(3, -40, 5, 0, Math.PI * 2); g.fillStyle = '#FFF8E2'; g.fill(); g.stroke();
      g.beginPath(); g.moveTo(-10, -16); g.lineTo(13, -18); g.strokeStyle = '#FFF8E2'; g.stroke();
    } else if (c.hat === 'bow') {
      g.moveTo(0, -8); g.lineTo(-25, -22); g.lineTo(-23, 5); g.closePath();
      g.moveTo(0, -8); g.lineTo(25, -22); g.lineTo(23, 5); g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.arc(0, -8, 6, 0, Math.PI * 2); g.fillStyle = '#FFF8E2'; g.fill(); g.stroke();
    } else if (c.hat === 'beanie') {
      g.moveTo(-30, 0); g.bezierCurveTo(-30, -36, 30, -36, 30, 0); g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.rect(-33, -6, 66, 11); g.fillStyle = '#FFF8E2'; g.fill(); g.stroke();
    } else {
      for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5; g.moveTo(Math.cos(a) * 11 + 9, -10 + Math.sin(a) * 11); g.arc(Math.cos(a) * 11, -10 + Math.sin(a) * 11, 9, 0, Math.PI * 2); }
      g.fill(); g.stroke();
      g.beginPath(); g.arc(0, -10, 6, 0, Math.PI * 2); g.fillStyle = '#FFF8E2'; g.fill(); g.stroke();
    }
    g.restore();
  }

  function frame(dt, now) {
    const st = h.stage(); if (!st) return;
    const conf = C.cfg(h.settings());
    const want = conf.count > 1 && h.allowed();
    if (!want) {
      if (st.crowd) st.setCrowd(false);
      hide();
      if (conf.count <= 1 && model.list.length) model.sync(1, env());
      lastCount = conf.count;
      return;
    }
    if (!st.crowd) {
      if (now < retryAt) return;
      st.setCrowd(true);
      retryAt = now + 300;
    }
    if (!st.active) { hide(); return; }

    const e = env();
    const visiting = h.visiting();
    const before = model.list.length;
    model.sync(conf.count, e);
    if (conf.count > lastCount && conf.count > 1) {
      h.affectOnce('crowd2');
      if (conf.count === 4) h.affectOnce('crowd4');
    }
    lastCount = conf.count;
    const guestKey = h.guests().length > 0;
    if ((visiting && !wasVisiting) || (guestKey && !frame.guestKey)) {
      if (before) model.relocate(e);
    }
    frame.guestKey = guestKey;
    wasVisiting = visiting;
    model.step(dt, e);
    render(now, conf, e);
  }

  function render(now, conf, e) {
    const st = h.stage(), rect = st.rect, k = e.k, dpr = h.dpr();
    const w = Math.round(rect.width * dpr), hh = Math.round(rect.height * dpr);
    if (cv.width !== w || cv.height !== hh) { cv.width = w; cv.height = hh; }
    cv.style.width = rect.width + 'px'; cv.style.height = rect.height + 'px';
    cv.hidden = false; bubbles.hidden = false; visible = true;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, hh);
    const [BX, BY] = M.baseline;
    const foot = h.footY();
    const dance = h.dance();
    drawn = [];
    const order = model.list.slice().sort((a, b) => Number(a.held) - Number(b.held));
    for (const c of order) {
      let name = c.held ? 'dangle' : c.anim;
      if (!M.actions[name]) name = 'idle';
      let sp = h.sprite(name);
      if (!sp) { name = 'idle'; sp = h.sprite('idle'); }
      if (!sp) continue;
      const a = M.actions[name];
      let idx = Math.floor(c.t * M.fps);
      if (c.loop) idx %= a.seq.length; else idx = Math.min(a.seq.length - 1, idx);
      let rot = 0, dx = 0, dy = 0, qx = 1, qy = 1;
      if (c.held) { idx = 0; rot = c.tilt; }
      else if (c.state === 'dance') {
        const phase = dance.beats + dance.frac + (c.id % 2 ? 0 : 0);
        idx = Math.floor(((phase / 4) % 1) * a.seq.length);
        const dir = (dance.beats + c.id) % 2 ? 1 : -1;
        rot = dir * 0.10 * (0.35 + 0.65 * dance.pulse);
        dy = -dance.pulse * (10 + c.id * 3);
        qy = 1 - 0.06 * dance.pulse; qx = 1 + 0.05 * dance.pulse;
      } else if (c.state === 'react' && c.bump) {
        const u = Math.max(0, Math.min(1, 1 - c.timer / 1.8));
        const toward = c.faceRight ? 1 : -1;
        rot = toward * Math.sin(u * Math.PI * 2) * 0.16;
      } else if (c.state === 'sleep') {
        idx = 0; qy = 1 + Math.sin(now / 700 + c.id) * 0.012;
      } else if (c.state === 'idle') {
        qy = 1 + Math.sin(now / 650 + c.id * 1.7) * 0.012;
      }
      const cell = a.seq[Math.max(0, Math.min(a.seq.length - 1, idx))];
      const size = conf.distinct ? c.size : 1;
      const wide = conf.distinct ? c.wide : 1;
      let mirror = false;
      if (name === 'walk') mirror = c.mirror;
      else if (c.state === 'react' && c.faceRight != null) mirror = !c.faceRight && name === 'sideEye';
      else if (c.state === 'dance') mirror = c.id % 2 === 1;
      const x = c.x - rect.x, y = foot - rect.y - c.y;
      const m = new DOMMatrix();
      m.translateSelf(x, y + dy * k);
      m.rotateSelf(rot * 180 / Math.PI);
      m.scaleSelf(k * size * wide * qx * (mirror ? -1 : 1), k * size * qy);
      g.save();
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.transform(m.a, m.b, m.c, m.d, m.e, m.f);
      g.globalAlpha = h.alpha();
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      const col = cell % a.cols, row = Math.floor(cell / a.cols), r = sp.r;
      g.drawImage(sp.img, col * a.fw * r, row * a.fh * r, a.fw * r, a.fh * r, a.ox - BX, a.oy - BY, a.fw, a.fh);
      const top = a.tops && a.tops[cell] != null ? a.tops[cell] : BY - M.stand;
      const cx = a.cxs && a.cxs[cell] != null ? a.cxs[cell] : BX;
      if (conf.distinct && c.state !== 'sleep') {
        const eyes = a.eyes && a.eyes[cell];
        const hx = eyes ? (eyes[0] + eyes[2]) / 2 : cx;
        // 按眼睛定位头顶：举手或大笑时，精灵最高点不一定是头顶
        const hy = eyes ? (eyes[1] + eyes[3]) / 2 - 19 : top;
        hat(c, hx - BX, hy - BY);
      }
      g.restore();
      const head = m.transformPoint(new DOMPoint(cx - BX, top - BY));
      const hatH = conf.distinct && c.state !== 'sleep' ? 38 * k * size : 0;
      drawn.push({ c, m, sp, a, cell, headX: head.x, headY: head.y - hatH });
      if (c.state === 'dance' && !c.held) {
        const u = dance.frac;
        if ((dance.beats + c.id) % 2 === 0 || u < 0.5) {
          g.save(); g.setTransform(dpr, 0, 0, dpr, 0, 0);
          g.globalAlpha = h.alpha() * (1 - u * 0.7);
          g.font = `700 ${Math.round(25 * k)}px "Segoe UI Symbol", "DejaVu Sans", sans-serif`;
          g.textAlign = 'center'; g.lineWidth = 3 * k; g.strokeStyle = '#FFF8E2';
          const nx = head.x + (c.id % 2 ? 1 : -1) * 82 * k, ny = head.y + (35 - u * 35) * k;
          const glyph = c.id % 2 ? '♫' : '♪';
          g.strokeText(glyph, nx, ny); g.fillStyle = c.color; g.fillText(glyph, nx, ny);
          g.restore();
        }
      }
      if (c.state === 'sleep') {
        g.save(); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalAlpha = h.alpha();
        g.fillStyle = INK; g.font = `700 ${Math.round(18 * k)}px sans-serif`;
        g.fillText('zZ', head.x + 30 * k, head.y - 12 * k); g.restore();
      }
    }
    layoutBubbles();
  }

  function layoutBubbles() {
    const st = h.stage(); if (!st || !st.active) return;
    const rect = st.rect, k = h.k();
    bubbles.style.setProperty('--k', k);
    const items = [], live = new Set();
    for (const d of drawn) {
      const c = d.c; if (!c.bubble || c.held) continue;
      live.add(c.id);
      let el = els.get(c.id);
      if (!el) { el = document.createElement('div'); el.className = 'b'; bubbles.appendChild(el); els.set(c.id, el); }
      if (el.textContent !== c.bubble.text) el.textContent = c.bubble.text;
      items.push({ el, w: el.offsetWidth, h: el.offsetHeight, hx: d.headX, x: d.headX - el.offsetWidth / 2, y: d.headY - el.offsetHeight - 12 * k, born: c.bubble.born });
    }
    for (const [id, el] of els) if (!live.has(id)) { el.remove(); els.delete(id); }
    const fixed = h.fixedBubbles().map((b) => ({ x: b.x - rect.x, y: b.y - rect.y, w: b.w, h: b.h }));
    Lay.layout(items, fixed, { width: rect.width, height: rect.height, gap: 6 * k, pad: 4 });
    for (const it of items) {
      it.el.style.translate = `${Math.round(it.x)}px ${Math.round(it.y)}px`;
      it.el.style.setProperty('--tail', Math.round(Math.max(14, Math.min(it.w - 14, it.hx - it.x))) + 'px');
    }
  }

  /** 逐像素命中：把窗口坐标反变换回精灵，读取该像素的 alpha */
  function at(clientX, clientY) {
    if (!visible) return null;
    const [BX, BY] = M.baseline;
    for (let i = drawn.length - 1; i >= 0; i--) {
      const d = drawn[i], a = d.a;
      const p = d.m.inverse().transformPoint(new DOMPoint(clientX, clientY));
      const lx = p.x - (a.ox - BX), ly = p.y - (a.oy - BY);
      if (lx < 0 || ly < 0 || lx >= a.fw || ly >= a.fh) continue;
      const r = d.sp.r, col = d.cell % a.cols, row = Math.floor(d.cell / a.cols);
      try {
        pg.clearRect(0, 0, 1, 1);
        pg.drawImage(d.sp.img, Math.floor((col * a.fw + lx) * r), Math.floor((row * a.fh + ly) * r), 1, 1, 0, 0, 1, 1);
        if (window.NaiwaOpacity.hit(pg.getImageData(0, 0, 1, 1).data[3])) return d.c;
      } catch (_) { /* 图片刚被淘汰 */ }
    }
    return null;
  }
  function screenPoint(e) {
    const rect = h.stage().rect;
    return { x: rect.x + e.clientX, y: h.footY() - (rect.y + e.clientY) };
  }
  function press(e) {
    const c = at(e.clientX, e.clientY); if (!c) return false;
    const p = screenPoint(e);
    down = { c, sx: e.screenX, sy: e.screenY, p, moved: false };
    return true;
  }
  function move(e) {
    if (!down) return;
    if (!h.stage().active) { reset(); return; }
    if (!down.moved && Math.hypot(e.screenX - down.sx, e.screenY - down.sy) > 6) {
      down.moved = true;
      model.grab(down.c, down.p.x, down.p.y);
    }
    if (down.moved) {
      const dx = e.screenX - down.sx, dy = e.screenY - down.sy;
      model.move(down.c, down.p.x + dx, down.p.y - dy, env());
    }
  }
  function up() {
    if (!down) return false;
    const d = down; down = null;
    if (d.moved) { model.release(d.c); h.affectOnce('crowdDrag'); }
    else if (!h.sleeping()) {
      const lines = ['干嘛戳我？', '我是分身。大概。', '嘿嘿。', '别戳，戳漏了。'];
      model.react(d.c, 'tiltSmile', 1.6, lines[Math.floor(Math.random() * lines.length)], h.mainX());
    }
    return true;
  }
  function reset() { if (down && down.moved) model.release(down.c); down = null; model.releaseAll(); }

  return { model, frame, at, press, move, up, reset, suspend, hide,
    get pressed() { return !!down; },
    get visible() { return visible; },
    bubbleRects() {
      const st = h.stage(); if (!visible || !st || !st.active) return [];
      return [...els.values()].map((el) => {
        const r = el.getBoundingClientRect();
        return { x: st.rect.x + r.left, y: st.rect.y + r.top, w: r.width, h: r.height };
      });
    },
    debug() { return { visible, count: model.list.length, companions: model.list.map((c) => ({ id: c.id, x: Math.round(c.x), y: Math.round(c.y), state: c.state, anim: c.anim, held: c.held, hat: c.hat })) }; } };
}
