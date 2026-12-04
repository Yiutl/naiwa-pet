import numpy as np
from PIL import Image
def chroma(img, t0=22, t1=42, minblob=200):
    a = np.asarray(img.convert('RGB')).astype(np.float32)
    h, w, _ = a.shape
    edge = np.concatenate([a[:8].reshape(-1,3), a[-8:].reshape(-1,3), a[:, :8].reshape(-1,3), a[:, -8:].reshape(-1,3)])
    bg = np.median(edge, 0)
    # 色差：在 YCbCr 色度上算，避免亮度变化
    def cc(x):
        r, g, b = x[..., 0], x[..., 1], x[..., 2]
        cb = -0.1687*r - 0.3313*g + 0.5*b
        cr = 0.5*r - 0.4187*g - 0.0813*b
        y = 0.299*r + 0.587*g + 0.114*b
        return np.stack([cb, cr, y*0.35], -1)
    d = np.linalg.norm(cc(a) - cc(bg[None, None, :]), axis=-1)
    alpha = np.clip((d - t0) / (t1 - t0), 0, 1)
    # 去溢色：从半透明像素里减掉背景色
    al = alpha[..., None]
    rgb = np.where(al > 0.02, (a - (1 - al) * bg) / np.maximum(al, 0.02), 0)
    rgb = np.clip(rgb, 0, 255)
    # 再压一下边缘残留的洋红（R 和 B 同时高于 G 很多）
    # 蓝底：边缘蓝溢色（B 远高于 R、G）→ 半透明像素去蓝；纯蓝残留压低 alpha
    mag = rgb[..., 2] - np.maximum(rgb[..., 0], rgb[..., 1])
    soft = alpha < 0.97
    rgb[..., 2] = np.where(soft, np.minimum(rgb[..., 2], np.maximum(rgb[..., 0], rgb[..., 1]) + 6), rgb[..., 2])
    spill = (mag > 60) & (alpha < 0.9)
    alpha[spill] *= 0.3
    from scipy import ndimage
    solid = alpha > 0.97
    filled = ndimage.binary_fill_holes(alpha > 0.5)
    filled = ndimage.binary_fill_holes(solid | (filled & (alpha > 0.15)))
    nearbg = ndimage.binary_dilation(alpha < 0.08, iterations=3)
    holes = filled & ~solid & (alpha > 0.15) & ~nearbg
    if holes.any():
        alpha[holes] = 1.0
        rgb[holes] = a[holes]
    # 去掉孤立小噪点
    lab, n = ndimage.label(alpha > 0.3)
    if n > 1:
        sizes = ndimage.sum(np.ones_like(alpha), lab, range(1, n + 1))
        keep = np.zeros(n + 1, bool); keep[1:] = sizes >= max(minblob, sizes.max() * 0.02)
        alpha[~keep[lab] & (alpha > 0)] = 0
        # 半透明低于 0.3 的远处像素也清掉
    # 边缘收 1px 减少红边
    alpha = np.minimum(alpha, ndimage.grey_erosion(alpha, size=(2, 2)) + 0.35)
    out = np.dstack([rgb, alpha * 255]).astype(np.uint8)
    return Image.fromarray(out, 'RGBA'), bg
