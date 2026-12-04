# 奶蛙 2D 逐帧精灵流程（v1.1）
1. raw/*.mp4：GenerateVideo 图生视频（首尾帧多为 ref/base_idle.png，深红底 ~RGB 206,16,79）
2. `python3 extract.py [动作名]`：ffmpeg 12fps 抽帧 + key.py 色度抠像（去溢色、补嘴里的洞、去噪点）→ frames/<动作>/key_*.png
3. `python3 build_sprites.py`：统一身高 256px、脚底基线 (180,328)；thumb/shock/mabu 做了镜头推近补偿；打包 webp 精灵表 + manifest.js 到 src/renderer/pet/sprites/
4. `python3 overview.py` → screenshots-out/01-平面动作总览.png；`python3 gif.py` → screenshots-out/preview.gif
旧的 three.js 版本放在 old3d/（已不打包）。
