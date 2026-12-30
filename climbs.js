/* Chalk — recorded climbs: the proof that a route can be done, and "show me how".
 * A climb is where the climber was, ten times a second, in its own map's coordinates, plus the holds it used.
 * It counts for any map that still has those holds and that finish, so changing one route keeps the others.
 */
(function (global) {
  'use strict';

  const KEY = 'chalk.climbs';
  const FPS = 10;
  const MAX = 6000;               // ten minutes of movement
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
  const proofOf = (map, finish, climbs) => climbs
    .filter((c) => fits(c.finish, finish) && proves(c, map))
    .sort((a, b) => a.time - b.time)[0];

  // Climbs come in from files and links, so nothing about them is taken on trust
  function clean(list) {
    const numbers = (a) => Array.isArray(a) && a.every(Number.isFinite);
    return (Array.isArray(list) ? list : []).filter((c) => c && typeof c.id === 'string' && c.id.length <= 40 &&
      Number.isFinite(c.time) && Array.isArray(c.finish) && Array.isArray(c.holds) && c.holds.every(Array.isArray) &&
      numbers(c.frames) && c.frames.length && c.frames.length % WIDTH === 0 && c.frames.length <= MAX * WIDTH &&
      Array.isArray(c.gear) && c.gear.every((g) => Array.isArray(g) && Number.isInteger(g[0]) && g[1])).slice(0, 200);
  }

  let saved = [];
  try { saved = clean(JSON.parse(global.localStorage.getItem(KEY))); } catch (_) { /* none yet */ }
  function persist() {
    try {
      global.localStorage.setItem(KEY, JSON.stringify(saved));
      return true;
    } catch (_) { return false; }
  }

  // Adds the climbs that came with a map
  function absorb(list) {
    const fresh = clean(list).filter((c) => !saved.some((s) => s.id === c.id));
    if (!fresh.length) return;
    saved.push(...fresh);
    persist();
  }

  // What goes along with a map when it is shared: the quickest climb of each route
  const proof = (map, extra = []) => [...new Set(finishes(map)
    .map((h) => proofOf(map, h, [...saved, ...clean(extra)])).filter(Boolean))];

  function status(map, extra = []) {
    const all = [...saved, ...clean(extra)];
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

  // Only an attempt seen from the mat proves anything
  const fresh = (now) => ({
    state: now.state, top: now.top, rope: now.rope, frames: [], holds: new Set(), reached: new Set(), void: !now.onFloor,
  });

  function record(dt) {
    const game = global.ChalkGame;
    const now = game.sample();
    if (!now) { take = null; return; }
    // Back on the mat by a restart, a fall or a new attempt: start over
    if (!take || take.state !== now.state || take.rope !== now.rope || (take.top && !now.top)) take = fresh(now);
    take.top = now.top;
    for (const h of now.holds) take.holds.add(h);
    const topped = now.hands.filter((h) => h.type === 'finish' && !take.reached.has(h.id));

    elapsed += dt;
    if (elapsed >= 1 / FPS || topped.length) {
      elapsed = 0;
      const gear = JSON.stringify(now.gear);
      const last = take.frames[take.frames.length - 1];
      // Standing still is not recorded, so the playback has no thinking pauses
      if (!last || topped.length || last.gear !== gear || now.frame.some((v, i) => i < MOVES && v !== last.f[i])) {
        take.frames.push({ f: now.frame, gear });
        if (take.frames.length > MAX) take.void = true; // too long to keep
      }
    }
    for (const hold of topped) {
      take.reached.add(hold.id);
      if (!take.void) keep(hold, now);
    }
  }

  // Turns the attempt so far into a climb of the map the finish is on
  function keep(hold, now) {
    const shift = global.ChalkMaps.shiftAt(hold.x);
    const local = (x) => Math.round((x - shift) * 100) / 100;
    const holdSign = (h) => sign({ ...h, x: local(h.x) });
    const move = (p) => p && [local(p[0]), ...p.slice(1)];
    const frames = [];
    const gear = [];
    let before = null;
    let was = '';
    take.frames.forEach(({ f, gear: g }, i) => {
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
      rope: now.rope,
      time: Math.round(now.time * 10) / 10,
      finish: holdSign(hold),
      holds: [...take.holds].map(holdSign),
      gear,
      frames,
    });
    $('saveText').textContent = `Topped in ${now.time.toFixed(1)}s. Save this climb?`;
    $('savePrompt').classList.remove('hidden');
  }

  // ---------------------------------------------------------------------------
  // Playback
  // ---------------------------------------------------------------------------
  let show = null;

  function watch(climb) {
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
    }]);
    show = { frames, gear, t: 0, rest: 0, speed: 1, paused: false };
    game.watch(Boolean(climb.rope), frames[0][0] / 100);
    document.body.classList.add('watching');
    $('showBar').classList.remove('hidden');
    $('showPauseBtn').textContent = '❚❚';
    $('showSpeedBtn').textContent = '1×';
    play(0);
  }

  function play(dt) {
    if (!show) return;
    const last = show.frames.length - 1;
    if (!show.paused) show.t = Math.min(last, show.t + dt * FPS * show.speed);
    if (show.t >= last && (show.rest += dt) > 2) { show.t = 0; show.rest = 0; } // and once more
    const i = Math.floor(show.t);
    const a = show.frames[i];
    const b = show.frames[Math.min(last, i + 1)];
    const frame = a.map((v, j) => (v + (b[j] - v) * (show.t - i)) / 100);
    const gear = show.gear.filter(([from]) => from <= i).pop();
    global.ChalkGame.pose(frame, gear && gear[1], dt);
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
    const rows = [];
    for (const finish of finishes(map)) {
      const climbs = saved.filter((c) => fits(c.finish, finish) && proves(c, map)).sort((a, b) => a.time - b.time);
      const title = document.createElement('h3');
      title.textContent = routeName(map, finish);
      rows.push(title);
      if (!climbs.length) {
        const none = document.createElement('p');
        none.textContent = '“No idea. Nobody has made it yet.”';
        rows.push(none);
      }
      for (const climb of climbs) {
        const row = document.createElement('div');
        row.className = 'map-row';
        const go = document.createElement('button');
        go.type = 'button';
        go.className = 'map-name';
        go.textContent = `▶ ${climb.time}s · ${climb.rope ? 'rope' : 'no rope'}`;
        go.addEventListener('click', () => {
          $('howOverlay').classList.add('hidden');
          watch(climb);
        });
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
        row.append(go, remove);
        rows.push(row);
      }
    }
    if (!rows.length) rows.push(Object.assign(document.createElement('p'), { textContent: 'This map has no finish hold.' }));
    $('howList').replaceChildren(...rows);
    $('howOverlay').classList.remove('hidden');
  }

  function start() {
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

  global.ChalkClimbs = { start, record, play, stop, absorb, proof, status, warning, clean };
})(window);
