// Windows 资源管理器右键菜单「召唤奶蛙吃掉文件」（HKCU，无需管理员）
const { execFile } = require('child_process');
const { app } = require('electron');

const KEYS = [
  'HKCU\\Software\\Classes\\*\\shell\\NaiwaEat',
  'HKCU\\Software\\Classes\\Directory\\shell\\NaiwaEat',
];
const LABEL = '召唤奶蛙吃掉文件';

function reg(args) {
  return new Promise((resolve) => {
    execFile('reg', args, { windowsHide: true }, (err, stdout, stderr) => {
      resolve({ ok: !err, out: String(stdout || '') + String(stderr || '') });
    });
  });
}

function commandLine() {
  const exe = process.execPath;
  if (app.isPackaged) return `"${exe}" "--eat=%1"`;
  return `"${exe}" "${app.getAppPath()}" "--eat=%1"`; // 开发模式
}

async function register() {
  if (process.platform !== 'win32') return { ok: false, skipped: true };
  const exe = process.execPath;
  let ok = true;
  for (const k of KEYS) {
    ok = (await reg(['add', k, '/ve', '/d', LABEL, '/f'])).ok && ok;
    ok = (await reg(['add', k, '/v', 'Icon', '/d', `"${exe}",0`, '/f'])).ok && ok;
    ok = (await reg(['add', k + '\\command', '/ve', '/d', commandLine(), '/f'])).ok && ok;
  }
  return { ok };
}

async function unregister() {
  if (process.platform !== 'win32') return { ok: false, skipped: true };
  for (const k of KEYS) await reg(['delete', k, '/f']);
  return { ok: true };
}

/** 从命令行里找出要吃的路径：支持 --eat=路径 和 --eat 路径（Chromium 可能会重排参数） */
function parseEatArg(argv) {
  if (!Array.isArray(argv)) return null;
  for (const a of argv) {
    if (typeof a === 'string' && a.toLowerCase().startsWith('--eat=')) {
      const p = a.slice(6).replace(/^"|"$/g, '');
      if (p) return p;
    }
  }
  const i = argv.findIndex((a) => String(a).toLowerCase() === '--eat');
  if (i < 0) return null;
  const rest = argv.slice(i + 1).filter((a) => !String(a).startsWith('--'));
  return rest.length ? rest[rest.length - 1] : null;
}

module.exports = { register, unregister, parseEatArg, LABEL };
