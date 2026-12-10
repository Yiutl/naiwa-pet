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
      const resolved = resolveSprites ? resolveSprites(root, d) : { dir: path.join(root, d, 'sprites'), base: pathToFileURL(path.join(root, d, 'sprites')).href + '/' };
      const sprites = JSON.parse(fs.readFileSync(path.join(resolved.dir, 'sprites.json'), 'utf8'));
      const errs = Chars.validate(c, sprites);
      if (errs.length) { console.warn('[naiwa] character', d, 'invalid:', errs.join('; ')); continue; }
      out.push({ ...c, sprites, base: resolved.base });
    } catch (e) { console.warn('[naiwa] character', d, 'skipped:', e.message); }
  }
  return out;
}

module.exports = { loadCharacters };
