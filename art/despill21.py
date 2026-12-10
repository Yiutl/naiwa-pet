# 2.1 新动作：去掉抠像残留的洋红地影（只删和外面透明区连着的那一圈，嘴里不动）
import numpy as np
from scipy import ndimage
from PIL import Image
def despill(im):
    a = np.asarray(im.convert('RGBA')).astype(int)
    r, g, b, al = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
    m = (al > 0) & (r - g > 25) & (b * 100 > r * 15) & (g * 100 < r * 45)   # 洋红 / 暗红地影：蓝 ≥ 0.15 红、绿 < 0.45 红（嘴里是黑红，蓝很少，不会动到）
    if not m.any(): return im
    lab, n = ndimage.label(m | (al == 0))
    outside = np.unique(lab[al == 0]); outside = outside[outside > 0]
    kill = m & np.isin(lab, outside)
    a[kill, 3] = 0
    return Image.fromarray(a.astype('uint8'), 'RGBA')
