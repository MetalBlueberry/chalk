/* Chalk — faint sounds that confirm your input: a clip (belay, quickdraw, rope) and the lowering clicks
 *
 * Audio is lazy and fail-silent: if the files or the AudioContext are
 * unavailable, every call is a no-op and the game keeps working with
 * no sound. Mobile browsers block audio before a user gesture, so the
 * context is resumed on the first pointerdown.
 */
(() => {
  'use strict';

  // A real climb makes hardly any noise, so keep these faint
  const CLIP_VOLUME = 0.15;
  const LOWERING_VOLUME = 0.08;

  const CLIP_FILES = ['sounds/clip-1.mp3', 'sounds/clip-2.mp3', 'sounds/clip-3.mp3'];
  const LOWERING_FILE = 'sounds/belay-clicks.mp3'; // 1.8s, 16 clicks/s, loops cleanly

  let ctx = null;
  const loads = new Map(); // file -> promise of its AudioBuffer, or null
  let lastClip = -1;
  let loweringSrc = null; // looping source while lowering
  let loweringWanted = false; // true between playLowering() and stopLowering()

  function ensureContext() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) ctx = new AC();
    } catch (_) {
      ctx = null;
    }
    return ctx;
  }

  function resume() {
    const audioCtx = ensureContext();
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return audioCtx;
  }

  function load(file) {
    if (!loads.has(file)) {
      loads.set(file, fetch(file)
        .then((res) => (res.ok ? res.arrayBuffer() : null))
        .then((data) => data && ctx.decodeAudioData(data))
        .catch(() => null));
    }
    return loads.get(file);
  }

  function source(buffer, volume) {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    src.connect(gain).connect(ctx.destination);
    return src;
  }

  // A carabiner closing (belay, quickdraw or rope): one of three clicks, never the same twice in a row
  function playClip() {
    try {
      if (!resume()) return;
      let i;
      do { i = Math.floor(Math.random() * CLIP_FILES.length); } while (i === lastClip);
      lastClip = i;
      load(CLIP_FILES[i]).then((buffer) => {
        if (!buffer) return;
        const src = source(buffer, CLIP_VOLUME);
        src.playbackRate.value = 0.95 + Math.random() * 0.1;
        src.start();
      }).catch(() => {});
    } catch (_) {
      // No sound must ever break the game.
    }
  }

  function playLowering() {
    try {
      loweringWanted = true;
      if (!resume() || loweringSrc) return;
      load(LOWERING_FILE).then((buffer) => {
        if (!buffer || !loweringWanted || loweringSrc) return;
        loweringSrc = source(buffer, LOWERING_VOLUME);
        loweringSrc.loop = true;
        loweringSrc.start();
      }).catch(() => {});
    } catch (_) {
      // No sound must ever break the game.
    }
  }

  function stopLowering() {
    loweringWanted = false;
    try {
      loweringSrc?.stop();
    } catch (_) {
      // already stopped
    }
    loweringSrc = null;
  }

  // Browsers block audio until a user gesture, and the game is touch-first
  window.addEventListener('pointerdown', () => {
    try {
      resume();
    } catch (_) {}
  }, { passive: true });

  // The game pauses in a hidden tab, so its sounds must too
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) ctx?.suspend().catch(() => {});
    else if (ctx) resume();
  });

  window.ChalkAudio = { playClip, playLowering, stopLowering };
})();
