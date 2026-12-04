#!/bin/bash
# v1.6 录制（支持 couple+ / sigma+ / sigma! ；NAIWA_DUO / NAIWA_WEAPONS 指定顺序）：xvfb + picom，按 15fps 抓底部区域成 PNG 序列 → /tmp/rec16-<kind>/
# 用法：tools/record15.sh <pig|couple|sigma|help> [秒数]
set -u
KIND=${1:-pig}; SAFE=$(echo "$KIND" | tr "+!" "pb"); DUR=${2:-40}; cd "$(cd "$(dirname "$0")/.." && pwd)"
UD=/tmp/naiwa-rec16-$SAFE; rm -rf $UD /tmp/rec16-$SAFE; mkdir -p $UD /tmp/rec16-$SAFE
echo "{ \"firstRunDone\": true, \"restMinutes\": 0, \"freq\": \"none\", \"scale\": 1, \"affection\": { \"value\": ${AFF:-40} } }" > $UD/naiwa-settings.json
export DISPLAY=:${DNUM:-94}
Xvfb $DISPLAY -screen 0 1920x1080x24 >/dev/null 2>&1 & XP=$!
sleep 1; picom --backend xrender --no-vsync >/dev/null 2>&1 & PP=$!; sleep 1
LOG=/tmp/rec16-$SAFE.log
EXTRA=""
if [ "$KIND" = help ]; then truncate -s 130M /tmp/naiwa-big-$$.bin; EXTRA="NAIWA_FAKE_TRASH=/tmp/naiwa-faketrash NAIWA_DROP=/tmp/naiwa-big-$$.bin NAIWA_AUTOCONFIRM=yes"; VIS=""; else VIS="NAIWA_VISIT=$KIND"; fi
env $EXTRA $VIS ${NAIWA_DUO:+NAIWA_DUO=$NAIWA_DUO} ${NAIWA_WEAPONS:+NAIWA_WEAPONS=$NAIWA_WEAPONS} NAIWA_DEBUG=1 NAIWA_USERDATA=$UD node_modules/.bin/electron . --no-sandbox > $LOG 2>&1 & EP=$!
sleep 7
ffmpeg -v error -f x11grab -framerate 15 -video_size 1920x1080 -i $DISPLAY -vf "crop=1300:620:620:460" -t $DUR /tmp/rec16-$SAFE/%04d.png &
FP=$!
if [ "${KIND:0:5}" = sigma ] && [ "$KIND" != "sigma!" ]; then
  sleep ${MOUSE_AT:-17}
  # 鼠标从远处慢慢靠近奶蛙（奶蛙中心约 x=1592）
  for x in 700 900 1100 1300 1450 1550 1650; do xdotool mousemove $x 900; sleep 0.25; done
  sleep ${AWAY:-6}; xdotool mousemove 1000 700   # 走远
  sleep ${AWAY2:-8}
  for x in 1000 1300 1500 1650; do xdotool mousemove $x 880; sleep 0.25; done   # 第二次靠近
fi
wait $FP
kill $EP $PP $XP 2>/dev/null; sleep 1; rm -f /tmp/naiwa-big-$$.bin
grep -a "\[visit\]\|\[aff\]\|drop\]\|eat\]" $LOG | cut -c1-160
ls /tmp/rec16-$SAFE | wc -l
