"""2.0 R8：保底精灵里 sleepLoop 只留第 0 格（1.7.0 起睡觉只定格这一格），其余格透明。
从高清原图（art/backup-2x-q86）截第 0 格，按保底画质 q63 编码；网格尺寸和 manifest 不变。高清包不动。"""
import json
from PIL import Image
M = json.load(open('src/renderer/pet/sprites/manifest.json'))
a = M['actions']['sleepLoop']; c0 = a['seq'][0]
im = Image.open('art/backup-2x-q86/sleepLoop.webp').convert('RGBA')
fw, fh = a['fw'] * 2, a['fh'] * 2; x = (c0 % a['cols']) * fw; y = (c0 // a['cols']) * fh
out = Image.new('RGBA', im.size, (0, 0, 0, 0)); out.paste(im.crop((x, y, x + fw, y + fh)), (x, y))
out.save('art/fallback-lq/pet-2x/sleepLoop.webp', 'WEBP', quality=63, method=6, alpha_quality=100)
print('ok')
