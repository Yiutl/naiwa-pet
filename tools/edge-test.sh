#!/bin/bash
# 1.7.0 贴边隐藏回归（xvfb，两次启动：第二次验证重启后还贴着）。期望两行 RESULT bad=0
cd "$(dirname "$0")/.."
UD=/tmp/nedge-ud; rm -rf $UD; mkdir -p $UD
echo '{ "firstRunDone": true, "restMinutes": 0, "freq": "none", "visits": false }' > $UD/naiwa-settings.json
for phase in 1 2; do
  NAIWA_USERDATA=$UD NAIWA_DEBUG=1 NAIWA_EDGETEST=$phase timeout 120 xvfb-run -a -s "-screen 0 1920x1080x24" node_modules/.bin/electron . --no-sandbox 2>&1 | grep -a "edgetest\|edge enter\|edge exit"
done
