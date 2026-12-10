#!/bin/bash
# 2.0 预览录制：xvfb + picom，高清精灵（src 里就是高清）。属性页 + 饿了讨饭 → 自动点投喂 → 饱食度上涨；
# 关面板 → 奶猪来串门 → 接管：击掌 / 喂奶蛙 / 贴贴。输出 PNG 序列到 progress20/rec/（12fps，整屏 1920x1080）
set -u
cd "$(cd "$(dirname "$0")/.." && pwd)"
OUT=progress20/rec; UD=/tmp/naiwa-rec20; rm -rf $UD $OUT; mkdir -p $UD $OUT
NOW=$(date +%s%3N)
cat > $UD/naiwa-settings.json <<JSON
{ "firstRunDone": true, "restMinutes": 0, "freq": "none", "visits": true, "scale": 1, "outfit": "auto", "pos": { "x": 1000, "y": 600 },
  "satiety": { "value": 22, "last": $NOW }, "affection": { "value": 58, "last": $NOW, "neglect": 0, "day": "", "dayGain": 0 },
  "stats": { "feeds": 7, "pats": 29, "tickles": 6, "photos": 3, "eats": 41, "visits": 9, "hi5s": 2, "hugs": 1, "days": 6, "lastDay": "" },
  "achievements": { "first_feed": $NOW, "starved": $NOW } }
JSON
export DISPLAY=:${DNUM:-76}
Xvfb $DISPLAY -screen 0 1920x1080x24 >/dev/null 2>&1 & XP=$!
sleep 1; picom --backend xrender --no-vsync >/dev/null 2>&1 & PP=$!; sleep 1
xdotool mousemove 600 200
NAIWA_PANEL=pet NAIWA_PANEL_CLOSE=17 NAIWA_AUTOCONFIRM=yes NAIWA_VISIT=pig NAIWA_VISIT_AT=10500 \
NAIWA_GUESTPLAY="g_pig:play:hi5,g_pig:play:feed,g_pig:play:hug" NAIWA_GUESTPLAY_AT=25500 \
NAIWA_DEBUG=1 NAIWA_USERDATA=$UD node_modules/.bin/electron . --no-sandbox > progress20/rec20.log 2>&1 & EP=$!
sleep 1
ffmpeg -v error -f x11grab -draw_mouse 0 -framerate 12 -video_size 1920x1080 -i $DISPLAY -t ${DUR:-58} $OUT/%04d.png & FP=$!
wait $FP
kill $EP; sleep 0.5; kill $PP $XP 2>/dev/null; sleep 0.5
grep -a "guestplay\|takeover\|aff\]\|interact\]\|visit\] begin\|sprites ready" progress20/rec20.log | cut -c1-160
ls $OUT | wc -l
