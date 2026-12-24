"""preview-v2.3.gif：tools/record23.sh 录的整段（progress23/rec/）→ 月底提示 + 面板月度摸鱼报告图 + 成就/语音。输出 docs/preview/preview-v2.3.gif"""
import glob, os, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont

CREAM = (239, 230, 207)
fnt = None
for p in ('/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc', '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc', '/usr/share/fonts/truetype/wqy/wqy-microhei.ttc'):
    if os.path.exists(p):
        try: fnt = ImageFont.truetype(p, 18); break
        except Exception: pass
fnt = fnt or ImageFont.load_default()
SRC = 'progress23/rec'
OUT = 'docs/preview/preview-v2.3.gif'
BOX = (1020, 200, 1905, 1075)
W, H = 520, 514
SEG = eval(sys.argv[1]) if len(sys.argv) > 1 else [
    (160, 188, 2, '月底主动提示：给你算好了 2026 年 12 月的摸鱼月报'),
    (188, 238, 2, '本机生成月度摸鱼报告 PNG（保存 / 复制）+ 成就与语音'),
]
fs = sorted(glob.glob(f'{SRC}/*.png'))
tmp = '/tmp/gif23'; os.makedirs(tmp, exist_ok=True)
for f in glob.glob(f'{tmp}/*.png'): os.remove(f)
n = 0
for lo, hi, st, cap in SEG:
    for j in range(lo, min(hi, len(fs)), st):
        im = Image.open(fs[j]).convert('RGB').crop(BOX)
        a = np.asarray(im).copy()
        a[a.max(-1) < 8] = CREAM
        im = Image.fromarray(a).resize((W, H), Image.LANCZOS)
        d = ImageDraw.Draw(im)
        d.rectangle((0, 0, W, 32), fill=(58, 52, 24))
        d.text((10, 5), cap, fill=(255, 248, 226), font=fnt)
        im.save(f'{tmp}/{n:04d}.png'); n += 1
subprocess.run([
    'ffmpeg', '-v', 'error', '-y', '-framerate', '6', '-i', f'{tmp}/%04d.png',
    '-vf', 'split[a][b];[a]palettegen=max_colors=96:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle',
    OUT,
], check=True)
print(n, 'frames', os.path.getsize(OUT))
