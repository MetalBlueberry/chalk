/* Chalk — faint sounds that confirm your input: a clip, lowering clicks, a heartbeat and your own effort.
 * And the same ones from somebody else in the gym, from the side they are on and fainter the further away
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

  function source(buffer, volume, to = ctx.destination) {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    src.connect(gain).connect(to);
    return src;
  }

  // The sounds of one climber. ready: whether there can be sound now. out: where it goes
  function climber(ready, out) {
    let lastClip = -1;
    let lastEffort = { 1: -1, 2: -1, 3: -1 }; // last variant played, per level
    let loweringSrc = null; // looping source while lowering
    let loweringWanted = false; // true between playLowering() and stopLowering()

    // A carabiner closing (belay, quickdraw or rope): one of three clicks, never the same twice in a row
    function playClip() {
      try {
        if (!on.effects || !ready()) return;
        let i;
        do { i = Math.floor(Math.random() * CLIP_FILES.length); } while (i === lastClip);
        lastClip = i;
        load(CLIP_FILES[i]).then((buffer) => {
          if (!buffer) return;
          const src = source(buffer, CLIP_VOLUME, out());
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
        if (!on.voice || !files || !ready()) return;
        let i;
        do { i = Math.floor(Math.random() * files.length); } while (i === lastEffort[level]);
        lastEffort[level] = i;
        load(files[i]).then((buffer) => {
          if (!buffer) return;
          const src = source(buffer, EFFORT_VOLUME * (0.85 + Math.random() * 0.15), out());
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
        if (!on.effects || !ready() || loweringSrc) return;
        load(LOWERING_FILE).then((buffer) => {
          if (!buffer || !on.effects || !loweringWanted || loweringSrc) return;
          loweringSrc = source(buffer, LOWERING_VOLUME, out());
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

    // The lowering clicks are a loop: when the effects go off or on, cut it, or pick it up again
    function effectsChanged() {
      if (!loweringWanted) return;
      if (on.effects) playLowering();
      else {
        stopLowering();
        loweringWanted = true;
      }
    }

    return { playClip, playEffort, playLowering, stopLowering, effectsChanged };
  }

  const you = climber(resume, () => ctx.destination);

  // Somebody else in the gym. What they sound like follows them while it sounds
  const SILENT = 3; // this many screens away they are not heard
  const place = { volume: 0, pan: 0 };
  let bus = null; // { gain, pan }
  const ease = (param, to) => param.setTargetAtTime(to, ctx.currentTime, 0.05);
  function farOut() {
    if (!bus) {
      bus = { gain: ctx.createGain(), pan: ctx.createStereoPanner?.() };
      bus.gain.gain.value = place.volume;
      if (bus.pan) {
        bus.pan.pan.value = place.pan;
        bus.gain.connect(bus.pan).connect(ctx.destination);
      } else bus.gain.connect(ctx.destination); // an old browser: no sides
    }
    return bus.gain;
  }
  // They never wake the sound up: before your first touch it would all pile up and sound at once
  const far = climber(() => ctx?.state === 'running', farOut);
  // aside: how many screens to your right (or left, negative) they are. away: how many in all
  function putFar(aside, away) {
    place.volume = Math.max(0, 1 - away / SILENT) ** 2;
    place.pan = Math.max(-1, Math.min(1, aside));
    if (!bus) return;
    ease(bus.gain.gain, place.volume);
    if (bus.pan) ease(bus.pan.pan, place.pan);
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
      if (kind === 'effects') for (const who of [you, far]) who.effectsChanged();
    });
  }

  window.ChalkAudio = { ...you, setHeartRate, far, putFar };
})();
