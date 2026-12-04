#!/bin/bash
# 用法：record14.sh 名字 假时钟 秒数 [额外环境变量 K=V ...]  → /tmp/rec14/名字.mp4（只录奶蛙窗口）
NAME=$1; CLK=$2; SECS=$3; shift 3
cd "$(dirname "$0")/.."
mkdir -p /tmp/rec14
UD=/tmp/ud14-$NAME; rm -rf $UD; mkdir -p $UD
echo '{ "firstRunDone": true, "freq": "full", "restMinutes": 0 }' > $UD/naiwa-settings.json
D=$((100 + RANDOM % 50)); export DISPLAY=:$D
Xvfb $DISPLAY -screen 0 1920x1080x24 >/dev/null 2>&1 & XP=$!
sleep 1; xsetroot -solid '#efe6cf' 2>/dev/null
env NAIWA_DEBUG=1 NAIWA_USERDATA=$UD NAIWA_CLOCK=$CLK "$@" node_modules/.bin/electron . --no-sandbox > /tmp/rec14/$NAME.log 2>&1 & EP=$!
sleep 5
WID=$(xdotool search --name '奶蛙桌宠' | head -1); eval $(xdotool getwindowgeometry --shell $WID)
xdotool mousemove 5 5
ffmpeg -v error -f x11grab -framerate 12 -video_size 420x480 -i $DISPLAY+$X,$Y -t $SECS -y /tmp/rec14/$NAME.mp4
kill $EP; sleep 1; kill $XP
