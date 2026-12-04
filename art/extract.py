import subprocess, glob, os, sys
from PIL import Image
from key import chroma
from concurrent.futures import ProcessPoolExecutor
names = sys.argv[1:] or [os.path.basename(f)[:-4] for f in sorted(glob.glob('raw/*.mp4'))]
def keyone(f):
    im, _ = chroma(Image.open(f)); im.save(f.replace('/raw_', '/key_'))
for n in names:
    d = f'frames/{n}'; os.makedirs(d, exist_ok=True)
    for f in glob.glob(d + '/*'): os.remove(f)
    subprocess.run(['ffmpeg', '-v', 'error', '-i', f'raw/{n}.mp4', '-vf', 'fps=12', f'{d}/raw_%03d.png'], check=True)
    fs = sorted(glob.glob(d + '/raw_*.png'))
    with ProcessPoolExecutor(8) as ex: list(ex.map(keyone, fs))
    for f in fs: os.remove(f)
    hs = []
    for f in sorted(glob.glob(d + '/key_*.png')):
        bb = Image.open(f).getchannel('A').point(lambda v: 255 if v > 128 else 0).getbbox()
        hs.append(bb)
    print(n, len(hs), 'h:', [b[3]-b[1] for b in hs][::3], 'bottom:', [b[3] for b in hs][::3])
