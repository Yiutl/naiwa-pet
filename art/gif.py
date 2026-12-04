from pathlib import Path as _Path
REPO = _Path(__file__).resolve().parents[1]
import json
from PIL import Image, ImageDraw, ImageFont
D = str(REPO / 'src/renderer/pet/sprites')
m = json.load(open(f'{D}/manifest.json'))
SW, SH = m['stage']
font = ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc', 22)
acts = [('laugh', '捧腹狂笑'), ('mabu', '马步左掌右拳'), ('runFall', '奔跑摔倒大笑'), ('eat', '吃文件')]
sc = 0.8; W, H = int(SW * sc), int(SH * sc) + 40
frames = []
sheets = {n: Image.open(f'{D}/{m["actions"][n]["file"]}') for n, _ in acts}
for n, label in acts:
    a = m['actions'][n]
    for cell in a['seq']:
        sx, sy = (cell % a['cols']) * a['fw'], (cell // a['cols']) * a['fh']
        fr = sheets[n].crop((sx, sy, sx + a['fw'], sy + a['fh']))
        st = Image.new('RGBA', (SW, SH), (250, 244, 228, 255)); st.alpha_composite(fr, (a['ox'], a['oy']))
        out = Image.new('RGBA', (W, H), (250, 244, 228, 255))
        out.paste(st.resize((int(SW * sc), int(SH * sc)), Image.LANCZOS), (0, 40))
        ImageDraw.Draw(out).text((14, 8), f'奶蛙 · {label}', font=font, fill=(70, 58, 30))
        frames.append(out.convert('RGB'))
idx = [int(i * (len(frames) - 1) / 15) for i in range(16)]
mos = Image.new('RGB', (W * 4, H * 4))
for j, i in enumerate(idx): mos.paste(frames[i], ((j % 4) * W, (j // 4) * H))
pal = mos.quantize(colors=160, method=Image.MEDIANCUT)
q = [f.quantize(palette=pal, dither=Image.FLOYDSTEINBERG) for f in frames]
q[0].save(str(REPO / 'screenshots-out/preview.gif'), save_all=True, append_images=q[1:], duration=83, loop=0, optimize=True)
print(len(frames))
