"""preview-v1.5.gif：把 tools/record15.sh 录的四段（奶猪 / 奶猪+奶桃 / 西格玛 / 奶猪帮吃）拼成一张 GIF。黑底换成奶油色，加字幕。"""
import glob, os, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
CREAM = (239, 230, 207)
fnt = None
for p in ('/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc', '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc', '/usr/share/fonts/truetype/wqy/wqy-microhei.ttc', '/usr/share/fonts/truetype/droid/DroidSansFallbackFull.ttf'):
    if os.path.exists(p):
        try: fnt = ImageFont.truetype(p, 26); break
        except Exception: pass
fnt = fnt or ImageFont.load_default()
SEG = [('help', '奶猪帮忙吃大文件', 0.7), ('pig', '奶猪来串门：一起笑、趴下', 0.55), ('couple', '奶猪+奶桃：靠肩、僵住、飞吻', 0.55), ('sigma', '西格玛：站岗、弹飞光标、笑场', 0.55)]
OUT = 'screenshots-out/preview-v1.5.gif'
W, H = 780, 372
step = int(sys.argv[1]) if len(sys.argv) > 1 else 2    # 15fps → 7.5fps
frames = []
for kind, cap, _ in SEG:
    fs = sorted(glob.glob(f'/tmp/rec15-{kind}/*.png'))
    act = []
    for i, f in enumerate(fs[::step]):
        a = np.asarray(Image.open(f).convert('L'))[:, 1090:]      # 奶蛙右侧（客人站的地方）
        act.append((a > 24).sum())
    act = np.array(act); idx = np.nonzero(act > 400)[0]
    if not len(idx): continue
    lo, hi = max(0, idx[0] - 2), min(len(act) - 1, idx[-1] + 2)
    print(kind, 'active', lo, hi, 'of', len(act))
    for j in range(lo, hi + 1):
        im = Image.open(fs[j * step]).convert('RGB')
        a = np.asarray(im).copy(); m = a.max(-1) < 8; a[m] = CREAM
        im = Image.fromarray(a).resize((W, H), Image.LANCZOS)
        d = ImageDraw.Draw(im); d.rectangle((0, 0, W, 40), fill=(58, 52, 24)); d.text((12, 5), cap, fill=(255, 248, 226), font=fnt)
        frames.append(im)
os.makedirs('/tmp/gif15', exist_ok=True)
for f in glob.glob('/tmp/gif15/*.png'): os.remove(f)
for i, im in enumerate(frames): im.save(f'/tmp/gif15/{i:04d}.png')
fps = 15 / step
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-framerate', str(fps), '-i', '/tmp/gif15/%04d.png', '-vf', 'split[a][b];[a]palettegen=max_colors=96:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle', OUT], check=True)
print(len(frames), 'frames', os.path.getsize(OUT) / 1e6, 'MB')
