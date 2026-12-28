/* 奶蛙桌宠 · 2.0 成就 + 统计（纯函数，可单测）
 * 统计只是计数器；成就 = 计数 / 状态达到门槛就解锁（解锁时间记下来，不会再丢） */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NaiwaAchievements = api;
})(typeof self !== 'undefined' ? self : this, function () {
  /** 事件 → 计数器（亲密度事件 + 2.0 新事件） */
  const EVENT_STAT = {
    feed: 'feeds', guestFeed: 'feeds', pat: 'pats', tickle: 'tickles', photo: 'photos', punch: 'punches', slap: 'punches',
    eat: 'eats', eatBig: 'eats', visit: 'visits', visitJoy: 'visits', help: 'helps', intimate: 'intimates',
    guestPlay: 'guestPlays', hi5: 'hi5s', hug: 'hugs', nuzzle: 'nuzzles', overfed: 'overfed', starved: 'starved', wake: 'wakes',
    drink: 'drinks', exercise: 'exercises', pomo: 'pomos', boss: 'bosses', dash: 'dashes', dressUp: 'dressUps',   // 2.1
    meet_nairenyu: 'meetNairenyu', meet_naishu: 'meetNaishu', meet_naihema: 'meetNaihema', meet_dounai: 'meetDounai',   // 2.4
    meet_naigou: 'meetNaigou', meet_naidan: 'meetNaidan', meet_dogegg: 'meetDogegg', dance: 'dance', danceLong: 'danceLong', crowd2: 'crowd2', crowd4: 'crowd4', crowdMeet: 'crowdMeet', crowdDrag: 'crowdDrag',   // 2.5
    meeting: 'meetings', cpuHot: 'cpuHots', battLow: 'battLows', clip: 'clips', report: 'reports', voice: 'voices',   // 2.2–2.3
  };
  /** [id, 名字, 说明, 判定(stats, ctx)] —— 名字走奶蛙的调调：短、平、偶尔嘴硬 */
  const LIST = [
    ['first_feed', '第一口', '第一次投喂', (s) => s.feeds >= 1],
    ['feed_50', '饲养员', '投喂 50 次', (s) => s.feeds >= 50],
    ['overfed', '撑了', '在奶蛙说「饱了」之后还要喂', (s) => s.overfed >= 1],
    ['starved', '饭呢。', '饿到饿扁了', (s) => s.starved >= 1],
    ['pat_30', '摸头杀', '摸头 30 次', (s) => s.pats >= 30],
    ['tickle_20', '哟齁齁齁', '挠痒痒 20 次', (s) => s.tickles >= 20],
    ['photo_10', '营业中', '拍照 10 次', (s) => s.photos >= 10],
    ['eat_100', '碎纸机', '喂了 100 个文件', (s) => s.eats >= 100],
    ['punch_10', '记仇本', '打了奶蛙 10 下', (s) => s.punches >= 10],
    ['visit_10', '热闹', '朋友来串门 10 次', (s) => s.visits >= 10],
    ['guest_20', '导演', '点客人做动作 / 互动 20 次', (s) => s.guestPlays + s.hi5s + s.hugs >= 20],
    ['hi5_10', '啪！', '和客人击掌 10 次', (s) => s.hi5s >= 10],
    ['hug_10', '贴贴', '和客人贴贴 10 次', (s) => s.hugs >= 10],
    ['nuzzle_10', '蹭蹭', '被奶蛙蹭了 10 次', (s) => s.nuzzles >= 10],
    ['aff_65', '熟了', '亲密度到 65', (s, c) => (c.affection || 0) >= 65],
    ['aff_95', '黏人精', '亲密度到 95', (s, c) => (c.affection || 0) >= 95],
    ['days_7', '一周了', '一起过了 7 天', (s) => s.days >= 7],
    ['days_30', '老夫老妻', '一起过了 30 天', (s) => s.days >= 30],
    // 2.1：提醒 / 番茄钟 / 老板键 / 下班 / 换装
    ['drink_10', '水桶', '听奶蛙的话喝了 10 次水', (s) => s.drinks >= 10],
    ['exercise_10', '练了', '久坐提醒时真的起来了 10 次', (s) => s.exercises >= 10],
    ['pomo_1', '一个番茄', '完成第一个番茄钟', (s) => s.pomos >= 1],
    ['pomo_20', '番茄地', '完成 20 个番茄钟', (s) => s.pomos >= 20],
    ['boss_1', '老板来了', '第一次按老板键', (s) => s.bosses >= 1],
    ['dash_1', '下班！！', '看奶蛙提着公文包冲出屏幕', (s) => s.dashes >= 1],
    ['dress_1', '人模狗样', '给奶蛙换上西装或老广', (s) => s.dressUps >= 1],
    // 2.3 补充（覆盖 2.2 系统感知 / 会议、2.3 月报 / 语音与长期里程碑）
    ['meet_1', '差一点迟到', '被奶蛙提醒开会 1 次', (s) => s.meetings >= 1],
    ['meet_10', '会议室常客', '被奶蛙提醒开会 10 次', (s) => s.meetings >= 10],
    ['cpu_1', '煎鸡蛋', '电脑 CPU 烫到奶蛙扇扇子', (s) => s.cpuHots >= 1],
    ['batt_low', '借口电', '电量低时被奶蛙讨电', (s) => s.battLows >= 1],
    ['clip_1', '你在复制啥', '打开剪贴板反应并触发 1 次', (s) => s.clips >= 1],
    ['report_1', '摸鱼财报', '生成第一份月度摸鱼报告图', (s) => s.reports >= 1],
    ['voice_1', '开口了！', '打开奶蛙语音并听它出声', (s) => s.voices >= 1],
    ['moyu_1h', '入门摸鱼', '累计带薪摸鱼满 1 小时', (s, c) => (c.moyuSec || 0) >= 3600],
    ['moyu_10h', '资深摸鱼人', '累计带薪摸鱼满 10 小时', (s, c) => (c.moyuSec || 0) >= 36000],
    ['days_100', '百日之约', '一起过了 100 天', (s) => s.days >= 100],
    ['meet_nairenyu', '陆地上的人鱼', '第一次见到奶人鱼', (s) => s.meetNairenyu >= 1],
    ['meet_naishu', '看好饼干', '第一次见到奶鼠', (s) => s.meetNaishu >= 1],
    ['meet_naihema', '好大一张嘴', '第一次见到奶河马', (s) => s.meetNaihema >= 1],
    ['meet_dounai', '你说啥都对', '第一次见到豆奶', (s) => s.meetDounai >= 1],
    ['meet_family24', '新家人到齐', '见过奶人鱼、奶鼠、奶河马和豆奶', (s) => s.meetNairenyu >= 1 && s.meetNaishu >= 1 && s.meetNaihema >= 1 && s.meetDounai >= 1],
    ['meet_naigou', '谁家的大骨头', '第一次见到奶狗', (s) => s.meetNaigou >= 1],
    ['meet_naidan', '先有奶蛋', '第一次见到奶蛋', (s) => s.meetNaidan >= 1],
    ['meet_dogegg', '狗蛋组合', '奶狗和奶蛋一起来串门', (s) => s.meetDogegg >= 1],
    ['dance_1', '魔性舞步', '跟着节拍跳一次舞', (s) => s.dance >= 1],
    ['dance_long', '舞王奶蛙', '连续跟着节拍跳 32 拍', (s) => s.danceLong >= 1],
    ['crowd_2', '我不是一只', '同屏出现同伴奶蛙', (s) => s.crowd2 >= 1],
    ['crowd_4', '四奶齐聚', '同屏出现 4 只奶蛙', (s) => s.crowd4 >= 1],
    ['crowd_meet', '奶蛙互瞪', '同伴凑近奶蛙互瞪或碰头', (s) => s.crowdMeet >= 1],
    ['crowd_drag', '拎起一只分身', '拎起一只同伴奶蛙', (s) => s.crowdDrag >= 1],
    ['intimate_5', '磕到了', '围观奶猪和奶桃腻歪 5 次', (s) => s.intimates >= 5],
  ];
  const STAT_KEYS = ['feeds', 'pats', 'tickles', 'photos', 'punches', 'eats', 'visits', 'helps', 'intimates', 'guestPlays', 'hi5s', 'hugs', 'nuzzles', 'overfed', 'starved', 'wakes', 'days', 'drinks', 'exercises', 'pomos', 'bosses', 'dashes', 'dressUps', 'meetings', 'cpuHots', 'battLows', 'clips', 'reports', 'voices', 'meetNairenyu', 'meetNaishu', 'meetNaihema', 'meetDounai', 'meetNaigou', 'meetNaidan', 'meetDogegg', 'dance', 'danceLong', 'crowd2', 'crowd4', 'crowdMeet', 'crowdDrag'];
  function stats(s) { const o = {}; for (const k of STAT_KEYS) o[k] = Math.max(0, Math.floor(Number(s && s[k]) || 0)); o.lastDay = (s && s.lastDay) || ''; return o; }
  function dayKey(ms) { const d = new Date(ms); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; }
  /** 记一次事件（不改入参）；顺便数“一起过的天数” */
  function bump(s, ev, now, n = 1) {
    const o = stats(s); const k = EVENT_STAT[ev]; if (k) o[k] += n;
    if (now) { const d = dayKey(now); if (o.lastDay !== d) { o.lastDay = d; o.days += 1; } }
    return o;
  }
  /** 新解锁的成就 id 列表 */
  function check(s, ctx, unlocked) {
    const st = stats(s), u = unlocked || {};
    return LIST.filter(([id, , , f]) => !u[id] && f(st, ctx || {})).map(([id]) => id);
  }
  function info(id) { const a = LIST.find((x) => x[0] === id); return a ? { id: a[0], name: a[1], desc: a[2] } : null; }
  return { EVENT_STAT, LIST: LIST.map(([id, name, desc]) => ({ id, name, desc })), STAT_KEYS, stats, bump, check, info, dayKey };
});
