#!/bin/bash
# 透明度 + 隐藏/显示后可拖拽 的回归测试（xvfb）。期望最后一行 RESULT bad=0
cd "$(dirname "$0")/.."
rm -rf /tmp/nop-ud; mkdir -p /tmp/nop-ud
NAIWA_USERDATA=/tmp/nop-ud NAIWA_DEBUG=1 NAIWA_OPACITYTEST=1 timeout 240 xvfb-run -a -s "-screen 0 1920x1080x24" node_modules/.bin/electron . --no-sandbox 2>&1 | grep opacitytest
