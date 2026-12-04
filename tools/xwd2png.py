import sys, struct
from PIL import Image
d = open(sys.argv[1], 'rb').read()
f = struct.unpack('>25I', d[:100])
hs, w, h, bo, bpp, bpl, ncol = f[0], f[4], f[5], f[7], f[11], f[12], f[19]
off = hs + ncol * 12
im = Image.frombuffer('RGBX', (w, h), d[off:off + bpl * h], 'raw', 'BGRX' if bo == 0 else 'XRGB', bpl, 1).convert('RGB')
im.save(sys.argv[2])
if len(sys.argv) > 3:
    x0, y0, x1, y1 = map(int, sys.argv[3].split(','))
    im.crop((x0, y0, x1, y1)).save(sys.argv[2].replace('.png', '-crop.png'))
print(w, h, bpp)
