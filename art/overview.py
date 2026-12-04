from pathlib import Path as _Path
REPO = _Path(__file__).resolve().parents[1]
import json, sys
OUT = sys.argv[1] if len(sys.argv) > 1 else str(REPO / 'screenshots-out/01-平面动作总览.png')
from PIL import Image, ImageDraw, ImageFont
D = str(REPO / 'src/renderer/pet/sprites')
m = json.load(open(f'{D}/manifest.json'))
CN = dict(idle='待机呼吸', walk='走路', laugh='捧腹狂笑', sideEye='惊鸿一瞥', mabu='马步左掌右拳', chin='托腮坐下', nap='打盹',
          shock='抱头震惊', wave='挥手', thumb='伸拇指', runFall='奔跑摔倒大笑', dangle='被拎起', point='指一指', eat='吃文件',
          shrug='耸肩', angry='气鼓鼓', shh='嘘', stretch='单脚拉伸', pose='我摆好了 / 拍照', tiltSmile='歪头浅笑', slap='扇自己', selfie='对镜自拍', scratch='抠头', salute='报到敬礼', squat='蹲坐发呆', feed='互动·投喂', punch='互动·打一拳', pat='互动·摸摸头', poke='互动·戳肚子', tickle='互动·挠痒痒')
NEW = set('shh stretch pose tiltSmile slap selfie scratch salute squat feed punch pat poke tickle'.split())
SW, SH = m['stage']; K = 8; sc = 0.45; cw, ch = int(SW * sc), int(SH * sc)
font = ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc', 26)
small = ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc', 18)
acts = list(m['actions'].items())
W = 230 + K * cw; H = 90 + len(acts) * (ch + 10)
out = Image.new('RGBA', (W, H), (250, 246, 236, 255)); d = ImageDraw.Draw(out)
d.text((24, 22), f'奶蛙桌宠 v1.2 · 平面逐帧动作总览（{len(acts)} 段动画，12fps；★ = v1.2 新增）', font=font, fill=(60, 50, 30))
for r, (n, a) in enumerate(acts):
    y = 80 + r * (ch + 10)
    sheet = Image.open(f'{D}/{a["file"]}')
    d.rectangle((0, y, W, y + ch), fill=(255, 255, 255, 255) if r % 2 else (246, 240, 226, 255))
    d.line((230, y + int(m['baseline'][1] * sc), W, y + int(m['baseline'][1] * sc)), fill=(220, 205, 170), width=1)
    d.text((20, y + ch // 2 - 30), ('★' if n in NEW else '') + CN[n], font=font if len(CN[n]) < 7 else small, fill=(60, 50, 30))
    d.text((20, y + ch // 2 + 6), f'{n} · {len(a["seq"])} 帧', font=small, fill=(130, 115, 85))
    seq = a['seq']
    for k in range(K):
        cell = seq[round(k * (len(seq) - 1) / (K - 1))]
        sx, sy = (cell % a['cols']) * a['fw'], (cell // a['cols']) * a['fh']
        fr = sheet.crop((sx, sy, sx + a['fw'], sy + a['fh']))
        st = Image.new('RGBA', (SW, SH)); st.paste(fr, (a['ox'], a['oy']), fr)
        st = st.resize((cw, ch), Image.LANCZOS)
        out.alpha_composite(st, (230 + k * cw, y))
out.convert('RGB').save(OUT, optimize=True)
print(out.size)
