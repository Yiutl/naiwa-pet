/* 奶蛙桌宠 · 奶家人角色数据包校验（纯函数）。数据包 = src/characters/<id>/character.json + sprites/sprites.json */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NaiwaCharacters = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const REQUIRED_CLIPS = ['idle', 'walk', 'laugh'];
  const LINE_KEYS = ['arrive', 'idle', 'laugh', 'leave'];
  /** 返回错误字符串数组，空 = 通过 */
  function validate(c, sprites) {
    const e = [];
    if (!c || typeof c !== 'object') return ['not an object'];
    if (!c.id || !/^[a-z][a-z0-9_]*$/.test(c.id)) e.push('bad id');
    if (!c.name) e.push('no name');
    if (!c.clips || typeof c.clips !== 'object') e.push('no clips');
    else {
      for (const r of (c.kind === 'duo' ? ['idle'] : REQUIRED_CLIPS)) if (!c.clips[r]) e.push('missing clip role ' + r);
      if (sprites && sprites.actions) for (const [role, act] of Object.entries(c.clips)) if (!sprites.actions[act]) e.push(`clip ${role} → ${act} not in sprites`);
    }
    if (!c.lines || typeof c.lines !== 'object') e.push('no lines');
    else for (const k of LINE_KEYS) if (!Array.isArray(c.lines[k]) || !c.lines[k].length) e.push('lines.' + k + ' empty');
    const p = c.personality;
    if (!p || typeof p !== 'object') e.push('no personality');
    else for (const [k, v] of Object.entries(p)) if (typeof v !== 'number' || v < 0 || v > 1) e.push('personality.' + k + ' must be 0..1');
    const v = c.visit;
    if (!v || !Array.isArray(v.linger) || v.linger.length !== 2 || !(v.linger[0] > 0 && v.linger[1] >= v.linger[0])) e.push('visit.linger');
    if (v && !(v.speed > 0)) e.push('visit.speed');
    if (c.stand != null && !(c.stand > 0)) e.push('stand');
    if (sprites && c.stand && sprites.stand && c.stand !== sprites.stand) e.push('stand mismatch');
    return e;
  }
  function line(c, key, rng = Math.random, avoid) {
    const a = (c.lines && c.lines[key]) || [];
    if (!a.length) return '';
    const pool = a.length > 1 && avoid ? a.filter((t) => t !== avoid) : a;
    return pool[Math.floor(rng() * pool.length)];
  }
  return { REQUIRED_CLIPS, LINE_KEYS, validate, line };
});
