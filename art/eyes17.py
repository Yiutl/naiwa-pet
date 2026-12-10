# 1.7.0 眼睛锚点补全：对每个动作的每一格都给出 eyes=[lx,ly,rx,ry]（1x 舞台坐标）
# 1) 先用 build_sprites 同款的“两块黑眼珠”检测；2) 检测不到的格子用头部模板跟踪（旋转 + 缩放 + 平移）
#    从相邻已知格逐格推过去，缺口两头都有已知格时前后两路按距离混合；3) 整段都检测不到的动作从种子动作的同一姿势起跟踪。
# 结果写回 manifest.json / manifest.js：eyes（全满）+ eyesSrc（d=检测，t=跟踪，s=手工种子）
# 用法：python3 art/eyes17.py [动作 ...]
from pathlib import Path
import json, sys, math
import numpy as np, cv2
from PIL import Image
from scipy import ndimage
REPO = Path(__file__).resolve().parents[1]
SP = REPO / 'src/renderer/pet/sprites'
TOPM, R = 150, 2
SW2, SH2 = 360 * R, (340 + TOPM) * R
M = json.load(open(SP / 'manifest.json'))
SEED = {   # 整段没检测到眼睛的动作：(种子动作, 种子格) —— 片段首帧和种子是同一姿势
  'laugh': ('idle', 0), 'nap': ('idle', 0), 'point': ('idle', 0), 'pat': ('idle', 0),
  'umbFloat': ('dangle', 0), 'sleepLoop': ('sleepIn', -1), 'umbLand': ('umbFloat', 0), 'wake': ('sleepLoop', 0),
  'pushup': ('idle', 0), 'dash': ('idle', 0), 'dashRun': ('dash', -1),   # 2.1：首帧都是待机姿势；冲刺循环接在冲刺起步最后一格后面
}
TAIL = {'umbOpen': ('umbFloat', 0)}   # 片段最后一格 = 另一动作的某一格（同一帧）：伞打开时挡住了头，从后往前推回来
_stage = {}
def stage(n):
    """动作 n 的每一格贴回 2x 舞台（720×980），返回 RGBA 数组列表"""
    if n in _stage: return _stage[n]
    a = M['actions'][n]; im = Image.open(SP / a['file2']).convert('RGBA'); fw, fh = a['fw'] * 2, a['fh'] * 2
    out = []
    for i in range(a['cells']):
        c, r = i % a['cols'], i // a['cols']
        st = Image.new('RGBA', (SW2, SH2)); st.paste(im.crop((c * fw, r * fh, c * fw + fw, r * fh + fh)), (a['ox'] * 2, (a['oy'] + TOPM) * 2))
        out.append(np.asarray(st))
    _stage[n] = out; return out
def detect(a):
    """build_sprites.eyes_of 的同款算法（输入 2x 舞台 RGBA 数组）"""
    al = a[..., 3]; ys, xs = np.nonzero(al)
    if not len(ys): return None
    t, b = ys.min(), ys.max() + 1
    y1 = t + int((b - t) * 0.4)
    m = np.zeros(al.shape, bool)
    m[t:y1] = (al[t:y1] > 220) & (a[t:y1, :, :3].max(-1) < 50)
    lab, n = ndimage.label(m)
    if n < 2: return None
    sizes = ndimage.sum(m, lab, range(1, n + 1)); objs = ndimage.find_objects(lab); blobs = []
    for i in np.argsort(sizes)[::-1][:6]:
        sl = objs[i]; h = sl[0].stop - sl[0].start; w = sl[1].stop - sl[1].start
        if sizes[i] < 25 or w > 2.2 * h or h > 2.6 * w: continue
        cy, cx = ndimage.center_of_mass(m, lab, i + 1); blobs.append((sizes[i], cx, cy))
    best = None
    for i in range(len(blobs)):
        for j in range(i + 1, len(blobs)):
            (s1, x1, y1_), (s2, x2, y2) = blobs[i], blobs[j]
            if max(s1, s2) > 4 * min(s1, s2) or abs(y1_ - y2) > 30 * R: continue
            dx = abs(x1 - x2)
            if dx < 20 * R or dx > 120 * R: continue
            if best is None or s1 + s2 > best[0]: best = (s1 + s2, (x1, y1_), (x2, y2))
    if not best: return None
    (lx, ly), (rx, ry) = sorted([best[1], best[2]])
    if not (skin_ring(a, lx, ly) and skin_ring(a, rx, ry)): return None   # 手机屏幕之类的黑块：周围不是黄皮肤 / 眼白
    return [lx / R, ly / R - TOPM, rx / R, ry / R - TOPM]
def skin_ring(a, x, y):
    yy, xx = np.mgrid[-26:27, -26:27]; rr = np.hypot(xx, yy); ring = (rr > 13) & (rr < 26)
    ys, xs = (yy[ring] + int(y)).clip(0, a.shape[0] - 1), (xx[ring] + int(x)).clip(0, a.shape[1] - 1)
    px = a[ys, xs].astype(int); r, g, b_, al = px[:, 0], px[:, 1], px[:, 2], px[:, 3]
    ok = (al > 128) & (((r > 150) & (r - b_ > 40)) | ((r > 190) & (g > 190) & (b_ > 170)) | ((g > 90) & (g - b_ > 30)))
    op = al > 128
    return op.mean() > 0.25 and ok.sum() / max(1, op.sum()) > 0.6   # 只看不透明部分（眼睛贴着头边时外圈有背景）
def gray(a):
    al = a[..., 3:4] / 255.0
    return (a[..., :3].mean(-1, keepdims=True) * al + 110 * (1 - al))[..., 0].astype(np.float32)
def to2(e): return np.array([e[0] * R, (e[1] + TOPM) * R, e[2] * R, (e[3] + TOPM) * R], float)
def to1(e): return [round(e[0] / R, 1), round(e[1] / R - TOPM, 1), round(e[2] / R, 1), round(e[3] / R - TOPM, 1)]
def track(src, e_src, dst, wide=False):
    """在 dst 里找 src 中 e_src 周围的头部；返回 (eyes_dst, score)"""
    e = to2(e_src); mx, my = (e[0] + e[2]) / 2, (e[1] + e[3]) / 2
    d = max(40.0, math.hypot(e[2] - e[0], e[3] - e[1]))
    hw, up, dn = int(d * 1.7), int(d * 1.9), int(d * 1.1)
    g0, g1 = gray(src), gray(dst)
    x0, y0 = int(mx - hw), int(my - up)
    if x0 < 0 or y0 < 0 or x0 + 2 * hw > SW2 or my + dn > SH2: return None, -1
    best = (-2, None)
    sr = int(d * (2.6 if wide else 1.4))
    sx0, sy0 = max(0, x0 - sr), max(0, y0 - sr)
    sx1, sy1 = min(SW2, x0 + 2 * hw + sr), min(SH2, int(my + dn) + sr)
    win = g1[sy0:sy1, sx0:sx1]
    rots = range(-36, 37, 4) if wide else range(-16, 17, 4)
    for rot in rots:
        for sc in (0.9, 0.95, 1.0, 1.05, 1.1):
            A = cv2.getRotationMatrix2D((mx, my), rot, sc)
            A2 = A.copy(); A2[:, 2] -= [x0, y0]
            tpl = cv2.warpAffine(g0, A2, (2 * hw, int(my + dn) - y0), flags=cv2.INTER_LINEAR, borderValue=110)
            if tpl.shape[0] > win.shape[0] or tpl.shape[1] > win.shape[1] or tpl.std() < 1: continue
            res = cv2.matchTemplate(win, tpl, cv2.TM_CCOEFF_NORMED)
            _, s, _, loc = cv2.minMaxLoc(res)
            if s > best[0]:
                tx, ty = sx0 + loc[0] - x0, sy0 + loc[1] - y0
                pts = np.array([[e[0], e[1], 1], [e[2], e[3], 1]]) @ A.T + [tx, ty]
                best = (s, [pts[0, 0], pts[0, 1], pts[1, 0], pts[1, 1]])
    if best[1] is None: return None, -1
    p = best[1]
    if p[0] > p[2]: p = [p[2], p[3], p[0], p[1]]
    return to1(p), best[0]
def blend(a, b, u): return [round(a[i] * (1 - u) + b[i] * u, 1) for i in range(4)]
def solve(n, done):
    a = M['actions'][n]; st = stage(n); K = a['cells']
    det = [detect(x) for x in st]
    src = ['d' if e else '' for e in det]
    eyes = [None if e is None else [round(v, 1) for v in e] for e in det]
    if not any(eyes):
        sn, sc = SEED.get(n, ('idle', 0))
        if sn not in done: solve(sn, done)
        se = done[sn]; sc = sc % len(se); sst = stage(sn)[sc]
        e0, s0 = track(sst, se[sc], st[0], wide=True)
        eyes[0] = e0; src[0] = 's'
        print(f'  seed {n}[0] <- {sn}[{sc}] score={s0:.2f}')
    if n in TAIL and not eyes[-1]:
        tn, tc = TAIL[n]
        if tn not in done: solve(tn, done)
        eyes[-1] = done[tn][tc]; src[-1] = 's'
    known = [i for i in range(K) if eyes[i]]
    i = 0
    while i < K:
        if eyes[i]: i += 1; continue
        j = i
        while j < K and not eyes[j]: j += 1          # 缺口 [i, j)
        L = i - 1 if i > 0 else None; Rr = j if j < K else None
        fwd, bwd = {}, {}
        if L is not None:
            e = eyes[L]
            for q in range(i, j): e = track(st[q - 1], e, st[q])[0] if e else None; fwd[q] = e
        if Rr is not None:
            e = eyes[Rr]
            for q in range(j - 1, i - 1, -1): e = track(st[q + 1], e, st[q])[0] if e else None; bwd[q] = e
        for q in range(i, j):
            fw, bw = fwd.get(q), bwd.get(q)
            eyes[q] = blend(fw, bw, (q - L) / (Rr - L)) if fw and bw else (fw or bw); src[q] = 't'
            if not eyes[q] and n in HOLD:   # 2.1：侧身趴下 / 跑出跟踪窗口 → 沿用上一格（这些动作不戴帽子，只要个大概位置）
                eyes[q] = eyes[q - 1] if q > 0 and eyes[q - 1] else next((eyes[z] for z in range(q, K) if eyes[z]), None) or (done.get('idle') or [[160, 40, 193, 40]])[0]; src[q] = 'h'
        i = j
    done[n] = eyes
    return eyes, ''.join(src)
HOLD = {'pushup', 'dash', 'dashRun'}
PROFILE = {'walk', 'pushup', 'dash', 'dashRun'}   # 侧身动作：只看得到一只眼；“眼睛对”改成以头宽为准、水平、居中在头上，另存可见那只眼（eyeSide）给侧身墨镜用
def profile(n, eyes, a):
    st = stage(n); out, side = [], []
    for i, e in enumerate(eyes):
        al = st[i][..., 3] > 128
        vis = (e[0], e[1]) if e[0] < e[2] else (e[2], e[3])      # 跟踪结果里左边那只就是看得见的那只（另一只落在嘴尖上）
        ey = vis[1]; row = al[int((ey + TOPM) * R)]
        xs = np.nonzero(row)[0]
        # 取包含可见眼的那一段（头），不要算进手臂
        x = int(vis[0] * R); seg = xs
        if len(xs):
            br = np.split(xs, np.nonzero(np.diff(xs) > 1)[0] + 1)
            seg = min(br, key=lambda b: 0 if b[0] <= x <= b[-1] else min(abs(b[0] - x), abs(b[-1] - x)))
        c, w = (seg[0] + seg[-1]) / 2 / R, (seg[-1] - seg[0]) / R
        hd = 0.285 * w
        out.append([round(c - hd, 1), round(ey, 1), round(c + hd, 1), round(ey, 1)]); side.append([round(vis[0], 1), round(vis[1], 1)])
    a['eyeSide'] = side
    return out
if __name__ == '__main__':
    only = sys.argv[1:]
    done = {}
    for n, a in M['actions'].items():
        if only and n not in only: continue
        eyes, src = solve(n, done)
        assert all(eyes), n
        if n in PROFILE: eyes = profile(n, eyes, a)
        a['eyes'] = eyes; a['eyesSrc'] = src
        print(f'{n:10s} cells={a["cells"]:3d} detected={src.count("d"):3d} tracked={src.count("t") + src.count("s"):3d}', flush=True)
    json.dump(M, open(SP / 'manifest.json', 'w'), ensure_ascii=False, indent=1)
    open(SP / 'manifest.js', 'w').write('// 自动生成：art/build_sprites.py + art/eyes17.py\nexport default ' + json.dumps(M, ensure_ascii=False, separators=(',', ':')) + ';\n')
