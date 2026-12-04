// 回收站大小 / 个数：Windows 用 PowerShell 调 SHQueryRecycleBin（失败退回 Shell.Application 命名空间 10）；Linux 只是测试桩
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const PS = `
$ErrorActionPreference = 'Stop'
try {
  Add-Type -ErrorAction Stop -TypeDefinition @'
using System; using System.Runtime.InteropServices;
public static class NaiwaRB {
  [StructLayout(LayoutKind.Sequential, Pack = 1)] public struct INFO { public int cb; public long size; public long items; }
  [DllImport("shell32.dll", CharSet = CharSet.Unicode)] public static extern int SHQueryRecycleBin(string root, ref INFO info);
  public static string Query() { INFO i = new INFO(); i.cb = Marshal.SizeOf(typeof(INFO)); int r = SHQueryRecycleBin(null, ref i); return r == 0 ? (i.items + "," + i.size) : "err"; }
}
'@
  $r = [NaiwaRB]::Query()
  if ($r -ne 'err') { $p = $r.Split(','); Write-Output ('{"ok":true,"count":' + $p[0] + ',"bytes":' + $p[1] + '}'); exit 0 }
} catch { }
try {
  $ns = (New-Object -ComObject Shell.Application).NameSpace(10)
  $n = 0; $b = 0
  foreach ($i in $ns.Items()) { $n++; try { $b += [int64]$i.ExtendedProperty('System.Size') } catch { } }
  Write-Output ('{"ok":true,"count":' + $n + ',"bytes":' + $b + '}')
} catch { Write-Output '{"ok":false}' }
`;

function parse(out) {
  const lines = String(out || '').split(/\r?\n/).map((s) => s.trim()).filter((s) => s.startsWith('{'));
  for (let i = lines.length - 1; i >= 0; i--) {
    try { const o = JSON.parse(lines[i]); if (o && o.ok && Number.isFinite(o.count)) return { count: o.count, bytes: Number(o.bytes) || 0 }; } catch (_) { /* next */ }
  }
  return null;
}

function queryWin(timeout = 8000) {
  return new Promise((resolve) => {
    let done = false, out = '';
    const fin = (v) => { if (!done) { done = true; resolve(v); } };
    let ch;
    try {
      ch = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(PS, 'utf16le').toString('base64')], { windowsHide: true });
    } catch (_) { return fin(null); }
    ch.stdout.on('data', (d) => { out += d; });
    ch.on('error', () => fin(null));
    ch.on('close', () => fin(parse(out)));
    setTimeout(() => { try { ch.kill(); } catch (_) { /* */ } fin(null); }, timeout);
  });
}

function dirStats(dir, limit = 5000) {
  let count = 0, bytes = 0;
  try {
    for (const n of fs.readdirSync(dir)) {
      count++;
      if (count > limit) break;
      try { bytes += fs.statSync(path.join(dir, n)).size; } catch (_) { /* */ }
    }
  } catch (_) { return null; }
  return { count, bytes };
}

/** Linux 测试桩：NAIWA_BIN="个数,字节" 或 NAIWA_BIN_FILE=json 文件；否则数 ~/.local/share/Trash/files */
function queryStub() {
  if (process.env.NAIWA_BIN) { const [c, b] = process.env.NAIWA_BIN.split(',').map(Number); return { count: c || 0, bytes: b || 0 }; }
  if (process.env.NAIWA_BIN_FILE) { try { const o = JSON.parse(fs.readFileSync(process.env.NAIWA_BIN_FILE, 'utf8')); return { count: o.count || 0, bytes: o.bytes || 0 }; } catch (_) { return { count: 0, bytes: 0 }; } }
  return dirStats(path.join(process.env.NAIWA_FAKE_TRASH || path.join(os.homedir(), '.local', 'share', 'Trash', 'files'))) || { count: 0, bytes: 0 };
}

async function query() {
  if (process.platform === 'win32' && !process.env.NAIWA_BIN && !process.env.NAIWA_BIN_FILE) return queryWin();
  return queryStub();
}

/** 打开回收站 */
function open(shell) {
  if (process.env.NAIWA_DEBUG) console.log('[naiwa] open recycle bin');
  if (process.platform === 'win32') { try { spawn('explorer.exe', ['shell:RecycleBinFolder'], { detached: true, stdio: 'ignore' }).unref(); } catch (_) { /* */ } return true; }
  try { shell.openExternal('trash:///'); } catch (_) { /* */ }
  return true;
}

module.exports = { query, open, parse, queryStub, PS };
