# 2.4 新奶家人素材

- 奶人鱼、奶鼠、奶河马、豆奶：每位 4 段独立生成的视频（walk 进场、idle 待机、招牌动作、leave 离开）。
- 豆奶按用户提供的参考图生成，文字描述见 ROADMAP.md；参考原图不入库。
- 必需的 laugh 角色动作复用各自的招牌动作。

```bash
ESRGAN=<realesr-general-x4v3.pth> python art/guests24/extract24.py
python art/guests24/build24.py
python art/fallback24.py guests nairenyu naishu naihema dounai
```

流程：raw/*.mp4 → 12fps → 蓝底抠像 → Real-ESRGAN 2x → 重新抠像 → 1.5x q82 精灵表 + 锚点。
