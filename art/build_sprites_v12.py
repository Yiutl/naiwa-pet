from pathlib import Path as _Path
REPO = _Path(__file__).resolve().parents[1]
import json, glob, os, math
import numpy as np
from PIL import Image
OUT = str(REPO / 'src/renderer/pet/sprites')
os.makedirs(OUT, exist_ok=True)
SW, SH, BX, BY, STAND = 360, 340, 180, 328, 256

def frames(n): return sorted(glob.glob(f'frames/{n}/key_*.png'))
def bbox(im):
    return im.getchannel('A').point(lambda v: 255 if v > 128 else 0).getbbox()
def feet_cx(im, bb):
    a = np.asarray(im.getchannel('A')) > 128
    rows = a[int(bb[3] - (bb[3] - bb[1]) * 0.12):bb[3]]
    xs = np.nonzero(rows.any(0))[0]
    return (xs.min() + xs.max() + 1) / 2
def dark_size(im):
    a = np.asarray(im).astype(int); al = a[..., 3] > 200
    return math.sqrt((al & (a[..., :3].max(-1) < 60)).sum())
def smooth(v, k=5):
    v = np.array(v, float); p = k // 2
    vp = np.pad(v, p, mode='edge'); return np.convolve(vp, np.ones(k) / k, 'valid')

# name: (src, zoom method, seq builder, loop info, anchor)
def all_(fs): return list(range(len(fs)))
def loopdrop(fs): return list(range(len(fs) - 1))
def laugh(fs): f = list(range(0, 27)); return f + f[-2:0:-1]
CFG = {
  'idle':    dict(seq=loopdrop, loop=True),
  'walk':    dict(seq=loopdrop, loop=True),
  'laugh':   dict(seq=laugh),
  'sideEye': dict(seq=all_), 'wave': dict(seq=all_), 'shrug': dict(seq=all_),
  'angry':   dict(seq=all_), 'eat': dict(seq=all_), 'chin': dict(seq=all_),
  'runFall': dict(seq=all_),
  'shock':   dict(seq=all_, zoom='bottom'),
  'thumb':   dict(seq=all_, zoom='bottom'),
  'mabu':    dict(seq=all_, zoom='dark'),
  'nap':     dict(seq=all_, hold=[12, 47]),
  'point':   dict(seq=all_, hold=[12, 36]),
  'dangle':  dict(seq=loopdrop, loop=True, anchor='top'),
  'shh': dict(seq=all_), 'stretch': dict(seq=all_), 'pose': dict(seq=all_), 'tiltSmile': dict(seq=all_),
  'slap': dict(seq=all_), 'selfie': dict(seq=all_), 'scratch': dict(seq=all_), 'salute': dict(seq=all_),
  'squat': dict(seq=all_, hold=[24, 44]),
  'feed': dict(seq=all_), 'punch': dict(seq=all_), 'pat': dict(seq=all_, hold=[10, 38]),
  'poke': dict(seq=all_), 'tickle': dict(seq=all_),
}
manifest = {'stage': [SW, SH], 'baseline': [BX, BY], 'stand': STAND, 'fps': 12, 'actions': {}}
for name, c in CFG.items():
    fs = frames(name); ims = [Image.open(f) for f in fs]
    b0 = bbox(ims[0]); h0 = b0[3] - b0[1]
    s0 = STAND / h0 if name != 'dangle' else STAND / 317 * (720 / ims[0].size[0])
    cx0 = feet_cx(ims[0], b0); bot0 = b0[3]
    zs = [1.0] * len(ims)
    if c.get('zoom') == 'bottom':
        zs = smooth([1 + max(0, bbox(im)[3] - bot0) / (bot0 - 570 * ims[0].size[0] / 720) for im in ims])
    elif c.get('zoom') == 'dark':
        d0 = dark_size(ims[0]); zs = smooth([max(1.0, dark_size(im) / d0) for im in ims], 7)
    placed = []
    for i, im in enumerate(ims):
        z = zs[i]; s = s0 / z
        if c.get('zoom'):
            bb = bbox(im); cx, bot = feet_cx(im, bb), bb[3]
        else:
            cx, bot = cx0, bot0
        if c.get('anchor') == 'top':
            bot = bot0  # 同一相机，固定变换
        w, h = im.size
        sm = im.resize((max(1, round(w * s)), max(1, round(h * s))), Image.LANCZOS)
        ox = round(BX - cx * s); oy = round(BY - bot * s)
        st = Image.new('RGBA', (SW, SH)); st.alpha_composite(sm, (0, 0), (max(0, -ox), max(0, -oy))) if False else None
        st.paste(sm, (ox, oy), sm)
        placed.append(st)
    seq = c['seq'](fs)
    used = sorted(set(seq))
    # union bbox
    ub = None
    for i in used:
        bb = placed[i].getbbox()
        if bb: ub = bb if ub is None else (min(ub[0], bb[0]), min(ub[1], bb[1]), max(ub[2], bb[2]), max(ub[3], bb[3]))
    ub = (max(0, ub[0] - 1), max(0, ub[1] - 1), min(SW, ub[2] + 1), min(SH, ub[3] + 1))
    fw, fh = ub[2] - ub[0], ub[3] - ub[1]
    cols = max(1, min(len(used), 4096 // fw))
    rows = math.ceil(len(used) / cols)
    sheet = Image.new('RGBA', (cols * fw, rows * fh))
    idx = {}
    for k, i in enumerate(used):
        idx[i] = k
        sheet.paste(placed[i].crop(ub), ((k % cols) * fw, (k // cols) * fh))
    sheet.save(f'{OUT}/{name}.webp', 'WEBP', quality=86, method=6, alpha_quality=90)
    a = dict(file=f'{name}.webp', fw=fw, fh=fh, ox=ub[0], oy=ub[1], cols=cols, cells=len(used),
             seq=[idx[i] for i in seq], loop=bool(c.get('loop')))
    tops, cxs = [], []
    for i in used:
        bb = placed[i].getbbox(); tops.append(bb[1]); cxs.append((bb[0] + bb[2]) // 2)
    a['tops'] = tops; a['cxs'] = cxs
    if name == 'point':
        al = np.asarray(placed[c['hold'][0] + 8].getchannel('A')) > 128
        ys, xs = np.nonzero(al); k = xs.argmax(); a['tip'] = [int(xs[k]), int(ys[k])]
    if name in ('eat', 'feed'):
        best = None
        for i in used:
            arr = np.asarray(placed[i]).astype(int); al = arr[..., 3] > 200
            m = al & (arr[..., 0] < 140) & (arr[..., 1] < 60)
            if best is None or m.sum() > best[0]:
                ys, xs = np.nonzero(m); best = (m.sum(), i, int(xs.mean()), int(ys.mean()))
        a['mouth'] = [best[2], best[3]]; a['mouthFrame'] = idx[best[1]]
    if c.get('hold'):
        a['hold'] = [seq.index(c['hold'][0]), seq.index(c['hold'][1])]
    if c.get('anchor') == 'top':
        tb = placed[0].getbbox(); a['grip'] = [BX, tb[1] + 6]
    manifest['actions'][name] = a
    print(f'{name:8s} frames={len(seq):3d} cells={len(used):3d} cell={fw}x{fh} sheet={sheet.size} {os.path.getsize(f"{OUT}/{name}.webp")//1024}KB zmax={max(zs):.2f}')
json.dump(manifest, open(f'{OUT}/manifest.json', 'w'), ensure_ascii=False, indent=1)
open(f'{OUT}/manifest.js', 'w').write('// 自动生成：art/build_sprites.py\nexport default ' + json.dumps(manifest, ensure_ascii=False, separators=(',', ':')) + ';\n')
