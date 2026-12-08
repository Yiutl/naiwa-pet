#!/bin/bash
# 打包 1.7.0 安装包：asar 里放压缩保底精灵（安装包 <100MB 以便上传），高清包另外打 zip（奶蛙精灵和 1.6.1 相同，只改了 manifest）。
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
  echo "[pack170] restoring HD sprites to src"
  rm -f src/renderer/pet/sprites/2x/*.webp
  cp -a "$STASH/2x/"*.webp src/renderer/pet/sprites/2x/
  for d in couple naitao naizhu sigma; do
    rm -f src/characters/$d/sprites/*
    cp -a "$STASH/characters/$d/sprites/"* src/characters/$d/sprites/
  done
}
trap restore EXIT
echo "[pack170] swapping LQ fallback into src for the installer"
rm -f src/renderer/pet/sprites/2x/*.webp
cp -a art/fallback-lq/pet-2x/*.webp src/renderer/pet/sprites/2x/
for d in couple naitao naizhu sigma; do
  rm -f src/characters/$d/sprites/*
  cp -a art/fallback-lq/characters/$d/sprites/* src/characters/$d/sprites/
done
python3 -c "import json; assert json.load(open('src/characters/couple/sprites/sprites.json'))['sheetScale']==1.35; print('LQ in src, version', json.load(open('package.json'))['version'])"
WINEPREFIX=~/.wine-naiwa npx electron-builder --win nsis --x64
ls -la --time-style=full-iso release/*1.7.0*
