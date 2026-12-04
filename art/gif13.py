# v1.3 预览 GIF：把 shot.js record13 录下的窗口帧按真实屏幕位置拼回去（撑伞飘落时窗口在动）
from pathlib import Path as _Path
REPO = _Path(__file__).resolve().parents[1]
import json, sys, os
from PIL import Image, ImageDraw, ImageFont
R = sys.argv[1] if len(sys.argv) > 1 else '/tmp/shot13/record13'
OUT = sys.argv[2] if len(sys.argv) > 2 else str(REPO / 'screenshots-out/preview-v1.3.gif')
meta = json.load(open(f'{R}/meta.json'))
BG = (239, 230, 207)
OW, OH, HD = 440, 640, 46
font = ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc', 19)
small = ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc', 15)
wa = meta['workArea']
scenes = {}
for f in meta['frames']: scenes.setdefault(f['scene'], []).append(f)
out = []
for si, fr in sorted(scenes.items()):
    x0 = min(f['x'] for f in fr); y0 = min(f['y'] for f in fr)
    x1 = max(f['x'] + f['w'] for f in fr); y1 = max(f['y'] + f['h'] for f in fr)
    # 底部至少到地面
    y1 = max(y1, min(wa['y'] + wa['height'], y1 + 10))
    rw, rh = x1 - x0, y1 - y0
    sc = min(OW / rw, (OH - HD) / rh, 1.05)
    moving = (x1 - x0) > fr[0]['w'] + 4 or (y1 - y0) > fr[0]['h'] + 4
    for f in fr:
        cv = Image.new('RGB', (rw, rh), BG)
        im = Image.open(f'{R}/{f["file"]}').convert('RGB')
        cv.paste(im, (f['x'] - x0, f['y'] - y0))
        if moving:  # 画一条地面线
            gy = wa['y'] + wa['height'] - y0 - 4
            ImageDraw.Draw(cv).line((0, gy, rw, gy), fill=(205, 190, 150), width=3)
        cv = cv.resize((max(1, int(rw * sc)), max(1, int(rh * sc))), Image.LANCZOS)
        o = Image.new('RGB', (OW, OH), BG)
        o.paste(cv, ((OW - cv.width) // 2, HD + (OH - HD - cv.height)))
        d = ImageDraw.Draw(o)
        d.rectangle((0, 0, OW, HD - 6), fill=(58, 52, 24))
        d.text((12, 9), f['label'], font=font, fill=(255, 233, 168))
        if f['tag']:
            tw = d.textlength(f['tag'], font=small)
            d.rounded_rectangle((OW - tw - 22, HD + 4, OW - 6, HD + 30), 8, fill=(255, 255, 255), outline=(58, 52, 24), width=2)
            d.text((OW - tw - 14, HD + 7), f['tag'], font=small, fill=(58, 52, 24))
        out.append(o)
idx = [int(i * (len(out) - 1) / 23) for i in range(24)]
mos = Image.new('RGB', (OW * 6, OH * 4))
for j, i in enumerate(idx): mos.paste(out[i], ((j % 6) * OW, (j // 6) * OH))
pal = mos.quantize(colors=200, method=Image.MEDIANCUT)
q = [f.quantize(palette=pal, dither=Image.FLOYDSTEINBERG) for f in out]
q[0].save(OUT, save_all=True, append_images=q[1:], duration=83, loop=0, optimize=True)
print(len(out), os.path.getsize(OUT) // 1024, 'KB')
