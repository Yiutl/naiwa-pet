#!/bin/bash
# 2.2 预览录制：xvfb + picom，高清精灵。系统感知（模拟）：CPU 烫 → 拔电 → 低电 → 插电 → 复制链接 / 代码 → 会议提醒（本地 ICS 文件，开会前 2 分钟）。
# 输出 PNG 序列到 progress22/rec/（12fps，整屏 1920x1080）。电量 / 剪贴板事件是模拟的，只为录屏。
set -u
cd "$(cd "$(dirname "$0")/.." && pwd)"
OUT=progress22/rec; UD=/tmp/naiwa-rec22; rm -rf $UD $OUT; mkdir -p $UD $OUT
START=$(TZ=Asia/Tokyo date -d "+${LEADS:-118} seconds" +%Y%m%dT%H%M%S)
cat > $UD/demo.ics <<ICS
BEGIN:VCALENDAR
VERSION:2.0
BEGIN:VEVENT
UID:demo-rec22
SUMMARY:周会（产品评审）
DTSTART;TZID=Asia/Tokyo:$START
DURATION:PT30M
END:VEVENT
END:VCALENDAR
ICS
cat > $UD/naiwa-settings.json <<JSON
{ "firstRunDone": true, "restMinutes": 0, "freq": "light", "visits": false, "scale": 1, "outfit": "none", "pos": { "x": 1250, "y": 560 },
  "reminders": { "water": false, "sit": false, "dash": false }, "meetings": { "on": true, "lead": 1, "list": [] } }
JSON
export DISPLAY=:${DNUM:-77}
Xvfb $DISPLAY -screen 0 1920x1080x24 >/dev/null 2>&1 & XP=$!
sleep 1; picom --backend xrender --no-vsync >/dev/null 2>&1 & PP=$!; sleep 1
xdotool mousemove 300 200
NAIWA_SENSE_SIM="${SIM:-cpu@6,unplug@17,low@25,plug@33,clip:url@41,clip:code@48}" NAIWA_ICS_FILE=$UD/demo.ics NAIWA_REMIND_TICK_MS=2000 NAIWA_IDLE_MS=0 \
NAIWA_DEBUG=1 NAIWA_USERDATA=$UD node_modules/.bin/electron . --no-sandbox > progress22/rec22.log 2>&1 & EP=$!
sleep 1
ffmpeg -v error -f x11grab -draw_mouse 0 -framerate 12 -video_size 1920x1080 -i $DISPLAY -t ${DUR:-72} $OUT/%04d.png & FP=$!
wait $FP
kill $EP; sleep 0.5; kill $PP $XP 2>/dev/null; sleep 0.5
grep -a "remind\|sense\|meeting\|sprites ready\|Error" progress22/rec22.log | cut -c1-160 | head -30
ls $OUT | wc -l
