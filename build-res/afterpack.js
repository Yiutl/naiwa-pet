// 2.0 R8：打包后删掉用不到的 Chromium 组件，给安装包留出体积余量（不碰精灵图）。
// - vk_swiftshader*.dll / vulkan-1.dll：软件 WebGL / Vulkan 后备。奶蛙只用 Canvas 2D，没有 GPU 时 Chromium 会退回软件合成。
// - d3dcompiler_47.dll：Windows 10 / 11 的 System32 自带同名系统组件，ANGLE 会从系统目录加载。
'use strict';
const fs = require('fs');
const path = require('path');
const DROP = ['vk_swiftshader.dll', 'vk_swiftshader_icd.json', 'vulkan-1.dll', 'd3dcompiler_47.dll'];
exports.default = async function afterPack(ctx) {
  if (ctx.electronPlatformName !== 'win32') return;
  for (const f of DROP) {
    const p = path.join(ctx.appOutDir, f);
    if (fs.existsSync(p)) { const n = fs.statSync(p).size; fs.rmSync(p); console.log(`  • afterPack: removed ${f} (${(n / 1e6).toFixed(1)} MB)`); }
  }
};
exports.DROP = DROP;
