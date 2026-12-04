from pathlib import Path as _Path
REPO = _Path(__file__).resolve().parents[2]
"""05-新动作.png：1.6 新增 clip 总览（取每个 clip 最有代表性的一帧，含 奶蛙 站高对照）"""
import json, os
from PIL import Image, ImageDraw, ImageFont
R = str(REPO / 'src/characters')
fnt = None
for p in ('/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc', '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc', '/usr/share/fonts/truetype/wqy/wqy-microhei.ttc'):
    if os.path.exists(p): fnt = ImageFont.truetype(p, 20); small = ImageFont.truetype(p, 15); break
ITEMS = [('couple', 'cuddle', 0.5, '贴贴'), ('couple', 'kiss', 'kiss', '亲亲冒烟'), ('couple', 'carry', 0.5, '公主抱转圈'), ('couple', 'sit', 0.55, '坐肚子上'),
         ('couple', 'hip', 'bump', '屁股撞'), ('couple', 'blanket', 0.35, '爱心被窝'), ('couple', 'blanket', 0.97, '被窝出来：晕乎乎'),
         ('naitao', 'tease', 'tongue', '奶桃：吐舌挑眉'), ('naitao', 'lick', 0.55, '奶桃：舔唇'), ('naitao', 'sassy', 0.45, '奶桃：招摇待机'),
         ('sigma', 'hammer', 0.38, '大锤'), ('sigma', 'slipper', 'release', '拖鞋'), ('sigma', 'bazooka', 'fire', '火箭筒'),
         ('sigma', 'nunchaku', 0.5, '双节棍'), ('sigma', 'combo', 'hit', '重拳连击'), ('sigma', 'aura', 'peak', '蓄力光环')]
CW, CH, COLS = 330, 330, 6
rows = (len(ITEMS) + COLS - 1) // COLS
sh = Image.new('RGB', (CW * COLS, CH * rows + 50), (239, 230, 207)); d = ImageDraw.Draw(sh)
d.text((14, 10), 'NaiwaPet 1.6 · 新动作：奶猪＆奶桃亲密互动 / 奶桃更骚 / 西格玛的武器', fill=(58, 52, 24), font=fnt)
cache = {}
for i, (cid, clip, at, cap) in enumerate(ITEMS):
    man = cache.setdefault(cid, json.load(open(f'{R}/{cid}/sprites/sprites.json'))); a = man['actions'][clip]
    t = a['marks'][at] / a['dur'] if isinstance(at, str) else at
    cell = a['seq'][min(len(a['seq']) - 1, int(t * len(a['seq'])))]
    sheet = Image.open(f"{R}/{cid}/sprites/{a['file']}").convert('RGBA')
    fr = sheet.crop(((cell % a['cols']) * a['fw'], (cell // a['cols']) * a['fh'], (cell % a['cols'] + 1) * a['fw'], (cell // a['cols'] + 1) * a['fh']))
    s = min((CW - 20) / fr.width, (CH - 60) / fr.height, 1.0); fr = fr.resize((max(1, int(fr.width * s)), max(1, int(fr.height * s))), Image.LANCZOS)
    x0, y0 = (i % COLS) * CW, 50 + (i // COLS) * CH
    sh.paste(fr, (x0 + (CW - fr.width) // 2, y0 + CH - 34 - fr.height), fr)
    d.text((x0 + 12, y0 + CH - 28), cap, fill=(58, 52, 24), font=small)
os.makedirs(str(REPO / 'screenshots-out'), exist_ok=True)
sh.save(str(REPO / 'screenshots-out/05-新动作.png')); print(sh.size)
