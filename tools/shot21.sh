#!/bin/bash
# 2.1 截图检查：xvfb + picom，启动后在指定秒数截整屏 PNG 到 progress21/shots/<名字>-<秒>.png
# 用法：NAME=pig SETTINGS='{"scale":1}' tools/shot20.sh "6 10 14" [环境变量...]
set -u
cd "$(cd "$(dirname "$0")/.." && pwd)"
TIMES=${1:-"6 10"}; shift || true
NAME=${NAME:-shot}; OUT=progress21/shots; mkdir -p $OUT
UD=/tmp/naiwa-shot21-$NAME; rm -rf $UD; mkdir -p $UD
python3 - "$UD" <<'PY'
import json, os, sys
base = { "firstRunDone": True, "restMinutes": 0, "freq": "none", "scale": 1 }
base.update(json.loads(os.environ.get('SETTINGS') or '{}'))
open(os.path.join(sys.argv[1], 'naiwa-settings.json'), 'w').write(json.dumps(base, ensure_ascii=False))
PY
export DISPLAY=:${DNUM:-72}
Xvfb $DISPLAY -screen 0 1920x1080x24 >/dev/null 2>&1 & XP=$!
sleep 1; picom --backend xrender --no-vsync >/dev/null 2>&1 & PP=$!; sleep 1
xdotool mousemove ${MX:-960} ${MY:-200}
env "$@" NAIWA_DEBUG=1 NAIWA_USERDATA=$UD node_modules/.bin/electron . --no-sandbox ${EARGS:-} > progress21/$NAME.log 2>&1 & EP=$!
T0=$(date +%s.%N)
for t in $TIMES; do
  while python3 -c "import sys,time; sys.exit(0 if time.time() - $T0 < $t else 1)"; do sleep 0.1; done
  if [ -n "${HOVER_AT:-}" ] && [ "$t" = "${HOVER_T:-x}" ]; then for i in $(seq 1 12); do xdotool mousemove $(( ${HOVER_AT% *} + i % 3 )) ${HOVER_AT#* }; sleep 0.15; done; fi
  if [ -n "${CLICK_AT:-}" ] && [ "$t" = "${CLICK_T:-x}" ]; then xdotool mousemove ${CLICK_AT% *} ${CLICK_AT#* }; sleep 0.2; xdotool click 1; sleep 0.8; fi
  for sc in ${SCROLLS:-}; do [ "${sc%%=*}" = "$t" ] && { v=${sc#*=}; IFS=, read sx sy sn <<< "$v"; xdotool mousemove $sx $sy; for i in $(seq 1 $sn); do xdotool click 5; sleep 0.03; done; sleep 0.6; }; done   # SCROLLS="8=1680,700,12"
  for kk in ${KEYS:-}; do [ "${kk%%=*}" = "$t" ] && xdotool key ${kk#*=} && sleep 0.4; done   # KEYS="12=ctrl+alt+b 15=ctrl+alt+b"：到这一秒先按键再截图
  ffmpeg -v error -y -f x11grab -draw_mouse 1 -video_size 1920x1080 -i $DISPLAY -frames:v 1 $OUT/$NAME-$t.png
done
kill $EP 2>/dev/null; sleep 0.5; kill $PP $XP 2>/dev/null; sleep 0.5
grep -aE "Uncaught|TypeError|ReferenceError|Error:" progress21/$NAME.log | grep -v "bus.cc\|viz_main\|gtk_widget\|dbus" | head
ls $OUT | grep "^$NAME-"
