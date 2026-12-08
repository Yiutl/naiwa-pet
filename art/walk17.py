# 1.7.0 走路锁脚：从 walk 每一格量出“踩在地上的那只脚”往后滑了多少，写进 manifest（walk.step = 每帧前进像素，walk.plant = 踩地脚底 y）
# 渲染时窗口按这个距离逐帧前进，脚就粘在地上，不再“边走边滑 / 晃”。
import sys, json
sys.path.insert(0, 'art')
import eyes17 as E, numpy as np
a = E.M['actions']['walk']; st = E.stage('walk'); K = a['cells']
def feet(arr):
    al = arr[..., 3] > 128; ys, xs = np.nonzero(al); bot = ys.max()
    band = al[bot - 16:bot + 1]; cols = np.nonzero(band.any(0))[0]
    segs = np.split(cols, np.nonzero(np.diff(cols) > 3)[0] + 1); out = []
    for sg in segs:
        sub = al[:, sg[0]:sg[-1] + 1]; rows = np.nonzero(sub.any(1))[0]; yb = rows.max()
        low = sub[yb - 5:yb + 1]; xx = np.nonzero(low.any(0))[0] + sg[0]
        out.append({'x': xx.mean() / 2, 'y': yb / 2 - 150, 'x0': sg[0] / 2, 'x1': sg[-1] / 2})
    return out
F = [feet(x) for x in st]
steps, plant = [], []
for i in range(K):
    j = (i + 1) % K
    a0 = max(F[i], key=lambda f: f['y']); plant.append(round(a0['y'], 1))
    # 下一帧里离它最近的那只脚
    b0 = min(F[j], key=lambda f: abs(f['x'] - a0['x']) + 3 * abs(f['y'] - a0['y']))
    d = a0['x'] - b0['x']                       # 往后滑了多少（>0 = 往左滑 = 奶蛙往右走）
    steps.append(d)
# 换脚 / 两只脚挨着的帧量不准，只取“单脚踩地、外沿清楚”的那几段（2→6、12→16）的外沿位移
clean = []
for i0, i1 in ((2, 6), (12, 16)):
    for i in range(i0, i1):
        f0 = max(F[i], key=lambda f: f['y']); f1 = max(F[i + 1], key=lambda f: f['y'])
        clean += [f0['x0'] - f1['x0'], f0['x1'] - f1['x1']]
stride = round(float(np.median(clean)), 1)
a.pop('step', None)
a['stride'] = stride; a['plant'] = plant
print('clean', clean, 'stride', stride, 'px/frame; plant', plant)
json.dump(E.M, open(E.SP / 'manifest.json', 'w'), ensure_ascii=False, indent=1)
open(E.SP / 'manifest.js', 'w').write('// 自动生成：art/build_sprites.py + art/eyes17.py + art/walk17.py\nexport default ' + json.dumps(E.M, ensure_ascii=False, separators=(',', ':')) + ';\n')
