"""2.4：从高清原图生成安装包用的小体积保底精灵。高清原图不改。
客人：0.7x、q48，保底版每 2 帧留 1 帧（时长不变）；奶蛙保底版保持原网格，降低编码质量。
用法：python3 art/fallback24.py [guests|pet] [角色id...]"""
import os, sys, json, math, glob, io
from pathlib import Path
from concurrent.futures import ProcessPoolExecutor
from PIL import Image

REPO = Path(__file__).resolve().parents[1]
K, Q = 0.7, 48

def guest(cid):
    src = REPO / 'src/characters' / cid / 'sprites'
    dst = REPO / 'art/fallback-lq/characters' / cid / 'sprites'
    dst.mkdir(parents=True, exist_ok=True)
    m = json.load(open(src / 'sprites.json'))
    r = K / m['sheetScale']
    out = dict(m); out['sheetScale'] = K; out['actions'] = {}
    for f in dst.glob('*.webp'): f.unlink()
    total = 0
    for name, a in m['actions'].items():
        im = Image.open(src / a['file']).convert('RGBA')
        keep = list(range(0, len(a['seq']), 2))
        kept_cells = sorted(set(a['seq'][i] for i in keep))
        idx = {c: i for i, c in enumerate(kept_cells)}
        seq = []
        for i, c in enumerate(a['seq']):
            j = i if i % 2 == 0 else i - 1
            seq.append(idx[a['seq'][j]])
        fw, fh = max(1, round(a['fw'] * r)), max(1, round(a['fh'] * r))
        cols = max(1, min(len(kept_cells), 4096 // fw)); rows = math.ceil(len(kept_cells) / cols)
        sheet = Image.new('RGBA', (cols * fw, rows * fh))
        for c in kept_cells:
            x, y = (c % a['cols']) * a['fw'], (c // a['cols']) * a['fh']
            cell = im.crop((x, y, x + a['fw'], y + a['fh'])).resize((fw, fh), Image.LANCZOS)
            n = idx[c]; sheet.paste(cell, ((n % cols) * fw, (n // cols) * fh))
        sheet.save(dst / a['file'], 'WEBP', quality=Q, method=4, alpha_quality=60)
        b = dict(a); b.update(fw=fw, fh=fh, ox=round(a['ox'] * r), oy=round(a['oy'] * r), cols=cols, cells=len(kept_cells), seq=seq)
        out['actions'][name] = b
        total += (dst / a['file']).stat().st_size
    out['bytes'] = total
    json.dump(out, open(dst / 'sprites.json', 'w'), ensure_ascii=False, indent=1)
    return cid, total

def pet(name):
    # 奶蛙保底版：保持原有网格尺寸（和 manifest 一致），从高清原图重新编码；同时比较在现有保底版上再压缩
    src = REPO / 'src/renderer/pet/sprites/2x' / name
    dst = REPO / 'art/fallback-lq/pet-2x' / name
    if name == 'sleepLoop.webp': return name, dst.stat().st_size
    best = dst.read_bytes()
    for f in (src, dst):
        im = Image.open(f).convert('RGBA')
        buf = io.BytesIO(); im.save(buf, 'WEBP', quality=38, method=6, alpha_quality=40)
        if buf.tell() < len(best): best = buf.getvalue()
    dst.write_bytes(best)
    return name, dst.stat().st_size

if __name__ == '__main__':
    what = sys.argv[1] if len(sys.argv) > 1 else 'guests'
    with ProcessPoolExecutor(6) as ex:
        if what == 'guests':
            ids = sys.argv[2:] or sorted(p.name for p in (REPO / 'src/characters').iterdir() if (p / 'sprites/sprites.json').exists())
            res = list(ex.map(guest, ids))
        else:
            res = list(ex.map(pet, sorted(p.name for p in (REPO / 'art/fallback-lq/pet-2x').glob('*.webp'))))
    for n, s in res: print(n, s // 1024, 'KB')
    print('total', round(sum(s for _, s in res) / 1e6, 2), 'MB')
