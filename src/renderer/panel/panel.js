// 奶蛙桌宠 · 工资条 / 设置面板
(function () {
  const api = window.naiwa;
  const S = window.NaiwaSalary;
  const $ = (id) => document.getElementById(id);
  let settings = null, presets = {}, clockOffset = 0;
  const M = window.NaiwaMode;

  const FREQ_DESC = {
    adhd: ['一刻不停，屏幕是它的', 5, true],
    full: ['很有精神，隔几秒就来一下', 4],
    normal: ['该动就动，该站就站', 3],
    light: ['偶尔动一下，多数时间发呆', 1],
    none: ['基本在睡，偶尔翻个身', 0],
  };
  const WEEK = [[1, '一'], [2, '二'], [3, '三'], [4, '四'], [5, '五'], [6, '六'], [0, '日']];
  const STATUS = { working: '上班中', lunch: '午休中', before: '还没上班', after: '已下班', off: '今天休息', invalid: '时间没填对' };

  // ---------- 标签页 ----------
  function showTab(tab) {
    for (const b of document.querySelectorAll('.tabs button')) b.setAttribute('aria-selected', String(b.dataset.tab === tab));
    $('view-wage').hidden = tab !== 'wage';
    $('view-pet').hidden = tab !== 'pet';
    $('view-settings').hidden = tab !== 'settings';
    if (tab === 'pet') fillPet();
    document.querySelector('.panel-body').scrollTop = 0;
  }
  for (const b of document.querySelectorAll('.tabs button')) b.addEventListener('click', () => showTab(b.dataset.tab));
  api.onTab(showTab);
  $('closeBtn').onclick = () => api.close();
  $('minBtn').onclick = () => api.minimize();
  $('quitBtn').onclick = () => api.quit();

  // ---------- 工资条 ----------
  const pad = (n) => String(n).padStart(2, '0');
  function quip(r) {
    if (!r.moyuSec) return r.status === 'working' ? '还没开始摸。' : '……';
    const pct = r.totalWorkSec ? r.moyuPaidSec / r.totalWorkSec : 0;
    if (pct < 0.03) return '浅摸了一下。';
    if (pct < 0.12) return '合理摸鱼。';
    if (pct < 0.25) return '摸得很专业。';
    if (pct < 0.45) return '老板可能在看。';
    return '这已经是带薪休假了。';
  }
  function minutesOf(hm) { const v = S.parseHM(hm); return v == null ? 0 : v; }
  function tick() {
    if (!settings) return;
    const now = Date.now() + clockOffset;
    const sal = settings.salary;
    const r = S.compute(sal, now, settings.moyu);
    const d = new Date(now);
    $('today').textContent = `${d.getMonth() + 1}月${d.getDate()}日 周${'日一二三四五六'[d.getDay()]} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    const st = $('status'); st.textContent = STATUS[r.status] || ''; st.className = 'status ' + r.status;
    $('earned').textContent = S.fmtMoney(r.earned);
    $('worked').textContent = S.fmtDuration(r.workedSec);
    if (r.status === 'before') { $('leftLabel').textContent = '距离上班'; $('left').textContent = S.fmtDuration(r.untilStartSec); }
    else { $('leftLabel').textContent = '距离下班'; $('left').textContent = r.status === 'off' ? '—' : S.fmtDuration(r.remainingSec); }
    $('perSec').textContent = '¥' + (r.workday ? r.perSecond : 0).toFixed(4);
    // 时间尺
    const s0 = minutesOf(sal.workStart); let e0 = minutesOf(sal.workEnd); if (e0 <= s0) e0 += 1440;
    const span = e0 - s0;
    let nowM = d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60; if (nowM < s0 && e0 > 1440) nowM += 1440;
    const u = Math.max(0, Math.min(1, (nowM - s0) / span));
    $('fill').style.width = (u * 100) + '%';
    $('nowDot').style.left = (u * 100) + '%';
    $('rStart').textContent = sal.workStart; $('rEnd').textContent = sal.workEnd;
    const lb = $('lunchBand');
    if (sal.lunchEnabled) {
      let l0 = minutesOf(sal.lunchStart), l1 = minutesOf(sal.lunchEnd); if (l0 < s0) l0 += 1440; if (l1 <= l0) l1 += 1440;
      lb.hidden = false; lb.style.left = Math.max(0, (l0 - s0) / span * 100) + '%'; lb.style.width = Math.max(0, Math.min(span, l1 - s0) - Math.max(0, l0 - s0)) / span * 100 + '%';
    } else lb.hidden = true;
    // 摸鱼
    $('moyuTime').textContent = S.fmtDuration(r.moyuSec);
    $('moyuMoney').textContent = '¥' + S.fmtMoney(r.moyuEarned);
    $('moyuPct').textContent = (r.totalWorkSec ? Math.round(r.moyuPaidSec / r.totalWorkSec * 100) : 0) + '%';
    $('moyuBtn').setAttribute('aria-pressed', String(r.moyuActive));
    $('moyuBtnText').textContent = r.moyuActive ? '摸完了' : '开始摸鱼';
    $('moyuQuip').textContent = r.moyuActive ? (r.status === 'working' ? '嘘。正在摸。' : '开着摸鱼，但现在不是上班时间。') : quip(r);
    const md = M.detect(sal, now, settings.moyu).mode;
    const mEl = $('mode'); mEl.textContent = M.MODE_LABEL[md]; mEl.className = 'mode ' + md;
    fillArch(r, now);
    $('modeNote').textContent = { work: '奶蛙模式：上班。它会勉强陪你打工。', moyu: '奶蛙模式：摸鱼。它在帮你把风。', off: '奶蛙模式：下班。放飞。' }[md] + (r.holiday ? `　今天是${r.holiday}，休息。` : '');
  }
  // 2.1 摸鱼日历：最近 14 天柱状 + 本月合计（今天按实时算）
  const MA = window.NaiwaMoyuArchive;
  let archKey = '';
  function fillArch(r, now) {
    if (!MA || !$('archBars')) return;
    const todayKey = S.dateKey(now);
    const today = r.moyuSec > 0 ? { n: (settings.moyu.sessions || []).length + (r.moyuActive ? 1 : 0), sec: Math.round(r.moyuSec), pay: Math.round(r.moyuEarned * 100) / 100 } : null;
    const days = MA.recent(settings.moyuArchive, todayKey, 14, today);
    const mon = MA.month(settings.moyuArchive, todayKey.slice(0, 7), today, todayKey);
    const key = JSON.stringify([days.map((d) => Math.round(d.sec / 60)), mon.days]);
    if (key === archKey) return; archKey = key;
    const max = Math.max(600, ...days.map((d) => d.sec));
    const ol = $('archBars'); ol.innerHTML = '';
    for (const d of days.slice().reverse()) {
      const li = document.createElement('li'); const bar = document.createElement('i'); bar.style.height = Math.round(d.sec / max * 100) + '%';
      if (d.date === todayKey) li.className = 'today';
      const lab = document.createElement('small'); lab.textContent = String(+d.date.slice(8));
      li.title = `${d.date}：${d.sec ? `摸了 ${S.fmtDuration(d.sec)}（${d.n} 次），¥${S.fmtMoney(d.pay)}` : '没摸'}`;
      li.append(bar, lab); ol.append(li);
    }
    $('archMonth').textContent = `本月 ${mon.days} 天`;
    $('archSec').textContent = S.fmtDuration(mon.sec);
    $('archPay').textContent = '¥' + S.fmtMoney(mon.pay);
    const best = days.reduce((a, d) => (d.sec > (a ? a.sec : 0) ? d : a), null);
    $('archBest').textContent = best ? `${+best.date.slice(5, 7)}/${+best.date.slice(8)} · ${Math.round(best.sec / 60)} 分` : '—';
    updateReportBanner(now);
  }
  $('moyuBtn').onclick = async () => { settings = await api.moyuToggle(); tick(); };
  $('moyuReset').onclick = async () => { settings = await api.moyuReset(); tick(); };
  // 2.3 F13：月度摸鱼报告（本机 Canvas 生成，保存 PNG / 复制图片）
  const Rep = window.NaiwaReport, RepDraw = window.NaiwaReportDraw;
  let repDataUrl = '', repYmCur = '', pendingReportYm = null;
  function todayLiveSummary(now) {
    const r = S.compute(settings.salary, now, settings.moyu);
    if (!(r.moyuSec > 0)) return null;
    return { n: (settings.moyu.sessions || []).length + (r.moyuActive ? 1 : 0), sec: Math.round(r.moyuSec), paid: Math.round(r.moyuPaidSec), pay: Math.round(r.moyuEarned * 100) / 100 };
  }
  async function renderReport(ym) {
    if (!Rep || !RepDraw || !settings) return;
    const now = Date.now() + clockOffset;
    repYmCur = ym || Rep.ymOf(now);
    $('repMsg').textContent = '正在画月报……';
    const data = Rep.build(settings, repYmCur, now, todayLiveSummary(now));
    repDataUrl = await RepDraw.render(data);
    $('repImg').src = repDataUrl;
    $('repMsg').textContent = `${data.title} · ${data.grade}`;
    api.reportGenerated && api.reportGenerated();
  }
  async function openReport(ym) {
    if (!Rep || !settings) return;
    const now = Date.now() + clockOffset;
    const months = Rep.availableMonths(settings.moyuArchive, now);
    const sel = $('repYm'); sel.innerHTML = '';
    for (const m of months) { const o = document.createElement('option'); o.value = m; o.textContent = m.replace('-', ' 年 ') + ' 月'; sel.append(o); }
    const pick = ym && months.includes(ym) ? ym : months[0];
    sel.value = pick;
    $('repModal').hidden = false;
    await renderReport(pick);
  }
  if ($('repOpenBtn')) $('repOpenBtn').onclick = () => openReport();
  if ($('repBannerBtn')) $('repBannerBtn').onclick = () => {
    const ym = $('repBanner').dataset.ym || '';
    if (ym) api.set({ lastReportPrompt: ym });
    $('repBanner').hidden = true;
    openReport(ym);
  };
  if ($('repClose')) $('repClose').onclick = () => { $('repModal').hidden = true; };
  if ($('repModal')) $('repModal').onclick = (e) => { if (e.target === $('repModal')) $('repModal').hidden = true; };
  if ($('repYm')) $('repYm').onchange = (e) => renderReport(e.target.value);
  if ($('repSave')) $('repSave').onclick = async () => {
    if (!repDataUrl || !api.reportSave) return;
    const r = await api.reportSave(repDataUrl, `naiwa-report-${repYmCur}.png`);
    if (r && r.ok) $('repMsg').textContent = '已保存到本机！';
    else if (r && !r.canceled) $('repMsg').textContent = '保存失败：' + (r.error || '未知错误');
  };
  if ($('repCopy')) $('repCopy').onclick = async () => {
    if (!repDataUrl || !api.reportCopy) return;
    const r = await api.reportCopy(repDataUrl);
    $('repMsg').textContent = r && r.ok ? '已复制到剪贴板，可以直接 Ctrl+V 发出去！' : ('复制失败：' + ((r && r.error) || ''));
  };
  api.onReportOpen && api.onReportOpen((ym) => { showTab('wage'); if (!settings) { pendingReportYm = ym || ''; return; } openReport(ym); });
  function updateReportBanner(now) {
    if (!Rep || !$('repBanner') || !settings) return;
    const ym = Rep.monthEndTarget(settings.moyuArchive, now);
    if (ym && settings.lastReportPrompt !== ym) {
      $('repBanner').dataset.ym = ym;
      $('repBannerText').textContent = `月底了，来看看 ${ym.replace('-', '年')}月 的摸鱼月报？`;
      $('repBanner').hidden = false;
    } else $('repBanner').hidden = true;
  }


  // ---------- 工资怎么算（表单） ----------
  let saveTimer = null;
  function saveSalary(patch) {
    settings.salary = { ...settings.salary, ...patch };
    tick();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => api.set({ salary: patch }), 250);
  }
  function bindNumber(id, key) {
    $(id).addEventListener('input', (e) => { const v = parseFloat(e.target.value); if (!isNaN(v) && v >= 0) saveSalary({ [key]: v }); });
  }
  function normHM(v) {
    const m = /^\s*(\d{1,2})\s*[:：.]?\s*(\d{0,2})\s*$/.exec(v || '');
    if (!m) return null;
    const out = `${pad(+m[1])}:${pad(+(m[2] || 0))}`;
    return S.parseHM(out) != null ? out : null;
  }
  function bindTime(id, key) {
    const el = $(id);
    el.addEventListener('change', () => {
      const v = normHM(el.value);
      el.setAttribute('aria-invalid', String(!v));
      if (v) { el.value = v; saveSalary({ [key]: v }); }
    });
  }
  bindNumber('f-salary', 'monthlySalary'); bindNumber('f-days', 'workDaysPerMonth');
  bindTime('f-start', 'workStart'); bindTime('f-end', 'workEnd'); bindTime('f-lstart', 'lunchStart'); bindTime('f-lend', 'lunchEnd');
  $('f-lunch').addEventListener('change', (e) => { saveSalary({ lunchEnabled: e.target.checked }); $('f-lstart').disabled = $('f-lend').disabled = !e.target.checked; });
  const wd = $('f-weekdays');
  for (const [n, label] of WEEK) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.dataset.d = n; b.setAttribute('aria-label', '周' + label);
    b.onclick = () => {
      const set = new Set(settings.salary.workdays || []);
      if (set.has(n)) set.delete(n); else set.add(n);
      const list = [...set].sort();
      b.setAttribute('aria-pressed', String(set.has(n)));
      settings.salary.workdays = list; tick();
      api.set({ salary: { workdays: list } });
    };
    wd.append(b);
  }
  function fillForm() {
    const s = settings.salary;
    $('f-salary').value = s.monthlySalary; $('f-days').value = s.workDaysPerMonth;
    $('f-start').value = s.workStart; $('f-end').value = s.workEnd;
    $('f-lunch').checked = !!s.lunchEnabled; $('f-lstart').value = s.lunchStart; $('f-lend').value = s.lunchEnd;
    $('f-lstart').disabled = $('f-lend').disabled = !s.lunchEnabled;
    for (const b of wd.children) b.setAttribute('aria-pressed', String((s.workdays || []).includes(+b.dataset.d)));
  }

  // ---------- 设置 ----------
  $('s-opacity').addEventListener('input', (e) => {
    const v = +e.target.value; $('s-opacity-v').textContent = v + '%';
    clearTimeout(saveTimer); saveTimer = setTimeout(() => api.set({ opacity: v / 100 }), 60);
  });
  for (const b of $('s-scale').children) b.onclick = async () => { settings = await api.set({ scale: +b.dataset.v }); fillSettings(); };
  function buildFreq() {
    const box = $('s-freq'); box.innerHTML = '';
    for (const [k, p] of Object.entries(presets)) {
      const [desc, cubes, zap] = FREQ_DESC[k] || ['', 0];
      const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'radio'); b.dataset.k = k;
      const title = document.createElement('b'); title.textContent = p.label;
      const sm = document.createElement('small'); sm.textContent = desc;
      const cb = document.createElement('span'); cb.className = 'cubes'; cb.setAttribute('aria-hidden', 'true');
      for (let i = 0; i < 5; i++) { const c = document.createElement('i'); if (i < cubes) c.className = zap ? 'on zap' : 'on'; cb.append(c); }
      b.append(title, cb, sm);
      b.onclick = async () => { settings = await api.set({ freq: k }); fillSettings(); };
      box.append(b);
    }
  }
  for (const b of $('s-rest').children) b.onclick = async () => { settings = await api.set({ restMinutes: +b.dataset.v }); fillSettings(); };
  $('s-rest-custom').addEventListener('change', async (e) => { const v = Math.round(+e.target.value); if (v >= 1 && v <= 600) { settings = await api.set({ restMinutes: v }); fillSettings(); } });
  // 2.5 跳舞与多只奶蛙
  function fillParty() {
    if (!settings || !$('s-dance')) return;
    const d = settings.dance || {}, c = settings.crowd || {};
    $('s-dance').checked = d.on === true;
    for (const b of $('s-dance-sens').children) b.setAttribute('aria-checked', String(b.dataset.v === (d.sensitivity || 'normal')));
    for (const b of $('s-crowd').children) b.setAttribute('aria-checked', String(+b.dataset.v === (Number(c.count) || 1)));
    $('s-crowd-distinct').checked = c.distinct !== false;
  }
  if ($('s-dance')) {
    const setParty = async (patch) => { settings = await api.set(patch); fillSettings(); };
    $('s-dance').addEventListener('change', (e) => setParty({ dance: { on: e.target.checked } }));
    for (const b of $('s-dance-sens').children) b.onclick = () => setParty({ dance: { sensitivity: b.dataset.v } });
    for (const b of $('s-crowd').children) b.onclick = () => setParty({ crowd: { count: +b.dataset.v } });
    $('s-crowd-distinct').addEventListener('change', (e) => setParty({ crowd: { distinct: e.target.checked } }));
    $('s-dance-trial').onclick = () => api.dance && api.dance('trial', 120);
    $('s-dance-beat').onclick = () => api.dance && api.dance('beat');
    $('s-dance-stop').onclick = () => api.dance && api.dance('stop');
    const showDance = (d) => {
      if (!d) return;
      const text = {
        off: '未开启自动跳舞，也可以点「试跳一段」。',
        starting: '正在连接系统声音……',
        listening: '正在听系统声音。',
        paused: '奶蛙休息或隐藏中，暂停跳舞。',
        debug: '调试节拍。',
        unsupported: '当前系统不支持采集系统声音，仍可试跳或手动打拍。',
        unavailable: '暂时采集不到系统声音，仍可试跳或手动打拍。关闭再开启可重试。',
      }[d.status] || '';
      $('s-dance-status').textContent = d.dancing ? `正在跳舞 · ${d.bpm} BPM` + (text ? '　' + text : '') : text;
    };
    if (api.onDanceStatus) api.onDanceStatus(showDance);
    if (api.danceStatus) api.danceStatus().then(showDance).catch(() => {});
  }

  // 2.0 客人设置
  const setGuest = async (patch) => { settings = await api.set({ guest: patch }); fillSettings(); };
  for (const b of $('s-gscale').children) b.onclick = () => setGuest({ scale: +b.dataset.v });
  for (const b of $('s-gfreq').children) b.onclick = () => setGuest({ freq: b.dataset.v });
  // 2.4 每位奶家人单独设置
  const GV = window.NaiwaVisit;
  if (GV && $('s-gmembers')) {
    const box = $('s-gmembers');
    for (const id of [...GV.NEW, ...GV.MEMBERS.filter((x) => !GV.NEW.includes(x))]) {
      const name = document.createElement('span'); name.textContent = GV.MEMBER_LABEL[id]; box.appendChild(name);
      for (const [field, label, options] of [
        ['freq', '来访频率', [['off', '不自动来'], ['less', '少来'], ['normal', '正常'], ['more', '常来']]],
        ['scale', '大小', [['0.8', '小一点'], ['1', '标准大小'], ['1.2', '大一点']]],
      ]) {
        const sel = document.createElement('select');
        sel.dataset.member = id; sel.dataset.field = field;
        sel.setAttribute('aria-label', GV.MEMBER_LABEL[id] + label);
        for (const [v, t] of options) { const o = document.createElement('option'); o.value = v; o.textContent = t; sel.appendChild(o); }
        sel.onchange = () => setGuest({ members: { [id]: { [field]: field === 'scale' ? Number(sel.value) : sel.value } } });
        box.appendChild(sel);
      }
    }
  }
  $('s-galpha').addEventListener('input', (e) => {
    const v = +e.target.value; $('s-galpha-v').textContent = v + '%';
    clearTimeout(saveTimer); saveTimer = setTimeout(() => api.set({ guest: { opacity: v / 100 } }), 80);
  });
  $('s-edge').addEventListener('change', async (e) => { settings = await api.set({ edgeHide: e.target.checked }); });
  // 2.1 提醒
  const setRem = async (patch) => { settings = await api.set({ reminders: patch }); fillSettings(); };
  $('s-water').addEventListener('change', (e) => setRem({ water: { on: e.target.checked } }));
  $('s-sit').addEventListener('change', (e) => setRem({ sit: { on: e.target.checked } }));
  $('s-onlywork').addEventListener('change', (e) => setRem({ onlyWork: e.target.checked }));
  $('s-dash').addEventListener('change', (e) => setRem({ dash: e.target.checked }));
  for (const b of $('s-water-every').children) b.onclick = () => setRem({ water: { every: +b.dataset.v } });
  for (const b of $('s-sit-every').children) b.onclick = () => setRem({ sit: { every: +b.dataset.v } });
  for (const b of $('s-focus').children) b.onclick = () => setRem({ pomo: { focus: +b.dataset.v } });
  for (const b of $('s-rest2').children) b.onclick = () => setRem({ pomo: { rest: +b.dataset.v } });
  $('s-bosskey').addEventListener('change', (e) => setRem({ bossKey: e.target.value === 'off' ? { on: false } : { on: true, key: e.target.value } }));
  // 2.2 会议提醒 + 系统感知
  const REP = { none: '', daily: '每天', weekdays: '工作日', weekly: '每周' };
  const setMeet = async (patch) => { settings = await api.set({ meetings: patch }); fillSettings(); };
  $('s-meet').addEventListener('change', (e) => setMeet({ on: e.target.checked }));
  for (const b of $('s-meet-lead').children) b.onclick = () => setMeet({ lead: +b.dataset.v });
  const pad2 = (n) => String(n).padStart(2, '0');
  const localAt = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
  $('m-at').value = localAt(Date.now() + clockOffset + 30 * 60000 - ((Date.now() + clockOffset) % (15 * 60000)));
  $('m-add').onclick = async () => {
    const title = $('m-title').value.trim(), at = $('m-at').value, err = $('m-err');
    if (!title || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(at)) { err.hidden = false; err.textContent = !title ? '会议名要写。' : '时间要选。'; return; }
    err.hidden = true;
    const list = ((settings.meetings && settings.meetings.list) || []).slice(0, 49);
    list.push({ id: 'm' + Date.now().toString(36), title, at, repeat: $('m-repeat').value, dur: 30 });
    $('m-title').value = '';
    await setMeet({ list });
  };
  $('m-title').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('m-add').click(); });
  $('m-ics-save').onclick = async () => { await setMeet({ icsUrl: $('m-ics').value.trim() }); $('m-ics-status').textContent = '正在拉日历……'; $('m-ics-status').className = 'hint'; };
  $('m-ics-refresh').onclick = async () => { $('m-ics-status').textContent = '正在拉日历……'; fillMeetInfo(await api.meetingsRefresh()); };
  function fillMeet() {
    const m = settings.meetings || {};
    $('s-meet').checked = m.on !== false;
    for (const b of $('s-meet-lead').children) b.setAttribute('aria-checked', String(+b.dataset.v === (m.lead || 5)));
    if (document.activeElement !== $('m-ics')) $('m-ics').value = m.icsUrl || '';
    const ul = $('m-list'); ul.innerHTML = '';
    for (const x of m.list || []) {
      const li = document.createElement('li');
      const t = document.createElement('span'); t.className = 't'; t.textContent = x.title;
      const w = document.createElement('span'); w.className = 'w'; w.textContent = (REP[x.repeat] ? REP[x.repeat] + ' ' + x.at.slice(11) : x.at.replace('T', ' ').slice(5));
      const del = document.createElement('button'); del.type = 'button'; del.textContent = '✕'; del.setAttribute('aria-label', '删除 ' + x.title);
      del.onclick = () => setMeet({ list: (m.list || []).filter((y) => y.id !== x.id) });
      li.append(t, w, del); ul.append(li);
    }
    if (meetInfo) fillMeetInfo(meetInfo);
    const S = settings.sense || {};
    $('s-cpu').checked = S.cpu !== false; $('s-batt').checked = S.battery !== false; $('s-clip').checked = S.clipboard === true;
  }
  let meetInfo = null;
  function fillMeetInfo(info) {
    if (!info) return; meetInfo = info;
    if (!settings) return;   // 设置还没到：等 fillSettings 再画
    const st = info.status || {}, el = $('m-ics-status');
    if (!(settings.meetings && settings.meetings.icsUrl)) { el.textContent = '没有订阅。只用手动加的会。'; el.className = 'hint'; }
    else if (st.ok === true) { el.textContent = `已同步：${st.count} 个日程（${new Date(st.at).toTimeString().slice(0, 5)}，每 30 分钟刷新）`; el.className = 'hint ok'; }
    else if (st.ok === false) { el.textContent = `拉不下来：${st.error}。检查一下链接（要 .ics 的那个）`; el.className = 'hint bad'; }
    const ul = $('m-up'); ul.innerHTML = '';
    if (!info.upcoming || !info.upcoming.length) { const li = document.createElement('li'); li.className = 'empty'; li.textContent = '7 天内没有会。'; ul.append(li); return; }
    for (const x of info.upcoming) {
      const li = document.createElement('li');
      const t = document.createElement('span'); t.className = 't'; t.textContent = x.title;
      const w = document.createElement('span'); w.className = 'w'; w.textContent = x.at;
      const g = document.createElement('span'); g.className = 'tag'; g.textContent = x.manual ? '手动' : '日历';
      li.append(t, w, g); ul.append(li);
    }
  }
  api.onMeetings && api.onMeetings(fillMeetInfo);
  api.meetings && api.meetings().then(fillMeetInfo);
  const setSense = async (patch) => { settings = await api.set({ sense: patch }); fillSettings(); };
  $('s-cpu').addEventListener('change', (e) => setSense({ cpu: e.target.checked }));
  $('s-batt').addEventListener('change', (e) => setSense({ battery: e.target.checked }));
  $('s-clip').addEventListener('change', (e) => setSense({ clipboard: e.target.checked }));
  let pomo = null;
  $('pomoBtn').onclick = () => { if (pomo && pomo.phase !== 'done') api.pomoStop(); else api.pomoStart(); };
  function fillPomo() {
    const on = !!(pomo && pomo.phase !== 'done');
    $('pomoBtn').setAttribute('aria-pressed', String(on));
    if (!on) { $('pomoBtnText').textContent = '开始番茄钟'; return; }
    const left = Math.max(0, (pomo.end || 0) - (Date.now() + clockOffset)), m = Math.floor(left / 60000), sec = Math.floor(left / 1000) % 60;
    $('pomoBtnText').textContent = `${pomo.phase === 'focus' ? '专注中' : '休息中'} ${m}:${String(sec).padStart(2, '0')} · 点一下停止`;
  }
  function fillRem() {
    const r = settings.reminders || {}, w = r.water || {}, si = r.sit || {}, po = r.pomo || {}, bk = r.bossKey || {};
    $('s-water').checked = w.on !== false; $('s-sit').checked = si.on !== false;
    $('s-onlywork').checked = r.onlyWork !== false; $('s-dash').checked = r.dash !== false;
    for (const b of $('s-water-every').children) b.setAttribute('aria-checked', String(+b.dataset.v === (w.every || 60)));
    for (const b of $('s-sit-every').children) b.setAttribute('aria-checked', String(+b.dataset.v === (si.every || 50)));
    for (const b of $('s-focus').children) b.setAttribute('aria-checked', String(+b.dataset.v === (po.focus || 25)));
    for (const b of $('s-rest2').children) b.setAttribute('aria-checked', String(+b.dataset.v === (po.rest || 5)));
    const key = bk.on === false ? 'off' : (bk.key || 'Control+Alt+B');
    $('s-bosskey').value = key;
    const row = $('bossKeyRow');
    if (row) { row.hidden = key === 'off'; row.innerHTML = ''; for (const part of key.split('+')) { const kb = document.createElement('kbd'); kb.textContent = part.replace('Control', 'Ctrl').replace('Space', '空格'); row.append(kb); } const sp = document.createElement('span'); sp.textContent = '老板键（藏起奶蛙 / 客人 / 面板）'; row.append(sp); }
  }
  // 2.0 奶蛙属性页
  for (const b of $('feedRow').children) b.onclick = () => { api.feed && api.feed(b.dataset.food); };
  const STAT_SHOW = [['feeds', '投喂'], ['pats', '摸头'], ['tickles', '挠痒痒'], ['photos', '拍照'], ['eats', '喂文件'], ['punches', '挨打'], ['visits', '朋友来串门'], ['hi5s', '和客人击掌'], ['hugs', '和客人贴贴'], ['nuzzles', '被蹭'], ['days', '一起过了（天）']];
  const SAT_NOTE = { starving: '饿扁了。它在盯着你。', hungry: '饿了。它会来讨饭。', ok: '还行。每小时会饿一点。', full: '饱饱的。再喂它会说「饱了。」' };
  function fillPet() {
    if (!settings) return;
    const Sat = window.NaiwaSatiety, Ach = window.NaiwaAchievements;
    const sv = Math.round(Sat.current(settings.satiety, Date.now() + clockOffset).value), lv = Sat.level(sv);
    $('satVal').textContent = sv + ' / 100'; $('satLabel').textContent = Sat.LEVEL_LABEL[lv];
    $('satFill').style.width = sv + '%'; $('satFill').dataset.level = lv; $('satBar').setAttribute('aria-valuenow', String(sv));
    $('satNote').textContent = SAT_NOTE[lv];
    const got = settings.achievements || {}, grid = $('achvGrid');
    const key = JSON.stringify(got);
    if (grid.dataset.key !== key) {
      grid.dataset.key = key; grid.innerHTML = '';
      for (const a of Ach.LIST) {
        const li = document.createElement('li'); li.className = got[a.id] ? 'on' : 'off';
        const b = document.createElement('b'); b.textContent = got[a.id] ? a.name : '？？？';
        const sm = document.createElement('small'); sm.textContent = a.desc;
        li.title = got[a.id] ? `${a.name}：${a.desc}（${new Date(got[a.id]).toLocaleDateString()}）` : a.desc;
        li.append(b, sm); grid.append(li);
      }
    }
    $('achvCount').textContent = `${Ach.LIST.filter((a) => got[a.id]).length} / ${Ach.LIST.length}`;
    const st = Ach.stats(settings.stats), dl = $('statList'); dl.innerHTML = '';
    for (const [k, l] of STAT_SHOW) { const d = document.createElement('div'); const dt = document.createElement('dt'); dt.textContent = l; const dd = document.createElement('dd'); dd.textContent = String(st[k]); d.append(dt, dd); dl.append(d); }
  }
  const toggles = { 's-wear': 'wear', 's-chip': 'showWageChip', 's-hidden': 'hidden', 's-startup': 'launchAtStartup', 's-ctx': 'contextMenu' };
  for (const [id, key] of Object.entries(toggles)) $(id).addEventListener('change', async (e) => { settings = await api.set({ [key]: e.target.checked }); });
  $('s-jp').addEventListener('change', async (e) => { settings = await api.set({ salary: { jpHoliday: e.target.checked } }); tick(); });
  $('s-eatconfirm').addEventListener('change', async (e) => { settings = await api.set({ skipEatConfirm: !e.target.checked }); });
  $('s-belly').addEventListener('change', async (e) => { settings = await api.set({ bellyHint: e.target.checked }); });
  $('s-visits').addEventListener('change', async (e) => { settings = await api.set({ visits: e.target.checked }); });
  $('s-intimate').addEventListener('change', async (e) => { settings = await api.set({ intimate: e.target.checked }); });
  $('s-outfit').addEventListener('change', async (e) => { settings = await api.set({ outfit: e.target.value }); });
  if ($('s-voice')) $('s-voice').addEventListener('change', async (e) => { settings = await api.set({ mute: !e.target.checked, voiceInit: true }); });
  if ($('s-voice-test')) $('s-voice-test').onclick = () => api.voiceTest && api.voiceTest('laugh');
  function fillAff() {
    const A = window.NaiwaAffection, v = A.clamp(settings && settings.affection ? settings.affection.value : A.DEFAULT);
    $('affVal').textContent = v + ' / 100'; $('affLabel').textContent = A.label(v);
    $('affFill').style.width = v + '%'; $('affBar').setAttribute('aria-valuenow', String(v));
    $('affNote').textContent = A.tier(v) === 'low' ? '它有点不开心……西格玛会常来看着你。' : A.tier(v) === 'high' ? '很亲了。奶猪和奶桃常来串门。' : '喂它、摸它、陪它，会涨；打它、不理它，会掉。';
  }
  function fillSettings() {
    fillParty();
    $('s-jp').checked = settings.salary.jpHoliday !== false; $('s-eatconfirm').checked = !settings.skipEatConfirm;
    $('s-visits').checked = settings.visits !== false;
    $('s-intimate').checked = settings.intimate !== false;
    fillAff(); if (!$('view-pet').hidden) fillPet();
    const g = settings.guest || {};
    for (const b of $('s-gscale').children) b.setAttribute('aria-checked', String(Math.abs(+b.dataset.v - (g.scale || 1)) < 0.01));
    if ($('s-gmembers')) for (const sel of $('s-gmembers').querySelectorAll('select')) {
      const m = (g.members && g.members[sel.dataset.member]) || {};
      sel.value = sel.dataset.field === 'freq' ? (m.freq || 'normal') : String(m.scale || 1);
    }
    for (const b of $('s-gfreq').children) b.setAttribute('aria-checked', String(b.dataset.v === (g.freq || 'follow')));
    if (document.activeElement !== $('s-galpha')) { const ga = Math.round((g.opacity == null ? 1 : g.opacity) * 100); $('s-galpha').value = ga; $('s-galpha-v').textContent = ga + '%'; }
    $('s-edge').checked = settings.edgeHide !== false;
    fillRem();
    fillMeet();
    $('s-belly').checked = settings.bellyHint !== false; $('s-outfit').value = settings.outfit || 'auto';
    const v = Math.round((settings.opacity || 1) * 100);
    $('s-opacity').value = v; $('s-opacity-v').textContent = v + '%';
    for (const b of $('s-scale').children) b.setAttribute('aria-checked', String(Math.abs(+b.dataset.v - settings.scale) < 0.01));
    for (const b of $('s-freq').children) b.setAttribute('aria-checked', String(b.dataset.k === settings.freq));
    const rm = settings.restMinutes ?? 5;
    for (const b of $('s-rest').children) b.setAttribute('aria-checked', String(+b.dataset.v === rm));
    if (document.activeElement !== $('s-rest-custom')) $('s-rest-custom').value = [0, 1, 3, 5, 10, 30].includes(rm) ? '' : rm;
    for (const [id, key] of Object.entries(toggles)) $(id).checked = !!settings[key];
    if ($('s-voice')) $('s-voice').checked = settings.mute === false;
  }

  // ---------- 启动 ----------
  (async () => {
    const init = await api.get();
    settings = init.settings; presets = init.presets; clockOffset = init.clockOffset || 0;
    api.onClock && api.onClock((c) => { clockOffset = c.offset || 0; tick(); });
    if (init.platform !== 'win32') { $('s-ctx').closest('label').querySelector('small').textContent = '仅 Windows 可用'; }
    $('ver').textContent = 'v' + init.version;
    if ($('hd-hint')) {
      $('hd-hint').textContent = init.hdSprites
        ? (init.hdStale ? '画面清晰度：当前是旧版高清精灵包，旧动作仍是高清，缺少的新奶家人用安装包里的压缩版。请重新下载 NaiwaPet-HD-Sprites-' + init.version + '.zip。' : '画面清晰度：已加载高清精灵包（与 1.4 / 1.5 同级）。')
        : '画面清晰度：当前是安装包里的压缩版，会有点模糊。把 NaiwaPet-HD-Sprites-' + init.version + '.zip 解压到 %APPDATA%\\NaiwaPet\\ 或安装目录（解压后应出现 sprites-hd 文件夹），或把 zip 直接放到这两个位置后重新打开奶蛙，即可恢复原清晰度。';
    }
    buildFreq(); fillForm(); fillSettings(); tick();
    showTab(new URLSearchParams(location.search).get('tab') || 'wage');
    const qRep = new URLSearchParams(location.search).get('report');
    if (pendingReportYm !== null || qRep !== null) { const ym = pendingReportYm !== null ? pendingReportYm : qRep; pendingReportYm = null; openReport(ym); }
    setInterval(tick, 250);
    pomo = init.pomo || null; fillPomo(); setInterval(fillPomo, 1000);
    api.onPomo && api.onPomo((p) => { pomo = p; fillPomo(); });
    setInterval(() => { if (!$('view-pet').hidden) fillPet(); }, 30000);
    api.onSettings((s) => { settings = s; fillSettings(); tick(); });
  })();
})();
