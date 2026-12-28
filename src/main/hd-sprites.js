// 1.6.1：高清精灵包。安装包里是压缩版（保底能跑），把 NaiwaPet-HD-Sprites zip
// 或解压后的 sprites-hd 文件夹放到 %APPDATA%\NaiwaPet 或安装目录，就会用回 1.4/1.5 清晰度。
'use strict';
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { execFileSync } = require('child_process');

const IDLE = ['pet', '2x', 'idle.webp'];
const CHAR_JSON = (id) => ['characters', id, 'sprites', 'sprites.json'];

function exists(p) { try { return fs.existsSync(p); } catch (_) { return false; } }
const BUNDLED_PET = path.join(__dirname, '..', 'renderer', 'pet', 'sprites');
/** 高清包里缺的宠物精灵 → 安装包自带的同名文件（只限 pet/2x/*.webp） */
function bundledFallback(rel) {
  const m = /^pet\/(2x\/[A-Za-z0-9_]+\.webp)$/.exec(String(rel || ''));
  if (!m) return null;
  const f = path.join(BUNDLED_PET, m[1]);
  return exists(f) ? f : null;
}

function looksLikePack(root) {
  if (!root) return false;
  return exists(path.join(root, ...IDLE))
    || exists(path.join(root, ...CHAR_JSON('couple')))
    || exists(path.join(root, ...CHAR_JSON('sigma')))
    || exists(path.join(root, ...CHAR_JSON('naitao')));
}

/** 容忍多包一层目录：sprites-hd/ 或 NaiwaPet-HD-Sprites-1.6.1/sprites-hd/ */
function unwrap(root) {
  if (!root || !exists(root)) return null;
  if (looksLikePack(root)) return root;
  const nested = path.join(root, 'sprites-hd');
  if (looksLikePack(nested)) return nested;
  try {
    for (const e of fs.readdirSync(root, { withFileTypes: true })) {
      if (!e.isDirectory()) continue;
      const p = path.join(root, e.name);
      if (looksLikePack(p)) return p;
      if (looksLikePack(path.join(p, 'sprites-hd'))) return path.join(p, 'sprites-hd');
    }
  } catch (_) { /* */ }
  return null;
}

function candidateDirs(app) {
  const dirs = [];
  if (process.env.NAIWA_HD) dirs.push(process.env.NAIWA_HD);
  try { dirs.push(path.join(app.getPath('userData'), 'sprites-hd')); } catch (_) { /* */ }
  try { dirs.push(path.join(path.dirname(app.getPath('exe')), 'sprites-hd')); } catch (_) { /* */ }
  if (process.resourcesPath) {
    dirs.push(path.join(process.resourcesPath, 'sprites-hd'));
    dirs.push(path.join(path.dirname(process.resourcesPath), 'sprites-hd'));
  }
  try { dirs.push(path.join(process.cwd(), 'sprites-hd')); } catch (_) { /* */ }
  return dirs;
}

function findHdRoot(app) {
  for (const d of candidateDirs(app)) {
    const u = unwrap(d);
    if (u) return path.resolve(u);
  }
  return null;
}

function findHdZips(app) {
  const out = [];
  if (process.env.NAIWA_HD_ZIP && exists(process.env.NAIWA_HD_ZIP)) out.push(process.env.NAIWA_HD_ZIP);
  const dirs = [];
  try { dirs.push(app.getPath('userData')); } catch (_) { /* */ }
  try { dirs.push(path.dirname(app.getPath('exe'))); } catch (_) { /* */ }
  if (process.resourcesPath) dirs.push(process.resourcesPath, path.dirname(process.resourcesPath));
  try { dirs.push(process.cwd()); } catch (_) { /* */ }
  const re = /^NaiwaPet-HD-Sprites.*\.zip$/i;
  const seen = new Set(out.map((p) => path.resolve(p)));
  for (const d of dirs) {
    try {
      for (const f of fs.readdirSync(d)) {
        if (!re.test(f)) continue;
        const p = path.resolve(d, f);
        if (seen.has(p)) continue;
        seen.add(p); out.push(p);
      }
    } catch (_) { /* */ }
  }
  return out;
}

function extractZip(zip, dest) {
  fs.mkdirSync(dest, { recursive: true });
  if (process.platform === 'win32') {
    execFileSync('powershell', [
      '-NoProfile', '-Command',
      'Expand-Archive -LiteralPath ' + JSON.stringify(zip) + ' -DestinationPath ' + JSON.stringify(dest) + ' -Force',
    ], { stdio: 'pipe', windowsHide: true });
  } else {
    execFileSync('unzip', ['-o', '-q', zip, '-d', dest], { stdio: 'pipe' });
  }
}

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const a = path.join(src, e.name), b = path.join(dst, e.name);
    if (e.isDirectory()) copyDir(a, b);
    else fs.copyFileSync(a, b);
  }
}

// 2.4：没有新奶家人的高清包算「旧包」。有更新的 zip 就重新解压换掉；
// 没有就继续用旧包，缺的新动作由 bundledFallback 用安装包里的压缩版顶上。
const FRESH = ['characters', 'naidan', 'sprites', 'sprites.json'];
function isFresh(root) { return !!root && exists(path.join(root, ...FRESH)); }
function zipSig(z) { try { const st = fs.statSync(z); return path.basename(z) + ':' + st.size; } catch (_) { return ''; } }

function maybeInstall(app) {
  const roots = [];
  for (const d of candidateDirs(app)) { const u = unwrap(d); if (u) roots.push(path.resolve(u)); }
  const fresh = roots.find(isFresh);
  if (fresh) return fresh;
  const stale = roots[0] || null;
  const zips = findHdZips(app).sort((a, b) => path.basename(b).localeCompare(path.basename(a), 'en', { numeric: true }));
  if (!zips.length) return stale;
  const ud = app.getPath('userData');
  const sigFile = path.join(ud, 'sprites-hd-extract.sig');
  let lastSig = '';
  try { lastSig = fs.readFileSync(sigFile, 'utf8'); } catch (_) { /* */ }
  if (stale && lastSig === zipSig(zips[0])) return stale;   // 这个 zip 已经解过了（它本身就是旧包），别每次启动都解
  const staging = path.join(ud, 'sprites-hd-extract');
  try {
    fs.rmSync(staging, { recursive: true, force: true });
    extractZip(zips[0], staging);
    let root = unwrap(staging);
    if (!root) { console.warn('[naiwa] HD zip had no sprites-hd:', zips[0]); return stale; }
    const final = path.join(ud, 'sprites-hd');
    if (path.resolve(root) !== path.resolve(final)) {
      fs.rmSync(final, { recursive: true, force: true });
      try { fs.renameSync(root, final); }
      catch (_) { copyDir(root, final); }
      root = final;
    }
    try { fs.rmSync(staging, { recursive: true, force: true }); } catch (_) { /* */ }
    try { fs.writeFileSync(sigFile, zipSig(zips[0])); } catch (_) { /* */ }
    console.log('[naiwa] HD pack extracted from', zips[0], '→', root);
    return root;
  } catch (e) {
    console.warn('[naiwa] HD pack extract failed:', e && e.message);
    return stale;
  }
}

let hdRoot = null;

function activate(app, protocol, net) {
  hdRoot = maybeInstall(app);
  if (!hdRoot) {
    console.log('[naiwa] HD sprites: not found (using bundled). Place NaiwaPet-HD-Sprites-*.zip or a sprites-hd folder in %APPDATA%\\NaiwaPet or the install directory.');
    return null;
  }
  console.log('[naiwa] HD sprites:', hdRoot);
  const rootResolved = path.resolve(hdRoot);
  protocol.handle('naiwa-hd', (req) => {
    try {
      const u = new URL(req.url);
      const rel = decodeURIComponent(u.pathname || '').replace(/^\/+/, '');
      const file = path.resolve(rootResolved, rel);
      if (file !== rootResolved && !file.startsWith(rootResolved + path.sep)) {
        return new Response('forbidden', { status: 403 });
      }
      if (!exists(file) || fs.statSync(file).isDirectory()) {
        // 2.1：旧高清包里没有新动作（俯卧撑 / 冲刺…）→ 这一张用安装包自带的压缩版顶上，不会空白
        const fb = bundledFallback(rel);
        if (fb) return net.fetch(pathToFileURL(fb).href);
        return new Response('not found', { status: 404 });
      }
      return net.fetch(pathToFileURL(file).href);
    } catch (e) {
      return new Response(String(e && e.message), { status: 500 });
    }
  });
  return hdRoot;
}

function status() {
  const petOk = !!(hdRoot && exists(path.join(hdRoot, ...IDLE)));
  const hasChars = !!(hdRoot && exists(path.join(hdRoot, 'characters')));
  return {
    active: !!(petOk || hasChars),
    root: hdRoot,
    petBase: petOk ? 'naiwa-hd://pack/pet/' : '',
    hasChars,
    stale: !!(hdRoot && !isFresh(hdRoot)),
  };
}

function charSpriteDir(bundledRoot, id) {
  if (hdRoot) {
    const dir = path.join(hdRoot, 'characters', id, 'sprites');
    if (exists(path.join(dir, 'sprites.json'))) return { dir, base: 'naiwa-hd://pack/characters/' + id + '/sprites/' };
  }
  const dir = path.join(bundledRoot, id, 'sprites');
  return { dir, base: pathToFileURL(dir).href + '/' };
}

function _resetForTest() { hdRoot = null; }
function _setRootForTest(r) { hdRoot = r; }

module.exports = {
  activate, status, charSpriteDir, bundledFallback, isFresh, findHdRoot, findHdZips, looksLikePack, unwrap, maybeInstall,
  _resetForTest, _setRootForTest,
};
