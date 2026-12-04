# v1.4.0 进度（2026-12-03）
代码（已写）：shared/jp.js(假日) belly.js outfit.js；mode.js countdown/ctx.holiday；salary.js 假日；main.js 回收站轮询/衣柜菜单/吐出来/拖放热区/eat:stat；recyclebin.js；pet.js 倒计时/假日/衣柜/肚子/dropFlow；lines.json 216 条；test/v14.test.js
- [x] 4 日本假日（算法 1990–2099，振替/国民の休日；设置 salary.jpHoliday 默认开）
- [x] 单测 58 条
- [ ] 面板设置项（jpHoliday / skipEatConfirm / outfit / bellyHint）
- [ ] 视觉验证：帽子位置、肚子放大、大倒计时（shot）
- [ ] 拖放流程 xvfb 测试（NAIWA_DROP + NAIWA_FAKE_TRASH）
- [ ] 预览 GIF、版本号 1.4.0、打包 <100MB、上传 Drive
- [x] 面板设置项已加；衣柜/肚子视觉已出图（帽子下移10；肚子放大加强，待复看）
- [x] BUGFIX 透明度：根因推断=CSS opacity 套在透明窗口 #stage 上 + 隐藏/显示后残留拖拽/点穿状态。改为 #c/#fx 离屏缓冲 + 可见 #view 合成时才乘透明度（先叠中间画布再乘一次，防肚子/道具重叠变实）；命中读未缩放 alpha；窗口 show/hide 时主进程清 dragTimer/重置点穿并 pet:reset 渲染端。tools/opacity-test.sh + 单测。
- [x] 全部完成：Setup 99,161,680 B (94.6MiB)，zip 125.6MB；preview-v1.4.gif 9.2MB；已上传 https://drive.google.com/file/d/1WpjG2tEyysYgSXNNFpEh-0fDSYi1iqPl/view
