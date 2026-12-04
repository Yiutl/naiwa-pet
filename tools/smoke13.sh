#!/bin/bash
# v1.3 冒烟测试（xvfb，真窗口 + xdotool）：撑伞飘落、18:00 自动切下班、1 分钟没人理去睡、点一下醒、Ctrl+Alt+M 切摸鱼
set -u
cd "$(cd "$(dirname "$0")/.." && pwd)"
UD=/tmp/naiwa-smoke13; rm -rf $UD; mkdir -p $UD
cat > $UD/naiwa-settings.json <<J
{ "firstRunDone": true, "restMinutes": 1, "freq": "light", "scale": ${SCALE:-1} }
J
export DISPLAY=:${DNUM:-93}
Xvfb $DISPLAY -screen 0 1920x1080x24 >/dev/null 2>&1 & XP=$!
sleep 1
LOG=/tmp/smoke13.log
NAIWA_DEBUG=1 NAIWA_USERDATA=$UD NAIWA_CLOCK=${CLOCK:-2026-12-02T17:59:20} node_modules/.bin/electron . --no-sandbox ${EFLAGS:-} > $LOG 2>&1 & EP=$!
sleep 6
WID=$(xdotool search --name '奶蛙桌宠' | head -1)
eval $(xdotool getwindowgeometry --shell $WID)
echo "pet window $X,$Y ${WIDTH}x${HEIGHT}"
shot() { ffmpeg -v error -f x11grab -video_size 1920x1080 -i $DISPLAY -frames:v 1 -y /tmp/smoke13-$1.png; }
shot 0-start
# 1) 拖到高处松手
BX=$((X + WIDTH/2)); BY=$((Y + HEIGHT*380/480))
xdotool mousemove $BX $BY; sleep 0.3; xdotool mousedown 1; sleep 0.2
for i in $(seq 1 30); do xdotool mousemove $BX $((BY - i*20)); sleep 0.03; done
sleep 0.5; shot 1-dangle; xdotool mouseup 1
sleep 2.0; shot 2-umbrella; sleep 3; shot 3-float
xdotool mousemove 50 50
sleep 8; shot 4-landed
# 2) 等 18:00 切下班（时钟从 17:59:20 开始）
sleep 30; shot 5-off
# 3) 不动它 1 分钟 → 睡
sleep 45; shot 6-rest
# 睡姿是横着的：从截图里找奶蛙的像素框，点它的中心
read CX CY < <(python3 -c "
from PIL import Image
im=Image.open('/tmp/smoke13-6-rest.png').convert('L').point(lambda v: 255 if v>40 else 0); b=im.crop((0,100,1920,1080)).getbbox()
print((b[0]+b[2])//2, (b[1]+b[3])//2+100)")
echo "click sleeping pet at $CX,$CY"
xdotool mousemove $CX $CY; sleep 0.4; xdotool mousedown 1; sleep 0.08; xdotool mouseup 1
sleep 1.2; shot 7-wake; sleep 4
grep -E "\[act\]|\[mode\]|\[rest\]|size drift|Error|error" $LOG | grep -v "bus.cc\|viz_main\|command_buffer\|gpu_" | sed 's/ (file.*//' > /tmp/smoke13-events.log
kill $EP; sleep 1; kill $XP
