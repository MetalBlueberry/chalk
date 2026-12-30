/* Chalk — recorded climbs: the proof that a route can be done, and "show me how".
 * A climb is where the climber was, twenty times a second, in its own map's coordinates, plus the holds it used.
 * It counts only for the map it was recorded on: each recording carries a hash of that map, and if the map
 * changes the recording is refused and removed. Older recordings, made before the hash existed, have none
 * and still count while the holds they used are unchanged.
 */
(function (global) {
  'use strict';

  const KEY = 'chalk.climbs';
  const FPS = 20;
  const MAX = 12000;              // ten minutes of movement
  const WIDTH = 16;               // numbers per frame: hips, tilt, four limbs, belayer, four stresses
  const XS = [0, 3, 5, 7, 9, 11]; // which of them are x positions
  const MOVES = 12;               // stresses alone do not make a new frame

  // ---------------------------------------------------------------------------
  // What a climb is checked against
  // ---------------------------------------------------------------------------
  const sign = (h) => [h.x, h.y, h.kind || '', h.big ? 1 : 0, h.dir || 0, h.both ? 1 : 0];
  const near = (a, b) => Math.abs(a - b) < 0.015;
  const fits = (s, h) => {
    const t = sign(h);
    return near(s[0], t[0]) && near(s[1], t[1]) && s.every((v, i) => i < 2 || v === t[i]);
  };
  const finishes = (map) => map.holds.filter((h) => h.type === 'finish');
  const proves = (climb, map) =>
    finishes(map).some((h) => fits(climb.finish, h)) && climb.holds.every((s) => map.holds.some((h) => fits(s, h)));
  // A recording made on one map counts only for that same map: its mapHash must match the map now.
  // One made before hashes existed has no mapHash and falls back to the per-hold check above.
  const hashOf = (map) => global.ChalkLevel?.mapHash?.(map);
  const stale = (climb, map) => {
    const hash = hashOf(map);
    return typeof climb.mapHash === 'string' && hash !== undefined && hash !== climb.mapHash;
  };
  const valid = (climb, map) => !stale(climb, map) && proves(climb, map);
  // Least effort first, then quickest. Older climbs did not note their effort, so they come last
  const effortOf = (c) => (Number.isFinite(c.effort) ? c.effort : Infinity);
  const better = (a, b) => effortOf(a) - effortOf(b) || a.time - b.time;
  const proofOf = (map, finish, climbs) => climbs
    .filter((c) => fits(c.finish, finish) && valid(c, map))
    .sort(better)[0];

  // How far playback may stray from what happened, per number: tilt, belayer, positions, stresses
  const slack = (j) => (j === 2 ? 3 : j === 11 ? 10 : j < MOVES ? 2 : 15);

  // Keeps only the moments where a value changes course: [frames since the last one, change, ...]
  function corners(values, tol) {
    const keys = [0, values[0]];
    let from = 0;
    const straight = (to) => {
      for (let i = from + 1; i < to; i++) {
        if (Math.abs(values[from] + (values[to] - values[from]) * (i - from) / (to - from) - values[i]) > tol) return false;
      }
      return true;
    };
    while (from < values.length - 1) {
      let to = from + 1;
      while (to < values.length - 1 && to - from < 200 && straight(to + 1)) to++;
      keys.push(to - from, values[to] - values[from]);
      from = to;
    }
    return keys;
  }

  // To travel, a climb keeps those corners instead of every frame, which makes links far shorter
  function slim(climb) {
    const all = [];
    for (let i = 0; i < climb.frames.length; i += WIDTH) {
      const before = all[all.length - 1];
      all.push(climb.frames.slice(i, i + WIDTH).map((v, j) => (before ? before[j] + v : v)));
    }
    const { frames, ...rest } = climb;
    return { ...rest, keys: all[0].map((_, j) => corners(all.map((f) => f[j]), slack(j))) };
  }

  // Back to every frame, filling in the movement between the corners
  function unslim(climb) {
    if (climb && climb.cols && Array.isArray(climb.frames)) { // the first packed form
      const { cols, ...rest } = climb;
      const n = climb.frames.length / WIDTH;
      return { ...rest, frames: climb.frames.map((_, k) => climb.frames[(k % WIDTH) * n + Math.floor(k / WIDTH)]) };
    }
    if (!climb || !Array.isArray(climb.keys) || climb.keys.length !== WIDTH) return climb;
    const channels = climb.keys.map((keys) => {
      if (!Array.isArray(keys)) return [];
      const out = [keys[1]];
      let v = keys[1];
      for (let i = 2; i < keys.length; i += 2) {
        const span = keys[i];
        if (!(Number.isInteger(span) && span > 0 && out.length + span <= MAX)) return [];
        const next = v + keys[i + 1];
        for (let k = 1; k <= span; k++) out.push(Math.round(v + (next - v) * k / span));
        v = next;
      }
      return out;
    });
    const n = channels[0].length;
    if (!channels.every((c) => c.length === n)) return null;
    const frames = [];
    for (let i = 0; i < n; i++) for (const c of channels) frames.push(c[i] - (i ? c[i - 1] : 0));
    const { keys, ...rest } = climb;
    return { ...rest, frames };
  }

  // Climbs come in from files and links, so nothing about them is taken on trust
  function clean(list) {
    const numbers = (a) => Array.isArray(a) && a.every(Number.isFinite);
    return (Array.isArray(list) ? list : []).slice(0, 200).map(unslim)
      // mapHash is optional; a non-string one is dropped, leaving the climb to the old per-hold check
      .map((c) => { if (c && c.mapHash !== undefined && typeof c.mapHash !== 'string') delete c.mapHash; return c; })
      .filter((c) => c && typeof c.id === 'string' &&
      c.id.length <= 40 && Number.isFinite(c.time) && Array.isArray(c.finish) && Array.isArray(c.holds) &&
      c.holds.every(Array.isArray) && numbers(c.frames) && c.frames.length && c.frames.length % WIDTH === 0 &&
      c.frames.length <= MAX * WIDTH && Array.isArray(c.gear) &&
      c.gear.every((g) => Array.isArray(g) && Number.isInteger(g[0]) && g[1]));
  }

  let saved = [];
  try { saved = clean(JSON.parse(global.localStorage.getItem(KEY))); } catch (_) { /* none yet */ }
  function persist() {
    try {
      global.localStorage.setItem(KEY, JSON.stringify(saved));
      return true;
    } catch (_) { return false; }
  }

  // The climbs that come with the game are held apart from yours, so an update replaces them cleanly
  const SHIPPED = 'chalk.shipped';
  let shipped = [];
  try { shipped = clean(JSON.parse(global.localStorage.getItem(SHIPPED))); } catch (_) { /* none yet */ }
  const isShipped = (climb) => shipped.some((s) => s.id === climb.id);
  function ship(list) {
    shipped = clean(list);
    // Your own copy of one of these may be from before effort was noted: take the estimate shipped with it
    for (const climb of saved) {
      const same = shipped.find((s) => s.id === climb.id);
      if (same && !Number.isFinite(climb.effort) && Number.isFinite(same.effort)) {
        Object.assign(climb, { effort: same.effort, guess: true });
        persist();
      }
    }
    try { global.localStorage.setItem(SHIPPED, JSON.stringify(list)); } catch (_) { /* keep them in memory */ }
  }
  // Every climb there is on this device, each once
  const known = () => [...saved, ...shipped.filter((s) => !saved.some((c) => c.id === s.id))];

  // Adds the climbs that came with a map
  function absorb(list) {
    const fresh = clean(list).filter((c) => !known().some((s) => s.id === c.id));
    if (!fresh.length) return;
    saved.push(...fresh);
    persist();
  }

  // How it was climbed, from the gear it used
  const style = (c) => (c.gear.some((g) => g[1].tied) ? 'rope' : c.gear.some((g) => g[1].hooked) ? 'auto belay' : 'no rope');
  // When it was recorded. Older climbs only have the time their id starts with
  const when = (c) => new Date(Number.isFinite(c.date) ? c.date : parseInt(c.id.slice(0, 8), 36))
    .toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });

  // What goes along with a map when it is shared: the least tiring climb of each route, on rope and without
  function proof(map, extra = []) {
    const all = [...known(), ...clean(extra)];
    const kinds = [all.filter((c) => style(c) === 'rope'), all.filter((c) => style(c) !== 'rope')];
    return [...new Set(finishes(map).flatMap((h) => kinds.map((climbs) => proofOf(map, h, climbs))).filter(Boolean))];
  }

  function status(map, extra = []) {
    const all = [...known(), ...clean(extra)];
    return { total: finishes(map).length, done: finishes(map).filter((h) => proofOf(map, h, all)).length };
  }

  // '' when every route has been climbed
  function warning(map, extra) {
    const { total, done } = status(map, extra);
    if (!total) return 'This map has no finish hold, so nobody can prove it can be climbed.';
    if (done === total) return '';
    if (!done) return 'Nobody has made it to the top of this map yet. It may be impossible.';
    return `Nobody has made it to the top of ${total - done} of its ${total} routes yet. Those may be impossible.`;
  }

  // ---------------------------------------------------------------------------
  // Recording
  // ---------------------------------------------------------------------------
  let take = null;   // the attempt under way
  let pending = [];  // topped, waiting to be saved
  let elapsed = 0;

  // Quickdraws or a clipped rope on the wall
  const hasDraws = ({ gear }) => gear.placed.length + gear.clipped.length > 0;

  // Only an attempt seen from the mat proves anything
  const fresh = (now) => ({ state: now.state, rope: now.rope, frames: [], holds: new Set(), reached: new Map(), up: false, void: !now.grounded, dirty: hasDraws(now) });

  // The attempt is over: offer each finish it reached
  function close() {
    if (take && !take.void) {
      if (!take.dirty) for (const top of take.reached.values()) keep(take, top);
      else if (take.reached.size && !pending.length) {
        showPrompt('Not recorded: quickdraws were already up. Restart or remove them first.', false);
      }
    }
    take = null;
  }

  // An attempt runs from grabbing the cord, the rope or a first hold until you are back on the mat
  function record(dt) {
    const game = global.ChalkGame;
    const now = game.sample();
    if (!now) return close();
    if (take && (take.state !== now.state || take.rope !== now.rope)) close();
    const { gear: g, grounded } = now;
    const engaged = !grounded || now.hands.length || g.hooked || g.cord || g.carry || g.tied ||
      g.draws.some(Boolean) || hasDraws(now);
    if (!take) {
      if (!engaged) return;
      take = fresh(now);
    } else if (!engaged && !take.up) {
      take = null; // put it back without leaving the mat
      return;
    }
    // Cleaned off the wall before leaving the mat: the attempt starts from here
    if (take.dirty && !take.up && !hasDraws(now)) Object.assign(take, { dirty: false, frames: [] });
    if (!grounded) take.up = true;
    const landed = take.up && grounded;

    for (const h of now.holds) take.holds.add(h);
    const topped = now.hands.filter((h) => h.type === 'finish' && !take.reached.has(h.id));
    for (const hold of topped) {
      take.reached.set(hold.id, { hold, time: now.time, effort: now.effort, shift: global.ChalkMaps.shiftAt(hold.x) });
    }

    elapsed += dt;
    if (elapsed >= 1 / FPS || topped.length || landed) {
      elapsed = 0;
      const gear = JSON.stringify(g);
      const last = take.frames[take.frames.length - 1];
      // Standing still is not recorded, so the playback has no thinking pauses
      if (!last || topped.length || last.gear !== gear || now.frame.some((v, i) => i < MOVES && v !== last.f[i])) {
        take.frames.push({ f: now.frame, gear });
        if (take.frames.length > MAX) take.void = true; // too long to keep
      }
    }
    if (landed) close();
  }

  // Turns the attempt so far into a climb of the map the finish is on
  function keep(attempt, { hold, time, effort, shift }) {
    const local = (x) => Math.round((x - shift) * 100) / 100;
    const holdSign = (h) => sign({ ...h, x: local(h.x) });
    const move = (p) => p && [local(p[0]), ...p.slice(1)];
    const frames = [];
    const gear = [];
    let before = null;
    let was = '';
    attempt.frames.forEach(({ f, gear: g }, i) => {
      const own = f.map((v, j) => (XS.includes(j) ? v - Math.round(shift * 100) : v));
      frames.push(...own.map((v, j) => (before ? v - before[j] : v))); // only what changed, so it packs small
      before = own;
      if (g === was) return;
      was = g;
      const s = JSON.parse(g);
      gear.push([i, {
        ...s,
        hooked: move(s.hooked),
        cord: s.cord && [s.cord[0], local(s.cord[1]), s.cord[2]],
        placed: s.placed.map(move),
        clipped: s.clipped.map(move),
      }]);
    });
    pending.push({
      id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`,
      date: Date.now(),
      // The map this was recorded on: if the map changes, this recording is refused and removed
      mapHash: hashOf(global.ChalkMaps.mapAt(hold.x)),
      rope: attempt.rope,
      fps: FPS,
      time: Math.round(time * 10) / 10,
      effort: Math.round(effort),
      finish: holdSign(hold),
      holds: [...attempt.holds].map(holdSign),
      gear,
      frames,
    });
    showPrompt(`Topped in ${time.toFixed(1)}s, effort ${Math.round(effort)}. Save this climb?`, true);
  }

  // The little prompt after a climb
  function showPrompt(text, canSave) {
    $('saveText').textContent = text;
    $('saveYesBtn').classList.toggle('hidden', !canSave);
    $('savePrompt').classList.remove('hidden');
    placePrompt();
  }

  // While the end-of-climb dialog is up, the prompt is part of it; otherwise it floats over the wall
  function placePrompt() {
    const overlay = $('endOverlay');
    const prompt = $('savePrompt');
    const inside = !overlay.classList.contains('hidden');
    if (inside) overlay.querySelector('.overlay-card').insertBefore(prompt, $('playAgainBtn'));
    else $('phoneFrame').append(prompt);
    prompt.classList.toggle('inside', inside);
  }

  // ---------------------------------------------------------------------------
  // Playback
  // ---------------------------------------------------------------------------
  let show = null;

  function watch(climb) {
    const game = global.ChalkGame;
    const M = global.ChalkMaps;
    // Made on an earlier version of this map: it cannot be replayed. Yours is removed;
    // one that came with the game is only refused, never deleted.
    if (stale(climb, M.mapAt(game.x))) {
      if (!isShipped(climb)) {
        saved = saved.filter((c) => c.id !== climb.id);
        persist();
        global.alert('This recording was made on an earlier version of this map, so it can\u2019t be replayed. It has been removed.');
      } else {
        global.alert('This recording was made on an earlier version of this map, so it can\u2019t be replayed.');
      }
      return;
    }
    const shift = M.shiftAt(game.x);
    const frames = [];
    for (let i = 0; i < climb.frames.length; i += WIDTH) {
      const before = frames[frames.length - 1];
      frames.push(climb.frames.slice(i, i + WIDTH).map((v, j) => (before ? before[j] + v : v)));
    }
    const off = Math.round(shift * 100);
    for (const f of frames) for (const j of XS) f[j] += off;
    const at = (p) => p && [p[0] + shift, ...p.slice(1)];
    const gear = climb.gear.map(([i, g]) => [i, {
      ...g,
      hooked: at(g.hooked),
      cord: g.cord && [g.cord[0], g.cord[1] + shift, g.cord[2]],
      placed: (g.placed || []).map(at),
      clipped: (g.clipped || []).map(at),
    }]);
    show = { frames, gear, fps: [5, 10, 20].includes(climb.fps) ? climb.fps : 10, t: 0, rest: 0, speed: 1, paused: false };
    game.watch(style(climb) === 'rope', frames[0][0] / 100);
    document.body.classList.add('watching');
    $('showBar').classList.remove('hidden');
    $('showPauseBtn').textContent = '❚❚';
    $('showSpeedBtn').textContent = '1×';
    play(0);
  }

  function play(dt) {
    if (!show) return;
    const last = show.frames.length - 1;
    if (!show.paused) show.t = Math.min(last, show.t + dt * show.fps * show.speed);
    let again = false;
    if (show.t >= last && (show.rest += dt) > 2) { show.t = 0; show.rest = 0; again = true; } // and once more
    const seconds = (show.t - (show.was || 0)) / show.fps; // of the climb; negative on starting over
    show.was = show.t;
    const i = Math.floor(show.t);
    const a = show.frames[i];
    const b = show.frames[Math.min(last, i + 1)];
    const frame = a.map((v, j) => (v + (b[j] - v) * (show.t - i)) / 100);
    const gear = show.gear.filter(([from]) => from <= i).pop();
    // Where the climber is about to be, so whoever watches can stay out of the way
    const xs = show.frames.slice(i, i + show.fps * 3).flatMap((f) => [0, 3, 5, 7, 9].map((j) => f[j] / 100));
    const ahead = { lo: Math.min(...xs), hi: Math.max(...xs) };
    // No sound while paused, or for the jump back to the start
    global.ChalkGame.pose(frame, gear && gear[1], dt, dt > 0 && !show.paused && !again, ahead, seconds);
  }

  function stop() {
    if (!show) return;
    show = null;
    global.ChalkGame.unwatch();
    document.body.classList.remove('watching');
    $('showBar').classList.add('hidden');
  }

  // ---------------------------------------------------------------------------
  // The screen
  // ---------------------------------------------------------------------------
  const $ = (id) => document.getElementById(id);

  // "First Steps · 3" if there is a label under the route, else its colour
  function routeName(map, finish) {
    const label = map.labels
      .filter((l) => Math.abs(l.x - finish.x) < 1.2)
      .sort((a, b) => Math.abs(a.x - finish.x) - Math.abs(b.x - finish.x) || a.y - b.y)[0];
    return label ? label.text : `The ${finish.color} route`;
  }

  // The climbs of the map you are standing on
  function ask() {
    const map = global.ChalkMaps.mapAt(global.ChalkGame.x);
    // Recordings of an earlier version of this map are not offered: yours are removed here,
    // the game's own are only left out (watch() refuses them with a message if reached directly)
    const gone = known().filter((c) => stale(c, map) && !isShipped(c));
    if (gone.length) {
      saved = saved.filter((c) => !gone.includes(c));
      persist();
    }
    const rows = [];
    const carried = proof(map); // what goes along when this map is shared
    for (const finish of finishes(map)) {
      const climbs = known().filter((c) => fits(c.finish, finish) && valid(c, map)).sort(better);
      const title = document.createElement('h3');
      title.textContent = routeName(map, finish);
      rows.push(title);
      if (!climbs.length) {
        const none = document.createElement('p');
        none.textContent = '“No idea. Nobody has made it yet.”';
        rows.push(none);
      }
      // The bests first: the ones that took least effort, which are what the map is shared with
      const best = climbs.filter((c) => carried.includes(c));
      const others = climbs.filter((c) => !carried.includes(c));
      const heading = (text) => Object.assign(document.createElement('h4'), { textContent: text });
      for (const climb of [...best, ...others]) {
        if (climb === best[0]) rows.push(heading('★ Best · shared with the map'));
        if (climb === others[0]) rows.push(heading('Other recordings'));
        const row = document.createElement('div');
        row.className = 'map-row';
        const go = document.createElement('button');
        go.type = 'button';
        go.className = 'map-name';
        // ~ marks an effort estimated afterwards from the recording
        const effort = Number.isFinite(climb.effort) ? `${climb.guess ? '~' : ''}${climb.effort}` : '—';
        go.textContent = `▶ effort ${effort} · ${climb.time}s · ${style(climb)}`;
        go.append(Object.assign(document.createElement('small'), { textContent: [
          when(climb),
          isShipped(climb) ? 'comes with the game' : 'yours',
        ].join(' · ') }));
        go.addEventListener('click', () => {
          $('howOverlay').classList.add('hidden');
          watch(climb);
        });
        const share = document.createElement('button');
        share.type = 'button';
        share.textContent = '🔗';
        share.setAttribute('aria-label', 'Share the map with this climb');
        share.addEventListener('click', () => global.ChalkMaps.share(global.ChalkGame.x, climb));
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.textContent = '✕';
        remove.setAttribute('aria-label', 'Delete this climb');
        remove.addEventListener('click', () => {
          if (!global.confirm('Delete this climb?')) return;
          saved = saved.filter((c) => c !== climb);
          persist();
          ask();
        });
        row.append(go, share);
        if (!isShipped(climb)) row.append(remove); // the game's own cannot be deleted
        rows.push(row);
      }
    }
    if (!rows.length) rows.push(Object.assign(document.createElement('p'), { textContent: 'This map has no finish hold.' }));
    $('howList').replaceChildren(...rows);
    $('howOverlay').classList.remove('hidden');
  }

  function start() {
    new MutationObserver(placePrompt).observe($('endOverlay'), { attributes: true, attributeFilter: ['class'] });
    const closePrompt = () => {
      pending = [];
      $('savePrompt').classList.add('hidden');
    };
    $('saveYesBtn').addEventListener('click', () => {
      saved.push(...pending);
      if (!persist()) global.alert('There is no room left to save it. Delete some old climbs.');
      closePrompt();
    });
    $('saveNoBtn').addEventListener('click', closePrompt);
    $('howBtn').addEventListener('click', ask);
    $('howCloseBtn').addEventListener('click', () => $('howOverlay').classList.add('hidden'));
    $('showPauseBtn').addEventListener('click', () => {
      show.paused = !show.paused;
      $('showPauseBtn').textContent = show.paused ? '▶' : '❚❚';
    });
    $('showSpeedBtn').addEventListener('click', () => {
      show.speed = show.speed === 1 ? 2 : show.speed === 2 ? 4 : 1;
      $('showSpeedBtn').textContent = `${show.speed}×`;
    });
    $('showStopBtn').addEventListener('click', stop);
  }

  global.ChalkClimbs = { start, record, play, stop, watch, absorb, ship, isShipped, proof, status, warning, clean, slim };
})(window);
