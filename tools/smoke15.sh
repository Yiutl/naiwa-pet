#!/bin/bash
# v1.5 冒烟：xvfb + picom（给透明窗口做合成），NAIWA_VISIT=<pig|couple|sigma|help> 触发一次串门，按时间抓图
# 用法：tools/smoke15.sh pig   （结果 /tmp/smoke15-<kind>-*.png 和 /tmp/smoke15-<kind>.log）
set -u
KIND=${1:-pig}; cd "$(cd "$(dirname "$0")/.." && pwd)"
UD=/tmp/naiwa-smoke15-$KIND; rm -rf $UD; mkdir -p $UD
cat > $UD/naiwa-settings.json <<J
{ "firstRunDone": true, "restMinutes": 0, "freq": "none", "scale": ${SCALE:-1}, "affection": { "value": ${AFF:-40} } }
J
export DISPLAY=:${DNUM:-95}
Xvfb $DISPLAY -screen 0 1920x1080x24 >/dev/null 2>&1 & XP=$!
sleep 1
picom --backend xrender --no-vsync >/dev/null 2>&1 & PP=$!
xsetroot -solid '#efe6cf' 2>/dev/null
sleep 1
LOG=/tmp/smoke15-$KIND.log
NAIWA_DEBUG=1 NAIWA_VISIT=$KIND NAIWA_USERDATA=$UD node_modules/.bin/electron . --no-sandbox > $LOG 2>&1 & EP=$!
shot() { ffmpeg -v error -f x11grab -video_size 1920x1080 -i $DISPLAY -frames:v 1 -y /tmp/smoke15-$KIND-$1.png; }
T=${DUR:-40}
for t in $(seq 6 3 $T); do
  sleep 3; shot $(printf %02d $t)
  WG=$(xdotool search --name '奶蛙桌宠' | head -1); [ -n "$WG" ] && echo "t=$t pet geo: $(xdotool getwindowgeometry $WG | tr '\n' ' ')" >> $LOG
  if [ "$KIND" = sigma ] && [ $t -ge ${MOUSE_AT:-24} ] && [ $t -le $((${MOUSE_AT:-24}+3)) ]; then   # 鼠标靠近奶蛙，看西格玛弹指
    WID=$(xdotool search --name '奶蛙桌宠' | head -1); eval $(xdotool getwindowgeometry --shell $WID)
    xdotool mousemove $((X + WIDTH/2 + 200)) $((Y + HEIGHT*300/480)); echo "mouse moved near frog $((X + WIDTH/2 + 200)),$((Y + HEIGHT*300/480))" >> $LOG
  fi
done
wmctrl -lG >> $LOG 2>&1; kill $EP $PP $XP 2>/dev/null; sleep 1
grep -E "\[visit\]|\[guest|\[aff\]|characters:|Error|error|failed" $LOG | grep -v "bus.cc\|viz_main\|command_buffer\|gpu_" | head -60
