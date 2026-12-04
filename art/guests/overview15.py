from pathlib import Path as _Path
REPO = _Path(__file__).resolve().parents[2]
"""screenshots-out/04-奶家人.png：三位成员的所有动作（首帧 / 中帧），和奶蛙站高对照。"""
import json, os
from PIL import Image, ImageDraw, ImageFont
R = str(REPO / 'src/characters')
names = {'naizhu': '奶猪', 'naitao': '奶桃', 'sigma': '西格玛奶蛙'}
ACT = {'idle': '待机', 'walk': '走路', 'laugh': '大笑', 'lie': '趴下', 'eat': '吃', 'bounce': '蹦', 'kiss': '飞吻', 'hip': '扭胯', 'flick': '弹指', 'flex': '秀肌肉'}
fnt = fs = None
for p in ('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc', '/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc', '/usr/share/fonts/truetype/wqy/wqy-microhei.ttc', '/usr/share/fonts/truetype/droid/DroidSansFallbackFull.ttf'):
    if os.path.exists(p):
        try: fnt = ImageFont.truetype(p, 30); fs = ImageFont.truetype(p, 22); break
        except Exception: pass
fnt = fnt or ImageFont.load_default(); fs = fs or fnt
SC = 1.0                      # 1.5x 表按原像素贴（1 单位 = 1.5px）
frog = json.load(open(str(REPO / 'src/renderer/pet/sprites/manifest.json')))
fa = frog['actions']['idle']; fsh = Image.open(str(REPO / 'src/renderer/pet/sprites/idle.webp')).convert('RGBA')
k0 = fa['seq'][0]; fcell = fsh.crop(((k0 % fa['cols']) * fa['fw'], (k0 // fa['cols']) * fa['fh'], (k0 % fa['cols'] + 1) * fa['fw'], (k0 // fa['cols'] + 1) * fa['fh']))
fst = Image.new('RGBA', (360, 340)); fst.alpha_composite(fcell, (fa['ox'], fa['oy']))
fst = fst.resize((540, 510), Image.LANCZOS)
rows = []
for cid in ('naizhu', 'naitao', 'sigma'):
    m = json.load(open(f'{R}/{cid}/sprites/sprites.json')); cells = [('奶蛙（对照）', fst, 540, 510, 328 * 1.5 + 0)]
    SW, SH = int(m['stage'][0] * 1.5), int(m['stage'][1] * 1.5); by = m['baseline'][1] * 1.5
    for an, a in m['actions'].items():
        sh = Image.open(f"{R}/{cid}/sprites/{a['file']}").convert('RGBA')
        for tag, frac in (('', 0.0), ('·中', 0.5)):
            k = a['seq'][int(frac * (len(a['seq']) - 1))]
            c = sh.crop(((k % a['cols']) * a['fw'], (k // a['cols']) * a['fh'], (k % a['cols'] + 1) * a['fw'], (k // a['cols'] + 1) * a['fh']))
            st = Image.new('RGBA', (SW, SH)); st.alpha_composite(c, (a['ox'], a['oy'])); cells.append((ACT.get(an, an) + tag, st, SW, SH, by))
    rows.append((names[cid], cells))
CW, CH = 560, 520; PER = 8
H = 90 + sum(((len(cs) + PER - 1) // PER) * (CH + 36) + 40 for _, cs in rows)
S = Image.new('RGBA', (CW * PER + 40, H), (255, 246, 214, 255)); d = ImageDraw.Draw(S)
d.text((20, 18), '奶家人 · v1.5 精灵总览（每个动作取首帧 / 中帧；最左是奶蛙待机做大小对照，脚底线对齐）', fill=(60, 40, 20), font=fnt)
y = 80
for nm, cs in rows:
    d.text((20, y), nm, fill=(200, 70, 30), font=fnt); y += 40
    for i, (lab, im, w, h, by) in enumerate(cs):
        r, c = divmod(i, PER); x0 = 20 + c * CW; y0 = y + r * (CH + 36)
        foot = y0 + CH - 16
        S.alpha_composite(im, (x0 + (CW - w) // 2, int(foot - by)))
        d.line((x0 + 20, foot, x0 + CW - 20, foot), fill=(220, 200, 150), width=2)
        d.text((x0 + 20, y0 + CH, ), lab, fill=(90, 70, 50), font=fs)
    y += ((len(cs) + PER - 1) // PER) * (CH + 36)
os.makedirs('screenshots-out', exist_ok=True)
S.convert('RGB').save('screenshots-out/04-奶家人.png'); print(S.size)
