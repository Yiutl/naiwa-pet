// 2.5 真实渲染验证：xvfb + Electron + Chrome DevTools Protocol。输出到 progress25/
const { spawn, execFileSync } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'progress25'); fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const DISPLAY = ':' + (process.env.DNUM || 85);
const PORT = 9350;
const W = 1600, H = 900;

async function main() {
  const procs = [];
  const start = (cmd, args, opts = {}) => { const p = spawn(cmd, args, { cwd: ROOT, stdio: 'ignore', ...opts }); procs.push(p); return p; };
  let ws;
  try {
    start('Xvfb', [DISPLAY, '-screen', '0', `${W}x${H}x24`]);
    await sleep(800);
    const env = { ...process.env, DISPLAY };
    try { execFileSync('xsetroot', ['-solid', '#efe6cf'], { env }); } catch (_) {}
    start('picom', ['--backend', 'xrender', '--no-vsync'], { env });
    const ud = fs.mkdtempSync(path.join(os.tmpdir(), 'naiwa-v25-'));
    const settings = { firstRunDone: true, restMinutes: 0, freq: 'light', visits: false, scale: 1, outfit: 'none', pos: { x: 850, y: 400 }, mute: true, voiceInit: true,
      reminders: { water: { on: false }, sit: { on: false }, dash: false }, crowd: { count: 1, distinct: true }, dance: { on: true, sensitivity: 'normal' } };
    fs.writeFileSync(path.join(ud, 'naiwa-settings.json'), JSON.stringify(settings));
    const hd = path.join(ud, 'hd', 'sprites-hd');
    fs.mkdirSync(path.join(hd, 'pet'), { recursive: true }); fs.mkdirSync(path.join(hd, 'characters'), { recursive: true });
    fs.symlinkSync(path.join(ROOT, 'src/renderer/pet/sprites/2x'), path.join(hd, 'pet/2x'));
    for (const id of fs.readdirSync(path.join(ROOT, 'src/characters'))) {
      const src = path.join(ROOT, 'src/characters', id, 'sprites');
      if (!fs.existsSync(path.join(src, 'sprites.json'))) continue;
      if (process.env.OLD_HD && ['naigou', 'naidan'].includes(id)) continue;
      fs.mkdirSync(path.join(hd, 'characters', id), { recursive: true });
      fs.symlinkSync(src, path.join(hd, 'characters', id, 'sprites'));
    }
    const log = fs.openSync(path.join(OUT, 'verify.log'), 'w');
    const e = { ...env, NAIWA_CLOCK: process.env.NAIWA_CLOCK || '2026-12-29T15:00:00+09:00', NAIWA_DEBUG: '1', NAIWA_USERDATA: ud, NAIWA_PANEL: 'settings' };
    if (!process.env.NO_HD) e.NAIWA_HD = hd;
    const el = start(path.join(ROOT, 'node_modules/.bin/electron'), ['.', '--no-sandbox', `--remote-debugging-port=${PORT}`], { env: e, stdio: ['ignore', log, log], detached: true });
    procs.pop(); procs.push({ kill() { try { process.kill(-el.pid); } catch (_) {} } });

    async function targets() { try { return await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); } catch (_) { return []; } }
    async function connect(match) {
      for (let i = 0; i < 100; i++) {
        const t = (await targets()).find((x) => x.type === 'page' && x.url.includes(match));
        if (t) {
          const sock = new WebSocket(t.webSocketDebuggerUrl);
          await new Promise((res, rej) => { sock.onopen = res; sock.onerror = rej; });
          let id = 0; const pending = new Map();
          sock.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
          const send = (method, params = {}) => new Promise((res) => { const n = ++id; pending.set(n, res); sock.send(JSON.stringify({ id: n, method, params })); });
          const ev = async (expr) => {
            const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, userGesture: true });
            if (r.result && r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails) + ' in ' + expr);
            return r.result && r.result.result ? r.result.result.value : undefined;
          };
          return { sock, ev, send };
        }
        await sleep(300);
      }
      throw new Error('no target ' + match);
    }
    const pet = await connect('/renderer/pet/'); ws = pet.sock;
    const ev = pet.ev;
    for (let i = 0; i < 200; i++) { if (await ev('!!window.__naiwa25')) break; await sleep(300); }
    assert.ok(await ev('!!window.__naiwa25'), 'renderer booted');
    await sleep(1500);
    const panel = await connect('/renderer/panel/');
    const set = (p) => panel.ev(`window.naiwa.set(${JSON.stringify(p)}).then(() => true)`);
    const shot = async (name) => {
      const r = await pet.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
      if (!r.result || !r.result.data) throw new Error('capture failed ' + JSON.stringify(r));
      const tmp = path.join(OUT, name + '-cdp.png');
      fs.writeFileSync(tmp, Buffer.from(r.result.data, 'base64'));
      const pos = await ev(`({x: window.screenX, y: window.screenY})`);
      execFileSync('python3', ['-c', 'from PIL import Image; import sys; im=Image.open(sys.argv[1]).convert("RGBA"); bg=Image.new("RGBA",(1600,900),(239,230,207,255)); bg.alpha_composite(im,(int(sys.argv[3]),int(sys.argv[4]))); bg.convert("RGB").save(sys.argv[2])', tmp, path.join(OUT,name+'.png'), String(pos.x), String(pos.y)]);
      fs.unlinkSync(tmp);
    };
    const state = () => ev(`JSON.stringify({stage:__naiwa25.stage(),crowd:__naiwa25.crowd(),dance:__naiwa25.dance(),mem:__naiwaTest.mem(),guests:[...__stage.layer.guests.keys()]})`).then(JSON.parse);
    const report = async (label) => { const s = await state(); console.log(label, JSON.stringify(s)); return s; };

    let s = await report('initial');
    await ev('__naiwa25.wake(); true'); await sleep(1800);
    assert.equal(s.stage.active, false);
    assert.equal(s.dance.status, 'unsupported');

    await set({ crowd: { count: 4 } }); await sleep(1200);
    s = await report('four');
    assert.equal(s.stage.active, true); assert.equal(s.crowd.visible, true); assert.equal(s.crowd.count, 3);
    if (!process.env.NO_HD) assert.equal(s.mem.n1, 0);

    // 逐像素命中和拖动
    const pts = await ev(`(() => {
      const st=__stage.rect, out=[];
      for (const c of __naiwa25.crowdModel.list) {
        const x=Math.round(c.x-st.x);
        let y=-1;
        for(let yy=innerHeight-1;yy>0;yy-=4){ }
        const cc=document.getElementById('cc'), g=cc.getContext('2d'), d=cc.width/innerWidth;
        for(let yy=innerHeight-1; yy>innerHeight-400; yy-=2){ if(g.getImageData(Math.floor(x*d),Math.floor(yy*d),1,1).data[3]>200){ y=yy-90; break; } }
        out.push({id:c.id,x,y});
      }
      return out;
    })()`);
    console.log('points', JSON.stringify(pts));
    const p = pts[0];
    const mouse = async (type, x, y) => ev(`(() => { const r=__stage.rect||{x:0,y:0}; window.dispatchEvent(new MouseEvent(${JSON.stringify(type)},{clientX:${x},clientY:${y},screenX:r.x+${x},screenY:r.y+${y},button:0,bubbles:true})); return true; })()`);
    // 用当前同伴位置重新取点
    const cur = await ev(`(() => { const c=__naiwa25.crowdModel.list[0], r=__stage.rect; return {x:c.x-r.x, foot:innerHeight-14}; })()`);
    const cx = Math.round(cur.x), cy = Math.round(cur.foot - 110);
    await mouse('mousedown', cx, cy);
    await mouse('mousemove', cx + 20, cy - 70);
    await sleep(200);
    s = await report('drag');
    assert.equal(s.crowd.companions[0].held, true);
    await shot('drag');
    await mouse('mouseup', cx + 20, cy - 70);
    await sleep(1000);
    s = await report('released');
    assert.equal(s.crowd.companions[0].held, false);
    assert.equal(s.crowd.companions[0].y, 0);

    await ev(`(() => { const m=__naiwa25.crowdModel; m.list.forEach((c,i)=>m.say(c,['今天也是奶蛙。','你看我干嘛？','嘿嘿。'][i],4)); __naiwa25.play('laugh'); return true; })()`);
    await sleep(500);
    s = await report('laugh');
    assert.ok(s.crowd.companions.every((c) => c.anim === 'laugh'));
    await shot('crowd');
    await sleep(3000);

    await panel.ev(`window.naiwa.dance('trial',120)`);
    await sleep(2250);
    s = await report('dance');
    assert.equal(s.dance.dancing, true);
    assert.ok(s.crowd.companions.every((c) => c.state === 'dance'));
    await shot('dance');

    await ev('__naiwa25.rest(), true'); await sleep(1200);
    s = await report('sleep');
    assert.equal(s.dance.dancing, false);
    await ev('__naiwa25.wake(), true'); await sleep(2500);

    // 客人来访共用舞台
    for (const kind of ['naigou', 'naidan', 'dogegg']) {
      await ev(`__naiwa25.visit(${JSON.stringify(kind)}); true`);
      const sig = kind === 'naidan' ? 'pop' : 'present';
      let found = false;
      for (let i = 0; i < 160; i++) {
        found = await ev(`[...__stage.layer.guests.values()].some(g=>g.clip===${JSON.stringify(sig)} && g.t>${kind === 'naidan' ? 1.75 : 1.1})`);
        if (found) break;
        await sleep(100);
      }
      s = await report('visit ' + kind);
      assert.ok(found, kind + ' signature');
      assert.equal(s.stage.active, true); assert.equal(s.crowd.visible, true);
      await shot('visit-' + kind);
      await ev(`__naiwa25.abortVisit(); true`);
      let ended = false;
      for (let i = 0; i < 300; i++) {
        await sleep(200);
        if (await ev(`__stage.layer.guests.size===0 && !__naiwa25.visiting()`)) { ended = true; break; }
      }
      s = await report('after ' + kind);
      assert.ok(ended, kind + ' ended');
      assert.equal(s.stage.active, true);
    }

    await set({ scale: 0.8 }); await sleep(1500);
    s = await report('scale');
    assert.equal(s.stage.active, true);
    assert.equal(s.stage.rect.y + s.stage.rect.height, H); assert.equal(s.crowd.visible, true);
    await shot('scale');
    await set({ scale: 1 }); await sleep(1200);

    execFileSync('xdotool', ['key', 'ctrl+alt+b'], { env }); await sleep(1000);
    s = await report('boss');
    assert.equal(s.stage.active, false);
    execFileSync('xdotool', ['key', 'ctrl+alt+b'], { env }); await sleep(1500);
    s = await report('boss back');
    assert.equal(s.stage.active, true);

    await set({ crowd: { count: 1, distinct: false } }); await sleep(1000);
    s = await report('single');
    assert.equal(s.stage.active, false); assert.equal(s.crowd.visible, false);

    const panelShot = await panel.send('Page.captureScreenshot', { format: 'png' });
    if (panelShot.result) fs.writeFileSync(path.join(OUT, 'panel.png'), Buffer.from(panelShot.result.data, 'base64'));
    panel.sock.close();
    console.log('VERIFY OK');
  } finally {
    try { ws && ws.close(); } catch (_) {}
    for (const p of procs.reverse()) { try { p.kill(); } catch (_) {} }
  }
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
