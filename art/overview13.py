# v1.3 新动作总览：screenshots-out/03-v1.3新动作.png（用 2x 精灵表画，顺便放 1x / 2x 细节对比和模式小道具截图）
from pathlib import Path as _Path
REPO = _Path(__file__).resolve().parents[1]
import json, sys
from PIL import Image, ImageDraw, ImageFont
OUT = sys.argv[1] if len(sys.argv) > 1 else str(REPO / 'screenshots-out/03-v1.3新动作.png')
SHOTS = sys.argv[2] if len(sys.argv) > 2 else '/tmp/shot13'
D = str(REPO / 'src/renderer/pet/sprites')
m = json.load(open(f'{D}/manifest.json'))
SW, SH = m['stage']; BXL, BYL = m['baseline']; TOP = 140
ROWS = [('umbOpen', '撑伞（打开）', '拎高了松手：掏伞、撑开、离地'), ('umbFloat', '撑伞飘落', '循环：左右摇摆，慢慢往下飘'),
        ('umbLand', '落地收伞', '着地、收伞、小跳一下回到待机'), ('sleepIn', '躺下睡觉', '没人理它 N 分钟后：打哈欠、躺倒'),
        ('sleepLoop', '休息中（长睡）', '循环：肚子起伏、说梦话，偶尔挪一下'), ('wake', '惊醒 + 伸懒腰', '点它一下 / 右键互动 → 先醒再说')]
K = 8; CH = 300; sc = CH / (SH + TOP); CW = int(SW * sc)
font = ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc', 28)
mid = ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc', 22)
small = ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc', 17)
LW = 250
W = LW + K * CW + 20
H2 = 520
H = 96 + len(ROWS) * (CH + 12) + H2
out = Image.new('RGBA', (W, H), (250, 246, 236, 255)); d = ImageDraw.Draw(out)
d.text((24, 20), '奶蛙桌宠 v1.3 · 新动作（6 段新动画，全部精灵已升级为 2x：站立身高 512px）', font=font, fill=(60, 50, 30))
d.text((26, 60), '同一相机、首尾帧接回待机；伞是生成帧的一部分（不是贴图）。下方：1x / 2x 细节对比、上班工牌 / 摸鱼墨镜。', font=small, fill=(120, 105, 75))
def stage_frame(a, cell, sheet, r):
    sx, sy = (cell % a['cols']) * a['fw'] * r, (cell // a['cols']) * a['fh'] * r
    fr = sheet.crop((sx, sy, sx + a['fw'] * r, sy + a['fh'] * r))
    st = Image.new('RGBA', (SW * r, (SH + TOP) * r)); st.alpha_composite(fr, (a['ox'] * r, (a['oy'] + TOP) * r))
    return st
for row, (n, cn, desc) in enumerate(ROWS):
    a = m['actions'][n]; y = 96 + row * (CH + 12)
    sheet = Image.open(f'{D}/{a["file2"]}').convert('RGBA')
    d.rectangle((0, y, W, y + CH), fill=(255, 255, 255, 255) if row % 2 else (246, 240, 226, 255))
    gy = y + int((BYL + TOP) * sc); d.line((LW, gy, W, gy), fill=(220, 205, 170), width=2)
    d.text((20, y + CH // 2 - 58), '★' + cn, font=mid, fill=(60, 50, 30))
    d.text((20, y + CH // 2 - 20), f'{n} · {len(a["seq"])} 帧', font=small, fill=(130, 115, 85))
    # 描述自动换行
    line, yy = '', y + CH // 2 + 8
    for ch in desc:
        if d.textlength(line + ch, font=small) > LW - 30: d.text((20, yy), line, font=small, fill=(110, 95, 65)); yy += 24; line = ''
        line += ch
    d.text((20, yy), line, font=small, fill=(110, 95, 65))
    seq = a['seq']
    for kk in range(K):
        cell = seq[round(kk * (len(seq) - 1) / (K - 1))]
        st = stage_frame(a, cell, sheet, 2).resize((CW, CH), Image.LANCZOS)
        out.alpha_composite(st, (LW + kk * CW, y))
# ---- 底部：1x vs 2x 细节 + 工牌 / 墨镜 ----
y0 = 96 + len(ROWS) * (CH + 12) + 10
d.text((24, y0), '1x（v1.2 及以前，256px）  vs  2x（v1.3，512px，Real-ESRGAN 放大后重新抠像）', font=mid, fill=(60, 50, 30))
a = m['actions']['idle']
# 1x 用 v1.2 时的原始精灵表（art/sprites-v12-backup），才是真正的“之前”
B = str(REPO / 'art/sprites-v12-backup'); mb = json.load(open(f'{B}/manifest.json'))['actions']['idle']
s1 = Image.open(f'{B}/{mb["file"]}').convert('RGBA'); s2 = Image.open(f'{D}/{a["file2"]}').convert('RGBA')
f1 = stage_frame(mb, 0, s1, 1); f2 = stage_frame(a, 0, s2, 2)
box = (BXL - 50, TOP + 60, BXL + 50, TOP + 150)       # 头部
c1 = f1.crop(box).resize((400, 360), Image.LANCZOS)
c2 = f2.crop(tuple(v * 2 for v in box)).resize((400, 360), Image.LANCZOS)
for i, (c, t) in enumerate([(c1, 'v1.2 · 1x（放大 4 倍看）'), (c2, 'v1.3 · 2x（放大 2 倍看）')]):
    x = 30 + i * 420
    bg = Image.new('RGBA', c.size, (70, 70, 70, 255)); bg.alpha_composite(c); out.alpha_composite(bg, (x, y0 + 44))
    d.text((x + 8, y0 + 44 + 330), t, font=small, fill=(255, 255, 255))
for i, (f, t) in enumerate([('66-上班-工牌', '上班模式：挂工牌'), ('67-摸鱼-墨镜', '摸鱼模式：戴墨镜')]):
    try:
        im = Image.open(f'{SHOTS}/{f}.png').convert('RGBA').crop((60, 40, 360, 480)).resize((300, 440), Image.LANCZOS)
        x = 900 + i * 320
        im2 = im.crop((0, 0, 300, 400)).resize((245, 327), Image.LANCZOS)
        out.alpha_composite(im2, (x, y0 + 44))
        d.text((x + 4, y0 + 44 + 335), t, font=small, fill=(60, 50, 30))
    except FileNotFoundError:
        pass
out = out.crop((0, 0, W, y0 + 44 + 380))
out.convert('RGB').save(OUT, optimize=True)
print(out.size)
