#!/bin/bash
# 2.0 快速冒烟：xvfb 里启动 N 秒，看渲染进程有没有报错。用法：tools/smoke20.sh [秒] [额外环境变量...]
set -u
cd "$(cd "$(dirname "$0")/.." && pwd)"
SEC=${1:-8}; shift || true
UD=/tmp/naiwa-smoke20; rm -rf $UD; mkdir -p $UD
echo '{ "firstRunDone": true, "freq": "none", "restMinutes": 0 }' > $UD/naiwa-settings.json
env "$@" NAIWA_DEBUG=1 NAIWA_USERDATA=$UD timeout $SEC xvfb-run -a -s "-screen 0 1920x1080x24" "$PWD/node_modules/.bin/electron" "$PWD" --no-sandbox > /tmp/naiwa-smoke20.log 2>&1
grep -aE "pet:[23]\]|Uncaught|TypeError|ReferenceError|SyntaxError|Error:" /tmp/naiwa-smoke20.log | grep -v "bus.cc\|viz_main\|gtk_widget" | head -20
grep -ac "sprites ready" /tmp/naiwa-smoke20.log
