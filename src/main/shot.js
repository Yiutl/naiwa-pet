// 开发用：无界面环境下批量截图（NAIWA_SHOT_DIR=目录 electron .）
const { app, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');

const POSES = [
  { file: '01-idle-抱肚站', name: 'idle', f: 0, chip: true },
  { file: '02-捧腹狂笑', name: 'laugh', f: 0.3, say: '哟齁齁齁' },
  { file: '03-惊鸿一瞥', name: 'sideEye', f: 0.5, say: '……哦。' },
  { file: '04-马步左掌右拳', name: 'mabu', f: 0.5, say: '哈！' },
  { file: '05-托腮坐下', name: 'chin', f: 0.5, say: '饭呢。' },
  { file: '06-歪头浅笑', name: 'idle', f: 0.2, fx: { rot: -0.11 } },
  { file: '07-抱头震惊', name: 'shock', f: 0.4 },
  { file: '08-伸拇指', name: 'thumb', f: 0.45, say: '可以。' },
  { file: '09-挥手', name: 'wave', f: 0.45, say: '嗨～' },
  { file: '10-耸肩', name: 'shrug', f: 0.5, say: '那咋了。' },
  { file: '11-气鼓鼓', name: 'angry', f: 0.4, say: '哼。' },
  { file: '12-打盹', name: 'nap', f: 0.6, say: 'Zzz…' },
  { file: '13-走路', name: 'walk', f: 0.3 },
  { file: '14-走路-向左', name: 'walk', f: 0.6, mirror: true },
  { file: '15-奔跑', name: 'runFall', f: 0.15 },
  { file: '16-摔倒大笑', name: 'runFall', f: 0.6, say: '哟齁齁齁' },
  { file: '17-被拎起来', name: 'dangle', f: 0.3 },
  { file: '18-指一指-是这个吗', name: 'point', f: 0.4, ask: { x: 384, y: 246, name: '周报_最终版_真的最终版(3).docx' } },
  { file: '19-吃文件-吸', name: 'eat', f: 0.17, fileAt: { x: 208, y: 205, tf: 'translate(-50%,-50%) scale(0.45) rotate(300deg)' } },
  { file: '20-吃文件-嚼', name: 'eat', f: 0.45 },
  { file: '21-吃文件-嗝', name: 'eat', f: 0.85, say: '嗝。' },
  { file: '40-嘘', name: 'shh', f: 0.45, say: '嘘。' },
  { file: '41-单脚拉伸', name: 'stretch', f: 0.45, say: '拉伸一下。' },
  { file: '42-我摆好了', name: 'pose', f: 0.5, say: '我摆好了。' },
  { file: '43-歪头浅笑', name: 'tiltSmile', f: 0.45, say: '嘿嘿。' },
  { file: '44-扇自己', name: 'slap', f: 0.33, say: '清醒了。' },
  { file: '45-对镜自拍', name: 'selfie', f: 0.5, say: '今日份奶蛙。' },
  { file: '46-抠头', name: 'scratch', f: 0.5, say: '嗯？' },
  { file: '47-报到敬礼', name: 'salute', f: 0.45, say: '报到！' },
  { file: '48-蹲坐发呆', name: 'squat', f: 0.5, say: '发呆中。' },
  // 互动：实时播放到某一刻再截图（道具/特效是代码实时画的）
  { file: '50-互动-投喂', live: 'interact', name: 'feed', food: 'melon', wait: 420 },
  { file: '51-互动-投喂-开心', live: 'interact', name: 'feed', food: 'cookie', wait: 1900 },
  { file: '52-互动-打一拳', live: 'interact', name: 'punch', wait: 470 },
  { file: '53-互动-打一拳-晕', live: 'interact', name: 'punch', wait: 1500 },
  { file: '54-互动-摸摸头', live: 'interact', name: 'pat', wait: 1600 },
  { file: '55-互动-戳肚子', live: 'interact', name: 'poke', wait: 640 },
  { file: '56-互动-挠痒痒', live: 'interact', name: 'tickle', wait: 1500 },
  { file: '57-互动-拍照', live: 'interact', name: 'photo', wait: 1800 },
  { file: '58-互动-哄睡', live: 'interact', name: 'lull', wait: 2500 },
  // v1.3
  { file: '60-撑伞-打开', name: 'umbOpen', f: 0.75 },
  { file: '61-撑伞飘落', name: 'umbFloat', f: 0.3, say: '飘。' },
  { file: '62-撑伞-落地收伞', name: 'umbLand', f: 0.55 },
  { file: '63-躺下睡觉', name: 'sleepIn', f: 0.7 },
  { file: '64-休息中', name: 'sleepLoop', f: 0.4, say: '……工资……' },
  { file: '65-惊醒伸懒腰', name: 'wake', f: 0.5, say: '！！谁。' },
  { file: '66-上班-工牌', name: 'idle', f: 0, wear: 'work', say: '……在上班。别看我。' },
  { file: '67-摸鱼-墨镜', name: 'idle', f: 0, wear: 'moyu', say: '嘘。在摸。' },
  { file: '68-摸鱼-墨镜-走', name: 'walk', f: 0.3, wear: 'moyu' },
  // v1.4
  { file: '70-衣柜-圣诞', name: 'idle', f: 0, outfit: 'santa', say: '圣诞快乐。帽子是借的。' },
  { file: '71-衣柜-正月', name: 'idle', f: 0, outfit: 'newyear' },
  { file: '72-衣柜-樱花', name: 'idle', f: 0, outfit: 'sakura' },
  { file: '73-衣柜-草帽', name: 'idle', f: 0, outfit: 'straw' },
  { file: '74-衣柜-万圣节', name: 'idle', f: 0, outfit: 'halloween' },
  { file: '75-衣柜-棒球帽', name: 'idle', f: 0, outfit: 'cap' },
  { file: '76-衣柜-挥手', name: 'wave', f: 0.3, outfit: 'santa' },
  { file: '77-衣柜-歪头', name: 'tiltSmile', f: 0.45, outfit: 'straw' },
  { file: '78-肚子-1', name: 'idle', f: 0, belly: 1 },
  { file: '79-肚子-2', name: 'idle', f: 0, belly: 2 },
  { file: '80-肚子-3', name: 'idle', f: 0, belly: 3, say: '撑……真的撑。快清回收站。' },
  { file: '81-肚子-3-耸肩', name: 'shrug', f: 0.5, belly: 3 },
  { file: '83-假日', name: 'wave', f: 0.4, say: '今天是勤労感謝の日，休息。' },
  { file: '84-拖文件-问', name: 'idle', f: 0, say: '吃这个？' },
  { file: '82-肚子0对照', name: 'idle', f: 0, belly: 0 },
  // 2.1 衣服贴合检查：NAIWA_SHOT_ONLY=fit
  ...['suit', 'laoguang', 'cap', 'straw', 'halloween', 'newyear', 'sakura', 'santa'].flatMap((o) => [['idle', 0], ['walk', 0.3], ['laugh', 0.3], ['mabu', 0.5], ['squat', 0.5], ['wave', 0.45], ['shrug', 0.5], ['pullup', 0.55], ['bend', 0.35], ['dash', 0.9], ['dashRun', 0.4], ['chin', 0.5]]
    .map(([n, f]) => ({ file: `fit-${o}-${n}`, name: n, f, outfit: o }))),
];
// v1.3 预览：撑伞飘落 / 休息→点醒 / 三种模式的台词（假时钟：2026-12-02 周三）
const DAY = '2026-12-02T';
const SCENES = [
  { label: '拎高了松手：撑伞飘下来', clock: DAY + '10:30:00', moyu: null, steps: [{ live: 'drop', h: 560, rec: 8.6 }] },
  { label: '没人理它：自己去睡（设置里可调 1~30 分钟）', clock: DAY + '10:31:00', moyu: null, steps: [{ live: 'ground' }, { live: 'rest', rec: 4.6 }, { live: 'click', part: 'belly', rec: 4.4, tag: '点它一下 → 醒' }] },
  { label: '上班模式 · 周三 10:40', clock: DAY + '10:40:00', moyu: null, steps: [{ live: 'chat', name: 'salute', trigger: 'idle', rec: 3.6 }] },
  { label: '上班模式 · 17:52 快下班', clock: DAY + '17:52:00', moyu: null, steps: [{ live: 'chat', name: 'stretch', trigger: 'idle', rec: 3.6 }] },
  { label: '摸鱼模式 · 摸了 40 分钟', clock: DAY + '15:20:00', moyu: 40, steps: [{ live: 'chat', name: 'selfie', trigger: 'idle', rec: 4.2 }] },
  { label: '摸鱼模式 · 把风', clock: DAY + '15:24:00', moyu: 44, steps: [{ live: 'lookoutShot', rec: 4.4 }] },
  { label: '18:00 下班', clock: DAY + '18:00:01', moyu: null, steps: [{ live: 'mode', from: 'work', rec: 4.6 }] },
  { label: '下班模式 · 深夜 01:10', clock: '2026-12-03T01:10:00', moyu: null, steps: [{ live: 'chat', name: 'squat', trigger: 'idle', rec: 3.8 }] },
];
const RECORD = [
  { name: 'feed', food: 'bottle', dur: 4.3 },
  { name: 'punch', dur: 4.4 },
  { name: 'pat', dur: 4.4 },
  { name: 'poke', dur: 3.2 },
];

function wait(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function run(ctx) {
  const dir = process.env.NAIWA_SHOT_DIR;
  fs.mkdirSync(dir, { recursive: true });
  const only = process.env.NAIWA_SHOT_ONLY ? new RegExp(process.env.NAIWA_SHOT_ONLY) : null;
  const now = Date.now();
  ctx.updateSettings({ salary: { monthlySalary: 15000 }, moyu: { date: require('../shared/salary').dateKey(now), sessions: [{ start: now - 95 * 60000, end: now - 77 * 60000 }], activeStart: now - 25 * 60000 } });
  const errors = [];
  ctx.createPet();
  const pet = ctx.getPet();
  pet.webContents.on('console-message', (_e, level, msg, line, src) => { console.log(`[pet:${level}] ${msg} (${src}:${line})`); if (level >= 3) errors.push(msg); });
  pet.webContents.on('render-process-gone', (_e, d) => { console.log('[pet] gone', d); errors.push('gone'); });
  await new Promise((r) => ipcMain.once('pet:ready', r));
  await wait(1200);
  if (!process.env.NAIWA_SHOT_NOPOSE) {
    for (const p of POSES) {
      if (only && !only.test(p.file)) continue;
      const ack = new Promise((r) => ipcMain.once('shot:ack', r));
      pet.webContents.send('shot:cmd', p);
      await ack; await wait(p.live ? 0 : 150);
      const img = await pet.webContents.capturePage();
      fs.writeFileSync(path.join(dir, p.file + '.png'), img.toPNG());
      console.log('shot', p.file);
    }
  }
  if (process.env.NAIWA_SHOT_RECORD && process.env.NAIWA_SHOT_RECORD !== '13') {
    const rdir = path.join(dir, 'record'); fs.mkdirSync(rdir, { recursive: true });
    let n = 0;
    for (const r of RECORD) {
      const ack = new Promise((res) => ipcMain.once('shot:ack', res));
      pet.webContents.send('shot:cmd', { live: 'interact', name: r.name, food: r.food, wait: 0 });
      await ack;
      const t0 = Date.now();
      while (Date.now() - t0 < r.dur * 1000) {
        const tf = Date.now();
        const img = await pet.webContents.capturePage();
        fs.writeFileSync(path.join(rdir, String(n++).padStart(4, '0') + '-' + r.name + '.png'), img.toPNG());
        await wait(Math.max(0, 83 - (Date.now() - tf)));
      }
    }
    console.log('recorded', n);
  }
  if (process.env.NAIWA_SHOT_RECORD === '13') await record13(ctx, pet, dir);
  if (!only || only.test('panel')) {
    ctx.createPanel('wage');
    await wait(400);
    const panel = ctx.getPanel();
    panel.webContents.on('console-message', (_e, level, msg, line, src) => { console.log(`[panel:${level}] ${msg} (${src}:${line})`); if (level >= 3) errors.push(msg); });
    await new Promise((r) => (panel.webContents.isLoading() ? panel.webContents.once('did-finish-load', r) : r()));
    await wait(1500);
    fs.writeFileSync(path.join(dir, '30-panel-摸鱼工资.png'), (await panel.webContents.capturePage()).toPNG());
    await panel.webContents.executeJavaScript("document.querySelector('details') && (document.querySelector('details').open = true); document.querySelector('.panel-body').scrollTop = 9999; 1");
    await wait(400);
    fs.writeFileSync(path.join(dir, '31-panel-工资设置.png'), (await panel.webContents.capturePage()).toPNG());
    ctx.createPanel('settings');
    await wait(800);
    fs.writeFileSync(path.join(dir, '32-panel-设置.png'), (await panel.webContents.capturePage()).toPNG());
    await panel.webContents.executeJavaScript("document.querySelector('.panel-body').scrollTop = 9999; 1");
    await wait(300);
    fs.writeFileSync(path.join(dir, '33-panel-设置-下.png'), (await panel.webContents.capturePage()).toPNG());
  }
  console.log('SHOT_DONE errors=' + errors.length);
  app.exit(errors.length ? 2 : 0);
}
async function record13(ctx, pet, dir) {
  const rdir = path.join(dir, 'record13'); fs.mkdirSync(rdir, { recursive: true });
  for (const f of fs.readdirSync(rdir)) fs.unlinkSync(path.join(rdir, f));
  const meta = []; let n = 0;
  const Salary = require('../shared/salary');
  await pet.webContents.executeJavaScript("document.body.style.background = '#efe6cf'; 1");   // 纯色底，方便拼回屏幕位置
  for (const [si, sc] of SCENES.entries()) {
    ctx.setClock(sc.clock);
    const t = Date.parse(sc.clock);
    if ('moyu' in sc) ctx.updateSettings({ moyu: { date: Salary.dateKey(t), sessions: [], activeStart: sc.moyu ? t - sc.moyu * 60000 : null } });
    await wait(300);
    for (const st of sc.steps) {
      const cmd = st.live === 'lookoutShot' ? { live: 'play', name: 'lookout', clock: sc.clock } : { ...st, clock: sc.clock, wait: 0 };
      const ack = new Promise((r) => ipcMain.once('shot:ack', r));
      pet.webContents.send('shot:cmd', cmd);
      await ack;
      if (!st.rec) { await wait(400); continue; }
      const t0 = Date.now();
      while (Date.now() - t0 < st.rec * 1000) {
        const tf = Date.now();
        const img = await pet.webContents.capturePage();
        const b = pet.getBounds();
        const file = String(n++).padStart(4, '0') + '.png';
        fs.writeFileSync(path.join(rdir, file), img.toPNG());
        meta.push({ file, scene: si, label: sc.label, tag: st.tag || '', x: b.x, y: b.y, w: b.width, h: b.height });
        await wait(Math.max(0, 83 - (Date.now() - tf)));
      }
    }
  }
  const { screen } = require('electron');
  fs.writeFileSync(path.join(rdir, 'meta.json'), JSON.stringify({ workArea: screen.getPrimaryDisplay().workArea, frames: meta }, null, 1));
  ctx.setClock(null);
  console.log('recorded13', n);
}
module.exports = { run, POSES };
