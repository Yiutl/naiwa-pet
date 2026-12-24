/* 奶蛙桌宠 · 2.3 F13：本机 Canvas 绘制月度摸鱼报告 PNG（800×1120，奶油纸风 + 奶蛙实图 + 毒舌评语）
 * 只在面板渲染进程本机画，不上传。 */
(function (root) {
  const S = root.NaiwaSalary;
  const FONT = '"Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", "WenQuanYi Micro Hei", sans-serif';

  function loadImg(src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  function rrect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function wrapLines(ctx, text, maxW) {
    const lines = [];
    let cur = '';
    for (const ch of String(text || '')) {
      if (ch === '\n') { lines.push(cur); cur = ''; continue; }
      if (ctx.measureText(cur + ch).width > maxW && cur) { lines.push(cur); cur = ch; }
      else cur += ch;
    }
    if (cur) lines.push(cur);
    return lines;
  }

  function fmtDur(sec) {
    sec = Math.max(0, Math.round(sec || 0));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
    if (h > 0) return `${h}小时${m ? m + '分' : ''}`;
    if (m > 0) return `${m}分钟`;
    return sec > 0 ? `${sec}秒` : '0分钟';
  }

  function drawFallbackFrog(ctx, cx, cy, r) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = '#F8D060'; ctx.strokeStyle = '#3A3418'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(0, 12, r * 0.72, r * 0.85, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#FBEBC8';
    ctx.beginPath(); ctx.ellipse(0, 26, r * 0.45, r * 0.42, 0, 0, Math.PI * 2); ctx.fill();
    for (const sx of [-1, 1]) {
      ctx.fillStyle = '#83CC73'; ctx.beginPath(); ctx.arc(sx * r * 0.34, -r * 0.25, r * 0.16, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(sx * r * 0.34, -r * 0.25, r * 0.07, 0, Math.PI * 2); ctx.fill();
    }
    ctx.beginPath(); ctx.moveTo(-r * 0.18, 0); ctx.lineTo(r * 0.18, 0); ctx.stroke();
    ctx.restore();
  }

  async function render(report) {
    const W = 800, H = 1120;
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');

    // 1. 奶油纸底 + 轻微点阵纹理
    ctx.fillStyle = '#FBF3DC';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(58, 52, 24, 0.05)';
    for (let y = 24; y < H; y += 28) for (let x = 24; x < W; x += 28) { ctx.fillRect(x, y, 2, 2); }

    // 外框双线
    rrect(ctx, 20, 20, W - 40, H - 40, 24);
    ctx.strokeStyle = '#3A3418'; ctx.lineWidth = 4; ctx.stroke();
    rrect(ctx, 28, 28, W - 56, H - 56, 18);
    ctx.strokeStyle = 'rgba(58,52,24,0.22)'; ctx.lineWidth = 1.5; ctx.stroke();

    // 2. 顶部黄色条幅 + 奶蛙实图
    rrect(ctx, 42, 42, W - 84, 152, 18);
    ctx.fillStyle = '#F5C954'; ctx.fill();
    ctx.strokeStyle = '#3A3418'; ctx.lineWidth = 3; ctx.stroke();

    // 奶蛙头像框（用 2x/laugh.webp 第 6 格大笑，加载不到就画矢量奶蛙）
    const avX = 64, avY = 56, avS = 124;
    rrect(ctx, avX, avY, avS, avS, 16);
    ctx.fillStyle = '#FFFDF5'; ctx.fill();
    ctx.strokeStyle = '#3A3418'; ctx.lineWidth = 3; ctx.stroke();
    const sprite = await loadImg('../pet/sprites/2x/laugh.webp') || await loadImg('../pet/sprites/2x/idle.webp');
    ctx.save();
    rrect(ctx, avX + 2, avY + 2, avS - 4, avS - 4, 14);
    ctx.clip();
    if (sprite && sprite.naturalWidth > 0) {
      const isLaugh = sprite.src.includes('laugh.webp');
      const cols = isLaugh ? 13 : 14;
      const rows = isLaugh ? 3 : 3;
      const cw = sprite.naturalWidth / cols, ch = sprite.naturalHeight / rows;
      const cell = isLaugh ? 6 : 0;
      const sx = (cell % cols) * cw, sy = Math.floor(cell / cols) * ch;
      const scale = (avS * 1.18) / cw;
      const dw = cw * scale, dh = ch * scale;
      ctx.drawImage(sprite, sx, sy, cw, ch, avX + (avS - dw) / 2, avY + 6, dw, dh);
    } else {
      drawFallbackFrog(ctx, avX + avS / 2, avY + avS / 2, 48);
    }
    ctx.restore();

    // 标题
    ctx.fillStyle = '#3A3418';
    ctx.font = `900 34px ${FONT}`;
    ctx.fillText('奶蛙摸鱼月报', 208, 102);
    ctx.font = `700 20px ${FONT}`;
    ctx.fillStyle = '#5E4B18';
    ctx.fillText(`${report.year} 年 ${report.month} 月 · 月度回味`, 208, 138);
    ctx.font = `600 15px ${FONT}`;
    ctx.fillStyle = '#6E5A24';
    ctx.fillText(`亲密度 ${report.affection.value}（${report.affection.label}） · 成就 ${report.achUnlocked}/${report.achTotal}`, 208, 168);

    // 右上角倾斜印章（评级）
    ctx.save();
    ctx.translate(658, 118);
    ctx.rotate(-0.14);
    rrect(ctx, -84, -30, 168, 60, 12);
    ctx.fillStyle = 'rgba(255, 250, 238, 0.92)'; ctx.fill();
    ctx.strokeStyle = '#C93B2B'; ctx.lineWidth = 3.5; ctx.stroke();
    ctx.fillStyle = '#C93B2B';
    ctx.font = `900 19px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(report.grade, 0, 7);
    ctx.restore();
    ctx.textAlign = 'left';

    // 3. 核心数据大卡片
    rrect(ctx, 42, 212, W - 84, 216, 18);
    ctx.fillStyle = '#FFFDF5'; ctx.fill();
    ctx.strokeStyle = '#3A3418'; ctx.lineWidth = 3; ctx.stroke();

    // 左：本月摸鱼时长；右：带薪摸到
    ctx.fillStyle = '#7A6C45'; ctx.font = `700 16px ${FONT}`;
    ctx.fillText('本月摸鱼总时长', 68, 250);
    ctx.fillText('带薪摸到的钱', 416, 250);

    ctx.fillStyle = '#3A3418'; ctx.font = `900 44px ${FONT}`;
    ctx.fillText(fmtDur(report.moyuSec), 68, 304);
    ctx.fillStyle = '#B85D19';
    ctx.fillText('¥' + (S ? S.fmtMoney(report.moyuPay) : report.moyuPay.toFixed(2)), 416, 304);

    // 分隔虚线
    ctx.save(); ctx.setLineDash([6, 6]); ctx.strokeStyle = '#D7C9A2'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(64, 328); ctx.lineTo(W - 64, 328); ctx.stroke();
    ctx.restore();

    const subFacts = [
      ['摸鱼天数 / 次数', `${report.moyuDays} 天 · ${report.moyuCount} 次`],
      ['占预估工时', `${report.moyuPct}%`],
      ['预估上班工时', `${report.workDays} 天 · ${Math.round(report.workSec / 3600)} 小时`],
    ];
    subFacts.forEach(([k, v], i) => {
      const fx = 68 + i * 228;
      ctx.fillStyle = '#7A6C45'; ctx.font = `600 14px ${FONT}`; ctx.fillText(k, fx, 362);
      ctx.fillStyle = '#3A3418'; ctx.font = `800 22px ${FONT}`; ctx.fillText(v, fx, 396);
    });

    // 4. 每日摸鱼柱状图（整月 1–31 日）
    rrect(ctx, 42, 446, W - 84, 186, 18);
    ctx.fillStyle = '#FFFDF5'; ctx.fill();
    ctx.strokeStyle = '#3A3418'; ctx.lineWidth = 3; ctx.stroke();

    ctx.fillStyle = '#3A3418'; ctx.font = `800 18px ${FONT}`;
    ctx.fillText('每日摸鱼曲线', 66, 480);
    ctx.fillStyle = '#7A6C45'; ctx.font = `600 14px ${FONT}`;
    ctx.textAlign = 'right';
    const bestTxt = report.bestDay ? `最能摸：${report.month}/${report.bestDay.day}（${fmtDur(report.bestDay.sec)} · ¥${S ? S.fmtMoney(report.bestDay.pay) : report.bestDay.pay}）` : '本月还没留下摸鱼记录';
    ctx.fillText(bestTxt, W - 66, 480);
    ctx.textAlign = 'left';

    const chartX = 68, chartY = 502, chartW = W - 136, chartH = 92;
    const maxSec = Math.max(1800, ...report.daily.map((d) => d.sec));
    const n = report.daily.length;
    const barGap = 4;
    const barW = Math.max(8, Math.floor((chartW - barGap * (n - 1)) / n));
    for (let i = 0; i < n; i++) {
      const d = report.daily[i];
      const bx = chartX + i * (barW + barGap);
      const bh = d.sec > 0 ? Math.max(6, Math.round((d.sec / maxSec) * chartH)) : 3;
      const isBest = report.bestDay && report.bestDay.day === d.day;
      ctx.fillStyle = isBest ? '#D95B38' : d.sec > 0 ? '#F2B93B' : '#E9DFC4';
      rrect(ctx, bx, chartY + chartH - bh, barW, bh, 3);
      ctx.fill();
      if (d.day === 1 || d.day % 5 === 0 || d.day === n) {
        ctx.fillStyle = '#8B7D58'; ctx.font = `600 11px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText(String(d.day), bx + barW / 2, chartY + chartH + 17);
      }
    }
    ctx.textAlign = 'left';

    // 5. 互动与羁绊 6 格卡片
    ctx.fillStyle = '#3A3418'; ctx.font = `800 18px ${FONT}`;
    ctx.fillText('和奶蛙一起做过的事（累计）', 48, 666);
    const st = report.stats || {};
    const cells = [
      ['投喂奶蛙', `${st.feeds || 0} 次`],
      ['摸头 / 挠痒', `${(st.pats || 0) + (st.tickles || 0)} 次`],
      ['吃掉文件', `${st.eats || 0} 个`],
      ['奶家人串门', `${st.visits || 0} 次`],
      ['喝水 / 运动 / 番茄', `${(st.drinks || 0) + (st.exercises || 0) + (st.pomos || 0)} 次`],
      ['解锁成就', `${report.achUnlocked} / ${report.achTotal}`],
    ];
    const cw = 228, ch = 78, gx = 16, gy = 14;
    cells.forEach(([k, v], i) => {
      const col = i % 3, row = Math.floor(i / 3);
      const cx = 42 + col * (cw + gx), cy = 682 + row * (ch + gy);
      rrect(ctx, cx, cy, cw, ch, 14);
      ctx.fillStyle = '#FFFDF5'; ctx.fill();
      ctx.strokeStyle = '#3A3418'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.fillStyle = '#7A6C45'; ctx.font = `600 14px ${FONT}`; ctx.fillText(k, cx + 16, cy + 29);
      ctx.fillStyle = '#3A3418'; ctx.font = `900 24px ${FONT}`; ctx.fillText(v, cx + 16, cy + 61);
    });

    // 6. 标签行
    let tx = 44;
    for (const tag of report.tags || []) {
      const label = '# ' + tag;
      ctx.font = `700 15px ${FONT}`;
      const tw = ctx.measureText(label).width + 26;
      if (tx + tw > W - 44) break;
      rrect(ctx, tx, 868, tw, 34, 17);
      ctx.fillStyle = '#F7DF99'; ctx.fill();
      ctx.strokeStyle = '#3A3418'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#3A3418'; ctx.fillText(label, tx + 13, 891);
      tx += tw + 10;
    }

    // 7. 奶蛙毒舌评语气泡
    rrect(ctx, 42, 920, W - 84, 128, 18);
    ctx.fillStyle = '#3A3418'; ctx.fill();
    ctx.fillStyle = '#F5C954'; ctx.font = `800 16px ${FONT}`;
    ctx.fillText('奶蛙月底评语：', 66, 954);
    ctx.fillStyle = '#FFFDF5'; ctx.font = `700 20px ${FONT}`;
    const vLines = wrapLines(ctx, report.verdict, W - 136);
    vLines.slice(0, 3).forEach((ln, i) => ctx.fillText(ln, 66, 988 + i * 28));

    // 8. 页脚
    ctx.fillStyle = '#8B7D58'; ctx.font = `600 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('奶蛙桌宠 NaiwaPet · 本机生成，不上传任何数据', W / 2, 1080);
    ctx.textAlign = 'left';

    return canvas.toDataURL('image/png');
  }

  root.NaiwaReportDraw = { render };
})(typeof self !== 'undefined' ? self : this);
