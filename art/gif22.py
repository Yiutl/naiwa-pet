"""preview-v2.2.gif：tools/record22.sh 录的整段（progress22/rec/）→ 系统感知（CPU / 电量 / 剪贴板，模拟事件）+ 会议提醒。黑底换奶油色，加字幕。输出 docs/preview/preview-v2.2.gif"""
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
SRC = 'progress22/rec'
OUT = 'docs/preview/preview-v2.2.gif'
BOX = (1120, 640, 1560, 1080)
W, H = 400, 400
SEG = eval(sys.argv[1]) if len(sys.argv) > 1 else [(170, 262, 2, 'CPU 烫了：扇扇子、冒汗'), (295, 350, 2, '拔掉电源：断奶了'), (395, 470, 2, '电量低：讨电'), (480, 548, 2, '插上电：开心'), (595, 662, 2, '复制了链接（剪贴板反应，默认关）'), (686, 864, 2, '快开会了：慌张提醒，带会议名和时间')]
fs = sorted(glob.glob(f'{SRC}/*.png'))
tmp = '/tmp/gif22'; os.makedirs(tmp, exist_ok=True)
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
