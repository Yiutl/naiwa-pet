"""2.4 预览：全家福 PNG + 录屏 GIF。
python3 art/guests24/preview24.py family
python3 art/guests24/preview24.py gif   （先运行 tools/record24.sh）"""
import sys, os, json, glob, subprocess, tempfile
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

REPO = Path(__file__).resolve().parents[2]
NAMES = [('nairenyu', '奶人鱼', '尾巴一蹦一蹦'), ('naishu', '奶鼠', '专偷零食'), ('naihema', '奶河马', '一口一个哈欠'), ('dounai', '豆奶', '自信的 AI 回答')]
CREAM = (239, 230, 207)

def font(size):
    for p in ['/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc', '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc']:
        if os.path.exists(p): return ImageFont.truetype(p, size)
    return ImageFont.load_default()

def family():
    W, H = 1400, 760
    out = Image.new('RGBA', (W, H), CREAM + (255,))
    d = ImageDraw.Draw(out)
    d.text((W//2, 62), '奶蛙桌宠 2.4 · 新奶家人', font=font(44), fill=(58, 52, 24), anchor='mm')
    ground = 610
    d.line((70, ground, W-70, ground), fill=(205, 190, 155), width=3)
    for i, (cid, name, sub) in enumerate(NAMES):
        base = REPO / 'src/characters' / cid / 'sprites'
        m = json.load(open(base / 'sprites.json'))
        a = m['actions']['yawn' if cid == 'naihema' else 'idle']
        idx = a['seq'][len(a['seq'])//2] if cid == 'naihema' else a['seq'][0]
        im = Image.open(base / a['file']).convert('RGBA')
        x, y = (idx % a['cols']) * a['fw'], (idx // a['cols']) * a['fh']
        cell = im.crop((x, y, x+a['fw'], y+a['fh']))
        bb = cell.getchannel('A').getbbox()
        # 保持角色之间的相对身高，统一放大 1.35 倍（相对 1x）
        scale = 1.35 / m['sheetScale']
        cell = cell.crop(bb)
        cell = cell.resize((round(cell.width*scale), round(cell.height*scale)), Image.LANCZOS)
        cx = 190 + i * 340
        d.ellipse((cx-110, ground-12, cx+110, ground+12), fill=(220, 208, 180))
        bottom = ground + round(((a['oy'] + bb[3]) / m['sheetScale'] - m['baseline'][1]) * 1.35)
        out.alpha_composite(cell, (cx-cell.width//2, bottom-cell.height))
        d.text((cx, 655), name, font=font(36), fill=(58, 52, 24), anchor='mm')
        d.text((cx, 704), sub, font=font(23), fill=(120, 105, 70), anchor='mm')
    p = REPO / 'docs/preview/family-v2.4.png'
    out.convert('RGB').save(p, optimize=True)
    print(p.relative_to(REPO), p.stat().st_size)

def gif():
    # 从每位的录屏日志里找互动开始时间；默认按固定区间
    fnt = font(22)
    with tempfile.TemporaryDirectory() as tmp:
        n = 0
        for cid, name, sub in NAMES:
            fs = sorted(glob.glob(str(REPO / 'progress24/rec' / cid / '*.jpg')))
            if not fs: raise SystemExit('no recording for ' + cid)
            times = json.load(open(REPO / 'progress24/segments.json'))[cid]
            for lo, hi in times:
                for j in range(int(lo*10), min(len(fs), int(hi*10)), 2):
                    im = Image.open(fs[j]).convert('RGB')
                    box = tuple(json.load(open(REPO / 'progress24/segments.json')).get('_box', [0, 300, 900, 800]))
                    im = im.crop(box)
                    import numpy as np
                    arr = np.asarray(im).copy(); arr[arr.max(-1) < 8] = CREAM
                    im = Image.fromarray(arr)
                    im = im.resize((640, round(im.height * 640 / im.width)), Image.LANCZOS)
                    canvas = Image.new('RGB', (640, im.height+36), (58, 52, 24))
                    canvas.paste(im, (0, 36))
                    ImageDraw.Draw(canvas).text((12, 4), f'{name} · {sub}', font=fnt, fill=(255, 248, 226))
                    canvas.save(f'{tmp}/{n:04d}.png'); n += 1
        out = REPO / 'docs/preview/preview-v2.4.gif'
        for colors in (128, 96, 64):
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-framerate', '8', '-i', f'{tmp}/%04d.png',
                '-vf', f'split[a][b];[a]palettegen=max_colors={colors}:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5',
                '-loop', '0', str(out)], check=True)
            if out.stat().st_size <= 3_000_000: break
        print(n, 'frames', out.stat().st_size)

if __name__ == '__main__':
    {'family': family, 'gif': gif}[sys.argv[1]]()
