#!/bin/bash
# 2.3 预览录制：xvfb + picom。奶蛙月底提示月报 → 自动点「看看月报」打开面板月度摸鱼报告图 → 奶蛙狂笑「哟齁齁齁！」
set -u
cd "$(cd "$(dirname "$0")/.." && pwd)"
OUT=progress23/rec; UD=/tmp/naiwa-rec23; rm -rf $UD $OUT; mkdir -p $UD $OUT
cat > $UD/naiwa-settings.json <<'JSON'
{
  "firstRunDone": true, "restMinutes": 0, "freq": "light", "visits": false, "scale": 1, "outfit": "none",
  "pos": { "x": 1030, "y": 400 }, "mute": true, "voiceInit": true,
  "reminders": { "water": false, "sit": false, "dash": false },
  "affection": { "value": 82, "last": 0 },
  "stats": { "feeds": 28, "pats": 45, "tickles": 22, "eats": 36, "visits": 12, "drinks": 15, "exercises": 8, "pomos": 9, "meetings": 6, "reports": 1, "voices": 1 },
  "achievements": { "first_feed": 1, "pomo_1": 1, "meet_1": 1, "report_1": 1, "voice_1": 1, "moyu_1h": 1 },
  "moyuArchive": {
    "2026-12-01": { "n": 2, "sec": 2400, "paid": 2400, "pay": 68.5 },
    "2026-12-03": { "n": 3, "sec": 4200, "paid": 4200, "pay": 119.8 },
    "2026-12-07": { "n": 1, "sec": 1800, "paid": 1800, "pay": 51.4 },
    "2026-12-10": { "n": 4, "sec": 6600, "paid": 6600, "pay": 188.4 },
    "2026-12-15": { "n": 2, "sec": 3600, "paid": 3600, "pay": 102.8 },
    "2026-12-18": { "n": 5, "sec": 8400, "paid": 8400, "pay": 239.8 },
    "2026-12-22": { "n": 3, "sec": 4800, "paid": 4800, "pay": 137.0 }
  }
}
JSON
export DISPLAY=:${DNUM:-78}
Xvfb $DISPLAY -screen 0 1920x1080x24 >/dev/null 2>&1 & XP=$!
sleep 1; picom --backend xrender --no-vsync >/dev/null 2>&1 & PP=$!; sleep 1
xdotool mousemove 300 200
NAIWA_MONTH_END=2026-12 NAIWA_AUTOCONFIRM=yes NAIWA_DEBUG=1 NAIWA_USERDATA=$UD \
node_modules/.bin/electron . --no-sandbox > progress23/rec23.log 2>&1 & EP=$!
sleep 1
ffmpeg -v error -f x11grab -draw_mouse 0 -framerate 10 -video_size 1920x1080 -i $DISPLAY -t 24 $OUT/%04d.png & FP=$!
# 15 秒时点一下奶蛙肚子触发狂笑「哟齁齁齁」
sleep 15
xdotool mousemove 1240 680; sleep 0.1; xdotool click 1; sleep 0.1; xdotool mousemove 300 200
wait $FP
kill $EP 2>/dev/null; sleep 0.5; kill $PP $XP 2>/dev/null; sleep 0.5
grep -aE "Uncaught|TypeError|ReferenceError|Error:|sprites ready" progress23/rec23.log | grep -v "bus.cc\|viz\|gtk\|dbus" | head -15
ls $OUT | wc -l
