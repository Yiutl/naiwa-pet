# 2.5 预览：tools/record25.js 录下的真实画面 → docs/preview/preview-v2.5.gif 和 showcase-v2.5.png
from pathlib import Path
import json
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
REC = ROOT / 'progress25/rec'
OUT = ROOT / 'docs/preview'
BG = (239, 230, 207)
INK = (58, 52, 24)
FONT = '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc'
REG = '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'
LABELS = {
    'naigou': '奶狗：叼着大骨头来献宝',
    'naidan': '奶蛋：缩进蛋壳，突然蹦出来',
    'dogegg': '奶狗和奶蛋一起串门',
    'crowd': '多只奶蛙：主奶蛙大笑，同伴跟着起哄',
    'dance': '跟着节拍跳舞：四只奶蛙一起摇摆',
}
meta = json.load(open(REC / 'meta.json'))

def font(n, bold=True):
    return ImageFont.truetype(FONT if bold else REG, n, index=2)

scenes = {}
for m in meta:
    im = Image.open(REC / m['file']).convert('RGBA')
    bg = Image.new('RGBA', (1600, 900), BG + (255,))
    bg.alpha_composite(im, (int(m['x']), int(m['y'])))
    scenes.setdefault(m['scene'], []).append(bg.convert('RGB'))

crops = {}
for sc, ims in scenes.items():
    box = None
    for im in ims:
        a = np.asarray(im).astype(int)
        mask = np.abs(a - np.array(BG)).sum(2) > 30
        ys, xs = np.nonzero(mask)
        if len(xs):
            b = [xs.min(), ys.min(), xs.max() + 1, ys.max() + 1]
            box = b if box is None else [min(box[0], b[0]), min(box[1], b[1]), max(box[2], b[2]), max(box[3], b[3])]
    x0, y0, x1, y1 = [int(v) for v in box]
    cx = (x0 + x1) / 2
    w = max(x1 - x0 + 80, 760)
    h = w * 400 / 960
    need = 900 - y0 + 24
    if h < need:
        h = need
        w = h * 960 / 400
    w = min(w, 1600); h = w * 400 / 960
    left = max(0, min(1600 - w, cx - w / 2))
    crops[sc] = (round(left), round(900 - h), round(left + w), 900)

def panel(sc, i, size):
    return scenes[sc][i].crop(crops[sc]).resize(size, Image.LANCZOS)

frames = []
for sc in LABELS:
    for i in range(len(scenes[sc])):
        f = Image.new('RGB', (960, 456), BG)
        f.paste(panel(sc, i, (960, 400)), (0, 56))
        d = ImageDraw.Draw(f)
        d.text((24, 12), '奶蛙桌宠 2.5', font=font(24), fill=INK)
        d.text((220, 13), LABELS[sc], font=font(22, False), fill=INK)
        d.line((0, 55, 960, 55), fill=(214, 199, 164), width=2)
        frames.append(f)

# 统一调色板，避免闪烁
sample = Image.new('RGB', (960, 456 * 5))
idx = 0
for j, sc in enumerate(LABELS):
    sample.paste(frames[idx + len(scenes[sc]) // 2], (0, 456 * j))
    idx += len(scenes[sc])
pal = sample.quantize(colors=256, method=Image.Quantize.MEDIANCUT)
q = [f.quantize(palette=pal, dither=Image.Dither.NONE) for f in frames]
q[0].save(OUT / 'preview-v2.5.gif', save_all=True, append_images=q[1:], duration=110, loop=0, optimize=True, disposal=1)

# 合集图
best = {'naigou': 12, 'naidan': 12, 'dogegg': 9, 'crowd': 12, 'dance': 15}
W = 1600
sheet = Image.new('RGB', (W, 1500), (247, 239, 216))
d = ImageDraw.Draw(sheet)
d.text((40, 26), '奶蛙桌宠 2.5.0', font=font(52), fill=INK)
d.text((44, 98), '新奶家人 · 跟着节拍跳舞 · 同屏多只奶蛙', font=font(26, False), fill=(107, 122, 58))

def card(sc, x, y, w, h):
    d.rounded_rectangle((x, y, x + w, y + h), radius=20, fill=BG, outline=(214, 199, 164), width=2)
    d.text((x + 22, y + 14), LABELS[sc], font=font(27), fill=INK)
    im = panel(sc, min(best[sc], len(scenes[sc]) - 1), (960, 400))
    im.thumbnail((w - 20, h - 66), Image.LANCZOS)
    # thumbnail 不会放大，按可用区域等比缩放
    src = scenes[sc][min(best[sc], len(scenes[sc]) - 1)].crop(crops[sc])
    r = min((w - 20) / src.width, (h - 66) / src.height)
    im = src.resize((round(src.width * r), round(src.height * r)), Image.LANCZOS)
    sheet.paste(im, (x + (w - im.width) // 2, y + 58 + (h - 66 - im.height) // 2))

card('naigou', 30, 150, 760, 390)
card('naidan', 810, 150, 760, 390)
card('crowd', 30, 560, 760, 390)
card('dance', 810, 560, 760, 390)
card('dogegg', 30, 970, 1540, 500)
sheet.save(OUT / 'showcase-v2.5.png', optimize=True)
for p in [OUT / 'preview-v2.5.gif', OUT / 'showcase-v2.5.png']:
    print(p, p.stat().st_size)
