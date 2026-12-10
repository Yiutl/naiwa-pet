"""2.1：俯卧撑精灵趴下时肚子底下还残留一块洋红地面阴影（抠像 despill 没吃掉）。
只在每格下面 28% 里，把「偏洋红、绿通道很低」的像素清掉（腮红 / 肚皮 / 手脚的颜色都碰不到这个范围）。
用法：python3 art/despill_pushup21.py <in.webp> <out.webp> <fw> <fh> <cols> <cells> <quality> <alpha_quality>"""
import sys
import numpy as np
from PIL import Image
src, dst, fw, fh, cols, cells, q, aq = sys.argv[1], sys.argv[2], *map(int, sys.argv[3:9])
A = np.asarray(Image.open(src).convert('RGBA')).copy()
r, g, b, al = (A[..., i].astype(int) for i in range(4))
hard = (g < 90) & (r - g > 50) & (b > g * 0.7)
soft = (g < 115) & (r - g > 38) & (al < 230) & (b > g * 0.6)
mask = np.zeros(al.shape, bool)
for c in range(cells):
    x, y = (c % cols) * fw, (c // cols) * fh
    y0 = y + int(fh * 0.72)
    mask[y0:y + fh, x:x + fw] = (hard | soft)[y0:y + fh, x:x + fw]
A[mask, 3] = 0
# 清掉以后边上还剩一圈半透明的浅色毛边：挨着被清像素（5×5 内）且 alpha < 150 的也清掉
from scipy.ndimage import binary_dilation
near = binary_dilation(mask, iterations=3)
fringe = near & ~mask & (A[..., 3] < 150)
A[fringe, 3] = 0
mask |= fringe
print(src, 'cleared', int(mask.sum()))
Image.fromarray(A).save(dst, 'WEBP', quality=q, method=6, alpha_quality=aq)
