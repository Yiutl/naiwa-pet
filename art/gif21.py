"""preview-v2.1.gif：tools/record21.sh 录的整段（progress21/rec/）→ 换装 + 久坐运动提醒。黑底换奶油色，加字幕。输出 docs/preview/preview-v2.1.gif"""
import glob, os, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
CREAM = (239, 230, 207)
fnt = None
for p in ('/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc', '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc', '/usr/share/fonts/truetype/wqy/wqy-microhei.ttc'):
    if os.path.exists(p):
        try: fnt = ImageFont.truetype(p, 20); break
        except Exception: pass
fnt = fnt or ImageFont.load_default()
SRC = 'progress21/rec'
OUT = 'docs/preview/preview-v2.1.gif'
BOX = (1230, 540, 1690, 1080)
W, H = 368, 432
SEG = eval(sys.argv[1]) if len(sys.argv) > 1 else [(100, 560, 3, '换装：草帽 / 南瓜帽 / 西装 / 老广'), (560, 864, 2, '久坐提醒：先做运动，再叫你起来')]
fs = sorted(glob.glob(f'{SRC}/*.png'))
tmp = '/tmp/gif21'; os.makedirs(tmp, exist_ok=True)
for f in glob.glob(f'{tmp}/*.png'): os.remove(f)
n = 0
for lo, hi, st, cap in SEG:
    for j in range(lo, min(hi, len(fs)), st):
        im = Image.open(fs[j]).convert('RGB').crop(BOX)
        g = np.asarray(im).max(-1)
        if ((g > 12) & (g < 90)).sum() > 9000: im = Image.open(fs[min(j + 1, len(fs) - 1)]).convert('RGB').crop(BOX)
        a = np.asarray(im).copy(); a[a.max(-1) < 8] = CREAM
        im = Image.fromarray(a).resize((W, H), Image.LANCZOS)
        d = ImageDraw.Draw(im); d.rectangle((0, 0, W, 34), fill=(58, 52, 24)); d.text((10, 5), cap, fill=(255, 248, 226), font=fnt)
        im.save(f'{tmp}/{n:04d}.png'); n += 1
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-framerate', '8', '-i', f'{tmp}/%04d.png', '-vf', 'split[a][b];[a]palettegen=max_colors=64:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle', OUT], check=True)
print(n, 'frames', os.path.getsize(OUT))
