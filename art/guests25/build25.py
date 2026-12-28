"""2.5：frames2/<角色>_<动作>/ → src/characters/<id>/sprites/（1.5x，q82，12fps）+ 锚点。
用法：python3 art/guests25/build25.py [角色id...]"""
import os, sys, json, math, glob
from pathlib import Path
import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
K, Q = 1.5, 82
CHARS = {
 'naigou': dict(stand=200, stage=(480, 420), sig='present', mouth=(0.16, 0.70)),
 'naidan': dict(stand=180, stage=(480, 480), sig='pop', mouth=(0.06, 0.68)),
}

def bbox(im):
    return im.getchannel('A').point(lambda v: 255 if v > 128 else 0).getbbox()

def load(cid, name):
    d = HERE / 'frames2' / f'{cid}_{name}'
    meta = json.load(open(d / 'meta.json'))
    fs = sorted(d.glob('key_*.png'))
    assert len(fs) == meta['frames'], (cid, name)
    return [Image.open(f).convert('RGBA') for f in fs], meta['crop']

def build(cid):
    C = CHARS[cid]; SW, SH = C['stage']; BX, BY = SW // 2, SH - 12; STAND = C['stand']
    out = REPO / 'src/characters' / cid / 'sprites'; out.mkdir(parents=True, exist_ok=True)
    for f in out.glob('*.webp'): f.unlink()
    idle, _ = load(cid, 'idle'); b = bbox(idle[0])
    s = STAND / (b[3] - b[1]) * K
    man = dict(id=cid, stage=[SW, SH], baseline=[BX, BY], stand=STAND, sheetScale=K, fps=12, actions={})
    total = 0
    for name in ['idle', 'walk', C['sig'], 'leave']:
        ims, cr = load(cid, name)
        if cid == 'naigou' and name == 'present':
            # 第 5、30 帧骨头贴着脚穿过地面：用相邻帧替代，让骨头直接出现在手里、直接收走
            ims[4] = ims[5]
            ims[29] = ims[28]
        b0 = bbox(ims[0])
        a0 = np.asarray(ims[0].getchannel('A'), dtype=np.float32)
        # 身体重心做水平锚点（奶人鱼的尾巴会左右甩）
        cx0 = float((a0.sum(0) * np.arange(a0.shape[1])).sum() / max(1, a0.sum()))
        bot0 = b0[3]
        placed = []
        for im in ims:
            sm = im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.LANCZOS)
            arr = np.asarray(sm).copy()
            ai = arr.astype(np.int16)
            blue = (ai[..., 2] - np.maximum(ai[..., 0], ai[..., 1])) > 18
            arr[blue, 3] = 0
            if cid == 'naigou' and name == 'present':
                # 骨头从画面下方飞入、掉出画面的过渡帧：去掉完全落在脚底以下的骨头，避免被裁切
                from scipy import ndimage
                lab, n = ndimage.label(arr[..., 3] > 20)
                if n > 1:
                    sizes = ndimage.sum(np.ones(lab.shape), lab, range(1, n + 1))
                    main = int(np.argmax(sizes)) + 1
                    ground = bot0 * s
                    for j, sl in enumerate(ndimage.find_objects(lab), 1):
                        if j != main and sl is not None and sl[0].stop > ground + 2:
                            arr[lab == j, 3] = 0
                    # 清除残留的半透明边缘
                    arr[int(ground) + 3:, :, 3] = 0
            sm = Image.fromarray(arr, 'RGBA')
            ox, oy = round(BX * K - cx0 * s), round(BY * K - bot0 * s)
            bb = sm.getchannel('A').getbbox()
            if bb:
                assert bb[0] + ox >= 0 and bb[1] + oy >= 0 and bb[2] + ox <= SW * K and bb[3] + oy <= SH * K + 4, (cid, name, bb, ox, oy)
            st = Image.new('RGBA', (int(SW * K), int(SH * K)))
            st.paste(sm, (ox, oy))
            placed.append(st)
        loop = name in ('idle', 'walk')
        seq = list(range(len(placed) - 1)) if loop else list(range(len(placed)))
        ub = None
        for i in seq:
            bb = placed[i].getbbox()
            if bb: ub = bb if ub is None else (min(ub[0], bb[0]), min(ub[1], bb[1]), max(ub[2], bb[2]), max(ub[3], bb[3]))
        ub = (max(0, ub[0]-1), max(0, ub[1]-1), min(int(SW*K), ub[2]+1), min(int(SH*K), ub[3]+1))
        fw, fh = ub[2]-ub[0], ub[3]-ub[1]
        cols = max(1, min(len(seq), 4096 // fw)); rows = math.ceil(len(seq) / cols)
        sheet = Image.new('RGBA', (cols*fw, rows*fh))
        for i in seq: sheet.paste(placed[i].crop(ub), ((i % cols)*fw, (i // cols)*fh))
        fn = f'{name}.webp'
        sheet.save(out / fn, 'WEBP', quality=Q, method=6, alpha_quality=82)
        tops = [placed[i].getbbox()[1] / K for i in seq]
        a = dict(file=fn, fw=fw, fh=fh, ox=ub[0], oy=ub[1], cols=cols, cells=len(seq), seq=list(range(len(seq))),
                 loop=loop, top=round(min(tops), 1),
                 mouth=[round(BX + C['mouth'][0]*STAND, 1), round(BY - C['mouth'][1]*STAND, 1)],
                 anchors=dict(feet=[BX, BY], head=[BX, round(tops[0], 1)]),
                 dur=round(len(seq)/12, 2))
        if name == C['sig']: a['marks'] = {'hit': round(len(seq) / 12 * (20 / 37 if cid == 'naidan' else 0.38), 2)}
        man['actions'][name] = a
        sz = (out / fn).stat().st_size; total += sz
        print(f'{cid}/{name:7s} frames={len(seq)} cell={fw}x{fh} {sz//1024}KB top={a["top"]}', flush=True)
    man['bytes'] = total
    json.dump(man, open(out / 'sprites.json', 'w'), ensure_ascii=False, indent=1)

if __name__ == '__main__':
    for cid in sys.argv[1:] or CHARS: build(cid)
