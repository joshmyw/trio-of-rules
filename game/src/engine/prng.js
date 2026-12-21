/**
 * Deterministic 32-bit PRNG (Mulberry32) with lossless state snapshot/restore.
 */
export function createPrng(seed = 1989) {
  let state = (Number(seed) >>> 0) || 1;

  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function nextInt(max) {
    if (max <= 0) return 0;
    return Math.floor(next() * max);
  }

  function pick(list) {
    if (!list || list.length === 0) return undefined;
    return list[nextInt(list.length)];
  }

  function shuffle(list) {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = nextInt(i + 1);
      const tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  function getState() {
    return state;
  }

  function setState(nextState) {
    state = (Number(nextState) >>> 0) || 1;
  }

  return {
    next,
    nextInt,
    pick,
    shuffle,
    getState,
    setState,
  };
}
