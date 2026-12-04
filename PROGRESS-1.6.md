# PROGRESS-1.6 · 亲密互动 + 西格玛武器 (v1.6.0)
需求：奶猪和奶桃更多亲密互动（尺度：暗示性、卡通、喜剧，不出现裸体/生殖器/性行为）；西格玛更多攻击动画，还会掏出武器（只打“画出来的幽灵光标”，不动真实鼠标、不挡点击）。

## 里程碑
- [x] M1 关键帧 14 张（情侣 8：idle/cuddle/kiss/carry/sit/hip/blanket/dazed；西格玛 6：hammer/slipper/bazooka/nunchaku/combo/aura）。sit/hip/dazed 因奶桃长出猪尾/猪鼻重画了一次
- [x] M2 视频 12 条已生成并逐条看过接触表：全部 on-model（情侣无猪鼻/尾巴串；西格玛武器清晰）。blanket 结尾=迷糊 + 地上毯子
- [x] M3 抠图打包：couple（双人精灵 7 clip）+ sigma 6 个新 clip；首尾静止帧自动裁掉、慢动作降到 8fps；弹道/枪口点自动从帧里取（火箭、拖鞋飞出画面的部分擦掉，改由 guest 渲染进程画）
- [x] M4 角色包 couple（duo）+ sigma 新 clips/台词/武器概率；characters.js 允许 kind=duo
- [x] M5 导演：duoScene（cuddle/kiss/carry/sit/hip/blanket 随机 1–3 段，高亲密度多、blanket 压轴）、捂眼偷看 overlay、设置+面板+菜单「亲密时间」
- [x] M6 导演：attack()（hammer/slipper/bazooka/nunchaku/combo + aura 蓄力），红色准星+幽灵光标；avenge（打奶蛙一拳后 85%/50%/20% 冲来报仇）；菜单「武器日」
- [x] M7 测试：npm test 81 条通过（新增 test/v16.test.js）；xvfb 冒烟：couple+（cuddle/hip/blanket）、sigma+（锤/拖鞋/火箭筒/双节棍/重拳/光环）、sigma!（报仇）全部跑通；拖拽/缩放回归 sf1/1.5/2 × scale1/1.5 零漂移（couple+ 在场）
- [ ] M8 体积 <100MB、preview-v1.6.gif、05-新动作.png、版本 1.6.0、打包、上传 Drive、最终报告（进行中）
- [x] M9（追加需求）奶桃更骚：tease(吐舌+挑眉+叉腰扭)、lick(舔唇挑眉+指下巴)、sassy(招摇待机，循环)三个 clip + 台词；亲密版开场先 lick→tease→sassy 再进双人段；普通来访也会随机来这几个

## 设计要点
- 双人 clip 用一个“duo”精灵（奶猪左、奶桃右，朝向镜像由 face 决定），尺度沿用奶猪 218 的像素比例。
- 武器：画在帧里；火箭弹/爆炸烟、冲击波、幽灵光标被打飞用 guest 渲染进程的覆盖层画。
- 体积策略沿用 1.5：新精灵 q72；必要时再降 2x 奶蛙 q80→74（再省 2MB）。

## M8 完成
- 安装包 99,007,335 字节（<100MB）；preview-v1.6.gif 6.9MB；05-新动作.png 已生成。
- 未在 Windows 实测：真实 GPU/alpha 渲染、多屏/DPI、NSIS 安装本身、Windows 帧率下特效时序、捂眼覆盖在所有奶蛙 clip 的对位、托盘菜单项、报仇触发时机。

## 1.6.1 清晰度恢复（维持原有清晰度）
- 放弃安装包 100MB 上限，改用「安装包（压缩保底）+ 独立高清精灵包」：每份文件 <100MB，便于上传。
- 奶蛙 2x 从 art/backup-2x-q86 还原（q86）；客人精灵重建为 K=1.5、GQ=82、alpha_quality=80、12fps（去掉 8fps 降采样）。
- 运行时从 %APPDATA%\NaiwaPet\sprites-hd 或安装目录加载，也接受同名 zip 并自动解压；自定义协议 naiwa-hd://。
- xvfb 验证：有高清包时日志为 `HD sprites: …` + `sprites ready … HD pack`，角色 base 为 `naiwa-hd://pack/characters/…`；无包时走 bundled。对比图 screenshots-out/1.6.1-clarity.png。
- npm test 88 通过。安装包由 tools/pack161.sh 在打包时临时换成 art/fallback-lq，打完再还原源树高清版。
