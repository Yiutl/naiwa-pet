#!/bin/bash
# 1.7.0 预览录制：xvfb + picom，高清包（NAIWA_HD）→ 睡觉 / 惊醒 / 大笑戴帽 / 走路（demo17）→ xdotool 真拖到左边贴边 → 光标靠近探头 → 离开缩回
# 输出 PNG 序列到 progress17/rec/（15fps，整屏 1920x1080）
set -u
cd "$(cd "$(dirname "$0")/.." && pwd)"
OUT=progress17/rec; UD=/tmp/naiwa-rec17; rm -rf $UD $OUT; mkdir -p $UD $OUT
echo '{ "firstRunDone": true, "restMinutes": 0, "freq": "none", "visits": false, "scale": 1, "outfit": "cap", "salary": { "workEnd": "23:30", "workStart": "06:00" } }' > $UD/naiwa-settings.json
export DISPLAY=:${DNUM:-71}
Xvfb $DISPLAY -screen 0 1920x1080x24 >/dev/null 2>&1 & XP=$!
sleep 1; picom --backend xrender --no-vsync >/dev/null 2>&1 & PP=$!; sleep 1
xdotool mousemove 960 300
NAIWA_HD=${NAIWA_HD:-/tmp/hd17} NAIWA_DEMO17=1 NAIWA_DEBUG=1 NAIWA_USERDATA=$UD node_modules/.bin/electron . --no-sandbox > progress17/rec17.log 2>&1 & EP=$!
sleep 4
ffmpeg -v error -f x11grab -draw_mouse 1 -framerate 15 -video_size 1920x1080 -i $DISPLAY -t ${DUR:-62} $OUT/%04d.png & FP=$!
sleep 34
# 贴边：抓住奶蛙肚子拖到最左边
read WX WY < <(xdotool search --name '奶蛙桌宠' getwindowgeometry 2>/dev/null | awk '/Position/{split($2,a,","); print a[1], a[2]; exit}')
WX=${WX:-1382}; WY=${WY:-600}
GX=$((WX + 210)); GY=$((WY + 360))
echo "grab at $GX,$GY" >> progress17/rec17.log
xdotool mousemove $GX $GY; sleep 0.4; xdotool mousedown 1; sleep 0.2
for i in $(seq 1 24); do xdotool mousemove $((GX - i * (GX - 40) / 24)) $((GY - i * 6)); sleep 0.05; done
sleep 0.3; xdotool mouseup 1
sleep 4
xdotool mousemove 300 600; sleep 0.3
for x in 220 160 110 80 60; do xdotool mousemove $x 610; sleep 0.15; done   # 靠近 → 探头
sleep 3
xdotool mousemove 900 400   # 离开 → 1.6 秒后缩回
sleep 5
wait $FP
kill $EP $PP $XP 2>/dev/null; sleep 1
grep -a "demo17\|edge enter\|edge exit\|sprites ready\|grab at" progress17/rec17.log | cut -c1-200
ls $OUT | wc -l
