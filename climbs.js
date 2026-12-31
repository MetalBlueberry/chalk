/* Chalk — recorded climbs: the proof that a route can be done, and "show me how".
 * A climb is where the climber was, twenty times a second, in its own map's coordinates.
 * It carries the hash of the map it was made on, and counts for that map only: change the map and it is over.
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
  const { mapHash, ends: finishes } = global.ChalkLevel;
  const near = (a, b) => Math.abs(a - b) < 0.015;
  const fits = (s, h) => {
    const t = sign(h);
    return near(s[0], t[0]) && near(s[1], t[1]) && s.every((v, i) => i < 2 || v === t[i]);
  };
  const proves = (climb, map) => climb.map === mapHash(map);
  // Least effort first, then quickest. Older climbs did not note their effort, so they come last
  const effortOf = (c) => (Number.isFinite(c.effort) ? c.effort : Infinity);
  // And people before the bot
  const better = (a, b) => (a.bot ? 1 : 0) - (b.bot ? 1 : 0) || effortOf(a) - effortOf(b) || a.time - b.time;
  const proofOf = (map, finish, climbs) => climbs
    .filter((c) => fits(c.finish, finish) && proves(c, map))
    .sort(better)[0];

  // Climbs from before maps had a hash: each goes to the first of these maps that has all it touched
  function adopt(maps, climbs = saved) {
    const old = climbs.filter((c) => !c.map && c.holds);
    for (const climb of old) {
      const at = (p) => (o) => near(p[0], o.x) && near(p[1], o.y);
      const gear = climb.gear.flatMap(([, g]) => [g.hooked, ...(g.placed || []), ...(g.clipped || [])]).filter(Boolean);
      const home = maps.find((m) => [climb.finish, ...climb.holds].every((s) => m.holds.some((h) => fits(s, h))) &&
        gear.every((p) => [...m.belays, ...m.bolts, ...m.anchors].some(at(p))));
      if (home) climb.map = mapHash(home);
    }
    if (old.some((c) => c.map)) persist();
  }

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

  const cornersOf = new WeakMap(); // kept as they came, so saving again and again never wears a climb down

  // To travel or be saved, a climb keeps those corners instead of every frame, which makes links far shorter
  function slim(climb) {
    const known = cornersOf.get(climb);
    if (known) {
      const { frames, ...rest } = climb;
      return { ...rest, keys: known };
    }
    const all = [];
    for (let i = 0; i < climb.frames.length; i += WIDTH) {
      const before = all[all.length - 1];
      all.push(climb.frames.slice(i, i + WIDTH).map((v, j) => (before ? before[j] + v : v)));
    }
    const keys = all[0].map((_, j) => corners(all.map((f) => f[j]), slack(j)));
    cornersOf.set(climb, keys);
    const { frames, ...rest } = climb;
    return { ...rest, keys };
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
    const whole = { ...rest, frames };
    cornersOf.set(whole, keys);
    return whole;
  }

  // Climbs come in from files and links, so nothing about them is taken on trust
  function clean(list, most = 200) {
    const numbers = (a) => Array.isArray(a) && a.every(Number.isFinite);
    return (Array.isArray(list) ? list : []).slice(0, most).map(unslim).filter((c) => c && typeof c.id === 'string' &&
      c.id.length <= 40 && Number.isFinite(c.time) && Array.isArray(c.finish) &&
      (!c.holds || (Array.isArray(c.holds) && c.holds.every(Array.isArray))) && numbers(c.frames) && c.frames.length && c.frames.length % WIDTH === 0 &&
      c.frames.length <= MAX * WIDTH && Array.isArray(c.gear) &&
      c.gear.every((g) => Array.isArray(g) && Number.isInteger(g[0]) && g[1]));
  }

  let saved = [];
  try { saved = clean(JSON.parse(global.localStorage.getItem(KEY)), Infinity); } catch (_) { /* none yet */ }
  let stored = true; // whether all of them made it into the browser's storage
  function persist() {
    try {
      global.localStorage.setItem(KEY, JSON.stringify(saved.map(slim)));
      stored = true;
    } catch (_) { stored = false; }
    return stored;
  }

  // The climbs that come inside the built-in maps are held apart from yours, so an update replaces them cleanly
  let shipped = [];
  try { global.localStorage.removeItem('chalk.shipped'); } catch (_) { /* where they were kept before that */ }
  const isShipped = (climb) => shipped.some((s) => s.id === climb.id);
  function ship(list) {
    shipped = clean(list);
  }
  // Every climb there is on this device, each once
  const known = () => [...shipped, ...saved.filter((c) => !isShipped(c))];

  // Adds the climbs that came with a map. Somebody else's proof: it does not mean you have climbed it.
  // Says whether they are safely stored
  function absorb(list) {
    const fresh = clean(list).filter((c) => !known().some((s) => s.id === c.id));
    if (!fresh.length) return stored;
    for (const climb of fresh) climb.theirs = true;
    saved.push(...fresh);
    return persist();
  }

  const isMine = (climb) => saved.some((c) => c.id === climb.id && !c.theirs && !c.bot);
  const has = (id) => known().some((c) => c.id === id);
  // Keeps a climb of the bot. It shows the route can be done, but it is not one of yours
  function add(climb) {
    const [whole] = clean([{ ...climb, bot: true }]);
    if (!whole || has(whole.id)) return null;
    saved.push(whole);
    if (!persist()) global.alert('There is no room left to save it. Delete some old climbs.');
    return whole;
  }
  // How many of a map's routes you have climbed yourself, with the recording to show for it
  function progress(map) {
    const mine = saved.filter((c) => !c.theirs && !c.bot && proves(c, map));
    const tops = finishes(map);
    return { total: tops.length, done: tops.filter((h) => mine.some((c) => fits(c.finish, h))).length };
  }

  // The climbs only this device keeps that count for a map, and throwing some away
  const yours = (map) => saved.filter((c) => !isShipped(c) && proves(c, map));
  function forget(climbs) {
    saved = saved.filter((c) => !climbs.includes(c));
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
    if (done === total) return ''; // also a wall with no finish: there is nothing to prove
    if (!done) return 'Nobody has made it to the top of this map yet. It may be impossible.';
    return `Nobody has made it to the top of ${total - done} of its ${total} routes yet. Those may be impossible.`;
  }

  // ---------------------------------------------------------------------------
  // Recording
  // ---------------------------------------------------------------------------
  let tape = null;   // the movement of the go under way: { frames, void }
  let latest = null; // the last there was, also once it proves nothing
  let pending = [];  // topped, waiting to be saved
  let elapsed = 0;

  // Films the go under way. The game says when it starts, what it reached and when it is over
  function record(dt) {
    const now = global.ChalkGame.sample();
    if (!now) { // a deadly fall, or editing: this go proves nothing
      tape = null;
      return;
    }
    if (now.sent) return;
    if (!tape) tape = { frames: [], void: now.started }; // only a go filmed from the mat proves anything
    elapsed += dt;
    if (elapsed < 1 / FPS) return;
    elapsed %= 1 / FPS; // the rest counts for the next one, or it films fewer than FPS and plays back too fast
    // Tying in, clipping in or hanging a first quickdraw from the mat is part of it. Standing about is not
    if (!now.started && (now.idle || now.leftover)) tape = { frames: [], void: false };
    latest = tape;
    film(tape, now);
  }

  // The go up to here as a climb to watch, though it proves nothing: where the bot got stuck
  function soFar(hold) {
    if (!latest?.frames.length) return null;
    const { level, practice: { state } } = global.ChalkGame;
    return slim(pack(latest.frames, level.rope, { hold, time: state.elapsedTime, effort: state.effort }));
  }

  function film(reel, now) {
    if (reel.frames.length > MAX) return;
    const gear = JSON.stringify(now.gear);
    const last = reel.frames[reel.frames.length - 1];
    // Standing still is not recorded, so the playback has no thinking pauses
    if (last && last.gear === gear && !now.frame.some((v, i) => i < MOVES && v !== last.f[i])) return;
    reel.frames.push({ f: now.frame, gear });
    if (reel.frames.length > MAX) reel.void = true; // too long to keep
  }

  // The go is over. `score` is what it reached, { hold, time, effort, leftover, strayed }, or null
  function end(score) {
    const reel = tape;
    const now = global.ChalkGame.sample();
    tape = null;
    if (score && reel?.frames.length > MAX) {
      if (!pending.length) showPrompt('Not recorded: this climb was too long.', false);
      return;
    }
    if (!score || !reel || reel.void || !now) return;
    if (score.leftover || score.strayed) {
      if (!pending.length) {
        showPrompt(score.leftover ? 'Not recorded: there was gear up from before. CLEAN IT! first next time.'
          : 'Not recorded: you used holds of the map next door.', false);
      }
      return;
    }
    film(reel, now);
    keep(reel.frames, now.rope, score);
  }

  // Turns a go into a climb of the map the finish is on
  function pack(filmed, rope, { hold, time, effort }) {
    const map = mapHash(global.ChalkMaps.mapAt(hold.x));
    const shift = global.ChalkMaps.shiftAt(hold.x);
    const local = (x) => Math.round((x - shift) * 100) / 100;
    const move = (p) => p && [local(p[0]), ...p.slice(1)];
    const frames = [];
    const gear = [];
    let before = null;
    let was = '';
    filmed.forEach(({ f, gear: g }, i) => {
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
        ...(s.up ? { up: s.up.map(move) } : {}),
      }]);
    });
    return {
      id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`,
      date: Date.now(),
      rope,
      fps: FPS,
      time: Math.round(time * 10) / 10,
      effort: Math.round(effort),
      finish: sign({ ...hold, x: local(hold.x) }),
      map,
      gear,
      frames,
    };
  }

  // Offers the go that has just ended, to be saved
  function keep(filmed, rope, score) {
    pending.push(pack(filmed, rope, score));
    const { time, effort } = score;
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
  // Its parts: 'in' (your partner walks to the start), 'climb' and 'out' (they walk away). In between, 'ease'
  // moves the climber smoothly from how they are to how the next part begins
  let show = null;

  // back: what the button to leave says. then: what to do once it is over
  let afterwards = null;
  function watch(climb, { back = 'Back to my climb', then = null } = {}) {
    stop();
    afterwards = then;
    $('showStopBtn').textContent = back;
    const game = global.ChalkGame;
    const M = global.ChalkMaps;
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
      up: (Array.isArray(g.up) ? g.up : []).filter(Array.isArray).map(at),
    }]);
    show = { frames, gear, fps: [5, 10, 20].includes(climb.fps) ? climb.fps : 10, t: 0, rest: 0, speed: 1, paused: false, part: 'in' };
    game.watch(style(climb) === 'rope', frames[0].map((v) => v / 100));
    document.body.classList.add('watching');
    $('showBar').classList.remove('hidden');
    $('showPauseBtn').textContent = '❚❚';
    $('showSpeedBtn').textContent = '1×';
    play(0);
  }

  // Where the climber is about to be from frame i on, so whoever watches can stay out of the way
  function aheadOf(i) {
    const xs = show.frames.slice(i, i + show.fps * 3).flatMap((f) => [0, 3, 5, 7, 9].map((j) => f[j] / 100));
    return { lo: Math.min(...xs), hi: Math.max(...xs) };
  }

  function ease(to, time, next, ahead) {
    Object.assign(show, { part: 'ease', next, eased: { from: global.ChalkGame.posture(), to, time, t: 0, ahead } });
  }

  // Down to the mat from wherever the climber is, then away
  function leave() {
    if (!show) return;
    if (show.next === 'out') { // asked twice: no waiting for the walk
      stop();
      return;
    }
    show.paused = false;
    $('showPauseBtn').textContent = '❚❚';
    const height = global.ChalkGame.posture()[1] - 0.72;
    ease(global.ChalkGame.standing(), 0.3 + Math.max(0, height) / 2, 'out', null);
  }

  function play(dt) {
    if (!show) return;
    const step = show.paused ? 0 : dt * show.speed;
    if (show.part === 'in') {
      const first = show.frames[0].map((v) => v / 100);
      if (global.ChalkGame.walkIn(step, first, aheadOf(0))) ease(first, 0.35, 'climb', aheadOf(0));
      return;
    }
    if (show.part === 'ease') {
      const e = show.eased;
      e.t = Math.min(1, e.t + step / e.time);
      const k = e.t * e.t * (3 - 2 * e.t);
      global.ChalkGame.pose(e.from.map((v, j) => v + (e.to[j] - v) * k), null, step, false, e.ahead, 0);
      if (e.t >= 1) show.part = show.next;
      return;
    }
    if (show.part === 'out') {
      if (global.ChalkGame.walkOut(step)) stop();
      return;
    }
    const last = show.frames.length - 1;
    show.t = Math.min(last, show.t + step * show.fps);
    if (show.t >= last && (show.rest += step) > 0.8) {
      leave();
      return;
    }
    const seconds = (show.t - (show.was || 0)) / show.fps; // of the climb
    show.was = show.t;
    const i = Math.floor(show.t);
    const a = show.frames[i];
    const b = show.frames[Math.min(last, i + 1)];
    const frame = a.map((v, j) => (v + (b[j] - v) * (show.t - i)) / 100);
    const gear = show.gear.filter(([from]) => from <= i).pop();
    // No sound while paused
    global.ChalkGame.pose(frame, gear && gear[1], dt, step > 0, aheadOf(i), seconds);
  }

  function stop() {
    if (!show) return;
    show = null;
    global.ChalkGame.unwatch();
    document.body.classList.remove('watching');
    $('showBar').classList.add('hidden');
    afterwards?.();
    afterwards = null;
  }

  // ---------------------------------------------------------------------------
  // The screen
  // ---------------------------------------------------------------------------
  const $ = (id) => document.getElementById(id);

  // Routes that would be called the same are told apart by number, from left to right
  function routeName(map, finish) {
    const name = plainName(map, finish);
    const same = finishes(map).filter((h) => plainName(map, h) === name).sort((a, b) => a.x - b.x || a.y - b.y);
    if (same.length < 2) return name;
    return `${name}, finish ${same.findIndex((h) => h.x === finish.x && h.y === finish.y) + 1}`;
  }

  // "First Steps · 3" if there is a label under the route, else its colour
  function plainName(map, finish) {
    const label = map.labels
      .filter((l) => Math.abs(l.x - finish.x) < 1.2)
      .sort((a, b) => Math.abs(a.x - finish.x) - Math.abs(b.x - finish.x) || a.y - b.y)[0];
    return label ? label.text : !finish.color ? 'The rope route' : finish.color[0] === '#' ? 'The route' : `The ${finish.color} route`;
  }

  // The climbs of the map you are standing on
  function ask() {
    const map = global.ChalkMaps.mapAt(global.ChalkGame.x);
    const rows = [];
    const carried = proof(map); // what goes along when this map is shared
    for (const [index, finish] of finishes(map).entries()) {
      const climbs = known().filter((c) => fits(c.finish, finish) && proves(c, map)).sort(better);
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
        go.textContent = `▶ effort ${effort} · ${climb.time}s · `;
        const kind = { rope: 'rope', 'auto belay': 'belay' }[style(climb)] || 'boulder';
        go.append(global.ChalkMaps.styleIcons([kind]), Object.assign(document.createElement('small'), { textContent: [
          when(climb),
          climb.bot ? 'by the bot' : isMine(climb) ? 'yours' : isShipped(climb) ? 'comes with the game' : 'shared with you',
        ].join(' · ') }));
        go.addEventListener('click', () => {
          $('howOverlay').classList.add('hidden');
          watch(climb);
        });
        const { iconButton } = global.ChalkMaps;
        const share = iconButton('share', 'Share the map with this climb', () => global.ChalkMaps.share(global.ChalkGame.x, climb));
        const remove = iconButton('remove', 'Delete this climb', () => {
          if (!global.confirm('Delete this climb?')) return;
          saved = saved.filter((c) => c !== climb);
          persist();
          ask();
        });
        row.append(go, share);
        if (!isShipped(climb)) row.append(remove); // the game's own cannot be deleted
        rows.push(row);
      }
      rows.push(global.ChalkBot.askButton(map, finish, index));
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
    $('showStopBtn').addEventListener('click', leave);
  }

  global.ChalkClimbs = { start, record, end, soFar, add, has, routeName, watch, play, stop, absorb, adopt, yours, forget, proves, ship, isShipped, proof, progress, warning, clean, slim };
})(window);
