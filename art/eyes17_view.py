# 眼睛锚点可视化：progress17/eyes/view_<动作>.png（红=检测，蓝=跟踪；上方横线 = 帽檐位置）
import sys, json, math
sys.path.insert(0, 'art')
import eyes17 as E
from PIL import Image, ImageDraw
for n in sys.argv[1:]:
    a = E.M['actions'][n]; st = E.stage(n); K = a['cells']
    idx = list(range(0, K, max(1, K // 12)))[:12]
    tiles = []
    for i in idx:
        al = st[i][..., 3]; import numpy as np
        ys, xs = np.nonzero(al); bb = (max(0, xs.min() - 20), max(0, ys.min() - 60), xs.max() + 20, ys.max() + 10)
        im = Image.new('RGBA', (E.SW2, E.SH2), (210, 210, 210, 255)); im.alpha_composite(Image.fromarray(st[i]))
        d = ImageDraw.Draw(im); e = E.to2(a['eyes'][i]); col = (255, 0, 0, 255) if a['eyesSrc'][i] == 'd' else (0, 60, 255, 255)
        for x, y in ((e[0], e[1]), (e[2], e[3])): d.ellipse((x - 7, y - 7, x + 7, y + 7), outline=col, width=4)
        mx, my = (e[0] + e[2]) / 2, (e[1] + e[3]) / 2; dd = math.hypot(e[2] - e[0], e[3] - e[1]); ang = math.atan2(e[3] - e[1], e[2] - e[0]) * 0.8
        ux, uy = math.cos(ang), math.sin(ang); hx, hy = mx + (-uy) * (-9 / 33 * dd), my + ux * (-9 / 33 * dd)   # 帽檐：局部 y=-19+10
        d.line((hx - ux * dd, hy - uy * dd, hx + ux * dd, hy + uy * dd), fill=(0, 160, 0, 255), width=5)
        tiles.append(im.crop(bb))
    H = max(t.height for t in tiles); W = sum(t.width for t in tiles)
    out = Image.new('RGB', (W, H), (255, 255, 255)); x = 0
    for t in tiles: out.paste(t.convert('RGB'), (x, H - t.height)); x += t.width
    sc = min(1, 1800 / W); out.resize((int(W * sc), int(H * sc))).save(f'progress17/eyes/view_{n}.png')
