"""preview-v2.0.gif：tools/record20.sh 录的一整段（progress20/rec/）切三段：属性页 + 讨饭投喂 / 奶猪串门 / 接管互动。黑底换奶油色，加字幕。"""
import glob, os, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
CREAM = (239, 230, 207)
fnt = None
for p in ('/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc', '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc', '/usr/share/fonts/truetype/wqy/wqy-microhei.ttc', '/usr/share/fonts/truetype/droid/DroidSansFallbackFull.ttf'):
    if os.path.exists(p):
        try: fnt = ImageFont.truetype(p, 22); break
        except Exception: pass
fnt = fnt or ImageFont.load_default()
SRC = sys.argv[1] if len(sys.argv) > 1 else 'progress20/rec'
OUT = 'screenshots-out/preview-v2.0.gif'
W, H = 640, 528
BOX = (860, 205, 1920, 1080)
# (起始帧, 结束帧, 步长, 字幕)
SEG = [
    (66, 210, 2, '属性页：亲密度 / 饱食度 / 成就；饿了讨饭 → 投喂'),
    (210, 330, 6, '奶猪来串门（同一个窗口，不再多开）'),
    (330, 690, 2, '点客人选动作：击掌 / 喂奶蛙 / 贴贴'),
]
step = 2
fs = sorted(glob.glob(f'{SRC}/*.png'))
frames = []
for lo, hi, st, cap in SEG:
    box = BOX
    for j in range(lo, min(hi, len(fs)), st):
        im = Image.open(fs[j]).convert('RGB').crop(box)
        # x11grab 偶尔抓到透明窗口重绘的中间态（上一帧的半透明残影）：残影帧换成下一帧
        g = np.asarray(im).max(-1); ghost = ((g > 12) & (g < 90)).sum()
        if ghost > 9000 and j + 1 < len(fs): print('ghost frame', j, ghost); im = Image.open(fs[j + 1]).convert('RGB').crop(box)
        a = np.asarray(im).copy(); m = a.max(-1) < 8; a[m] = CREAM
        im = Image.fromarray(a).resize((W, H), Image.LANCZOS)
        d = ImageDraw.Draw(im); d.rectangle((0, 0, W, 38), fill=(58, 52, 24)); d.text((12, 4), cap, fill=(255, 248, 226), font=fnt)
        if st > step: frames.append(im); continue
        frames.append(im)
tmp = '/tmp/gif20'; os.makedirs(tmp, exist_ok=True)
for f in glob.glob(f'{tmp}/*.png'): os.remove(f)
for i, im in enumerate(frames): im.save(f'{tmp}/{i:04d}.png')
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-framerate', str(15 / step), '-i', f'{tmp}/%04d.png', '-vf', 'split[a][b];[a]palettegen=max_colors=96:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle', OUT], check=True)
print(len(frames), 'frames', os.path.getsize(OUT) / 1e6, 'MB')
