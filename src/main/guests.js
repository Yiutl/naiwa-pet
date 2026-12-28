// 奶家人：角色数据包加载（2.0 起客人画在桌宠窗口里，见 stage.js / renderer/guest/guest.js）
'use strict';
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const Chars = require('../shared/characters');

function loadCharacters(root, resolveSprites) {
  const out = [];
  let dirs = [];
  try { dirs = fs.readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort(); } catch (_) { return out; }
  for (const d of dirs) {
    try {
      const c = JSON.parse(fs.readFileSync(path.join(root, d, 'character.json'), 'utf8'));
      const localDir = path.join(root, d, 'sprites');
      const local = { dir: localDir, base: pathToFileURL(localDir).href + '/' };
      let resolved = resolveSprites ? resolveSprites(root, d) : local;
      let sprites;
      if (path.resolve(resolved.dir) !== path.resolve(localDir)) {
        // 2.4：旧 / 不完整的高清包 → 缺的动作逐个用安装包自带的保底精灵（各自带自己的网格和缩放）
        const read = (dir) => JSON.parse(fs.readFileSync(path.join(dir, 'sprites.json'), 'utf8'));
        let bundled = null;
        try { bundled = read(localDir); } catch (_) { /* 只有高清包时照旧 */ }
        try { sprites = read(resolved.dir); } catch (e) { if (!bundled) throw e; }
        if (!sprites || !sprites.actions) {
          resolved = local; sprites = bundled;
        } else if (bundled && bundled.actions) {
          const actions = { ...sprites.actions };
          for (const [n, b] of Object.entries(bundled.actions)) {
            const a = actions[n];
            if (a && a.file && fs.existsSync(path.join(resolved.dir, a.file))) continue;
            if (!b.file || !fs.existsSync(path.join(localDir, b.file))) continue;
            // 文件名加前缀，避免和同名高清图共用缓存
            actions[n] = { ...b, file: 'fallback:' + b.file, url: local.base + b.file, sheetScale: b.sheetScale || bundled.sheetScale };
          }
          sprites = { ...sprites, actions };
        }
      } else {
        sprites = JSON.parse(fs.readFileSync(path.join(resolved.dir, 'sprites.json'), 'utf8'));
      }
      let errs = Chars.validate(c, sprites);
      if (errs.length && path.resolve(resolved.dir) !== path.resolve(localDir) && fs.existsSync(path.join(localDir, 'sprites.json'))) {
        const bundled = JSON.parse(fs.readFileSync(path.join(localDir, 'sprites.json'), 'utf8'));
        if (!Chars.validate(c, bundled).length) { resolved = local; sprites = bundled; errs = []; }
      }
      if (errs.length) { console.warn('[naiwa] character', d, 'invalid:', errs.join('; ')); continue; }
      out.push({ ...c, sprites, base: resolved.base });
    } catch (e) { console.warn('[naiwa] character', d, 'skipped:', e.message); }
  }
  return out;
}

module.exports = { loadCharacters };
