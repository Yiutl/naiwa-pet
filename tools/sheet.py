import sys, glob, os
from PIL import Image, ImageDraw, ImageFont
d = sys.argv[1]; out = sys.argv[2]; cols = int(sys.argv[3]) if len(sys.argv) > 3 else 6
files = sorted(f for f in glob.glob(os.path.join(d, '*.png')) if not os.path.basename(f)[:1] in '03')
ims = [Image.open(f).convert('RGB') for f in files]
w, h = 300, 360
font = ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc', 16) if os.path.exists('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc') else None
rows = (len(ims) + cols - 1) // cols
sheet = Image.new('RGB', (cols * w, rows * (h + 24)), '#ffffff')
dr = ImageDraw.Draw(sheet)
for i, (f, im) in enumerate(zip(files, ims)):
    im = im.resize((w, h))
    x, y = (i % cols) * w, (i // cols) * (h + 24)
    sheet.paste(im, (x, y))
    dr.text((x + 6, y + h + 2), os.path.basename(f)[:-4], fill='#333', font=font)
sheet.save(out)
print(out, sheet.size)
