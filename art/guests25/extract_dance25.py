"""2.5 奶蛙跳舞：raw/dance.mp4 → 12fps → 深红底抠像 → Real-ESRGAN 2x。
输出 art/frames2/dance/key_###.png（完整画面，原始坐标 ×2），再用 art/build_sprites.py dance 打包。"""
import os, sys, glob, json, subprocess, tempfile, time
from pathlib import Path
from multiprocessing import get_context

HERE = Path(__file__).resolve().parent
ART = HERE.parent
sys.path.insert(0, str(ART))

def init():
    global net, torch
    import torch, torch.nn as nn
    torch.set_num_threads(2)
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
    M = os.environ.get('ESRGAN')
    if not M or not os.path.isfile(M): raise SystemExit('Set ESRGAN to the path of realesr-general-x4v3.pth')
    net = SRVGG(); sd = torch.load(M, map_location='cpu'); net.load_state_dict(sd.get('params', sd)); net.eval()


def run(part):
    import numpy as np
    from PIL import Image
    idx, files, cb, mode = part
    d = ART / 'frames2' / 'dance' if mode == 'dance' else HERE / 'frames2' / mode
    if mode == 'dance':
        from key import chroma
    else:
        sys.path.insert(0, str(ART / 'guests'))
        from key_blue import chroma
    for i, f in files:
        im = Image.open(f).convert('RGB')
        crop = im.crop(cb)
        x = torch.from_numpy(np.asarray(crop, np.float32) / 255).permute(2, 0, 1)[None]
        with torch.no_grad(): y = net(x).clamp(0, 1)[0].permute(1, 2, 0).numpy()
        big = Image.fromarray((y * 255 + .5).astype(np.uint8)).resize((crop.width * 2, crop.height * 2), Image.LANCZOS)
        kim, _ = chroma(big, minblob=800)
        if mode == 'dance':
            out = Image.new('RGBA', (im.width * 2, im.height * 2))
            out.paste(kim, (cb[0] * 2, cb[1] * 2))
        else:
            out = kim
        out.save(d / f'key_{i+1:03d}.png', compress_level=1)
    return part[0]

if __name__ == '__main__':
    from PIL import Image
    mode = sys.argv[1] if len(sys.argv) > 1 else 'dance'
    if mode == 'dance':
        from key import chroma
        d = ART / 'frames2' / 'dance'
    else:
        sys.path.insert(0, str(ART / 'guests'))
        from key_blue import chroma
        d = HERE / 'frames2' / mode
    d.mkdir(parents=True, exist_ok=True)
    for f in d.glob('*'): f.unlink()
    workers = int(os.environ.get('WORKERS', 4))
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run(['ffmpeg', '-v', 'error', '-i', str(HERE / 'raw' / f'{mode}.mp4'), '-vf', 'fps=12', f'{tmp}/raw_%03d.png'], check=True)
        fs = sorted(glob.glob(tmp + '/raw_*.png'))
        W, H = Image.open(fs[0]).size
        ub = None
        for f in fs:
            k, _ = chroma(Image.open(f))
            bb = k.getchannel('A').getbbox()
            if bb: ub = bb if ub is None else (min(ub[0], bb[0]), min(ub[1], bb[1]), max(ub[2], bb[2]), max(ub[3], bb[3]))
        m = 24 if mode == 'dance' else 16
        cb = (max(0, ub[0]-m), max(0, ub[1]-m), min(W, ub[2]+m), min(H, ub[3]+m))
        parts = [(w, list(enumerate(fs))[w::workers], cb, mode) for w in range(workers)]
        with get_context('spawn').Pool(workers, initializer=init) as pool:
            for r in pool.imap_unordered(run, parts): print('dance part', r, 'done', flush=True)
    if mode != 'dance':
        json.dump({'size': [W*2, H*2], 'crop': [v*2 for v in cb], 'frames': len(fs)}, open(d / 'meta.json', 'w'))
    print(mode, len(fs), 'frames', flush=True)
