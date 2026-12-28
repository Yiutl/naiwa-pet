/* 奶蛙桌宠 · 2.5 F14：同窗口多只奶蛙的行为（纯逻辑，可单测） */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NaiwaCrowd = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const HATS = ['party', 'bow', 'beanie', 'flower'];
  const COLORS = ['#E9785B', '#6FA8C8', '#8DAA55', '#C58BB8', '#E9A23B'];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function cfg(s) {
    const c = (s && s.crowd) || {};
    const n = Number(c.count);
    return { count: Number.isFinite(n) ? clamp(Math.round(n), 1, 4) : 1, distinct: c.distinct !== false };
  }
  function create(rnd = Math.random) {
    const rand = (a, b) => a + rnd() * (b - a);
    const pick = (a) => a[Math.floor(rnd() * a.length) % a.length];
    let list = [], clock = 0, lastMain = null;
    const say = (c, text, sec = 2) => { c.bubble = { text, until: clock + sec, born: clock }; };
    function setAnim(c, name, loop = true) {
      if (c.anim !== name) { c.anim = name; c.t = 0; }
      c.loop = loop;
    }
    function idle(c, sec) { c.state = 'idle'; c.timer = sec == null ? rand(2, 5) : sec; c.target = c.x; setAnim(c, 'idle'); }

    /** 找一组互不重叠、也不压住障碍（客人）的位置 */
    function findSpot(preferred, c, env, extra = []) {
      const lo = env.lo, hi = Math.max(lo, env.hi);
      const obstacles = [{ x: env.mainX, half: 165 * env.k }, ...list.filter((o) => o !== c && !o.held).map((o) => ({ x: o.x, half: 155 * env.k })), ...(env.obstacles || []), ...extra];
      const score = (x) => obstacles.reduce((s, o) => s + Math.max(0, o.half - Math.abs(x - o.x)), 0);
      let best = clamp(preferred, lo, hi), bestCost = score(best);
      if (bestCost <= 0.01) return best;
      for (let x = lo; x <= hi + 0.1; x += 12 * Math.max(0.5, env.k)) {
        const cost = score(x) + Math.abs(x - preferred) * 0.002;
        if (cost < bestCost) { bestCost = cost; best = x; }
      }
      return best;
    }
    function preferred(i, env) {
      const leftRoom = env.mainX - env.lo, rightRoom = env.hi - env.mainX;
      let side = leftRoom >= rightRoom ? -1 : 1;
      if (env.guestSide) side = -env.guestSide;
      return env.mainX + side * (i + 1) * 190 * env.k;
    }
    function sync(count, env) {
      const n = clamp(Math.round(count || 1), 1, 4) - 1;
      if (list.length > n) list = list.slice(0, n);
      while (list.length < n) {
        const i = list.length;
        const used = new Set(list.map((c) => c.hat));
        const hats = HATS.filter((h) => !used.has(h));
        const c = { id: i + 1, x: 0, y: 0, vy: 0, state: 'idle', anim: 'idle', loop: true, t: rand(0, 2), timer: rand(1.5, 4), target: 0,
          mirror: false, held: false, speed: rand(65, 105), cooldown: rand(3, 6), hat: pick(hats), color: COLORS[(i + Math.floor(rnd() * 2)) % COLORS.length],
          size: [0.88, 0.94, 0.84][i] || 0.9, wide: [1.04, 0.97, 1.02][i] || 1, bubble: null, tilt: 0 };
        c.x = findSpot(preferred(i, env), c, env); c.target = c.x;
        list.push(c);
      }
    }
    function react(c, name, sec, text, toward) {
      if (c.held) return;
      c.state = 'react'; c.timer = sec; c.target = c.x; setAnim(c, name, true);
      if (toward != null) c.faceRight = toward >= c.x;
      if (text) say(c, text, Math.min(sec, 2.2));
    }
    function mainAction(name, env) {
      if (name === 'laugh') {
        for (const c of list) {
          if (c.held || c.y > 0) continue;
          react(c, 'laugh', rand(1.8, 2.6), rnd() < 0.65 ? pick(['哟齁齁齁！', '笑什么？我也笑！', '哈哈哈哈！', '带我一个！']) : '', env.mainX);
        }
      }
    }
    function grab(c, x, y) {
      if (!c) return;
      c.held = true; c.grab = { x: x - c.x, y: y - c.y };
      c.bubble = null;
    }
    function move(c, x, y, env) {
      if (!c || !c.held) return;
      c.x = clamp(x - c.grab.x, env.lo, Math.max(env.lo, env.hi));
      c.y = clamp(y - c.grab.y, 0, env.maxLift || 200 * env.k);
    }
    function release(c) {
      if (!c || !c.held) return;
      c.held = false; c.grab = null; c.vy = 0;
      c.state = 'drop'; c.timer = 0;
      if (c.y <= 0) idle(c, 1.2);
    }
    function releaseAll() { for (const c of list) if (c.held) release(c); }
    function relocate(env) {
      // 客人来访：把同伴挪到另一侧，给客人让位
      const old = list; list = [];
      for (const [i, c] of old.entries()) {
        if (!c.held) {
          const others = list;
          void others;
          c.x = findSpot(preferred(i, env), c, env);
          c.target = c.x;
          if (c.state === 'walk') idle(c, 2);
        }
        list.push(c);
      }
    }
    function step(dt, env) {
      clock += dt;
      const k = env.k;
      for (const c of list) {
        if (c.bubble && clock >= c.bubble.until) c.bubble = null;
        if (c.held) { c.tilt = Math.sin(clock * 5) * 0.04; continue; }   // 拎起：动画和行为全部暂停
        c.tilt = 0;
        c.cooldown -= dt;
        if (c.state === 'drop') {
          c.vy += 1800 * k * dt; c.y -= c.vy * dt;
          if (c.y <= 0) { c.y = 0; c.vy = 0; idle(c, rand(1, 2.5)); }
          continue;
        }
        c.t += dt;
        if (env.sleeping) { setAnim(c, 'sleepLoop'); c.t = 0; c.state = 'sleep'; c.bubble = null; continue; }
        if (c.state === 'sleep') idle(c, 1);
        if (env.dancing) {
          c.state = 'dance'; setAnim(c, env.hasDance ? 'dance' : 'idle');
          continue;
        }
        if (c.state === 'dance') idle(c, rand(0.5, 1.5));

        // 凑近：偶尔互瞪或碰头
        if (c.cooldown <= 0 && (c.state === 'idle' || c.state === 'walk' || c.state === 'emote')) {
          let near = null, nd = 1e9;
          const d0 = Math.abs(c.x - env.mainX);
          if (d0 < 175 * k) { near = { x: env.mainX, main: true }; nd = d0; }
          for (const o of list) if (o !== c && !o.held) { const d = Math.abs(c.x - o.x); if (d < 150 * k && d < nd) { near = { x: o.x, c: o }; nd = d; } }
          if (near) {
            c.cooldown = rand(6, 12);
            if (rnd() < 0.55) {
              const bump = rnd() < 0.5;
              react(c, bump ? 'shock' : 'sideEye', 1.8, bump ? pick(['咚！', '哎哟，头好硬。', '你也是奶蛙？']) : pick(['……', '你看我干嘛？', '……（瞪）']), near.x);
              c.bump = bump ? 1 : 0;
              if (near.c && !near.c.held && ['idle', 'walk', 'emote'].includes(near.c.state)) {
                near.c.cooldown = rand(6, 12);
                react(near.c, bump ? 'shock' : 'sideEye', 1.8, '', c.x);
                near.c.bump = bump ? 1 : 0;
              }
              if (env.onMeet) env.onMeet(c, near);
              continue;
            }
          }
        }

        if (c.state === 'walk') {
          const d = c.target - c.x, adv = c.speed * k * dt;
          c.mirror = d < 0;
          if (Math.abs(d) <= adv) { c.x = c.target; idle(c); }
          else c.x += Math.sign(d) * adv;
        } else {
          c.timer -= dt;
          if (c.timer <= 0) {
            c.bump = 0;
            const r = rnd();
            if (r < 0.5) {
              let pref;
              const q = rnd();
              if (env.guestSide) pref = preferred(c.id - 1, env) + rand(-60, 60) * k;
              else if (q < 0.3) pref = env.mainX + (c.x < env.mainX ? -1 : 1) * 145 * k;   // 偶尔凑近主奶蛙
              else pref = env.mainX + (rnd() < 0.5 ? -1 : 1) * rand(170, 650) * k;
              c.target = findSpot(pref, c, env);
              if (Math.abs(c.target - c.x) > 15 * k) { c.state = 'walk'; setAnim(c, 'walk'); }
              else idle(c);
            } else if (r < 0.78) {
              c.state = 'emote'; c.timer = rand(1.8, 3);
              setAnim(c, pick(['sideEye', 'tiltSmile', 'wave']), false);
              if (rnd() < 0.3) say(c, pick(['……', '嗯？', '嘿嘿。', '今天也是奶蛙。', '我是第' + (c.id + 1) + '只。']), 1.8);
            } else idle(c, rand(2, 5));
          }
        }
        c.x = clamp(c.x, env.lo, Math.max(env.lo, env.hi));
      }
      if (env.dancing && list.length) {
        // 跳舞时摊开手臂会变宽：保持左右顺序，平滑拉开距离
        const gap = 225 * k;
        const nodes = [{ x: env.mainX, main: true }, ...list.filter((c) => !c.held && c.state !== 'drop').map((c) => ({ x: c.x, c }))].sort((a, b) => a.x - b.x);
        const target = nodes.map((n) => n.x);
        for (let it = 0; it < 30; it++) {
          for (let i = 0; i < nodes.length - 1; i++) {
            const d = target[i + 1] - target[i];
            if (d >= gap) continue;
            const push = gap - d, a = nodes[i], b = nodes[i + 1];
            if (a.main) target[i + 1] += push;
            else if (b.main) target[i] -= push;
            else { target[i] -= push / 2; target[i + 1] += push / 2; }
          }
          for (let i = 0; i < nodes.length; i++) if (!nodes[i].main) target[i] = clamp(target[i], env.lo + 25 * k, Math.max(env.lo + 25 * k, env.hi - 25 * k));
        }
        nodes.forEach((n, i) => {
          if (n.main) return;
          const d = target[i] - n.c.x, max = 420 * k * dt;
          n.c.x += clamp(d, -max, max);
          n.c.target = n.c.x;
        });
      }
      lastMain = env.mainX;
    }
    return { sync, step, mainAction, grab, move, release, releaseAll, relocate, findSpot, react, say, get list() { return list; }, get clock() { return clock; }, get lastMain() { return lastMain; } };
  }
  return { cfg, create, HATS };
});
