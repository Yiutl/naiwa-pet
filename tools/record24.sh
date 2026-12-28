#!/bin/bash
# 2.4 录制：xvfb 里分别录四位新奶家人。用法：tools/record24.sh [角色...]
set -u
cd "$(cd "$(dirname "$0")/.." && pwd)"
IDS=${*:-nairenyu naishu naihema dounai}
OUT=progress24/rec; mkdir -p "$OUT"
export DISPLAY=:${DNUM:-78}
Xvfb $DISPLAY -screen 0 1280x800x24 >/dev/null 2>&1 & XP=$!
sleep 1
xsetroot -solid '#efe6cf' 2>/dev/null || true
picom --backend xrender --no-vsync >/dev/null 2>&1 & PP=$!
sleep 1
trap 'kill $PP $XP 2>/dev/null' EXIT
for id in $IDS; do
  UD=/tmp/naiwa-rec24-$id; rm -rf "$UD" "$OUT/$id"; mkdir -p "$UD" "$OUT/$id"
  cat > "$UD/naiwa-settings.json" <<'JSON'
{ "firstRunDone": true, "restMinutes": 0, "freq": "none", "visits": false, "scale": 1, "outfit": "none",
  "pos": { "x": 300, "y": 400 }, "mute": true, "voiceInit": true,
  "reminders": { "water": false, "sit": false, "dash": false } }
JSON
  xdotool mousemove 1200 100
  NAIWA_VISIT=$id NAIWA_VISIT_AT=1500 NAIWA_DEBUG=1 NAIWA_USERDATA=$UD \
    node_modules/.bin/electron . --no-sandbox > "progress24/$id.log" 2>&1 & EP=$!
  ffmpeg -v error -f x11grab -draw_mouse 0 -framerate 10 -video_size 1280x800 -i $DISPLAY -t ${SEC:-20} "$OUT/$id/%04d.jpg" -q:v 3
  kill $EP 2>/dev/null; wait $EP 2>/dev/null
  echo "== $id"
  grep -aE "Uncaught|TypeError|ReferenceError|SyntaxError|failed|\[visit\] (begin|end)|\[aff\]|\[naiwa\] characters" "progress24/$id.log" | grep -v "bus.cc\|viz\|gtk\|dbus" | head -20
done
