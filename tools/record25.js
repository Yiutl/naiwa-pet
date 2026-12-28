// 2.5 预览录制：xvfb + Electron + Chrome DevTools Protocol。输出到 progress25/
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

    await ev('__naiwa25.wake(); true'); await sleep(1800);
    const REC = path.join(OUT, 'rec'); fs.rmSync(REC, { recursive: true, force: true }); fs.mkdirSync(REC, { recursive: true });
    const meta = [];
    async function capture(scene, n) {
      for (let i = 0; i < n; i++) {
        const t0 = Date.now();
        const pos = await ev(`({x: window.screenX, y: window.screenY, w: innerWidth, h: innerHeight})`);
        const top = Math.max(0, 480 - pos.y);
        const r = await pet.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: top, width: pos.w, height: Math.max(1, pos.h - top), scale: 1 } });
        if (!r.result || !r.result.data) throw new Error('capture failed');
        const file = `${scene}-${String(i).padStart(3, '0')}.png`;
        fs.writeFileSync(path.join(REC, file), Buffer.from(r.result.data, 'base64'));
        meta.push({ scene, file, x: pos.x, y: pos.y + top });
        await sleep(Math.max(0, 100 - (Date.now() - t0)));
      }
      console.log('recorded', scene, n);
    }
    for (const kind of ['naigou', 'naidan', 'dogegg']) {
      await set({ crowd: { count: kind === 'dogegg' ? 4 : 1 } }); await sleep(800);
      await ev(`__naiwa25.visit(${JSON.stringify(kind)}); true`);
      const sig = kind === 'naidan' ? 'pop' : 'present';
      let found = false;
      for (let i = 0; i < 200; i++) {
        found = await ev(`[...__stage.layer.guests.values()].some(g=>g.clip===${JSON.stringify(sig)} && g.t>${kind === 'naidan' ? 0.8 : 0.4})`);
        if (found) break;
        await sleep(80);
      }
      assert.ok(found, kind);
      await capture(kind, kind === 'dogegg' ? 18 : 24);
      await ev('__naiwa25.abortVisit(); true');
      for (let i = 0; i < 100; i++) { await sleep(150); if (await ev(`__stage.layer.guests.size===0 && !__naiwa25.visiting()`)) break; }
      await sleep(500);
    }
    await set({ crowd: { count: 4, distinct: true } }); await sleep(1500);
    await ev(`(() => { const m=__naiwa25.crowdModel; m.list.forEach((c,i)=>m.say(c,['今天也是奶蛙。','你看我干嘛？','嘿嘿。'][i],3)); __naiwa25.play('laugh'); return true; })()`);
    await capture('crowd', 24);
    await sleep(1500);
    await panel.ev(`window.naiwa.dance('trial',120)`);
    await sleep(1500);
    await capture('dance', 30);
    fs.writeFileSync(path.join(REC, 'meta.json'), JSON.stringify(meta, null, 1));
    panel.sock.close();
    console.log('RECORD OK');
  } finally {
    try { ws && ws.close(); } catch (_) {}
    for (const p of procs.reverse()) { try { p.kill(); } catch (_) {} }
  }
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
