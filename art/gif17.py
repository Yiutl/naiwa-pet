"""preview-v1.7.gif：tools/record17.sh 录的一整段（progress17/rec/）切成三段：睡觉+惊醒 / 走路 / 贴边隐藏。黑底换奶油色，加字幕。"""
import glob, os, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
CREAM = (239, 230, 207)
fnt = None
for p in ('/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc', '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc', '/usr/share/fonts/truetype/wqy/wqy-microhei.ttc', '/usr/share/fonts/truetype/droid/DroidSansFallbackFull.ttf'):
    if os.path.exists(p):
        try: fnt = ImageFont.truetype(p, 24); break
        except Exception: pass
fnt = fnt or ImageFont.load_default()
SRC = sys.argv[1] if len(sys.argv) > 1 else 'progress17/rec'
OUT = 'screenshots-out/preview-v1.7.gif'
W, H = 780, 372
# (起始帧, 结束帧, 裁剪框, 字幕)
SEG = [
    (20, 300, (1020, 651, 1920, 1080), '睡觉：躺着不动，吹鼻涕泡打呼噜 → 一叫就惊醒'),
    (290, 440, (300, 441, 1640, 1080), '走路：脚踩实地，不再滑步晃身子'),
    (500, 820, (0, 600, 900, 1029), '贴边隐藏：拖到边上松手 → 光标靠近探头 → 离开缩回'),
]
step = 2
fs = sorted(glob.glob(f'{SRC}/*.png'))
frames = []
for lo, hi, box, cap in SEG:
    for j in range(lo, min(hi, len(fs)), step):
        im = Image.open(fs[j]).convert('RGB').crop(box)
        # x11grab 偶尔抓到透明窗口重绘的中间态（上一帧的半透明残影）：残影帧换成下一帧
        g = np.asarray(im).max(-1); ghost = ((g > 12) & (g < 90)).sum()
        if ghost > 9000 and j + 1 < len(fs): print('ghost frame', j, ghost); im = Image.open(fs[j + 1]).convert('RGB').crop(box)
        a = np.asarray(im).copy(); m = a.max(-1) < 8; a[m] = CREAM
        im = Image.fromarray(a).resize((W, H), Image.LANCZOS)
        d = ImageDraw.Draw(im); d.rectangle((0, 0, W, 38), fill=(58, 52, 24)); d.text((12, 4), cap, fill=(255, 248, 226), font=fnt)
        frames.append(im)
tmp = '/tmp/gif17'; os.makedirs(tmp, exist_ok=True)
for f in glob.glob(f'{tmp}/*.png'): os.remove(f)
for i, im in enumerate(frames): im.save(f'{tmp}/{i:04d}.png')
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-framerate', str(15 / step), '-i', f'{tmp}/%04d.png', '-vf', 'split[a][b];[a]palettegen=max_colors=96:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle', OUT], check=True)
print(len(frames), 'frames', os.path.getsize(OUT) / 1e6, 'MB')
