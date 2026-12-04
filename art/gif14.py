# v1.4 预览 GIF：录屏（倒计时 / 拖文件喂食）+ 静帧（衣柜 / 肚子 / 假日）。录屏用 tools/record14.sh，静帧来自 shot.js 的 7x/8x 姿势
from pathlib import Path as _Path
REPO = _Path(__file__).resolve().parents[1]
import os, subprocess, glob, sys
from PIL import Image, ImageDraw, ImageFont
BG = (239, 230, 207); W, H, HD = 420, 480, 46
OUT = str(REPO / 'screenshots-out/preview-v1.4.gif')
font = ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc', 19)
small = ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc', 15)
frames = []; dur = []
def head(im, label, tag=None):
    c = Image.new('RGB', (W, H + HD), BG); c.paste(im, (0, HD))
    d = ImageDraw.Draw(c); d.rectangle((0, 0, W, HD), fill=(58, 52, 24)); d.text((10, 11), label, font=font, fill=(255, 225, 120))
    if tag: d.text((W - 10 - d.textlength(tag, font=small), HD + 8), tag, font=small, fill=(120, 100, 40))
    return c
def video(path, t0, t1, label, fps=10):
    tmp = '/tmp/g14-' + os.path.basename(path); os.makedirs(tmp, exist_ok=True)
    for f in glob.glob(tmp + '/*.png'): os.remove(f)
    subprocess.run(['ffmpeg', '-v', 'error', '-ss', str(t0), '-t', str(t1 - t0), '-i', path, '-vf', f'fps={fps}', tmp + '/%04d.png'], check=True)
    for f in sorted(glob.glob(tmp + '/*.png')):
        im = Image.open(f).convert('RGB'); px = im.load()
        for y in range(im.height):
            for x in range(im.width):
                r, g, b = px[x, y]
                if r + g + b < 14: px[x, y] = BG
        frames.append(head(im, label)); dur.append(1000 // fps)
def stills(files, label, each_ms, tags=None):
    for i, f in enumerate(files):
        im = Image.open(f).convert('RGB').crop((0, 0, W, H))
        frames.append(head(im, label, tags[i] if tags else None)); dur.append(each_ms)
S = '/tmp/s14/'
video('/tmp/rec14/countdown.mp4', 0, 21, '下班倒计时：看表 → 大数字 → 0 点狂笑')
video('/tmp/rec14/eat.mp4', 3, 22, '拖文件喂它：吃这个？→嚼→大文件噎住→已消化')
stills([S + n for n in ['78-肚子-1.png', '79-肚子-2.png', '80-肚子-3.png']] if False else [S + '82-肚子0对照.png', S + '78-肚子-1.png', S + '79-肚子-2.png', S + '80-肚子-3.png'], '回收站肚子：越满越撑', 1400, ['空的', '有点撑', '很撑', '快炸了'])
stills([S + n for n in ['70-衣柜-圣诞.png', '71-衣柜-正月.png', '72-衣柜-樱花.png', '73-衣柜-草帽.png', '74-衣柜-万圣节.png', '75-衣柜-棒球帽.png']], '衣柜：按日期自动换 / 手动选', 1100, ['圣诞', '正月', '樱花', '夏天', '万圣节', '棒球帽'])
stills([S + '83-假日.png'], '日本法定假日 = 下班模式', 2600, ['勤労感謝の日'])
frames[0].save(OUT, save_all=True, append_images=frames[1:], duration=dur, loop=0, optimize=True, disposal=1)
print(len(frames), os.path.getsize(OUT) // 1024, 'KB')
