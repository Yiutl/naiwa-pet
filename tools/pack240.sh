#!/bin/bash
# 打包 2.4.0 安装包：asar 里只放小体积保底精灵（奶蛙 + 全部奶家人），高清版全部放进单独的高清包 zip。
set -euo pipefail
cd "$(cd "$(dirname "$0")/.." && pwd)"
CHARS=$(for f in src/characters/*/sprites/sprites.json; do basename "$(dirname "$(dirname "$f")")"; done)
for d in $CHARS; do
  [ -f "art/fallback-lq/characters/$d/sprites/sprites.json" ] || { echo "missing fallback for $d" >&2; exit 1; }
done
STASH=/tmp/naiwa-hd-src-stash-pack
rm -rf "$STASH"
mkdir -p "$STASH/2x"
cp -a src/renderer/pet/sprites/2x/*.webp "$STASH/2x/"
for d in $CHARS; do
  mkdir -p "$STASH/characters/$d/sprites"
  cp -a src/characters/$d/sprites/* "$STASH/characters/$d/sprites/"
done
restore() {
  echo "[pack240] restoring HD sprites to src"
  rm -f src/renderer/pet/sprites/2x/*.webp
  cp -a "$STASH/2x/"*.webp src/renderer/pet/sprites/2x/
  for d in $CHARS; do
    rm -f src/characters/$d/sprites/*
    cp -a "$STASH/characters/$d/sprites/"* src/characters/$d/sprites/
  done
}
trap restore EXIT
echo "[pack240] swapping LQ fallback into src for the installer"
rm -f src/renderer/pet/sprites/2x/*.webp
cp -a art/fallback-lq/pet-2x/*.webp src/renderer/pet/sprites/2x/
for d in $CHARS; do
  rm -f src/characters/$d/sprites/*
  cp -a art/fallback-lq/characters/$d/sprites/* src/characters/$d/sprites/
done
python3 -c "import json; assert json.load(open('src/characters/couple/sprites/sprites.json'))['sheetScale']==0.7; print('LQ in src, version', json.load(open('package.json'))['version'])"
WINEPREFIX=${WINEPREFIX:-~/.wine-naiwa} npx electron-builder --win nsis --x64
ls -la --time-style=full-iso release/*2.4.0*
# 高清包：src 里的高清精灵（trap 已恢复）+ 安装说明 → release/NaiwaPet-HD-Sprites-2.4.0.zip（webp 已压缩，存储不压）
restore; trap - EXIT
python3 - <<'PY'
import zipfile, os
out = 'release/NaiwaPet-HD-Sprites-2.4.0.zip'
if os.path.exists(out): os.remove(out)
with zipfile.ZipFile(out, 'w', zipfile.ZIP_STORED) as z:
    z.write('art/hd-pack/安装说明-高清精灵.txt', '安装说明-高清精灵.txt')
    for f in sorted(os.listdir('src/renderer/pet/sprites/2x')):
        if f.endswith('.webp'): z.write(os.path.join('src/renderer/pet/sprites/2x', f), 'sprites-hd/pet/2x/' + f)
    for d in sorted(d for d in os.listdir('src/characters') if os.path.isfile(f'src/characters/{d}/sprites/sprites.json')):
        sd = f'src/characters/{d}/sprites'
        for f in sorted(os.listdir(sd)): z.write(os.path.join(sd, f), f'sprites-hd/characters/{d}/sprites/' + f)
print(out, os.path.getsize(out))
PY
