# PROGRESS-2.2 · 2.2.0「系统感知」
开始：2026-12-10 13:30（亚洲/东京）。范围：ROADMAP 2.2——F11 CPU / 电量、F9 剪贴板（默认关）、F8 会议提醒（手动 + ICS 订阅，走 T0 提醒通道）、F10 坐标题栏（探索项）。
不做：改写 Git 历史；2.3 以后的内容。

## 里程碑
- [ ] M0 计划 + 进度文件
- [ ] M1 shared/ics.js：ICS 解析、时区（IANA + Windows 时区名）、RRULE 基础展开、EXDATE / RECURRENCE-ID；shared/meetings.js：到点判断；测试
- [ ] M2 会议提醒接进 T0（main/timers.js + 勿扰规则）、ICS 订阅拉取（main/meetings.js）、面板「会议」设置、奶蛙「快迟到了」反应
- [ ] M3 F11：CPU 采样（主进程，便宜）+ 电量（渲染进程 Battery API，事件驱动）→ 出汗扇风 / 没电讨电 / 充电开心；台式机无电池不打扰
- [ ] M4 F9：剪贴板（默认关）只在本机按类型分（长文 / 链接 / 代码 / 数字 / 图片 / 路径），不存不记不发
- [ ] M5 F10 坐标题栏：评估 → 结论
- [ ] M6 测试 + 回归 + xvfb 验证
- [ ] M7 打包 + 高清包 + GIF + 文档 + Release

## 决定
（随做随记）

## 需要在真 Windows 上确认
（随做随记）
