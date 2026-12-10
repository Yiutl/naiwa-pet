#!/bin/bash
# 2.1 预览录制：xvfb + picom，高清精灵。依次换装（棒球帽 / 草帽 / 南瓜帽 / 西装 / 老广）→ 久坐提醒：奶蛙先做两段运动再叫你起来。
# 输出 PNG 序列到 progress21/rec/（12fps，整屏 1920x1080）
set -u
cd "$(cd "$(dirname "$0")/.." && pwd)"
OUT=progress21/rec; UD=/tmp/naiwa-rec21; rm -rf $UD $OUT; mkdir -p $UD $OUT
cat > $UD/naiwa-settings.json <<JSON
{ "firstRunDone": true, "restMinutes": 0, "freq": "none", "visits": false, "scale": 1, "outfit": "cap", "pos": { "x": 1250, "y": 560 },
  "reminders": { "water": false, "sit": false, "dash": false } }
JSON
export DISPLAY=:${DNUM:-77}
Xvfb $DISPLAY -screen 0 1920x1080x24 >/dev/null 2>&1 & XP=$!
sleep 1; picom --backend xrender --no-vsync >/dev/null 2>&1 & PP=$!; sleep 1
xdotool mousemove 300 200
NAIWA_OUTFITSEQ="${SEQ:-7:straw,13:halloween,19:suit,26:laoguang}" NAIWA_EXERCISE=${EX:-33} NAIWA_AUTOCONFIRM=yes \
NAIWA_DEBUG=1 NAIWA_USERDATA=$UD node_modules/.bin/electron . --no-sandbox > progress21/rec21.log 2>&1 & EP=$!
sleep 1
ffmpeg -v error -f x11grab -draw_mouse 0 -framerate 12 -video_size 1920x1080 -i $DISPLAY -t ${DUR:-62} $OUT/%04d.png & FP=$!
wait $FP
kill $EP; sleep 0.5; kill $PP $XP 2>/dev/null; sleep 0.5
grep -a "remind\|exercise\|sprites ready\|Error" progress21/rec21.log | cut -c1-160 | head -30
ls $OUT | wc -l
