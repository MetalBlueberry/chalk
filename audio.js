/* Chalk — light brush sounds for grabbing holds and planting feet
 *
 * Hands and feet use different sound sets, and every play varies a little
 * (random variant, random playback rate, slight gain change) so no grab
 * sounds exactly the same twice. The sounds are deliberately subtle:
 * a soft low-passed brush, merely an indication that something happened.
 *
 * Audio is lazy and fail-silent: if the files or the AudioContext are
 * unavailable, every call is a no-op and the game keeps working with
 * no sound. Mobile browsers block audio before a user gesture, so the
 * context is resumed on the first pointerdown.
 */
(() => {
  'use strict';

  const GRAB_FILES = [
    'sounds/grab-brush-1.mp3',
    'sounds/grab-brush-2.mp3',
    'sounds/grab-brush-3.mp3',
    'sounds/grab-brush-4.mp3',
    'sounds/grab-brush-5.mp3',
  ];
  const FOOT_FILES = [
    'sounds/foot-brush-1.mp3',
    'sounds/foot-brush-2.mp3',
  ];
  const CLIP_FILES = [
    'sounds/clip-1.mp3',
    'sounds/clip-2.mp3',
    'sounds/clip-3.mp3',
  ];

  let enabled = true;
  let ctx = null;
  let buffers = null; // { grab: AudioBuffer[], foot: AudioBuffer[], clip: AudioBuffer[] } once loaded
  let loading = null; // in-flight load promise, so files are fetched once
  let lastGrab = -1;
  let lastFoot = -1;
  let lastClip = -1;

  function ensureContext() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch (_) {
      ctx = null;
    }
    return ctx;
  }

  function loadBuffers() {
    if (buffers) return Promise.resolve(buffers);
    if (loading) return loading;
    const audioCtx = ensureContext();
    if (!audioCtx) return Promise.resolve(null);
    loading = (async () => {
      try {
        const decode = async (url) => {
          const res = await fetch(url);
          if (!res.ok) return null;
          return audioCtx.decodeAudioData(await res.arrayBuffer());
        };
        const grab = (await Promise.all(GRAB_FILES.map(decode))).filter(Boolean);
        const foot = (await Promise.all(FOOT_FILES.map(decode))).filter(Boolean);
        const clip = (await Promise.all(CLIP_FILES.map(decode))).filter(Boolean);
        buffers = { grab, foot, clip };
        return buffers;
      } catch (_) {
        return null;
      }
    })();
    return loading;
  }

  // Pick a variant at random, never the same one twice in a row.
  function pick(list, last) {
    if (!list || list.length === 0) return { buffer: null, index: last };
    if (list.length === 1) return { buffer: list[0], index: 0 };
    let i;
    do { i = Math.floor(Math.random() * list.length); } while (i === last);
    return { buffer: list[i], index: i };
  }

  function playGrab(isArm) {
    if (!enabled) return;
    try {
      const audioCtx = ensureContext();
      if (!audioCtx) return;
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      loadBuffers().then((loaded) => {
        if (!loaded || !enabled) return;
        const list = isArm ? loaded.grab : loaded.foot;
        const picked = pick(list, isArm ? lastGrab : lastFoot);
        if (!picked.buffer) return;
        if (isArm) lastGrab = picked.index; else lastFoot = picked.index;
        const src = audioCtx.createBufferSource();
        src.buffer = picked.buffer;
        // Small random variation so a grab never sounds exactly the same.
        src.playbackRate.value = 0.92 + Math.random() * 0.16;
        const gain = audioCtx.createGain();
        gain.gain.value = 0.85 + Math.random() * 0.15;
        src.connect(gain).connect(audioCtx.destination);
        src.start();
      }).catch(() => {});
    } catch (_) {
      // No sound must ever break the game.
    }
  }

  // Belay clip-in: one of the 3 click-only variants, never the same twice
  // in a row, with a small random pitch change. Only a click, no tone.
  function playClip() {
    if (!enabled) return;
    try {
      const audioCtx = ensureContext();
      if (!audioCtx) return;
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      loadBuffers().then((loaded) => {
        if (!loaded || !enabled) return;
        const picked = pick(loaded.clip, lastClip);
        if (!picked.buffer) return;
        lastClip = picked.index;
        const src = audioCtx.createBufferSource();
        src.buffer = picked.buffer;
        src.playbackRate.value = 0.95 + Math.random() * 0.10;
        const gain = audioCtx.createGain();
        gain.gain.value = 0.9;
        src.connect(gain).connect(audioCtx.destination);
        src.start();
      }).catch(() => {});
    } catch (_) {
      // No sound must ever break the game.
    }
  }

  function setEnabled(value) {
    enabled = !!value;
  }

  // Resume the context on the first touch/click: browsers block audio
  // until a user gesture, and the game is touch-first.
  window.addEventListener('pointerdown', () => {
    try {
      const audioCtx = ensureContext();
      if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    } catch (_) {}
  }, { passive: true });

  window.ChalkAudio = { playGrab, playClip, setEnabled };
})();
