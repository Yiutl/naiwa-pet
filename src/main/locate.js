// 找“真正的文件图标位置”：Windows 上调 PowerShell + UI Automation；失败/超时就退回鼠标位置
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const G = require('./geometry');

const SCRIPT = path.join(__dirname, 'win', 'locate-icon.ps1');

function buildScript(filePath, scriptText) {
  const b64 = Buffer.from(String(filePath), 'utf8').toString('base64');
  return `$NaiwaPathB64 = '${b64}'\n` + scriptText;
}

/** powershell -EncodedCommand 需要 UTF-16LE 的 base64（避免 stdin 逐行解析把 here-string 拆坏） */
function encodeCommand(script) { return Buffer.from(script, 'utf16le').toString('base64'); }

/** 解析 helper 输出（取最后一行 JSON） */
function parseOutput(stdout) {
  const lines = String(stdout || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!lines[i].startsWith('{')) continue;
    try {
      const o = JSON.parse(lines[i]);
      if (o && o.ok && [o.x, o.y, o.w, o.h].every(Number.isFinite) && o.w > 0 && o.h > 0) {
        return { ok: true, src: o.src || '?', rect: { x: o.x, y: o.y, width: o.w, height: o.h }, name: o.name };
      }
      return { ok: false, reason: (o && (o.reason || o.error)) || 'bad' };
    } catch (_) { /* 下一行 */ }
  }
  return { ok: false, reason: 'no-json' };
}

/** 跑 helper（只在 Windows），timeoutMs 内没结果就放弃 */
function runHelper(filePath, timeoutMs = 3000) {
  return new Promise((resolve) => {
    if (process.env.NAIWA_FAKE_LOCATE) { // 开发用：模拟 helper 输出 "x,y,w,h"（物理像素）
      const [x, y, w, h] = process.env.NAIWA_FAKE_LOCATE.split(',').map(Number);
      return setTimeout(() => resolve(parseOutput(JSON.stringify({ ok: true, src: 'fake', x, y, w, h }))), 800);
    }
    if (process.platform !== 'win32') return resolve({ ok: false, reason: 'not-windows' });
    let text;
    try { text = fs.readFileSync(SCRIPT, 'utf8'); } catch (e) { return resolve({ ok: false, reason: 'no-script' }); }
    const ps = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    let out = '', done = false;
    const child = spawn(fs.existsSync(ps) ? ps : 'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encodeCommand(buildScript(filePath, text))],
      { windowsHide: true });
    const finish = (r) => { if (done) return; done = true; clearTimeout(t); try { child.kill(); } catch (_) {} resolve(r); };
    const t = setTimeout(() => finish({ ok: false, reason: 'timeout' }), timeoutMs);
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (d) => { out += d; if (/\}\s*$/.test(out.trim())) { const r = parseOutput(out); if (r.ok || r.reason !== 'no-json') finish(r); } });
    child.on('error', (e) => finish({ ok: false, reason: 'spawn:' + e.message }));
    child.on('close', () => finish(parseOutput(out)));
    child.stdin.end();
  });
}

/**
 * 物理像素矩形 → DIP；electronScreen 存在且有 screenToDipRect（Windows）就用它，否则用后备换算
 */
function rectToDip(rect, electronScreen) {
  if (electronScreen && typeof electronScreen.screenToDipRect === 'function' && process.platform === 'win32') {
    try { return electronScreen.screenToDipRect(null, rect); } catch (_) {}
  }
  const displays = electronScreen ? electronScreen.getAllDisplays() : [];
  return G.physToDipRect(rect, displays);
}

module.exports = { encodeCommand, buildScript, parseOutput, runHelper, rectToDip, SCRIPT };
