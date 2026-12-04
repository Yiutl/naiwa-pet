# 2x 精灵源帧：ffmpeg 12fps 原始帧 → 按 1x 抠像外框裁剪 → Real-ESRGAN (realesr-general-x4v3, CPU) ×4 → LANCZOS 缩到 ×2 → 重新色度抠像
# → frames2/<动作>/key_###.png（1440×1440，坐标 = 原始 720p ×2）
from pathlib import Path as _Path
REPO = _Path(__file__).resolve().parents[1]
import subprocess, glob, os, sys, time
import numpy as np, torch, torch.nn as nn
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__) or '.')
from key import chroma
torch.set_num_threads(8)
class SRVGG(nn.Module):
    def __init__(s, nf=64, nc=32, up=4):
        super().__init__(); s.up = up
        b = [nn.Conv2d(3, nf, 3, 1, 1), nn.PReLU(nf)]
        for _ in range(nc): b += [nn.Conv2d(nf, nf, 3, 1, 1), nn.PReLU(nf)]
        b += [nn.Conv2d(nf, 3 * up * up, 3, 1, 1)]
        s.body = nn.ModuleList(b); s.ps = nn.PixelShuffle(up)
    def forward(s, x):
        o = x
        for m in s.body: o = m(o)
        return s.ps(o) + nn.functional.interpolate(x, scale_factor=s.up, mode='nearest')
M = os.environ.get('ESRGAN') or ''
if not M or not os.path.isfile(M):
    raise SystemExit('Set ESRGAN to the path of realesr-general-x4v3.pth')
net = SRVGG(); sd = torch.load(M, map_location='cpu'); net.load_state_dict(sd.get('params', sd)); net.eval()
def sr(im):
    x = torch.from_numpy(np.asarray(im.convert('RGB'), np.float32) / 255).permute(2, 0, 1)[None]
    with torch.no_grad(): y = net(x).clamp(0, 1)[0].permute(1, 2, 0).numpy()
    return Image.fromarray((y * 255 + 0.5).astype(np.uint8))
names = sys.argv[1:] or [os.path.basename(f)[:-4] for f in sorted(glob.glob('raw/*.mp4'))]
for n in names:
    t = time.time(); d = f'frames2/{n}'; tmp = f'/tmp/raw2_{n}'
    os.makedirs(d, exist_ok=True); os.makedirs(tmp, exist_ok=True)
    for f in glob.glob(d + '/*') + glob.glob(tmp + '/*'): os.remove(f)
    subprocess.run(['ffmpeg', '-v', 'error', '-i', f'raw/{n}.mp4', '-vf', 'fps=12', f'{tmp}/raw_%03d.png'], check=True)
    fs = sorted(glob.glob(tmp + '/raw_*.png'))
    k1 = sorted(glob.glob(f'frames/{n}/key_*.png'))
    assert len(k1) == len(fs), (n, len(k1), len(fs))
    W, H = Image.open(fs[0]).size
    ub = None
    for f in k1:
        bb = Image.open(f).getchannel('A').getbbox()
        if bb: ub = bb if ub is None else (min(ub[0], bb[0]), min(ub[1], bb[1]), max(ub[2], bb[2]), max(ub[3], bb[3]))
    m = 24; cb = (max(0, ub[0] - m), max(0, ub[1] - m), min(W, ub[2] + m), min(H, ub[3] + m))
    for f, fk in zip(fs, k1):
        crop = Image.open(f).convert('RGB').crop(cb)
        big = sr(crop).resize(((cb[2] - cb[0]) * 2, (cb[3] - cb[1]) * 2), Image.LANCZOS)
        kim, _ = chroma(big, minblob=800)
        out = Image.new('RGBA', (W * 2, H * 2)); out.paste(kim, (cb[0] * 2, cb[1] * 2))
        out.save(f'{d}/' + os.path.basename(fk), compress_level=1)
        os.remove(f)
    print(n, len(fs), 'crop', cb, f'{time.time() - t:.0f}s', flush=True)
