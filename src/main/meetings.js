// 2.2 F8：会议来源（主进程）。手动会议在设置里；ICS 订阅链接定时拉取（30 分钟），解析结果只放内存。
// 订阅链接本身是私密的（Google 的「私密地址」、Outlook 发布的链接）：只存在本机设置里，不写日志。
'use strict';
const fs = require('fs');
const ICS = require('../shared/ics');
const MT = require('../shared/meetings');

const REFRESH_MS = 30 * 60000, WINDOW_BACK = 3600000, WINDOW_FWD = 26 * 3600000, CACHE_MS = 10 * 60000;
const MAX_BYTES = 5 * 1024 * 1024, TIMEOUT_MS = 20000;

function friendlyError(e) {
  if (e && e.name === 'AbortError') return '连接超时了';
  const m = String((e && e.message) || e || '');
  if (/[一-龥]/.test(m)) return m.slice(0, 60);
  if (/HTTP\s*(401|403)/i.test(m)) return '没有权限访问（检查是不是私密 ICS 链接）';
  if (/HTTP\s*404/i.test(m)) return '找不到这个日历（404）';
  if (/HTTP\s*5\d\d/i.test(m)) return '日历服务器暂时出错';
  if (/HTTP\s*\d+/i.test(m)) return '服务器返回错误（' + m.match(/HTTP\s*\d+/i)[0] + '）';
  if (/ERR_NAME_NOT_RESOLVED|ENOTFOUND/i.test(m)) return '找不到这个网址（检查网络或链接）';
  if (/ERR_INTERNET_DISCONNECTED|ENETUNREACH/i.test(m)) return '好像没联网';
  if (/ERR_CERT|CERT_|SSL|TLS/i.test(m)) return '证书验证失败（可能是公司代理）';
  if (/ERR_CONNECTION_TIMED_OUT|ETIMEDOUT/i.test(m)) return '连接超时了';
  if (/ERR_CONNECTION_|ECONNREFUSED|ECONNRESET/i.test(m)) return '连不上日历服务器';
  return '网络出错，稍后再试';
}

function create(o) {
  // o: { settings(), nowMs(), fetch(url, opts) → Response, onStatus(status) }
  let icsEvents = [], manualEvents = [], url = '', timer = null, cache = null, cacheAt = 0, busy = false;
  let status = { ok: null, count: 0, at: 0, error: '' };
  const debug = !!process.env.NAIWA_DEBUG;

  function cfg() { return MT.cfgOf(o.settings()); }
  async function fetchText(u) {
    if (process.env.NAIWA_ICS_FILE) return fs.readFileSync(process.env.NAIWA_ICS_FILE, 'utf8');   // 开发 / 测试用
    const ac = new AbortController(); const to = setTimeout(() => ac.abort(), TIMEOUT_MS);
    try {
      const r = await o.fetch(u, { signal: ac.signal, headers: { Accept: 'text/calendar, text/plain, */*' } });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const len = Number(r.headers.get('content-length') || 0); if (len > MAX_BYTES) throw new Error('日历太大');
      const t = await r.text(); if (t.length > MAX_BYTES) throw new Error('日历太大');
      return t;
    } finally { clearTimeout(to); }
  }
  async function refresh() {
    const c = cfg();
    if (!c.icsUrl && !process.env.NAIWA_ICS_FILE) { icsEvents = []; status = { ok: null, count: 0, at: 0, error: '' }; cache = null; o.onStatus && o.onStatus(status); return status; }
    if (busy) return status;
    busy = true;
    try {
      const text = await fetchText(c.icsUrl);
      if (!/BEGIN:VCALENDAR/i.test(text)) throw new Error('这个链接不是日历（.ics）');
      icsEvents = ICS.parse(text);
      status = { ok: true, count: icsEvents.filter((e) => !e.cancelled && e.recurrenceId == null).length, at: o.nowMs(), error: '' };
      if (debug) console.log('[meetings] ics ok', status.count, 'events');   // 不打印链接
    } catch (e) {
      status = { ok: false, count: icsEvents.length, at: o.nowMs(), error: friendlyError(e) };
      if (debug) console.log('[meetings] ics failed', status.error);
    } finally { busy = false; cache = null; }
    o.onStatus && o.onStatus(status);
    return status;
  }
  function settingsChanged() {
    const c = cfg();
    manualEvents = MT.manualToEvents(c.list); cache = null;
    if (c.icsUrl !== url) { url = c.icsUrl; refresh(); }
  }
  /** [现在 - 1 小时, 现在 + 26 小时] 里的会（10 分钟算一次；设置 / 订阅变了就重算） */
  function occurrences(now) {
    if (!cache || now - cacheAt > CACHE_MS || now < cacheAt) {
      try { cache = ICS.expand([...manualEvents, ...icsEvents], now - WINDOW_BACK, now + WINDOW_FWD); } catch (e) { console.warn('[meetings] expand failed', e.message); cache = []; }
      cacheAt = now;
    }
    return cache;
  }
  /** 面板用：接下来 7 天的会（最多 n 个） */
  function upcoming(now, n = 6) {
    let list = [];
    try { list = ICS.expand([...manualEvents, ...icsEvents], now, now + 7 * 86400000).filter((x) => !x.allDay); } catch (e) { if (process.env.NAIWA_DEBUG) console.log("[meetings] upcoming", e && e.message); }
    return list.slice(0, n).map((x) => ({ title: x.title || '会议', start: x.start, at: MT.fmtAt(x.start, now), manual: x.uid.startsWith('manual-') }));
  }
  function start() {
    if (process.env.NAIWA_DEBUG) console.log("[meetings] start manual", (cfg().list || []).length);
    const c = cfg(); url = c.icsUrl; manualEvents = MT.manualToEvents(c.list);
    refresh();
    clearInterval(timer); timer = setInterval(refresh, REFRESH_MS);
  }
  return { start, refresh, settingsChanged, occurrences, upcoming, get status() { return status; } };
}
module.exports = { create, friendlyError };
