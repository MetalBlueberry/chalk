/* Chalk — recorded climbs: the proof that a route can be done, and "show me how".
 * A climb is where the climber was, twenty times a second, in its own map's coordinates.
 * With it goes what the finger did on the controls, so that whoever watches can learn it. Older climbs do not have that.
 * It carries the hash of the map it was made on, and counts for that map only: change the map and it is over.
 */
(function (global) {
  'use strict';

  const { T } = global.ChalkLang;
  const KEY = 'chalk.climbs';
  const FPS = 20;
  const MAX = 12000;              // ten minutes of movement
  const WIDTH = 16;               // numbers per frame: hips, tilt, four limbs, belayer, four stresses
  const XS = [0, 3, 5, 7, 9, 11]; // which of them are x positions
  const MOVES = 12;               // stresses alone do not make a new frame
  const TOUCH = 4;                // numbers per frame about the finger: control, x, y, lean (ChalkGame.sample)

  // ---------------------------------------------------------------------------
  // What a climb is checked against
  // ---------------------------------------------------------------------------
  const sign = (h) => [h.x, h.y, h.kind || '', h.big ? 1 : 0, h.dir || 0, h.both ? 1 : 0, h.sloper ? 1 : 0];
  const { mapHash, ends: finishes } = global.ChalkLevel;
  const near = (a, b) => Math.abs(a - b) < 0.015;
  const fits = (s, h) => {
    const t = sign(h);
    return near(s[0], t[0]) && near(s[1], t[1]) && s.every((v, i) => i < 2 || v === t[i]);
  };
  const proves = (climb, map) => climb.map === mapHash(map);
  // Least effort first, then quickest. Older climbs did not note their effort, so they come last
  const effortOf = (c) => (Number.isFinite(c.effort) ? c.effort : Infinity);
  // And people before the bot, whose own go by how much they look like a person's
  const realOf = (c) => (c.bot && Number.isFinite(c.real) ? c.real : 0);
  const better = (a, b) => (a.bot ? 1 : 0) - (b.bot ? 1 : 0) || realOf(b) - realOf(a) || effortOf(a) - effortOf(b) || a.time - b.time;
  const proofOf = (map, finish, climbs) => climbs
    .filter((c) => fits(c.finish, finish) && proves(c, map))
    .sort(better)[0];

  // How far playback may stray from what happened, per number: tilt, belayer, positions, stresses
  const slack = (j) => (j === 2 ? 3 : j === 11 ? 10 : j < MOVES ? 2 : 15);
  const touchSlack = (j) => [0, 16, 16, 3][j];

  // Keeps only the moments where a value changes course: [frames since the last one, change, ...]
  function corners(values, tol) {
    const keys = [0, values[0]];
    let from = 0;
    const straight = (to) => {
      for (let i = from + 1; i < to; i++) {
        if (Math.abs(values[from] + (values[to] - values[from]) * (i - from) / (to - from) - values[i]) > tol + 1e-6) return false;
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

  // Back to a value per frame. Empty if they make no sense
  function between(keys) {
    if (!Array.isArray(keys) || !keys.every(Number.isFinite)) return [];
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
  }

  const cornersOf = new WeakMap(); // kept as they came, so saving again and again never wears a climb down

  // To travel or be saved, a climb keeps those corners instead of every frame, which makes links far shorter
  function slim(climb) {
    const { frames, touch, ...rest } = climb;
    const known = cornersOf.get(climb);
    if (known) return { ...rest, ...known };
    const all = [];
    for (let i = 0; i < climb.frames.length; i += WIDTH) {
      const before = all[all.length - 1];
      all.push(climb.frames.slice(i, i + WIDTH).map((v, j) => (before ? before[j] + v : v)));
    }
    const packed = { keys: all[0].map((_, j) => corners(all.map((f) => f[j]), slack(j))) };
    if (touch) packed.fingers = touch.map((values, j) => corners(values, touchSlack(j)));
    cornersOf.set(climb, packed);
    return { ...rest, ...packed };
  }

  // Back to every frame, filling in the movement between the corners
  function unslim(climb) {
    if (climb && climb.cols && Array.isArray(climb.frames)) { // the first packed form
      const { cols, ...rest } = climb;
      const n = climb.frames.length / WIDTH;
      return { ...rest, frames: climb.frames.map((_, k) => climb.frames[(k % WIDTH) * n + Math.floor(k / WIDTH)]) };
    }
    if (!climb || !Array.isArray(climb.keys) || climb.keys.length !== WIDTH) return climb;
    const channels = climb.keys.map(between);
    const n = channels[0].length;
    if (!channels.every((c) => c.length === n)) return null;
    const frames = [];
    for (let i = 0; i < n; i++) for (const c of channels) frames.push(c[i] - (i ? c[i - 1] : 0));
    const { keys, fingers, touch: _, ...rest } = climb;
    const whole = { ...rest, frames };
    const packed = { keys };
    const touch = Array.isArray(fingers) && fingers.length === TOUCH ? fingers.map(between) : [];
    if (touch.length && touch.every((c) => c.length === n)) { // else it plays as one that does not have it
      whole.touch = touch;
      packed.fingers = fingers;
    }
    cornersOf.set(whole, packed);
    return whole;
  }

  // Climbs come in from files and links, so nothing about them is taken on trust
  function clean(list, most = 200) {
    const numbers = (a) => Array.isArray(a) && a.every(Number.isFinite);
    const goodTouch = ({ touch, ...climb }) => (Array.isArray(touch) && touch.length === TOUCH &&
      touch.every((c) => numbers(c) && c.length === climb.frames.length / WIDTH) && touch[0].every((v) => Number.isInteger(v) && v >= 0 && v < 7));
    return (Array.isArray(list) ? list : []).slice(0, most).map(unslim).filter((c) => c && typeof c.id === 'string' &&
      c.id.length <= 40 && Number.isFinite(c.time) && Array.isArray(c.finish) &&
      (!c.holds || (Array.isArray(c.holds) && c.holds.every(Array.isArray))) && numbers(c.frames) && c.frames.length && c.frames.length % WIDTH === 0 &&
      c.frames.length <= MAX * WIDTH && Array.isArray(c.gear) &&
      c.gear.every((g) => Array.isArray(g) && Number.isInteger(g[0]) && g[1])).map((c) => {
      if (c.touch && !goodTouch(c)) delete c.touch; // it still plays, as one that never had it
      return c;
    });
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
    if (!persist()) global.alert(T('There is no room left to save it. Delete some old climbs.'));
    return whole;
  }
  // How many of a map's routes you have climbed yourself, with the recording to show for it, in each way they can be climbed
  function progress(map) {
    const { beside, canRope, isBoulder } = global.ChalkLevel;
    const mine = saved.filter((c) => !c.theirs && !c.bot && proves(c, map));
    const under = (points) => finishes(map).filter((h) => points.some((p) => beside(h, p)));
    const of = (tops, kind) => ({ total: tops.length, done: tops.filter((h) => mine.some((c) => style(c) === kind && fits(c.finish, h))).length });
    return {
      rope: of(canRope(map) ? under(map.anchors) : [], 'rope'),
      belay: of(under(map.belays), 'auto belay'),
      boulder: of(finishes(map).filter((h) => isBoulder(map, h)), 'no rope'),
    };
  }

  // Whether you have a climb of this map. Quick, for asking it about a whole list
  function climbed(map) {
    if (!saved.length) return false;
    const hash = mapHash(map);
    return saved.some((c) => !c.theirs && !c.bot && c.map === hash);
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

  // The climbs of a map as anybody would do it: with nothing on, only boulders
  const proper = (map) => known().filter((c) => proves(c, map) && (style(c) !== 'no rope' ||
    (finishes(map).some((h) => fits(c.finish, h) && global.ChalkLevel.isBoulder(map, h)))));

  function status(map, extra = []) {
    const all = [...known(), ...clean(extra)];
    return { total: finishes(map).length, done: finishes(map).filter((h) => proofOf(map, h, all)).length };
  }

  // '' when every route has been climbed
  function warning(map, extra) {
    const { total, done } = status(map, extra);
    if (done === total) return ''; // also a wall with no finish: there is nothing to prove
    if (!done) return T('Nobody has made it to the top of this map yet. It may be impossible.');
    return T`Nobody has made it to the top of ${total - done} of its ${total} routes yet. Those may be impossible.`;
  }

  // ---------------------------------------------------------------------------
  // Recording
  // ---------------------------------------------------------------------------
  let tape = null;   // the movement of the go under way: { frames, void }
  let latest = null; // the last there was, also once it proves nothing
  let pending = null; // topped, waiting to be saved or discarded
  let elapsed = 0;
  let pressed = null; // what the finger was last on since the frame before, or a quick tap would fall between two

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
    if (now.touch[0]) pressed = now.touch;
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
    let { touch } = now;
    if (!touch[0] && pressed && pressed[0] !== last?.touch[0]) touch = [...pressed.slice(0, 3), touch[3]];
    else if (!touch[0] && last) touch = [0, last.touch[1], last.touch[2], touch[3]]; // it packs smaller
    pressed = null;
    // Standing still is not recorded, so the playback has no thinking pauses. Taking the finger to a control or off it is
    if (last && last.gear === gear && touch[0] === last.touch[0] && touch[3] === last.touch[3] &&
      !now.frame.some((v, i) => i < MOVES && v !== last.f[i])) return;
    reel.frames.push({ f: now.frame, gear, touch });
    if (reel.frames.length > MAX) reel.void = true; // too long to keep
  }

  // The go is over. `score` is what it reached, { hold, time, effort, leftover, strayed }, or null.
  // Returns whether there is a climb to save (settle), and if not, why: { canSave, why }
  function end(score) {
    const reel = tape;
    const now = global.ChalkGame.sample();
    tape = null;
    pending = null;
    const no = (why) => ({ canSave: false, why });
    if (score && reel?.frames.length > MAX) return no('Not recorded: this climb was too long.');
    if (!score || !reel || reel.void || !now) return no('');
    if (score.leftover) return no('Not recorded: there was gear up from before. CLEAN IT! first next time.');
    if (score.strayed) return no('Not recorded: you used holds of the map next door.');
    film(reel, now);
    pending = pack(reel.frames, now.rope, score);
    return { canSave: true, why: '' };
  }

  // Saves the go that has just ended, or forgets it
  function settle(save) {
    if (save && pending) {
      saved.push(pending);
      if (!persist()) global.alert(T('There is no room left to save it. Delete some old climbs.'));
    }
    pending = null;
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
      touch: [...Array(TOUCH).keys()].map((j) => filmed.map(({ touch }) => touch[j])),
    };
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
    $('showStopBtn').textContent = T(back);
    const game = global.ChalkGame;
    show = unroll(climb, global.ChalkMaps.shiftAt(game.x));
    game.watch(style(climb) === 'rope', show);
    document.body.classList.add('watching');
    $('showBar').classList.remove('hidden');
    $('showPauseBtn').textContent = '❚❚';
    $('showSpeedBtn').textContent = '1×';
    play(0);
  }

  // A climb ready to be played, on the wall where its map starts at `shift`
  function unroll(climb, shift) {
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
    return {
      frames, gear, touch: climb.touch, fps: [5, 10, 20].includes(climb.fps) ? climb.fps : 10,
      finish: [climb.finish[0] + shift, climb.finish[1]], effort: climb.effort, time: climb.time,
      rope: style(climb) === 'rope', start: frames[0][0] / 100, t: 0, rest: 0, speed: 1, paused: false, part: 'in',
    };
  }

  // Where the climber is about to be from frame i on, so whoever watches can stay out of the way
  function aheadOf(reel, i) {
    const xs = reel.frames.slice(i, i + reel.fps * 3).flatMap((f) => [0, 3, 5, 7, 9].map((j) => f[j] / 100));
    return { lo: Math.min(...xs), hi: Math.max(...xs) };
  }

  function ease(reel, to, time, next, ahead) {
    Object.assign(reel, { part: 'ease', next, eased: { from: global.ChalkGame.posture(), to, time, t: 0, ahead } });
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
    comeDown(show);
  }
  function comeDown(reel) {
    const height = global.ChalkGame.posture()[1] - 0.72;
    ease(reel, global.ChalkGame.standing(), 0.3 + Math.max(0, height) / 2, 'out', null);
  }

  function play(dt) {
    if (show && run(show, dt, { walkIn: global.ChalkGame.walkIn, walkOut: global.ChalkGame.walkOut, leave })) stop();
  }

  // One moment of a climb being played, yours to watch or that of somebody else in the gym (gymbot.js). `by` has how they
  // walk in and out, and what to do at the end if not just coming down. True once it is all over
  function run(reel, dt, by) {
    const step = reel.paused ? 0 : dt * reel.speed;
    if (reel.part === 'in') {
      const first = reel.frames[0].map((v) => v / 100);
      if (by.walkIn(step, first, aheadOf(reel, 0))) ease(reel, first, 0.35, 'climb', aheadOf(reel, 0));
      return false;
    }
    if (reel.part === 'ease') {
      const e = reel.eased;
      e.t = Math.min(1, e.t + step / e.time);
      const k = e.t * e.t * (3 - 2 * e.t);
      global.ChalkGame.pose(e.from.map((v, j) => v + (e.to[j] - v) * k), null, step, false, e.ahead, 0, null);
      if (e.t >= 1) reel.part = reel.next;
      return false;
    }
    if (reel.part === 'out') return by.walkOut(step);
    const last = reel.frames.length - 1;
    reel.t = Math.min(last, reel.t + step * reel.fps);
    if (reel.t >= last && (reel.rest += step) > 0.8) {
      (by.leave || comeDown)(reel);
      return false;
    }
    const seconds = (reel.t - (reel.was || 0)) / reel.fps; // of the climb
    reel.was = reel.t;
    const i = Math.floor(reel.t);
    const a = reel.frames[i];
    const b = reel.frames[Math.min(last, i + 1)];
    const frame = a.map((v, j) => (v + (b[j] - v) * (reel.t - i)) / 100);
    const gear = reel.gear.filter(([from]) => from <= i).pop();
    // No sound while paused
    global.ChalkGame.pose(frame, gear && gear[1], dt, step > 0, aheadOf(reel, i), seconds, i, reel.t - i);
    return false;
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
    return T`${name}, finish ${same.findIndex((h) => h.x === finish.x && h.y === finish.y) + 1}`;
  }

  // "First Steps · 3" if there is a label under the route, else its colour
  function plainName(map, finish) {
    const label = map.labels
      .filter((l) => Math.abs(l.x - finish.x) < 1.2)
      .sort((a, b) => Math.abs(a.x - finish.x) - Math.abs(b.x - finish.x) || a.y - b.y)[0];
    return label ? label.text : !finish.color ? T('The rope route') : finish.color[0] === '#' ? T('The route') : T`The ${T(finish.color)} route`;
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
        none.textContent = T('“No idea. Nobody has made it yet.”');
        rows.push(none);
      }
      // The bests first: the ones that took least effort, which are what the map is shared with
      const best = climbs.filter((c) => carried.includes(c));
      const others = climbs.filter((c) => !carried.includes(c));
      const heading = (text) => Object.assign(document.createElement('h4'), { textContent: T(text) });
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
        go.textContent = T`▶ effort ${effort} · ${climb.time}s · `;
        const kind = { rope: 'rope', 'auto belay': 'belay' }[style(climb)] || 'boulder';
        go.append(global.ChalkMaps.styleIcons([kind]), Object.assign(document.createElement('small'), { textContent: [
          when(climb),
          T(climb.bot ? 'by the bot' : isMine(climb) ? 'yours' : isShipped(climb) ? 'comes with the game' : 'shared with you'),
        ].join(' · ') }));
        go.addEventListener('click', () => {
          $('howOverlay').classList.add('hidden');
          watch(climb);
        });
        const { iconButton } = global.ChalkMaps;
        const share = iconButton('share', 'Share the map with this climb', () => global.ChalkMaps.share(global.ChalkGame.x, climb));
        const remove = iconButton('remove', 'Delete this climb', () => {
          if (!global.confirm(T('Delete this climb?'))) return;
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
    if (!rows.length) rows.push(Object.assign(document.createElement('p'), { textContent: T('This map has no finish hold.') }));
    $('howList').replaceChildren(...rows);
    $('howOverlay').classList.remove('hidden');
  }

  function start() {
    $('howBtn').addEventListener('click', ask);
    $('howCloseBtn').addEventListener('click', () => $('howOverlay').classList.add('hidden'));
    $('showPauseBtn').addEventListener('click', () => {
      show.paused = !show.paused;
      $('showPauseBtn').textContent = show.paused ? '▶' : '❚❚';
    });
    $('showSpeedBtn').addEventListener('click', () => {
      show.speed = { 1: 0.5, 0.5: 2, 2: 4, 4: 1 }[show.speed]; // slow first, to see how it is done
      $('showSpeedBtn').textContent = show.speed < 1 ? '½×' : `${show.speed}×`;
    });
    $('showStopBtn').addEventListener('click', leave);
  }

  global.ChalkClimbs = { start, record, end, settle, soFar, add, has, routeName, watch, play, stop, unroll, run, comeDown, proper, absorb, yours, forget, proves, ship, isShipped, proof, progress, climbed, warning, clean, slim };
})(window);
