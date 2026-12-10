"""2.0 R6：给拼接惊醒（wake 快放 → shock 抱头）挑衔接帧：按 1x 舞台坐标里的剪影 IoU 找最像的一对。"""
import json, numpy as np
from PIL import Image
M = json.load(open('src/renderer/pet/sprites/manifest.json'))
def masks(name):
    a = M['actions'][name]; im = Image.open('src/renderer/pet/sprites/2x/' + a['file2'].split('/')[-1]).split()[3]
    A = np.asarray(im.resize((im.width // 2, im.height // 2))) > 60; out = {}
    for f, c in enumerate(a['seq']):
        x = (c % a['cols']) * a['fw']; y = (c // a['cols']) * a['fh']
        m = np.zeros((340, 360), bool); sub = A[y:y + a['fh'], x:x + a['fw']]
        m[a['oy']:a['oy'] + sub.shape[0], a['ox']:a['ox'] + sub.shape[1]] = sub[:340 - a['oy'], :360 - a['ox']]
        out[f] = m
    return out
W, S = masks('wake'), masks('shock')
iou = lambda p, q: (p & q).sum() / max(1, (p | q).sum())
best = sorted(((iou(W[i], S[j]), i, j) for i in range(6, 20) for j in range(16)), reverse=True)[:5]
for v, i, j in best: print(f'wake {i:2d} -> shock {j:2d}  IoU {v:.3f}')
