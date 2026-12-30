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
  const HEART_FILE = 'sounds/heart-beat.mp3'; // one lub-dub; the code sets the rate

  let enabled = true;
  let ctx = null;
  let buffers = null; // { grab: AudioBuffer[], foot: AudioBuffer[] } once loaded
  let loading = null; // in-flight load promise, so files are fetched once
  let lastGrab = -1;
  let lastFoot = -1;

  // Heartbeat: one lub-dub sample, replayed at the rate the game asks for.
  let heartBuffer = null; // decoded heart-beat buffer, once loaded
  let heartLoading = null; // in-flight load promise, so the file is fetched once
  let heartBpm = 0; // 0 = silent
  let heartTimer = null; // setTimeout id for the next beat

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
        buffers = { grab, foot };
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

  function setEnabled(value) {
    enabled = !!value;
    if (!enabled) stopHeart();
  }

  // Heartbeat that quickens as limbs tire. bpm 0 (or null) stops it.
  // The rate updates live: changing bpm re-times the next beat.
  function loadHeart() {
    if (heartBuffer) return Promise.resolve(heartBuffer);
    if (heartLoading) return heartLoading;
    const audioCtx = ensureContext();
    if (!audioCtx) return Promise.resolve(null);
    heartLoading = (async () => {
      try {
        const res = await fetch(HEART_FILE);
        if (!res.ok) return null;
        heartBuffer = await audioCtx.decodeAudioData(await res.arrayBuffer());
        return heartBuffer;
      } catch (_) {
        return null;
      }
    })();
    return heartLoading;
  }

  function playHeartBeat() {
    heartTimer = null;
    if (!enabled || !heartBpm) return;
    try {
      const audioCtx = ensureContext();
      if (!audioCtx) {
        // No context yet (no user gesture): keep the beat going so it
        // starts once audio is allowed, instead of dying silently.
        if (heartBpm) heartTimer = setTimeout(playHeartBeat, 60000 / heartBpm);
        return;
      }
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      loadHeart().then((buffer) => {
        if (!buffer || !enabled || !heartBpm) return;
        try {
          const src = audioCtx.createBufferSource();
          src.buffer = buffer;
          const gain = audioCtx.createGain();
          gain.gain.value = 0.9;
          src.connect(gain).connect(audioCtx.destination);
          src.start();
        } catch (_) {
          // A failed beat must never break the game.
        }
      }).catch(() => {});
    } catch (_) {
      // No sound must ever break the game.
    }
    // Schedule the next beat at the current rate, so a rate change
    // takes effect from the next beat onwards.
    if (heartBpm) heartTimer = setTimeout(playHeartBeat, 60000 / heartBpm);
  }

  function setHeartRate(bpm) {
    const next = Math.max(0, Number(bpm) || 0);
    if (next === heartBpm) return;
    heartBpm = next;
    if (heartTimer) { clearTimeout(heartTimer); heartTimer = null; }
    if (!heartBpm || !enabled) return;
    // First beat now, so the heart answers at once when tiredness rises.
    playHeartBeat();
  }

  function stopHeart() {
    heartBpm = 0;
    if (heartTimer) { clearTimeout(heartTimer); heartTimer = null; }
  }

  // Resume the context on the first touch/click: browsers block audio
  // until a user gesture, and the game is touch-first.
  window.addEventListener('pointerdown', () => {
    try {
      const audioCtx = ensureContext();
      if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    } catch (_) {}
  }, { passive: true });

  window.ChalkAudio = { playGrab, setHeartRate, stopHeart, setEnabled };
})();
