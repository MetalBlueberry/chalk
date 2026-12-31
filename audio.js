/* Chalk — faint sounds that confirm your input: a clip, lowering clicks, a heartbeat and your own effort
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
  const EFFORT_VOLUME = 0.2;
  const HEART_VOLUME = 0.15;

  const CLIP_FILES = ['sounds/clip-1.mp3', 'sounds/clip-2.mp3', 'sounds/clip-3.mp3'];
  const LOWERING_FILE = 'sounds/belay-clicks.mp3'; // 1.8s, 16 clicks/s, loops cleanly
  const HEART_FILE = 'sounds/heart-beat.mp3'; // one lub-dub; the game sets the rate
  // The player's own recorded voice, trimmed from his voice notes:
  // 6 takes per effort level, so it never sounds exactly the same twice
  const EFFORT_FILES = {
    1: ['sounds/effort-light-1.mp3', 'sounds/effort-light-2.mp3', 'sounds/effort-light-3.mp3', 'sounds/effort-light-4.mp3', 'sounds/effort-light-5.mp3', 'sounds/effort-light-6.mp3'],
    2: ['sounds/effort-medium-1.mp3', 'sounds/effort-medium-2.mp3', 'sounds/effort-medium-3.mp3', 'sounds/effort-medium-4.mp3', 'sounds/effort-medium-5.mp3', 'sounds/effort-medium-6.mp3'],
    3: ['sounds/effort-hard-1.mp3', 'sounds/effort-hard-2.mp3', 'sounds/effort-hard-3.mp3', 'sounds/effort-hard-4.mp3', 'sounds/effort-hard-5.mp3', 'sounds/effort-hard-6.mp3'],
  };

  let ctx = null;
  const loads = new Map(); // file -> promise of its AudioBuffer, or null
  let lastClip = -1;
  let lastEffort = { 1: -1, 2: -1, 3: -1 }; // last variant played, per level
  let loweringSrc = null; // looping source while lowering
  let loweringWanted = false; // true between playLowering() and stopLowering()
  let heartBpm = 0; // 0 = silent
  let heartTimer = null; // the next beat
  // Voice and effects are switched off separately, and the choice is remembered
  const STORE = 'chalk.sound';
  const on = { voice: true, effects: true };
  try {
    Object.assign(on, JSON.parse(localStorage.getItem(STORE)));
  } catch (_) {
    // no storage: everything stays on
  }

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
        .catch(() => null)
        .then((buffer) => {
          if (!buffer) loads.delete(file); // try again the next time it is wanted
          return buffer;
        }));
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
      if (!on.effects || !resume()) return;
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

  // Human effort: the player's own voice. Level 1 = light (yellow),
  // 2 = medium (red), 3 = hard (close to slipping). One of the level's
  // six takes, never the same twice in a row, with a small random
  // pitch and gain change so it never sounds exactly the same.
  function playEffort(level) {
    try {
      const files = EFFORT_FILES[level];
      if (!on.voice || !files || !resume()) return;
      let i;
      do { i = Math.floor(Math.random() * files.length); } while (i === lastEffort[level]);
      lastEffort[level] = i;
      load(files[i]).then((buffer) => {
        if (!buffer) return;
        const src = source(buffer, EFFORT_VOLUME * (0.85 + Math.random() * 0.15));
        src.playbackRate.value = 0.92 + Math.random() * 0.16;
        src.start();
      }).catch(() => {});
    } catch (_) {
      // No sound must ever break the game.
    }
  }

  function playLowering() {
    try {
      loweringWanted = true;
      if (!on.effects || !resume() || loweringSrc) return;
      load(LOWERING_FILE).then((buffer) => {
        if (!buffer || !on.effects || !loweringWanted || loweringSrc) return;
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

  // Heartbeat: one lub-dub replayed at the rate the game asks for. 0 stops it.
  function beat() {
    heartTimer = setTimeout(beat, 60000 / heartBpm);
    try {
      if (document.hidden || !on.effects || !resume()) return;
      load(HEART_FILE).then((buffer) => {
        if (buffer && heartBpm && on.effects) source(buffer, HEART_VOLUME).start();
      }).catch(() => {});
    } catch (_) {
      // No sound must ever break the game.
    }
  }

  function setHeartRate(bpm) {
    if (bpm === heartBpm) return;
    const beating = heartBpm > 0;
    heartBpm = bpm;
    if (!bpm) clearTimeout(heartTimer);
    else if (!beating) beat(); // a new rate while beating applies from the next beat
  }

  // The settings button in the top bar
  const button = document.getElementById('settingsBtn');
  const menu = document.getElementById('settingsMenu');
  const show = (open) => {
    menu.classList.toggle('hidden', !open);
    button.setAttribute('aria-expanded', String(open));
  };
  button.addEventListener('click', () => show(menu.classList.contains('hidden')));
  window.addEventListener('pointerdown', (e) => {
    if (!menu.contains(e.target) && !button.contains(e.target)) show(false);
  });
  for (const kind of ['voice', 'effects']) {
    const box = document.getElementById(`${kind}Toggle`);
    box.checked = on[kind];
    box.addEventListener('change', () => {
      on[kind] = box.checked;
      try {
        localStorage.setItem(STORE, JSON.stringify(on));
      } catch (_) {
        // not remembered, but still applied
      }
      // The lowering clicks are a loop: cut it, or pick it up again
      if (kind !== 'effects' || !loweringWanted) return;
      if (on.effects) playLowering();
      else {
        stopLowering();
        loweringWanted = true;
      }
    });
  }

  window.ChalkAudio = { playClip, playEffort, playLowering, stopLowering, setHeartRate };
})();
