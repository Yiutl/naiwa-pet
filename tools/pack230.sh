#!/bin/bash
# 打包 2.3.0 安装包：asar 里放压缩保底精灵（安装包 <100MB），afterPack 删掉用不到的 DLL（R8），高清包另外打 zip（2.3 没有新精灵，内容同 2.1.0 / 2.2.0）。
set -euo pipefail
cd "$(cd "$(dirname "$0")/.." && pwd)"
STASH=/tmp/naiwa-hd-src-stash-pack
rm -rf "$STASH"
mkdir -p "$STASH/2x"
cp -a src/renderer/pet/sprites/2x/*.webp "$STASH/2x/"
for d in couple naitao naizhu sigma; do
  mkdir -p "$STASH/characters/$d/sprites"
  cp -a src/characters/$d/sprites/* "$STASH/characters/$d/sprites/"
done
restore() {
  echo "[pack230] restoring HD sprites to src"
  rm -f src/renderer/pet/sprites/2x/*.webp
  cp -a "$STASH/2x/"*.webp src/renderer/pet/sprites/2x/
  for d in couple naitao naizhu sigma; do
    rm -f src/characters/$d/sprites/*
    cp -a "$STASH/characters/$d/sprites/"* src/characters/$d/sprites/
  done
}
trap restore EXIT
echo "[pack230] swapping LQ fallback into src for the installer"
rm -f src/renderer/pet/sprites/2x/*.webp
cp -a art/fallback-lq/pet-2x/*.webp src/renderer/pet/sprites/2x/
for d in couple naitao naizhu sigma; do
  rm -f src/characters/$d/sprites/*
  cp -a art/fallback-lq/characters/$d/sprites/* src/characters/$d/sprites/
done
python3 -c "import json; assert json.load(open('src/characters/couple/sprites/sprites.json'))['sheetScale']==1.35; print('LQ in src, version', json.load(open('package.json'))['version'])"
WINEPREFIX=${WINEPREFIX:-~/.wine-naiwa} npx electron-builder --win nsis --x64
ls -la --time-style=full-iso release/*2.3.0*
# 高清包：src 里的高清精灵（trap 已恢复）+ 安装说明 → release/NaiwaPet-HD-Sprites-2.3.0.zip（webp 已压缩，存储不压）
restore; trap - EXIT
python3 - <<'PY'
import zipfile, os
out = 'release/NaiwaPet-HD-Sprites-2.3.0.zip'
if os.path.exists(out): os.remove(out)
with zipfile.ZipFile(out, 'w', zipfile.ZIP_STORED) as z:
    z.write('art/hd-pack/安装说明-高清精灵.txt', '安装说明-高清精灵.txt')
    for f in sorted(os.listdir('src/renderer/pet/sprites/2x')):
        if f.endswith('.webp'): z.write(os.path.join('src/renderer/pet/sprites/2x', f), 'sprites-hd/pet/2x/' + f)
    for d in ['couple', 'naitao', 'naizhu', 'sigma']:
        sd = f'src/characters/{d}/sprites'
        for f in sorted(os.listdir(sd)): z.write(os.path.join(sd, f), f'sprites-hd/characters/{d}/sprites/' + f)
print(out, os.path.getsize(out))
PY
