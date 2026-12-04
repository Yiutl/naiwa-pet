#!/bin/bash
# v1.6 拖拽 / 缩放回归（沿用 v1.3 dragtest）：每个缩放档位 × 屏幕缩放因子，窗口零漂移、不出屏；同时 guest 窗口开着时再跑一遍
cd "$(cd "$(dirname "$0")/.." && pwd)"
for SF in 1 1.5 2; do for SC in 1 1.5; do
  UD=/tmp/naiwa-dt-$SF-$SC; rm -rf $UD; mkdir -p $UD
  echo "{ \"firstRunDone\": true, \"scale\": $SC, \"freq\": \"none\" }" > $UD/naiwa-settings.json
  export DISPLAY=:88; Xvfb $DISPLAY -screen 0 1920x1080x24 >/dev/null 2>&1 & XP=$!; sleep 1; picom --backend xrender >/dev/null 2>&1 & PP=$!
  GDK_SCALE=1 ELECTRON_FORCE_DEVICE_SCALE_FACTOR=$SF NAIWA_DRAGTEST=1 NAIWA_VISIT=${VIS:-couple+} NAIWA_USERDATA=$UD NAIWA_DEBUG=1 timeout 60 node_modules/.bin/electron . --no-sandbox --force-device-scale-factor=$SF > /tmp/dt.log 2>&1
  echo "sf=$SF scale=$SC: $(grep -a 'dragtest\] RESULT' /tmp/dt.log | cut -c1-120)"
  kill $PP $XP 2>/dev/null; sleep 1
done; done
