/* 奶蛙桌宠 · 2.0 点客人：有哪些动作 / 互动可选（纯数据 + 纯函数，可单测） */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NaiwaGuestPlay = api;
})(typeof self !== 'undefined' ? self : this, function () {
  /** 单人动作：角色 id → [[动作名, 菜单文字]]（动作名 = character.json 的 clips 角色） */
  const ACTS = {
    naizhu: [['laugh', '笑一个'], ['lie', '趴着歇会儿'], ['eat', '吃点东西']],
    naitao: [['bounce', '蹦一蹦'], ['hip', '扭一扭'], ['kiss', '飞个吻'], ['tease', '挑眉'], ['sassy', '叉腰']],
    sigma: [['flex', '秀肌肉'], ['aura', '开气场'], ['laugh', '笑一个']],
    nairenyu: [['walk', '用尾巴蹦一蹦'], ['signature', '甩鳍泼水'], ['leave', '挥鳍告别']],
    naishu: [['walk', '鬼鬼祟祟走两步'], ['signature', '啃饼干'], ['leave', '挥手告别']],
    naihema: [['walk', '慢慢走两步'], ['signature', '打个大哈欠'], ['leave', '挥手告别']],
    naigou: [['walk', '颠颠走两步'], ['signature', '叼骨头献宝'], ['leave', '挥手告别']],
    naidan: [['walk', '晃晃走两步'], ['signature', '缩进蛋壳再蹦出来'], ['leave', '举壳告别']],
    dounai: [['walk', '扭扭走两步'], ['signature', '深度思考一下'], ['leave', '鞠躬告别']],
  };
  /** 和奶蛙的互动（2.0 新增，代码拼的动画）：名字 → { label, who } */
  const PLAYS = {
    hi5: { label: '和奶蛙击掌', who: ['naizhu', 'naitao', 'sigma', 'nairenyu', 'naishu', 'naihema', 'dounai', 'naigou', 'naidan'] },
    hug: { label: '和奶蛙贴贴', who: ['naizhu', 'naitao'] },
    feed: { label: '喂奶蛙吃东西', who: ['naizhu', 'naitao'] },
    flick: { label: '弹奶蛙脑门', who: ['sigma'] },
    nap: { label: '一起趴一会儿', who: ['naizhu'] },
    mabu: { label: '扎马步比赛', who: ['sigma', 'naitao'] },
    with_nairenyu: { label: '给奶蛙泼水', who: ['nairenyu'] },
    with_naishu: { label: '偷奶蛙的零食', who: ['naishu'] },
    with_naihema: { label: '打哈欠吞掉奶蛙', who: ['naihema'] },
    with_naigou: { label: '给奶蛙献上宝贝骨头', who: ['naigou'] },
    with_naidan: { label: '突然蹦出来吓奶蛙', who: ['naidan'] },
    with_dounai: { label: '给奶蛙一个 AI 回答', who: ['dounai'] },
  };
  /** 没人点就自己走的时间（毫秒） */
  const IDLE_MS = 20000;
  /** 一个客人的菜单项（主进程只负责弹出来） */
  function menuItems(cid, clips) {
    if (cid === 'couple') return [{ label: '让他们分开', act: 'split' }, { sep: true }, { label: '送客', act: 'leave' }];
    const acts = (ACTS[cid] || []).filter(([n]) => !clips || clips[n]);
    const plays = Object.entries(PLAYS).filter(([, p]) => p.who.includes(cid));
    const out = [];
    if (acts.length) out.push({ label: '做个动作', items: acts.map(([n, l]) => ({ label: l, act: 'clip:' + n })) });
    if (plays.length) out.push({ label: '和奶蛙玩', items: plays.map(([n, p]) => ({ label: p.label, act: 'play:' + n })) });
    out.push({ sep: true }, { label: '送客', act: 'leave' });
    return out;
  }
  /** 'clip:laugh' → { kind: 'clip', name: 'laugh' }；不认识的返回 null */
  function parse(act, cid) {
    if (act === 'leave' || act === 'split') return { kind: act, name: act };
    const m = /^(clip|play):(\w+)$/.exec(String(act || '')); if (!m) return null;
    if (m[1] === 'clip' && !(ACTS[cid] || []).some(([n]) => n === m[2])) return null;
    if (m[1] === 'play' && !(PLAYS[m[2]] && PLAYS[m[2]].who.includes(cid))) return null;
    return { kind: m[1], name: m[2] };
  }
  /** 扎马步比赛谁赢：奶蛙亲密度越高越“让着”客人？不——奶蛙嘴硬，赢面 55%，被西格玛打过就 40% */
  function mabuWin(rng = Math.random, vsSigma = false) { return rng() < (vsSigma ? 0.4 : 0.55); }
  return { ACTS, PLAYS, IDLE_MS, menuItems, parse, mabuWin };
});
