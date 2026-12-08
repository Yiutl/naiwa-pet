// 开发用：NAIWA_DEMO17=1 → 录 1.7.0 预览用的固定剧本（睡觉 → 被叫醒（惊醒）→ 大笑戴帽 → 走路）。贴边那段由 tools/record17.sh 用 xdotool 真拖。
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function run({ getPet, sendPet }) {
  const pet = getPet();
  for (let i = 0; i < 60; i++) { await wait(500); if (await pet.webContents.executeJavaScript('!!window.__naiwaTest').catch(() => false)) break; }
  const mem = () => pet.webContents.executeJavaScript('JSON.stringify(window.__naiwaTest.mem())').then((s) => console.log('[demo17] mem', s)).catch(() => {});
  await wait(2500); await mem();
  console.log('[demo17] rest'); sendPet('pet:play', { name: 'rest' });
  await wait(12500);
  console.log('[demo17] wake (startle)'); sendPet('pet:play', { name: 'laugh' });
  await wait(6500);
  console.log('[demo17] walk'); sendPet('pet:play', { name: 'walk' });
  await wait(7000); await mem();
  console.log('[demo17] done');
}
module.exports = { run };
