# 奶蛙精灵表打包（v1.3：2x 源帧 → 2x 表 + 1x 表）
# 源：frames2/<动作>/key_*.png（extract2x.py：Real-ESRGAN 放大后重新抠像，1440×1440 = 原 720p 坐标 ×2）
# 输出：sprites/<动作>.webp（1x，站立身高 256）+ sprites/2x/<动作>.webp（2x，站立身高 512），manifest 坐标一律用 1x 舞台单位
from pathlib import Path as _Path
from despill21 import despill
REPO = _Path(__file__).resolve().parents[1]
import json, glob, os, math, sys
import numpy as np
from PIL import Image
from scipy import ndimage
OUT = str(REPO / 'src/renderer/pet/sprites')
os.makedirs(OUT + '/2x', exist_ok=True)
SW, SH, BX, BY, STAND = 360, 340, 180, 328, 256
TOPM = 150                     # 舞台上方额外留白（伞举过头顶会超出原舞台）
R = 2
SW2, SH2, BX2, BY2, STAND2 = SW * R, (SH + TOPM) * R, BX * R, (BY + TOPM) * R, STAND * R
SRC = os.environ.get('SRC', 'frames2')

def frames(n): return sorted(glob.glob(f'{SRC}/{n}/key_*.png'))
def bbox(im): return im.getchannel('A').point(lambda v: 255 if v > 128 else 0).getbbox()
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
def eyes_of(st):
    """黑眼珠中心（2x 舞台坐标 → 1x），在身体上 40% 里找两块深色斑；找不到两只就返回 None"""
    a = np.asarray(st).astype(int)
    bb = st.getbbox()
    if not bb: return None
    y1 = bb[1] + int((bb[3] - bb[1]) * 0.4)
    m = np.zeros(a.shape[:2], bool)
    m[bb[1]:y1] = (a[bb[1]:y1, :, 3] > 220) & (a[bb[1]:y1, :, :3].max(-1) < 50)
    lab, n = ndimage.label(m)
    if n < 2: return None
    sizes = ndimage.sum(m, lab, range(1, n + 1))
    objs = ndimage.find_objects(lab)
    blobs = []
    for i in np.argsort(sizes)[::-1][:6]:
        sl = objs[i]; h = sl[0].stop - sl[0].start; w = sl[1].stop - sl[1].start
        if sizes[i] < 25 or w > 2.2 * h or h > 2.6 * w: continue      # 嘴是扁长的，排除
        cy, cx = ndimage.center_of_mass(m, lab, i + 1)
        blobs.append((sizes[i], cx, cy))
    best = None
    for i in range(len(blobs)):
        for j in range(i + 1, len(blobs)):
            (s1, x1, y1), (s2, x2, y2) = blobs[i], blobs[j]
            if max(s1, s2) > 4 * min(s1, s2) or abs(y1 - y2) > 30 * R: continue
            dx = abs(x1 - x2)
            if dx < 20 * R or dx > 120 * R: continue
            sc = s1 + s2
            if best is None or sc > best[0]: best = (sc, (x1, y1), (x2, y2))
    if not best: return None
    (lx, ly), (rx, ry) = sorted([best[1], best[2]])
    return [round(lx / R, 1), round(ly / R - TOPM, 1), round(rx / R, 1), round(ry / R - TOPM, 1)]
def bleed(st):
    """去色边：半透明边缘像素的颜色换成附近不透明像素的平均色（彻底去掉残留的深红底色）"""
    a = np.asarray(st).astype(np.float32)
    al = a[..., 3] / 255
    w = (al >= 0.95).astype(np.float32)
    num = np.stack([ndimage.uniform_filter(a[..., c] * w, 9) for c in range(3)], -1)
    den = ndimage.uniform_filter(w, 9)
    edge = (al > 0) & (al < 0.95)
    ok = edge & (den > 0.01)
    out = a.copy()
    out[ok, :3] = num[ok] / den[ok, None]
    far = edge & ~ok
    out[far, 3] *= 0.4
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), 'RGBA')

def paste_over(dst, src, x, y):
    """alpha_composite，允许部分超出画布"""
    sx0, sy0 = max(0, -x), max(0, -y)
    sx1, sy1 = min(src.width, dst.width - x), min(src.height, dst.height - y)
    if sx1 <= sx0 or sy1 <= sy0: return
    dst.alpha_composite(src.crop((sx0, sy0, sx1, sy1)), (x + sx0, y + sy0))

def all_(fs): return list(range(len(fs)))
def loopdrop(fs): return list(range(len(fs) - 1))
def laugh(fs): f = list(range(0, 27)); return f + f[-2:0:-1]
CAM = 'idle'   # 同一相机（首帧就是 base_idle）的新片段直接沿用 idle 的变换，保证落地/躺下时脚底不跳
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
  # v1.3
  'umbOpen':  dict(seq=all_, cam=CAM),
  'umbFloat': dict(seq=loopdrop, loop=True, cam=CAM),
  'umbLand':  dict(seq=all_, cam=CAM),
  'sleepIn':  dict(seq=all_, cam=CAM),
  'sleepLoop': dict(seq=loopdrop, loop=True, cam=CAM),
  'wake':     dict(seq=all_, cam=CAM),
  # 2.1：运动提醒 / 下班冲刺（新生成的视频；h0=按待机身高 317@720 定比例，引体向上第一帧里有单杠不能拿来量）
  'pushup':  dict(seq=all_, despill=True, h0=317),
  'pullup':  dict(seq=all_, despill=True, h0=317),
  'bend':    dict(seq=all_, despill=True, h0=317),
  'dash':    dict(seq=lambda fs: list(range(0, 23)), despill=True, h0=317),
  'dance':   dict(seq=loopdrop, loop=True, despill=True),   # 2.5 F4
  'dashRun': dict(seq=lambda fs: list(range(23, 35)), loop=True, despill=True, h0=317, src='dash'),
}
only = set(sys.argv[1:])
mpath = f'{OUT}/manifest.json'
manifest = {'stage': [SW, SH], 'baseline': [BX, BY], 'stand': STAND, 'fps': 12, 'scales': [1, 2], 'derive1x': True, 'actions': {}}  # derive1x：发布包不带 1x，渲染器启动时由 2x 缩出
if only and os.path.exists(mpath):
    old = json.load(open(mpath))
    if old.get('scales'): manifest['actions'] = old['actions']
cam = None
def cam_of(name):
    ims = [Image.open(frames(name)[0])]
    b0 = bbox(ims[0]); return b0, feet_cx(ims[0], b0), b0[3]

for name, c in CFG.items():
    if only and name not in only: continue
    fs = frames(c.get('src', name)); ims = [Image.open(f) for f in fs]
    if c.get('despill'): ims = [despill(im) for im in ims]
    size = ims[0].size[0]
    if c.get('cam'):
        if cam is None: cam = cam_of(c['cam'])
        b0, cx0, bot0 = cam
    else:
        b0 = bbox(ims[0]); cx0 = feet_cx(ims[0], b0); bot0 = b0[3]
    h0 = b0[3] - b0[1]
    s0 = STAND2 / h0 if name != 'dangle' else STAND2 / 317 * (720 / size)
    if c.get('h0'): s0 = STAND2 / (c['h0'] * size / 720)
    zs = [1.0] * len(ims)
    if c.get('zoom') == 'bottom':
        zs = smooth([1 + max(0, bbox(im)[3] - bot0) / (bot0 - 570 * size / 720) for im in ims])
    elif c.get('zoom') == 'dark':
        d0 = dark_size(ims[0]); zs = smooth([max(1.0, dark_size(im) / d0) for im in ims], 7)
    placed = []
    for i, im in enumerate(ims):
        z = zs[i]; s = s0 / z
        if c.get('zoom'):
            bb = bbox(im); cx, bot = feet_cx(im, bb), bb[3]
        else:
            cx, bot = cx0, bot0
        if c.get('anchor') == 'top': bot = bot0
        ab = im.getchannel('A').getbbox()
        st = Image.new('RGBA', (SW2, SH2))
        if ab:
            # 裁到内容再缩放（亚像素对齐：先在整数格上取一个稍大的框）
            x0, y0 = ab[0], ab[1]
            cr = im.crop(ab)
            fx0, fy0 = BX2 - cx * s + x0 * s, BY2 - bot * s + y0 * s
            ix, iy = math.floor(fx0), math.floor(fy0)
            w, h = max(1, round(cr.width * s)), max(1, round(cr.height * s))
            sm = cr.resize((w, h), Image.LANCZOS)
            sub = Image.new('RGBA', (w + 1, h + 1)); sub.paste(sm, (0, 0))
            dx, dy = fx0 - ix, fy0 - iy
            if dx > 0.01 or dy > 0.01:
                sub = sub.transform(sub.size, Image.AFFINE, (1, 0, -dx, 0, 1, -dy), resample=Image.BICUBIC)
            paste_over(st, sub, ix, iy)
        placed.append(bleed(st))
    seq = c['seq'](fs)
    used = sorted(set(seq))
    ub = None
    for i in used:
        bb = placed[i].getbbox()
        if bb: ub = bb if ub is None else (min(ub[0], bb[0]), min(ub[1], bb[1]), max(ub[2], bb[2]), max(ub[3], bb[3]))
    # 2x 裁剪框对齐到偶数，保证 1x = 精确一半
    ub = (max(0, (ub[0] - 2) // 2 * 2), max(0, (ub[1] - 2) // 2 * 2), min(SW2, (ub[2] + 3) // 2 * 2), min(SH2, (ub[3] + 3) // 2 * 2))
    fw2, fh2 = ub[2] - ub[0], ub[3] - ub[1]
    fw, fh = fw2 // 2, fh2 // 2
    cols = max(1, min(len(used), 4096 // fw2))
    rows = math.ceil(len(used) / cols)
    sheet2 = Image.new('RGBA', (cols * fw2, rows * fh2))
    sheet1 = Image.new('RGBA', (cols * fw, rows * fh))
    idx = {}
    for kk, i in enumerate(used):
        idx[i] = kk
        cell = placed[i].crop(ub)
        sheet2.paste(cell, ((kk % cols) * fw2, (kk // cols) * fh2))
        # 1x：预乘 alpha 后缩一半，避免透明边缘发黑
        sheet1.paste(cell.convert('RGBa').resize((fw, fh), Image.LANCZOS).convert('RGBA'), ((kk % cols) * fw, (kk // cols) * fh))
    sheet1.save(f'{OUT}/{name}.webp', 'WEBP', quality=88, method=6, alpha_quality=92)
    sheet2.save(f'{OUT}/2x/{name}.webp', 'WEBP', quality=int(os.environ.get('Q2', 85)), method=6, alpha_quality=90)
    oy = ub[1] // 2 - TOPM
    a = dict(file=f'{name}.webp', file2=f'2x/{name}.webp', fw=fw, fh=fh, ox=ub[0] // 2, oy=oy, cols=cols, cells=len(used),
             seq=[idx[i] for i in seq], loop=bool(c.get('loop')))
    tops, cxs, bots, eyes = [], [], [], []
    for i in used:
        bb = placed[i].getbbox(); tops.append(bb[1] // 2 - TOPM); cxs.append((bb[0] + bb[2]) // 4); bots.append(bb[3] // 2 - TOPM)
        eyes.append(eyes_of(placed[i]))
    a['tops'] = tops; a['cxs'] = cxs; a['bots'] = bots
    if sum(e is not None for e in eyes) > len(eyes) * 0.3: a['eyes'] = eyes
    if name == 'point':
        al = np.asarray(placed[c['hold'][0] + 8].getchannel('A')) > 128
        ys, xs = np.nonzero(al); kx = xs.argmax(); a['tip'] = [int(xs[kx]) // 2, int(ys[kx]) // 2 - TOPM]
    if name in ('eat', 'feed'):
        best = None
        for i in used:
            arr = np.asarray(placed[i]).astype(int); al = arr[..., 3] > 200
            m = al & (arr[..., 0] < 140) & (arr[..., 1] < 60)
            if best is None or m.sum() > best[0]:
                ys, xs = np.nonzero(m); best = (m.sum(), i, int(xs.mean()), int(ys.mean()))
        a['mouth'] = [best[2] // 2, best[3] // 2 - TOPM]; a['mouthFrame'] = idx[best[1]]
    if c.get('hold'):
        a['hold'] = [seq.index(c['hold'][0]), seq.index(c['hold'][1])]
    if c.get('anchor') == 'top':
        tb = placed[0].getbbox(); a['grip'] = [BX, tb[1] // 2 - TOPM + 6]
    manifest['actions'][name] = a
    print(f'{name:9s} frames={len(seq):3d} cells={len(used):3d} cell={fw}x{fh} 1x={sheet1.size} {os.path.getsize(f"{OUT}/{name}.webp")//1024}KB 2x={os.path.getsize(f"{OUT}/2x/{name}.webp")//1024}KB zmax={max(zs):.2f} eyes={sum(e is not None for e in eyes)}/{len(eyes)}', flush=True)
json.dump(manifest, open(mpath, 'w'), ensure_ascii=False, indent=1)
open(f'{OUT}/manifest.js', 'w').write('// 自动生成：art/build_sprites.py\nexport default ' + json.dumps(manifest, ensure_ascii=False, separators=(',', ':')) + ';\n')
