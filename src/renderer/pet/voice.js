// 2.3 F15：可选「哟齁齁齁」语音（接上 settings.mute，默认静音；原创程序合成小体积 OGG）
const FILES = {
  laugh: './audio/laugh.ogg',
  happy: './audio/happy.ogg',
  eat: './audio/eat.ogg',
  hurry: './audio/hurry.ogg',
};
const COOLDOWN_MS = 2500;

export function createVoice(opts) {
  // opts: { muted() → bool, quiet() → bool, onPlayed(kind) }
  const cache = new Map();
  let lastAt = -Infinity;

  function clip(kind) {
    if (!FILES[kind]) return null;
    if (!cache.has(kind)) {
      try {
        const a = new Audio(FILES[kind]);
        a.preload = 'auto';
        a.volume = 0.45;
        cache.set(kind, a);
      } catch (_) { return null; }
    }
    return cache.get(kind);
  }

  function play(kind, force = false) {
    if (!force && opts.muted && opts.muted()) return false;
    if (!force && opts.quiet && opts.quiet()) return false;
    const now = performance.now();
    if (!force && now - lastAt < COOLDOWN_MS) return false;
    const a = clip(kind);
    if (!a) return false;
    lastAt = now;
    try {
      a.currentTime = 0;
      const p = a.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
      if (opts.onPlayed) opts.onPlayed(kind);
      return true;
    } catch (_) { return false; }
  }

  return { play, FILES };
}
