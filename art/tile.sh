#!/bin/bash
# tile.sh name -> tiles/name.png (8 frames sampled, cropped to center region)
n=$1; f=raw/$n.mp4
d=$(ffprobe -v error -show_entries format=duration -of csv=p=0 $f)
fps=$(python3 -c "print(8/$d)")
ffmpeg -v error -i $f -vf "fps=$fps,crop=iw*0.7:ih*0.75:iw*0.15:ih*0.2,scale=200:-1,tile=8x1" -frames:v 1 -y tiles/$n.png
ffprobe -v error -show_entries stream=width,height,r_frame_rate,nb_frames -of csv=p=0 $f | head -1
