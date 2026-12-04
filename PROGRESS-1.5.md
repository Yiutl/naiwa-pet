# PROGRESS-1.5 · 奶家人串门 (v1.5.0)

## 状态总览（每个里程碑后更新）
- [x] M1 设定图已批准（奶猪 / 粉奶桃 / 西格玛）
- [x] M2 关键帧：art/guests/ref/*.jpg（蓝底 30,100,255，3:4，13 张）
- [x] M3 16 个视频 art/guests/raw/*.mp4（720p，720x960）已逐个对照设定图检查：on-model；走路 clip 身体会有轻微 3/4 摆动（可接受，记为已知问题）
- [x] M4 抠图 art/guests/key_blue.py + extract_g.py；打包 art/guests/build_guests.py → src/characters/<id>/sprites/{*.webp,sprites.json}（1.5x 一档，q78）
- [x] M5 总览图 screenshots-out/04-奶家人.png（art/guests/overview15.py，之后会重做成更大更清楚的版本）
- [x] M6 角色数据包 character.json ×3 + shared/characters.js 校验 + main/guests.js 加载器（已通过校验）
- [x] M7 串门系统：代码已写（main/guests.js、preload-guest.js、renderer/guest/*、renderer/pet/visits.js、pet.js 接线、右键「叫朋友来」子菜单、NAIWA_VISIT=pig|couple|sigma 测试入口）；xvfb+picom 冒烟已通过：pig（一起笑+趴下）/couple（靠肩、僵住、飞吻、扭/蹦）/sigma（站岗、flex、弹指、笑场）都能完整走完并退场（tools/smoke15.sh、tools/record15.sh）；设置面板开关 s-visits 已加
- [x] M8 亲密度：shared/affection.js + visit.js + main affect/decay + pet.js 事件挂钩已写；工资条面板显示已加（panel 亲密度条）
- [x] M9 测试：test/v15.test.js 14 条（共 74 条全过）；xvfb 串门冒烟 pig/couple/sigma/help(奶猪帮吃大文件) 通过；tools/dragscale15.sh 拖拽/缩放回归 sf 1/1.5/2 × scale 1/1.5 全部 drift=0 offscreen=0（dragtest 锚点改为跟缩放走）；scale 1.5 下串门另测
- [x] M10 安装包 98.5MB；preview-v1.5.gif 7.5MB（四段：奶猪帮吃/奶猪/奶猪+奶桃/西格玛）；04-奶家人.png；已上传 Drive 根目录：https://drive.google.com/file/d/1VVsEkIccsyYRu4AayH0XFmxdD7HAwg-2/view

## 磁盘现状（接手时核对）
- 精灵：奶猪 5 clip 1.7MB、奶桃 6 clip 1.6MB、西格玛 5 clip 3.3MB，合计 ≈6.6MB（1.5x）
- 站高(1x px)：奶蛙 256；奶猪 218；奶桃 192；西格玛 333（舞台 480x440）
- 尚无：character.json、串门代码、亲密度、测试、版本号仍 1.4.0
- 注意：src/characters/* 目前只有 sprites/ 子目录

## 设计决定
- guest 用一个独立的透明、点穿的条状窗口（工作区全宽 × ~520·k 高），脚底线对齐奶蛙脚底；渲染进程自己有 canvas + 气泡。主进程只读 characters（fs）后经 IPC 给渲染进程，避免 file:// fetch 问题。
- 西格玛弹指：只画一个“幽灵光标”被弹飞，不动真实鼠标。
- 体积：现有 v1.4.0 安装包 99.16MB（贴着 100MB），guest 增量约 6.6MB → 必须压缩：方案 = 现有 2x 精灵降 webp 质量到 ~78 + guest 质量 78 + 必要时裁帧；最终数字记在这里。

## 验证方式
- Linux 下用 picom（已装）给 xvfb 加合成器，跑非 SHOT 的真实透明窗口，不需要特殊的 SHOT 路径；SHOT 模式不创建 guest 窗口。

## 体积（安装包 <100MB）
- 第一次打包：NaiwaPet-Setup-1.5.0-x64.exe = 105,104,189 B（超 5.1MB；v1.4.0 是 99.16MB，guest 增量 ≈5.9MB）。
- 方案（选“最不痛”的）：现有奶蛙 2x 精灵表 webp 从 q86 降到 q80（−6.05MB，肉眼对比 laugh 嘴部/边缘无差别；原图备份在 art/backup-2x-q86/）+ guest 精灵 q78→q72（−0.5MB）。没有删动作、没有降帧率。
- 其它备选（没用）：guest 降到 10fps（−1MB）、删掉西格玛 flex（−0.9MB）、guest 只出 1x。
- 最终：NaiwaPet-Setup-1.5.0-x64.exe = 98,479,037 B（98.5MB，<100MB ✓）；zip 另算。asar 内含 15 张 guest 精灵表 + guest 渲染器 + 导演。

## Windows 上未测（只在 Linux xvfb+picom 测过）
- 透明点穿 guest 条窗口在真实 Windows 上的合成 / 层级（guest 用 'floating'，桌宠用 'screen-saver'，应该奶蛙在前）、多显示器 + 不同缩放下的条窗口对齐、全屏应用上方的表现。
- NSIS 安装 / 升级覆盖 1.4.0；亲密度存档升级（单测覆盖了 Store 合并）。
- 真实回收站（shell.trashItem）下奶猪帮吃的完整流程（Linux 用 NAIWA_FAKE_TRASH 测）。
- 西格玛“弹光标”是纯画面：幽灵箭头从真实光标当前位置弹飞，真实光标不动（设计如此）。
## 已知问题
- 奶猪/奶桃/西格玛走路 clip 身体有轻微 3/4 摆动（AI 视频限制）；西格玛 flex 举手时手臂会盖到奶蛙头顶一点。
- 早先几次 xvfb 并行冒烟里奶蛙偶尔不出现，是并行占 CPU 导致精灵晚加载，顺序跑稳定。
