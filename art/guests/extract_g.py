import glob, os, sys
from PIL import Image
from key_blue import chroma
from concurrent.futures import ProcessPoolExecutor
def keyone(f):
    im, _ = chroma(Image.open(f)); im.save(f.replace('/f_', '/key_').replace('/', '/', 1))
if __name__ == '__main__':
    names = sys.argv[1:] or [os.path.basename(f)[:-4] for f in sorted(glob.glob('raw/*.mp4'))]
    import subprocess
    for n in names:
        d = f'frames/{n}'; os.makedirs(d, exist_ok=True)
        for f in glob.glob(d + '/*'): os.remove(f)
        subprocess.run(['ffmpeg', '-v', 'error', '-i', f'raw/{n}.mp4', '-vf', 'fps=12', f'{d}/f_%03d.png'], check=True)
        fs = sorted(glob.glob(d + '/f_*.png'))
        with ProcessPoolExecutor(8) as ex: list(ex.map(keyone, fs))
        for f in fs: os.remove(f)
        hs = [Image.open(f).getchannel('A').point(lambda v: 255 if v > 128 else 0).getbbox() for f in sorted(glob.glob(d + '/key_*.png'))]
        print(n, len(hs), 'h:', [b[3]-b[1] for b in hs][::6], 'bot:', [b[3] for b in hs][::6], flush=True)
