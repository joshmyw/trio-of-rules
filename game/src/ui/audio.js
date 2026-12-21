// Real recorded CC0 Web Audio SFX (AudioBuffer) + looping orchestral HTMLAudio BGM.
// Zero synthetic oscillators: every sound effect is decoded from recorded OGG samples
// with subtle +/-4% playbackRate micro-variation for organic tactility.

const STORAGE_KEY = 'trio-of-rules:muted';
const BGM_SRC = 'assets/audio/bgm.mp3';
const BGM_VOLUME = 0.26;
const RATE_JITTER = 0.04;

const SFX_FILES = {
  cardDraw: 'assets/audio/card-draw.ogg',
  cardPlay: 'assets/audio/card-play.ogg',
  hitMetal: 'assets/audio/hit-metal.ogg',
  counterBell: 'assets/audio/counter-bell.ogg',
  breakGlass: 'assets/audio/break-glass.ogg',
  shieldWood: 'assets/audio/shield-wood.ogg',
  uiClick: 'assets/audio/ui-click.ogg',
  uiConfirm: 'assets/audio/ui-confirm.ogg',
  healChime: 'assets/audio/heal-chime.ogg',
};

function jitterRate(baseRate = 1) {
  const factor = 1 + (Math.random() * 2 - 1) * RATE_JITTER;
  return Math.max(0.25, baseRate * factor);
}

export function createAudio() {
  let ctx = null;
  let muted = false;
  let bgm = null;
  let bgmWanted = false;
  let preloadStarted = false;

  const buffers = new Map();
  const loadingPromises = new Map();

  try {
    if (typeof window !== 'undefined') {
      muted = window.localStorage?.getItem(STORAGE_KEY) === '1';
    }
  } catch {
    muted = false;
  }

  function ensureBgmElement() {
    if (bgm || typeof window === 'undefined' || typeof Audio === 'undefined') {
      return bgm;
    }
    try {
      bgm = new Audio(BGM_SRC);
      bgm.loop = true;
      bgm.preload = 'auto';
      bgm.volume = BGM_VOLUME;
    } catch {
      bgm = null;
    }
    return bgm;
  }

  function ensureContext() {
    if (muted || typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx) {
      try {
        ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    if (!preloadStarted) {
      preloadStarted = true;
      preloadAll();
    }
    return ctx;
  }

  function loadBuffer(key) {
    if (buffers.has(key)) return Promise.resolve(buffers.get(key));
    if (loadingPromises.has(key)) return loadingPromises.get(key);
    const url = SFX_FILES[key];
    if (!url || !ctx || typeof fetch !== 'function') {
      return Promise.resolve(null);
    }

    const promise = fetch(url)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((arr) => (arr && ctx ? ctx.decodeAudioData(arr.slice(0)) : null))
      .then((decoded) => {
        if (decoded) buffers.set(key, decoded);
        loadingPromises.delete(key);
        return decoded || null;
      })
      .catch(() => {
        loadingPromises.delete(key);
        return null;
      });

    loadingPromises.set(key, promise);
    return promise;
  }

  function preloadAll() {
    for (const key of Object.keys(SFX_FILES)) {
      loadBuffer(key);
    }
  }

  function scheduleBuffer(audioCtx, buffer, { rate = 1, gain = 0.6, delay = 0 } = {}) {
    if (!audioCtx || !buffer || muted) return;
    try {
      const src = audioCtx.createBufferSource();
      const amp = audioCtx.createGain();
      src.buffer = buffer;
      src.playbackRate.value = jitterRate(rate);
      amp.gain.value = gain;
      src.connect(amp);
      amp.connect(audioCtx.destination);
      const startAt = audioCtx.currentTime + Math.max(0, delay);
      src.start(startAt);
    } catch {
      // Ignore playback errors on closed or suspended contexts.
    }
  }

  function playSample(key, opts = {}) {
    if (muted) return;
    const audioCtx = ensureContext();
    if (!audioCtx) return;

    const existing = buffers.get(key);
    if (existing) {
      scheduleBuffer(audioCtx, existing, opts);
      return;
    }

    const requestedAt = Date.now();
    loadBuffer(key).then((decoded) => {
      if (!decoded || muted || !ctx) return;
      // Avoid playing stale SFX if network decoding took too long.
      if (Date.now() - requestedAt > 500) return;
      scheduleBuffer(ctx, decoded, opts);
    });
  }

  function startBgm() {
    bgmWanted = true;
    if (muted) return;
    const el = ensureBgmElement();
    if (!el) return;
    el.volume = BGM_VOLUME;
    if (el.paused) {
      el.play().catch(() => {});
    }
  }

  function pauseBgm() {
    if (bgm && !bgm.paused) {
      try {
        bgm.pause();
      } catch {
        // Ignore pause errors.
      }
    }
  }

  function resumeBgm() {
    if (muted) return;
    const el = ensureBgmElement();
    if (!el) return;
    bgmWanted = true;
    el.volume = BGM_VOLUME;
    if (el.paused) {
      el.play().catch(() => {});
    }
  }

  function unlock() {
    ensureContext();
    startBgm();
  }

  function setMuted(next) {
    muted = Boolean(next);
    try {
      if (typeof window !== 'undefined') {
        window.localStorage?.setItem(STORAGE_KEY, muted ? '1' : '0');
      }
    } catch {
      // Ignore storage errors.
    }
    if (muted) {
      pauseBgm();
    } else {
      ensureContext();
      if (bgmWanted) {
        resumeBgm();
      }
    }
    return muted;
  }

  function toggleMute() {
    const next = setMuted(!muted);
    if (!next) {
      startBgm();
      playClick();
    }
    return next;
  }

  function playClick() {
    playSample('uiClick', { rate: 1.0, gain: 0.48 });
  }

  function playCard() {
    playSample('cardPlay', { rate: 1.0, gain: 0.56 });
  }

  function playDraw() {
    playSample('cardDraw', { rate: 1.0, gain: 0.5 });
  }

  function playHit() {
    playSample('hitMetal', { rate: 1.0, gain: 0.64 });
  }

  function playBossHit() {
    playSample('hitMetal', { rate: 0.78, gain: 0.72 });
  }

  function playCounter() {
    playSample('counterBell', { rate: 1.0, gain: 0.72 });
  }

  function playBreak() {
    playSample('breakGlass', { rate: 0.98, gain: 0.72 });
  }

  function playShield() {
    playSample('shieldWood', { rate: 1.0, gain: 0.62 });
  }

  function playHeal() {
    playSample('healChime', { rate: 1.0, gain: 0.6 });
  }

  function playBuff() {
    playSample('uiConfirm', { rate: 1.06, gain: 0.54 });
  }

  function playDebuff() {
    playSample('breakGlass', { rate: 0.76, gain: 0.46 });
  }

  function playEndTurn() {
    playSample('cardDraw', { rate: 0.92, gain: 0.48 });
  }

  function playPing() {
    playSample('uiConfirm', { rate: 1.24, gain: 0.44 });
  }

  function playTarget() {
    playSample('uiClick', { rate: 1.15, gain: 0.42 });
  }

  function playWin() {
    playSample('uiConfirm', { rate: 1.0, gain: 0.66, delay: 0 });
    playSample('healChime', { rate: 1.08, gain: 0.56, delay: 0.12 });
    playSample('counterBell', { rate: 1.12, gain: 0.54, delay: 0.24 });
  }

  function playLose() {
    playSample('shieldWood', { rate: 0.76, gain: 0.58, delay: 0 });
    playSample('breakGlass', { rate: 0.72, gain: 0.48, delay: 0.14 });
  }

  function play(name) {
    if (muted) return;
    switch (name) {
      case 'click':
        playClick();
        break;
      case 'card':
        playCard();
        break;
      case 'draw':
        playDraw();
        break;
      case 'hit':
      case 'attack':
        playHit();
        break;
      case 'bossHit':
        playBossHit();
        break;
      case 'counter':
        playCounter();
        break;
      case 'break':
        playBreak();
        break;
      case 'shield':
      case 'guard':
        playShield();
        break;
      case 'heal':
        playHeal();
        break;
      case 'buff':
        playBuff();
        break;
      case 'debuff':
        playDebuff();
        break;
      case 'endTurn':
        playEndTurn();
        break;
      case 'ping':
        playPing();
        break;
      case 'target':
        playTarget();
        break;
      case 'win':
      case 'victory':
        playWin();
        break;
      case 'lose':
      case 'defeat':
        playLose();
        break;
      default:
        playClick();
        break;
    }
  }

  function playEvents(events) {
    if (muted || !Array.isArray(events) || events.length === 0) return;
    const seen = new Set();
    for (const ev of events) {
      const type = typeof ev === 'string' ? ev : (ev?.kind || ev?.type);
      if (!type) continue;
      const isHeroDamage =
        type === 'damage' &&
        typeof ev === 'object' &&
        ev !== null &&
        ev.target !== undefined &&
        ev.target !== 'boss';
      const dedupeKey = isHeroDamage ? 'bossHit' : type;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      switch (type) {
        case 'counter':
        case 'boss_counter':
          playCounter();
          break;
        case 'break':
        case 'boss_break':
          playBreak();
          break;
        case 'heal':
        case 'cleanse':
          playHeal();
          break;
        case 'guard':
        case 'shield':
        case 'protect':
          playShield();
          break;
        case 'buff':
          playBuff();
          break;
        case 'debuff':
          playDebuff();
          break;
        case 'attack':
        case 'hit':
        case 'damage':
          if (isHeroDamage) {
            playBossHit();
          } else {
            playHit();
          }
          break;
        case 'bossHit':
        case 'enemy_attack':
        case 'boss_attack':
          playBossHit();
          break;
        case 'draw':
          playDraw();
          break;
        case 'endTurn':
        case 'end_turn':
          playEndTurn();
          break;
        case 'victory':
        case 'win':
          playWin();
          break;
        case 'defeat':
        case 'lose':
          playLose();
          break;
        default:
          break;
      }
    }
  }

  return {
    isMuted: () => muted,
    setMuted,
    toggleMute,
    startBgm,
    pauseBgm,
    resumeBgm,
    unlock,
    playClick,
    playCard,
    playDraw,
    playHit,
    playBossHit,
    playCounter,
    playBreak,
    playShield,
    playHeal,
    playBuff,
    playDebuff,
    playEndTurn,
    playPing,
    playTarget,
    playWin,
    playLose,
    play,
    playEvents,
  };
}
