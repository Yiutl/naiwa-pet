# 奶蛙桌宠 NaiwaPet

当前版本：**1.7.0**（Windows 10/11，x64）

一只奶蛙住在你的 Windows 桌面上：随机做经典动作、点它有反应、会说话，分上班 / 摸鱼 / 下班三种状态，帮你算摸鱼工资，还能把文件吃进回收站。奶猪、奶桃和西格玛奶蛙会来串门。

![奶蛙桌宠 1.7 预览：睡觉、惊醒、走路、贴边隐藏](docs/preview/preview-v1.7.gif)

<details><summary>1.6 预览（奶家人串门）</summary>

![奶蛙桌宠 1.6 预览](docs/preview/preview.gif)

</details>

<p align="center">
  <img src="docs/preview/family.png" alt="奶家人" width="48%">
  <img src="docs/preview/actions.png" alt="1.6 新动作" width="48%">
</p>

## 安装

安装包没有数字签名，SmartScreen 可能提示「已保护你的电脑」：点「更多信息」→「仍要运行」。

下载地址：[GitHub Release v1.7.0](https://github.com/Yiutl/naiwa-pet/releases/tag/v1.7.0)

1. 下载并运行安装包：[NaiwaPet-Setup-1.7.0-x64.exe](https://github.com/Yiutl/naiwa-pet/releases/download/v1.7.0/NaiwaPet-Setup-1.7.0-x64.exe)
2. （推荐）再下载高清精灵包：[NaiwaPet-HD-Sprites-1.7.0.zip](https://github.com/Yiutl/naiwa-pet/releases/download/v1.7.0/NaiwaPet-HD-Sprites-1.7.0.zip)（和 1.6.1 的高清包内容相同，装过的不用重新下载），放到下面任一位置后重新打开奶蛙：
   - `%APPDATA%\NaiwaPet\`（在资源管理器地址栏输入这个路径回车）
   - 或安装目录（和 `NaiwaPet.exe` 放一起）
3. 可以直接把 zip 放进去（会自动解压到 `%APPDATA%\NaiwaPet\sprites-hd\`），也可以手动解压，解压后应出现 `sprites-hd` 文件夹（里面有 `pet` 和 `characters`）。
4. 设置面板会显示「已加载高清精灵包」。装了高清包时只用高清图（更省内存）；不装也能用，只是画面比较糊。

安装包和高清包作为 GitHub Release 附件发布，不放在仓库里。源码和运行 / 打包所需的精灵图在 `src/`。

## 怎么玩

- 点肚子：捧腹狂笑（哟齁齁齁）；点头：惊鸿一瞥；双击：扎马步；连点：气鼓鼓；鼠标停在它身上：歪头浅笑并显示今天到手的工资。
- 拖动：手脚乱晃；在低处松手掉下来压扁；拖到高处松手会撑伞慢慢飘下来，落地收伞小跳一下。
- **休息**：一段时间没人理它，会自己躺下睡觉，吹鼻涕泡打呼噜。点一下会被吓醒（一激灵弹起来）。时长在设置里调，也可以关掉。
- **贴边隐藏**（1.7）：拖到屏幕左 / 右 / 上边松手，奶蛙缩进去只露一小截；光标靠近会探头，离开后缩回；拖离边缘就恢复。重启后记得位置。
- **三种状态**（根据工资条里的上下班时间自动判断，支持夜班、午休、非工作日）：
  - 上班：动作偏稳重，可选戴工牌。
  - 摸鱼（上班时间 + 开始摸鱼）：更放飞，可选戴墨镜。
  - 下班：笑、躺、到处溜达。
- **对话**：三百句台词，按时段、工作状态、摸鱼时长等挑选。想改台词：把同格式的 `naiwa-lines.json` 放到 `%APPDATA%\NaiwaPet\` 下即可覆盖。
- 右键奶蛙或托盘图标：开始 / 结束摸鱼、摸鱼工资、设置、活跃度、做个动作、叫朋友来、衣柜、躲起来、退出。
- 快捷键：`Ctrl+Alt+N` 显示 / 隐藏，`Ctrl+Alt+M` 开始 / 结束摸鱼，`Ctrl+Alt+Y` 打开工资条。
- **吃文件**：把文件拖到奶蛙身上，或在资源管理器里右键 →「召唤奶蛙吃掉文件」（Windows 11 在「显示更多选项」里）。永远只进回收站，不会永久删除。
- **回收站肚子**：回收站越满，肚子越大；右键「吐出来」会打开回收站。
- **衣柜**：圣诞帽、正月、樱花、夏日草帽、万圣节等会按日期自动戴，也可以手动指定。
- **日本法定假日**：内置 1990–2099 的算法，假日按下班模式。可在设置里关闭。

### 奶家人串门（1.5+）

- **奶猪**：懒、馋、会趴着；拖大文件噎住时会跑来帮忙吃。
- **奶桃**：粉色水蜜桃，是奶猪的伴侣，会撒娇、吐舌头。
- **西格玛奶蛙**：肌肉、面瘫、护短。亲密度低时更常出现。靠近时会弹指把「画出来的光标」弹飞（真实鼠标不会动）。低好感时还会掏出锤子、拖鞋、火箭筒、双节棍等，目标同样只是幽灵光标。
- 奶猪和奶桃会一起过来，也有贴贴、亲亲、公主抱等卡通向的亲密互动（设置里可关）。
- 右键「叫朋友来」可立刻召唤；设置里可关串门。来访频率跟着「活跃度」走。

### 亲密度

喂食、吃文件、摸摸、挠痒、串门会增加，打一拳或长时间不理会降低。目前显示在工资条里（后续版本会挪到设置里单独的属性区）。亲密度高时奶猪、奶桃更常来，低时西格玛为主。

## 从源码运行和打包

需要 Node.js。在 Windows 上可直接开发；在 Linux 上可用 xvfb 跑测试，用 wine 打 Windows 安装包。

```bash
npm install
npm start          # 启动桌宠
npm test           # 单元测试
```

打包 Windows 安装包（NSIS + zip）：

```bash
# Windows
npx electron-builder --win nsis zip --x64

# Linux（需已配置 wine）
WINEPREFIX=~/.wine-naiwa npx electron-builder --win nsis zip --x64
```

打「安装包用压缩保底精灵 + 另打高清包」的发行包，用 `bash tools/pack170.sh`（1.6.1 用的是 `pack161.sh`）。高清包用法见上文，说明文件也在 `art/hd-pack/`。

调试用环境变量：

- `NAIWA_CLOCK=HH:MM:SS`：假时钟（测上下班、倒计时）
- `NAIWA_USERDATA=目录`：隔离设置，避免弄脏本机配置
- `NAIWA_VISIT=couple+` / `sigma+` / `sigma!`：立刻触发对应来访

精灵管线在 `art/`（生成用的中间视频和帧已不进仓库）。源树里的 `src/renderer/pet/sprites/2x` 和 `src/characters/*/sprites` 是运行和打包所需的精灵图。1x 图可在启动时由 2x 缩出。

## 文档

- [更新日志](CHANGELOG.md)
- [后续更新路线图](ROADMAP.md)（含 1.7 起的优先级和依赖）
- 各版本开发记录：`PROGRESS-1.3.md`～`PROGRESS-1.6.md`
- 以后发版时如何同步到本仓库：[tools/SYNC-GITHUB.md](tools/SYNC-GITHUB.md)

## 许可

源码以 [MIT](LICENSE) 许可。奶蛙及相关形象来自网络迷因，本项目为个人爱好制作的桌宠，与形象原作者无官方关系。
