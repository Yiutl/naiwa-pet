from pathlib import Path as _Path
REPO = _Path(__file__).resolve().parents[2]
"""奶家人 guest 精灵打包：frames/<char>_<clip>/key_*.png -> src/characters/<id>/sprites/*.webp + sprites.json
同一角色所有 clip 共用同一缩放（以 idle 首帧站高为准）和同一脚底基线；输出 K=1.5x 一档。"""
import json, glob, os, math, sys
import numpy as np
from PIL import Image
K = float(os.environ.get('GK', 1.5))
Q = int(os.environ.get('GQ', 82))
ROOT = str(REPO / 'src/characters')
def all_(fs): return list(range(len(fs)))
def loopdrop(fs): return list(range(len(fs) - 1))
CHARS = {
 'naizhu': dict(pre='pig', stand=218, stage=(360, 340), clips={
   'idle': dict(seq=loopdrop, loop=True), 'walk': dict(seq=loopdrop, loop=True),
   'laugh': dict(seq=all_), 'lie': dict(seq=loopdrop, loop=True), 'eat': dict(seq=all_)},
   pts={'eat': {'mouth': (0.0, 0.874)}}),
 'naitao': dict(pre='peach', stand=192, stage=(360, 340), clips={
   'idle': dict(seq=loopdrop, loop=True), 'walk': dict(seq=loopdrop, loop=True),
   'laugh': dict(seq=all_), 'bounce': dict(seq=all_), 'kiss': dict(seq=all_), 'hip': dict(seq=loopdrop, loop=True),
   'tease': dict(seq=all_, marks={'tongue': 24}), 'lick': dict(seq=all_, marks={'lick': 30}), 'sassy': dict(seq=loopdrop, loop=True)},
   pts={'kiss': {'mouth': (0.0, 0.74)}}),
 'sigma': dict(pre='sigma', stand=333, stage=(480, 440), clips={
   'idle': dict(seq=loopdrop, loop=True), 'walk': dict(seq=loopdrop, loop=True),
   'laugh': dict(seq=all_), 'flick': dict(seq=all_, marks={'hit': 23}), 'flex': dict(seq=all_),
   'hammer': dict(seq=all_, marks={'hit': 38}), 'slipper': dict(seq=all_, marks={'release': 32}, erase='slipper'),
   'bazooka': dict(seq=all_, marks={'fire': 31}, erase='bazooka'), 'nunchaku': dict(seq=all_, marks={'hit': 36}),
   'combo': dict(seq=all_, marks={'jab1': 19, 'jab2': 37, 'hit': 43}), 'aura': dict(seq=all_, marks={'peak': 36})},
   pts={'flick': {'tip': (0.29, 0.82)}, 'hammer': {'hit': (-0.07, 0.0)}, 'combo': {'tip': (0.30, 0.74)}}),
 'couple': dict(pre='duo', stand=218, half=True, stage=(640, 420), clips={
   'idle': dict(seq=all_, loop=True, notrim=True), 'cuddle': dict(seq=all_), 'kiss': dict(seq=all_, marks={'kiss': 24}), 'carry': dict(seq=all_),
   'sit': dict(seq=all_, ground=True), 'hip': dict(seq=all_, ground=True, marks={'bump': 29}), 'blanket': dict(seq=all_, marks={'pop': 22, 'out': 68})},
   pts={'kiss': {'mouth': (-0.12, 0.76)}}),
}
def bbox(im): return im.getchannel('A').point(lambda v: 255 if v > 128 else 0).getbbox()
def feet_cx(im, bb):
    a = np.asarray(im.getchannel('A')) > 128
    rows = a[int(bb[3] - (bb[3] - bb[1]) * 0.12):bb[3]]
    xs = np.nonzero(rows.any(0))[0]
    return (xs.min() + xs.max() + 1) / 2
def lowdiff(a, b): return float(np.abs(a.astype(np.int16) - b.astype(np.int16)).mean())
def flat(im):
    bg = Image.new('RGBA', im.size, (48, 100, 255, 255)); bg.alpha_composite(im); return np.asarray(bg.convert('RGB').resize((72, 96)))
def eraser(kind, ims):
    '''返回 (处理后的 ims, 源像素点 dict)'''
    pts = {}
    if kind == 'bazooka':
        a = np.asarray(ims[44].getchannel('A')) > 128; ys, xs = np.nonzero(a[:, 330:]); cut = xs.max() + 330 + 4
        col = a[:, cut - 14:cut - 2].any(1); yy = np.nonzero(col)[0]
        pts['muzzle'] = (cut - 6, float(np.median(yy[(yy > 200) & (yy < 560)])))
        for i in range(30, len(ims)):
            ar = np.asarray(ims[i]).copy(); ar[:, cut:, 3] = 0; ims[i] = Image.fromarray(ar, 'RGBA')
    if kind == 'slipper':
        for i in range(len(ims)):
            ar = np.asarray(ims[i]).copy(); r, g, b = [ar[..., j].astype(int) for j in range(3)]
            pk = (r > 170) & (r - g > 60) & (b > 70) & (ar[..., 3] > 40)
            if i == 31: ys, xs = np.nonzero(pk); pts['tip'] = (float(xs.mean()), float(ys.mean()))
            if i >= 32: ar[pk, 3] = 0; ims[i] = Image.fromarray(ar, 'RGBA')
    return ims, pts
only = sys.argv[1:]
for cid, C in CHARS.items():
    if only and cid not in only: continue
    SW, SH = C['stage']; BX, BY = SW // 2, SH - 12; STAND = C['stand']
    out = f"{ROOT}/{cid}/sprites"; os.makedirs(out, exist_ok=True)
    for f in glob.glob(out + '/*.webp'): os.remove(f)
    idle0 = Image.open(sorted(glob.glob(f"frames/{C['pre']}_idle/key_*.png"))[0])
    b = bbox(idle0.crop((0, 0, int(idle0.width * 0.52), idle0.height)) if C.get('half') else idle0)
    s = STAND / (b[3] - b[1]) * K    # 输出像素 / 源像素
    man = {'id': cid, 'stage': [SW, SH], 'baseline': [BX, BY], 'stand': STAND, 'sheetScale': K, 'fps': 12, 'actions': {}}
    total = 0
    for name, c in C['clips'].items():
        fs = sorted(glob.glob(f"frames/{C['pre']}_{name}/key_*.png")); ims = [Image.open(f).convert('RGBA') for f in fs]
        srcpts = {}
        if c.get('erase'): ims, srcpts = eraser(c['erase'], ims)
        b0 = bbox(ims[0]); cx0 = feet_cx(ims[0], b0); bot0 = b0[3]
        W, H = int(SW * K), int(SH * K)
        placed = []
        for im in ims:
            if c.get('ground'):
                bb_ = bbox(im); dy = bot0 - bb_[3]; im = im.transform(im.size, Image.AFFINE, (1, 0, 0, 0, 1, -dy), Image.BICUBIC)
            sm = im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.LANCZOS)
            ox = round(BX * K - cx0 * s); oy = round(BY * K - bot0 * s)
            a = np.asarray(sm).astype(np.int16); bl = (a[..., 2] - np.maximum(a[..., 0], a[..., 1])) > 18   # 角色身上没有蓝色：残留的蓝边（底色溢出 / 脚下投影）直接抠掉
            a = np.asarray(sm).copy(); a[bl, 3] = 0; sm = Image.fromarray(a, 'RGBA')
            st = Image.new('RGBA', (W, H)); st.paste(sm, (ox, oy), sm); placed.append(st)
        seq = c['seq'](fs)
        t0 = 0
        if not c.get('notrim') and not c.get('loop'):   # 去掉首尾与待机几乎一样的静止帧（省体积），各留 3 帧缓冲
            fl = [flat(im) for im in ims]
            lo = next((i for i in range(len(fl)) if lowdiff(fl[i], fl[0]) > 2.2), 0); hi = next((i for i in range(len(fl) - 1, -1, -1) if lowdiff(fl[i], fl[-1]) > 2.2), len(fl) - 1)
            t0 = max(0, lo - 3); t1 = min(len(fl) - 1, hi + 3); seq = [i for i in seq if t0 <= i <= t1]
        efps = c.get('fps', 12)
        used = sorted(set(seq)); ub = None
        for i in used:
            bb = placed[i].getbbox()
            if bb: ub = bb if ub is None else (min(ub[0], bb[0]), min(ub[1], bb[1]), max(ub[2], bb[2]), max(ub[3], bb[3]))
        ub = (max(0, ub[0] - 1), max(0, ub[1] - 1), min(W, ub[2] + 1), min(H, ub[3] + 1))
        fw, fh = ub[2] - ub[0], ub[3] - ub[1]
        cols = max(1, min(len(used), 4096 // fw)); rows = math.ceil(len(used) / cols)
        sheet = Image.new('RGBA', (cols * fw, rows * fh)); idx = {}
        for k, i in enumerate(used):
            idx[i] = k; sheet.paste(placed[i].crop(ub), ((k % cols) * fw, (k // cols) * fh))
        fn = f'{name}.webp'; sheet.save(f'{out}/{fn}', 'WEBP', quality=Q, method=6, alpha_quality=max(Q, 80))
        tops = [placed[i].getbbox()[1] / K for i in used]
        a = dict(file=fn, fw=fw, fh=fh, ox=ub[0], oy=ub[1], cols=cols, cells=len(used), seq=[idx[i] for i in seq],
                 loop=bool(c.get('loop')), top=round(min(tops), 1))
        for pn, (fx, fy) in C['pts'].get(name, {}).items(): a[pn] = [round(BX + fx * STAND, 1), round(BY - fy * STAND, 1)]
        for pn, (px, py) in srcpts.items(): a[pn] = [round(BX + (px - cx0) * s / K, 1), round(BY - (bot0 - py) * s / K, 1)]
        if efps != 12: a['fps'] = efps
        if c.get('marks'): a['marks'] = {mk: round(max(0, mv - t0) / 12, 2) for mk, mv in c['marks'].items()}
        a['dur'] = round(len(seq) / efps, 2)
        man['actions'][name] = a; sz = os.path.getsize(f'{out}/{fn}'); total += sz
        print(f"{cid}/{name:7s} frames={len(seq):3d} cell={fw}x{fh} {sz//1024}KB top={a['top']}")
    man['bytes'] = total
    json.dump(man, open(f'{out}/sprites.json', 'w'), ensure_ascii=False, indent=1)
    print(cid, 'total', total // 1024, 'KB')
