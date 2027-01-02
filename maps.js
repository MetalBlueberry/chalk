/* Chalk — the maps that make up your wall.
 * Each map is a small layout of its own (see level.js). The wall is every loaded map side by side, in list order.
 * Built-in maps live in maps/*.json and are read-only: editing one makes your own copy. They are always in the list,
 * in any order you like, and can be hidden from the wall but not deleted.
 */
(function (global) {
  'use strict';
  const { T } = global.ChalkLang;
  const L = global.ChalkLevel;
  const Board = global.ChalkLightBoard;

  const BUILTIN = [
    { id: 'first-steps', name: 'First Steps · 3' },
    { id: 'playground', name: 'Playground' },
    { id: 'blue-sky', name: 'Blue Sky · 4+' },
    { id: 'sampler', name: 'Sampler · 6a' },
    { id: 'grand-tour', name: 'Grand Tour · 6a' },
    { id: 'zigzag', name: 'Zigzag · 6a+' },
    { id: 'razors-edge', name: "Razor's Edge · 6c" },
    { id: 'long-reach', name: 'Long Reach · 6a' },
    { id: 'slippery-slope', name: 'Slippery Slope · 7a+' },
    { id: 'tilted', name: 'Tilted · 7b' },
    { id: 'the-ceiling', name: 'The Ceiling · 8a' },
    { id: 'the-cave', name: 'The Cave · 6b' },
    { id: 'high-rock', name: 'High Rock · 6c+' },
    { id: 'pebbles', name: 'Pebbles · 3' },
    { id: 'pendulum', name: 'Pendulum' },
    { id: 'leap', name: 'Leap' },
    { id: 'upside-down', name: 'Upside Down' },
    { id: Board.ID, name: 'Light Board' },
  ];
  // Which of them are boulders. The maps themselves may not be here yet when this is needed
  const BOULDERS = ['the-cave', 'high-rock', 'pebbles', 'pendulum', 'leap', 'upside-down', Board.ID];
  // Other things of the gym have a place in the list too: to hang on, or to clean with. `wide` is how much wall they need (m)
  const GEAR = [
    { id: 'rope', name: 'Climbing Rope', what: 'to swing on', wide: global.ChalkBoards.WIDE.rope },
    { id: 'boards', name: 'Hangboards', what: 'to hang on', wide: global.ChalkBoards.WIDE.boards },
    { id: 'brushes', name: 'Brushes', what: 'to clean the holds', wide: 0.8 },
  ];
  const gearOf = (e) => (e?.kind === 'gear' ? GEAR.find((g) => g.id === e.gear) : undefined);
  // Built-in maps once held several routes each. Old walls and links still name them
  const SPLIT = {
    grade5: ['first-steps', 'blue-sky'],
    grade6: ['sampler', 'zigzag', 'razors-edge'],
    grade7: ['long-reach', 'slippery-slope', 'tilted'],
    grade8: ['the-ceiling'],
    boulders: ['the-cave', 'high-rock', 'pebbles'],
  };
  const GAP = 1;       // bare wall between two maps (m): little enough to see the first holds of the next one
  const CLOSE = 0.5;   // the same beside the brushes, which hang next to something
  const EMPTY = 4;     // width of a map with nothing on it yet (m)
  const C = global.ChalkClimbs;
  const LISTS = ['holds', 'labels', 'belays', 'bolts', 'anchors', 'images'];

  const read = (key) => {
    try { return JSON.parse(global.localStorage.getItem(key)); } catch (_) { return null; }
  };
  const write = (key, value) => {
    try {
      global.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (_) { return false; } // it stays in memory
  };
  const plain = (level) => JSON.parse(L.stringify(level));
  const clean = (data) => L.parse(JSON.stringify(data));
  const builtinEntry = (id) => ({ kind: 'builtin', builtin: id });

  const cache = read('chalk.builtins') || {}; // the built-in maps as last fetched, with the climbs in them
  const shipClimbs = () => C.ship(BUILTIN.flatMap((b) => cache[b.id]?.climbs || []));
  shipClimbs();
  let rope = read('chalk.rope') === true;     // which gear you see: a setting of yours, not of a map
  let list = read('chalk.maps');
  if (!Array.isArray(list)) {
    list = BUILTIN.map((b) => builtinEntry(b.id));
    // A wall saved before there were maps is kept as one of them
    const old = read('chalk.level');
    if (old) {
      try {
        const level = clean(old);
        rope = level.rope;
        list.push({ kind: 'own', name: T('My wall'), data: plain(level) });
      } catch (_) { /* unreadable: leave it where it is */ }
    }
  }
  if (list.some((e) => SPLIT[e.builtin] && e.kind === 'builtin')) {
    list = list.flatMap((e) => (e.kind === 'builtin' && SPLIT[e.builtin] ? SPLIT[e.builtin].map(builtinEntry) : [e]));
    write('chalk.maps', list);
    write('chalk.spot', null); // it counted the old maps
  }
  // Built-in maps you once took off the wall, or that are new, wait hidden at the end of the list
  for (const b of BUILTIN) {
    if (!list.some((e) => e.kind === 'builtin' && e.builtin === b.id)) list.push({ ...builtinEntry(b.id), hidden: true });
  }
  list = list.filter((e) => e.kind !== 'gear' || gearOf(e)); // from a newer game
  let warned = false; // said once, until saving works again
  function persist() {
    const saved = write('chalk.maps', list);
    if (!saved && !warned) {
      global.alert(T('Your maps could not be saved in this browser: there may be no room left. Copy or share this map before closing the game, or delete some old climbs or maps.'));
    }
    warned = !saved;
  }

  let editing = null; // index of the map in the editor, which then is the whole wall
  let staked = [];    // your climbs that this edit can end
  let spans = [];     // where each map landed on the wall: { left, right, start }, or null while hidden

  const nameOf = (e) => (gearOf(e) ? T(gearOf(e).name) : e.kind === 'builtin' ? T(BUILTIN.find((b) => b.id === e.builtin)?.name || e.builtin) : e.name);
  const dataOf = (e) => (e.kind === 'builtin' ? cache[e.builtin] : e.data);

  // A wall from before these had a place in the list gets them where they hung: at the left end, and the brushes by the
  // first built-in boulder
  {
    const spot = read('chalk.spot'); // where you stood counts the maps
    const put = (gear, at) => {
      if (list.some((e) => e.gear === gear)) return;
      list.splice(at, 0, { kind: 'gear', gear });
      if (spot && spot.map >= at) write('chalk.spot', Object.assign(spot, { map: spot.map + 1 }));
    };
    put('boards', 0);
    put('rope', 0);
    const boulder = list.findIndex((e) => !e.hidden && BOULDERS.includes(e.builtin));
    put('brushes', boulder >= 0 ? boulder : list.length);
  }
  const isBoard = (e) => e.kind === 'builtin' && e.builtin === Board.ID;

  function mapOf(entry) {
    try {
      if (dataOf(entry)) {
        const map = clean(dataOf(entry));
        if (isBoard(entry)) Board.dress(map.holds); // as it is lit and tilted now
        return map;
      }
    } catch (_) { /* a broken map shows as bare wall */ }
    return clean({ version: 1, spawn: { x: EMPTY / 2 }, holds: [], belays: [], bolts: [], anchors: [] });
  }

  // About how far the labels of a map stick out past its left and right edge (m)
  const overhang = (map, left, right) => map.labels.reduce(([l, r], { x, text }) => {
    const half = text.length * 0.05 + 0.12;
    return [Math.max(l, left - (x - half)), Math.max(r, x + half - right)];
  }, [0, 0]);

  function compose() {
    const wall = { version: 1, spawn: { x: 2 }, rope, holds: [], labels: [], belays: [], bolts: [], anchors: [], images: [], gear: {} };
    let cursor = 0;
    let brushed = false; // the last thing was the brushes
    let before = null; // how far the labels of the map on the left stick out
    spans = list.map((entry) => {
      if (entry.hidden) return null;
      const map = mapOf(entry);
      const xs = LISTS.flatMap((k) => (map[k] || []).map((i) => i.x));
      const gear = gearOf(entry);
      const board = isBoard(entry) && xs.length > 0; // it also needs wall for its controls
      const min = gear ? 0 : board ? -Board.ROOM.left : xs.length ? Math.min(...xs) : 0;
      const width = gear ? gear.wide : board ? Board.ROOM.left + Board.ROOM.right : xs.length ? Math.max(...xs) - min : EMPTY;
      const [out, after] = overhang(map, min, min + width);
      if (before !== null) cursor += Math.max(gear?.id === 'brushes' || brushed ? CLOSE : GAP, before + out); // labels never run into each other
      before = after;
      brushed = gear?.id === 'brushes';
      const shift = (x) => Math.round((x + cursor - min) * 100) / 100;
      for (const k of LISTS) wall[k].push(...(map[k] || []).map((i) => ({ ...i, x: shift(i.x) })));
      if (board) wall.lightboard = { x: shift(0) };
      if (gear?.id === 'brushes') wall.brushes = { x: cursor + 0.9 };
      else if (gear) wall.gear[gear.id] = cursor;
      const span = { left: cursor, right: cursor + width, start: gear ? cursor + width / 2 : shift(map.spawn.x), shift: Math.round((cursor - min) * 100) / 100, rope: L.canRope(map) };
      cursor += width;
      return span;
    });
    const there = spans.filter(Boolean);
    const first = spans.find((s, i) => s && !gearOf(list[i])) || there[0]; // you start at a map
    if (first) {
      wall.spawn.x = first.start;
      wall.ends = [there[0].left, there[there.length - 1].right];
    }
    return wall;
  }

  const wall = () => (editing === null ? compose() : { ...mapOf(list[editing]), rope });

  // -1 when every map is hidden
  function indexAt(x) {
    const away = (s) => Math.max(0, s.left - x, x - s.right);
    return spans.reduce((best, s, i) => (s && (best < 0 || away(s) < away(spans[best])) ? i : best), -1);
  }
  // The next map on the wall from `index`, going left (-1) or right (1), if there is one
  function nextTo(index, by) {
    let i = index + by;
    while (list[i]?.hidden) i += by;
    return list[i] ? i : -1;
  }

  // A map as text or in a link: its layout and the climbs that prove it
  const packed = (name, level, climbs = C.proof(level)) =>
    ({ ...plain(level), ...(name ? { name } : {}), climbs: climbs.map(C.slim) });

  // ---------------------------------------------------------------------------
  // The editor works on one map
  // ---------------------------------------------------------------------------
  function save(level) {
    if (editing === null) return;
    const entry = list[editing];
    if (entry.kind !== 'own') {
      // A downloaded map stays as it was: the change makes it yours (built-in ones are copied before editing)
      list[editing] = { kind: 'own', name: T`${nameOf(entry)} (mine)`, from: entry.builtin };
    }
    list[editing].data = plain(level);
    persist();
  }

  const builtins = () => BUILTIN.map((b) => mapOf(builtinEntry(b.id)));

  // The climbs that came with a map. One from before climbs carried their map's hash is taken to be of that map
  function climbsOf(data, level) {
    const climbs = C.clean(data.climbs);
    for (const climb of climbs) climb.map ??= L.mapHash(level);
    return climbs.map(C.slim);
  }

  // Your climbs that count for map `index` and for no other map there is: changing it can end them
  function atStake(index) {
    const others = [...list.filter((_, i) => i !== index).map(mapOf), ...builtins()];
    return C.yours(mapOf(list[index])).filter((c) => !others.some((map) => C.proves(c, map)));
  }
  const countOf = (climbs) => (climbs.length === 1 ? T('1 recorded climb') : T`${climbs.length} recorded climbs`);
  // What to add when climbs that came in no longer count for any map here
  const outdated = (climbs) => {
    const maps = [...list.map(mapOf), ...builtins()];
    const old = climbs.filter((c) => !maps.some((map) => C.proves(c, map)));
    return old.length ? T`${countOf(old)} will not show: made on another version of the map.` : '';
  };

  // The built-in map your copy started from, if it did
  const original = () => (editing !== null && list[editing].from ? cache[list[editing].from] : null);

  // ---------------------------------------------------------------------------
  // Loading
  // ---------------------------------------------------------------------------
  async function fetchMap(url) {
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) throw new Error(T`The address answered ${res.status}.`);
    const data = JSON.parse(await res.text());
    const level = clean(data);
    return { ...plain(level), name: typeof data.name === 'string' ? data.name.slice(0, 40) : '', climbs: climbsOf(data, level) };
  }

  // The game waits for the built-in maps before you can play, but not for long if it has them from last time.
  // What comes later is kept for the next time you open it, so the wall never changes while you climb
  const PATIENCE = 2000;        // (ms)
  const FIRST_PATIENCE = 15000; // with nothing from last time there is no wall yet
  async function updateBuiltins() {
    const fresh = {};
    const all = Promise.all(BUILTIN.map(async ({ id }) => {
      try {
        const data = await fetchMap(`maps/${id}.json`);
        if (JSON.stringify(data) !== JSON.stringify(cache[id])) fresh[id] = data;
      } catch (_) { /* offline or opened as a file: keep what we had */ }
    }));
    const had = BUILTIN.some((b) => cache[b.id]);
    const inTime = await Promise.race([
      all.then(() => true),
      new Promise((done) => { global.setTimeout(() => done(false), had ? PATIENCE : FIRST_PATIENCE); }),
    ]);
    if (!inTime) all.then(() => { if (Object.keys(fresh).length) write('chalk.builtins', { ...cache, ...fresh }); });
    const changed = (inTime || !had) && Object.keys(fresh).length > 0;
    if (changed) {
      Object.assign(cache, fresh);
      shipClimbs(); // links need not carry these: everyone has them
      write('chalk.builtins', cache);
    }
    return changed;
  }

  // ---------------------------------------------------------------------------
  // Share links carry the whole map after the #, so no server ever sees it
  // ---------------------------------------------------------------------------
  const through = (bytes, transform) => new Response(new Blob([bytes]).stream().pipeThrough(transform)).arrayBuffer();

  async function shareLink(payload) {
    const text = JSON.stringify(payload);
    const bytes = new Uint8Array(await through(new TextEncoder().encode(text), new CompressionStream('deflate-raw')));
    const code = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return `${global.location.origin}${global.location.pathname}#map=${code}`;
  }

  async function readLink(code) {
    const binary = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    const data = JSON.parse(new TextDecoder().decode(await through(bytes, new DecompressionStream('deflate-raw'))));
    // Just climbs of a built-in map: everyone has the map already
    if (BUILTIN.some((b) => b.id === data.map) || SPLIT[data.map]) return { builtin: data.map, climbs: C.clean(data.climbs) };
    const level = clean(data);
    return { name: typeof data.name === 'string' ? data.name.slice(0, 40) : T('Shared map'), data: { ...plain(level), climbs: climbsOf(data, level) } };
  }

  // ---------------------------------------------------------------------------
  // The screen: the arrows to travel between maps, the name of the one you are on, and the list of maps
  // ---------------------------------------------------------------------------
  let shareOne = () => {}; // set up with the screen
  let shareLights = () => {};

  const ICONS = {
    grip: '<path d="M9 5v.01M15 5v.01M9 12v.01M15 12v.01M9 19v.01M15 19v.01"/>',
    edit: '<path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/>',
    share: '<circle cx="6" cy="12" r="2.5"/><circle cx="17" cy="6" r="2.5"/><circle cx="17" cy="18" r="2.5"/><path d="M8.2 10.8l6.6-3.6M8.2 13.2l6.6 3.6"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4V6a2 2 0 0 1 2-2h9v1"/>',
    again: '<path d="M20 12a8 8 0 1 1-2.6-5.9M20 3v5h-5"/>',
    show: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    hide: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM4 20L20 4"/>',
    remove: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>',
    save: '<path d="M12 4v10M8 10l4 4 4-4M4 16v4h16v-4"/>',
    bot: '<rect x="4" y="8" width="16" height="11" rx="3"/><path d="M12 8V4M9 13v.01M15 13v.01M10 16h4"/>',
  };
  function icon(name) {
    const i = document.createElement('i');
    i.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
    return i;
  }
  // How a map is climbed, from the gear on it. Mixed ones show what they have
  const STYLES = {
    boulder: ['Boulder', '<path d="M3 19l3-9 6-5 6 3 3 11z"/><path d="M12 5l1 6 5 2"/>'],
    rope: ['Rope', '<path d="M7 3c8 4-8 10 0 13s12-3 6-4-4 6 2 9"/>'],
    belay: ['Auto belay', '<path d="M8 3h8v6H8zM12 9v6"/><circle cx="12" cy="18" r="3"/>'],
  };
  function stylesOf(map) {
    const missing = global.ChalkLevel.styles(map);
    const works = ['boulder', 'rope', 'belay'].filter((s) => !missing[s]);
    return works.length ? works : ['boulder']; // not finished yet
  }
  function styleIcons(styles) {
    const icons = document.createElement('i');
    icons.innerHTML = styles
      .map((s) => `<svg viewBox="0 0 24 24" role="img" aria-label="${T(STYLES[s][0])}"><title>${T(STYLES[s][0])}</title>${STYLES[s][1]}</svg>`).join('');
    return icons;
  }
  function iconButton(icon, label, action) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'round';
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[icon]}</svg>`;
    b.title = T(label);
    b.setAttribute('aria-label', b.title);
    if (action) b.addEventListener('click', action);
    return b;
  }

  function start({ edit }) {
    const game = global.ChalkGame;
    const $ = (id) => document.getElementById(id);
    const overlay = $('mapsOverlay');

    // Show the wall again, standing at the start of map `index`
    function show(index) {
      C.stop();
      game.setLevel(wall());
      game.travel(spans[index] ? spans[index].start : game.level.spawn.x);
    }

    // Puts the list in its new state on the wall, without taking you off the map you stand on if it is still there
    function rearrange(change) {
      const was = indexAt(game.x);
      const here = list[was];
      change();
      persist();
      const now = list.indexOf(here);
      const at = now < 0 ? was : now; // deleted: its neighbour has its place
      const right = nextTo(at - 1, 1);
      show(right >= 0 ? right : nextTo(at, -1));
      render();
    }

    // Puts a map on the wall if it is not there yet. You stay where you are, on the map you are on
    function bring(index) {
      if (spans[index] && !list[index].hidden) return;
      const here = list[indexAt(game.x)];
      const left = spans[indexAt(game.x)]?.left;
      const along = game.x - left;
      delete list[index].hidden;
      persist();
      game.setLevel(wall());
      const now = spans[list.indexOf(here)]?.left;
      if (now !== undefined && now !== left) game.travel(now + along); // the wall moved under you
    }
    // Goes to a map, bringing it back to the wall if it was hidden
    function goTo(index) {
      bring(index);
      persist();
      overlay.classList.add('hidden');
      walkTo(index);
    }
    function walkTo(index) {
      if (spans[index]) game.walkTo(spans[index].start, nameOf(list[index]));
    }
    // A lesson needs this built-in map: it is put back on the wall if it was hidden. Says where it is, or null
    place = (id) => {
      const index = list.findIndex((e) => e.kind === 'builtin' && e.builtin === id);
      if (index < 0) return null;
      bring(index);
      return { ...spans[index], name: nameOf(list[index]) };
    };
    const goToBuiltin = (id) => goTo(list.findIndex((e) => e.kind === 'builtin' && e.builtin === id));

    // What to tell someone loading a map that nobody is known to have climbed
    const caution = (data) => {
      const warning = C.warning(clean(data), data.climbs);
      return warning ? `\n\n${T('WARNING:')} ${warning}` : '';
    };

    // Climbs that came without a map
    function takeIn(climbs) {
      C.absorb(climbs);
    }

    // The climbs of a map go to your list of climbs. Once stored there, the map need not carry them too
    function unpack(entry) {
      if (C.absorb(dataOf(entry)?.climbs) && entry.data) delete entry.data.climbs;
    }

    function add(entry) {
      unpack(entry);
      list.push(entry);
      goTo(list.length - 1);
    }

    const ownName = (fallback) => (global.prompt(T('Name of the map'), fallback) || '').trim().slice(0, 40);

    const moveTo = (from, to) => rearrange(() => list.splice(to, 0, ...list.splice(from, 1)));

    // Drags a row by its grip. The others make way as it passes them; the new order counts on letting go
    function dragRow(e, row, from) {
      e.preventDefault();
      const rows = $('mapsList');
      const grip = e.currentTarget;
      grip.setPointerCapture(e.pointerId);
      row.classList.add('dragged');
      let y = e.clientY;
      const home = () => rows.getBoundingClientRect().top + row.offsetTop - rows.offsetTop; // where it sits undragged
      const grab = y - home();
      const middle = (r) => { const box = r.getBoundingClientRect(); return box.top + box.height / 2; };
      let frame = 0;
      function follow() {
        // Near the edge of the screen the list scrolls along
        const box = overlay.getBoundingClientRect();
        const edge = 60;
        const over = y < box.top + edge ? y - box.top - edge : y > box.bottom - edge ? y - box.bottom + edge : 0;
        if (over) overlay.scrollTop += Math.max(-10, Math.min(10, over / 5));
        const top = y - grab; // a row makes way once half of it is covered
        // The others are moved past it: taking the dragged row itself out of the page would end the drag
        while (row.nextElementSibling && top + row.offsetHeight > middle(row.nextElementSibling)) row.before(row.nextElementSibling);
        while (row.previousElementSibling && top < middle(row.previousElementSibling)) row.after(row.previousElementSibling);
        row.style.transform = `translateY(${top - home()}px)`;
        frame = global.requestAnimationFrame(follow);
      }
      const track = (ev) => { if (ev.pointerId === e.pointerId) y = ev.clientY; };
      const drop = (ev) => {
        if (ev.pointerId !== e.pointerId) return;
        global.cancelAnimationFrame(frame);
        grip.removeEventListener('pointermove', track);
        for (const type of ['pointerup', 'pointercancel']) grip.removeEventListener(type, drop);
        const to = [...rows.children].indexOf(row);
        if (ev.type === 'pointerup' && to !== from) moveTo(from, to);
        else render();
      };
      grip.addEventListener('pointermove', track);
      for (const type of ['pointerup', 'pointercancel']) grip.addEventListener(type, drop);
      follow();
    }

    function render() {
      $('mapsList').replaceChildren(...list.map((entry, i) => {
        const row = document.createElement('div');
        const builtin = entry.kind === 'builtin' || Boolean(gearOf(entry)); // comes with the game
        row.className = `map-row${builtin ? ' builtin' : ''}${entry.hidden ? ' off' : ''}`;
        const grip = iconButton('grip', T`Drag to move ${nameOf(entry)}, or use the up and down keys`);
        grip.className = 'grip';
        grip.addEventListener('pointerdown', (e) => { if (e.isPrimary && !e.button) dragRow(e, row, i); });
        grip.addEventListener('keydown', (e) => {
          const to = i + ({ ArrowUp: -1, ArrowDown: 1 }[e.key] || 0);
          if (to === i || !list[to]) return;
          e.preventDefault();
          moveTo(i, to);
          $('mapsList').children[to].firstElementChild.focus();
        });
        const name = document.createElement('button');
        name.type = 'button';
        name.className = 'map-name';
        name.addEventListener('click', () => goTo(i));
        const title = Object.assign(document.createElement('span'), { textContent: nameOf(entry) });
        const tag = document.createElement('small');
        // Only what you climbed yourself counts here, not the recordings that came with the map
        const map = mapOf(entry);
        const progress = C.progress(map);
        const marks = stylesOf(map).flatMap((style) => {
          const { total, done } = progress[style];
          if (isBoard(entry) && !done) return [styleIcons([style])]; // there is always another route on it
          if (!total) return [styleIcons([style]), Object.assign(document.createElement('b'), { className: 'open', textContent: T('no finish') })];
          // A circle round its sign: full and green once climbed, an empty red one if not, yellow with only some of its routes
          const sign = styleIcons([style]);
          const [state, says] = done === total ? ['done', T('climbed')] : done ? ['part', `${done}/${total}`] : ['todo', T('to do')];
          sign.className = `style-mark ${state}`;
          const svg = sign.firstElementChild;
          svg.setAttribute('aria-label', `${svg.getAttribute('aria-label')}: ${says}`);
          svg.querySelector('title').textContent = svg.getAttribute('aria-label');
          return [sign];
        });
        const gear = gearOf(entry);
        const source = T(builtin ? 'built-in' : entry.kind === 'url' ? 'from a link' : entry.shared ? 'shared with you' : 'yours');
        const off = entry.hidden ? ` · ${T('hidden')}` : '';
        if (gear) tag.textContent = `${T(gear.what)}${off}`;
        else tag.append(
          ...marks,
          `· ${source}${off}`,
        );
        name.append(title, tag);
        row.append(
          grip,
          name,
          ...(builtin ? [] : [iconButton('edit', 'Edit', () => { overlay.classList.add('hidden'); edit(i); })]),
          ...(isBoard(entry) || gear ? [] : [iconButton('share', 'Share a link', () => share(entry)),
          iconButton('copy', 'Make your own copy', () => {
            const called = ownName(T`${nameOf(entry)} copy`);
            if (called) add({ kind: 'own', name: called, from: entry.builtin || entry.from, data: plain(mapOf(entry)) });
          })]),
        );
        if (entry.kind === 'url') {
          row.append(iconButton('again', 'Download again', async () => {
            try {
              entry.data = await fetchMap(entry.url);
              unpack(entry);
              persist();
              show(i);
              render();
            } catch (e) {
              global.alert(T`Could not download the map: ${e.message}`);
            }
          }));
        }
        if (builtin) {
          row.append(iconButton(entry.hidden ? 'hide' : 'show', entry.hidden ? 'Show on the wall' : 'Hide from the wall', () => rearrange(() => {
            if (entry.hidden) delete entry.hidden;
            else entry.hidden = true;
          })));
        } else {
          row.append(iconButton('remove', 'Remove from the wall', () => {
            if (entry.kind === 'own' && !global.confirm(T`Delete "${entry.name}"? Copy its text first if you want to keep it.`)) return;
            rearrange(() => list.splice(i, 1));
          }));
        }
        return row;
      }));
      sift();
    }

    // Only the maps of one kind, or with these letters in their name. The rows stay in place, so they still match the list
    let only = null;
    let undone = false; // only what you have not climbed yourself yet, in any way it can be or in the one chosen
    // The ways a map can be climbed in which you have not done all of it
    function todoOf(entry) {
      if (gearOf(entry) || isBoard(entry)) return []; // the light board is never done
      const progress = C.progress(mapOf(entry));
      return Object.keys(progress).filter((style) => progress[style].done < progress[style].total);
    }
    const plainText = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    function sift() {
      const words = plainText($('mapSearch').value).split(/\s+/).filter(Boolean);
      const rows = [...$('mapsList').children];
      let left = 0;
      list.forEach((entry, i) => {
        const name = plainText(nameOf(entry));
        const todo = todoOf(entry).filter((style) => !only || style === only);
        left += todo.length;
        rows[i].hidden = !words.every((w) => name.includes(w)) || Boolean(only && !stylesOf(mapOf(entry)).includes(only)) || (undone && !todo.length);
      });
      $('mapTodoCount').textContent = left;
      $('mapTodoBtn').classList.toggle('on', undone);
      $('mapTodoBtn').setAttribute('aria-pressed', undone);
      $('mapsList').classList.toggle('filtered', Boolean(only || undone || words.length));
      $('mapsNone').classList.toggle('hidden', !rows.length || rows.some((row) => !row.hidden));
      for (const b of $('mapFilters').children) {
        b.classList.toggle('on', b.dataset.style === only);
        b.setAttribute('aria-pressed', b.dataset.style === only);
      }
    }
    $('mapSearch').addEventListener('input', sift);
    $('mapSearch').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); }); // puts the phone keyboard away
    $('mapFilters').append(...['rope', 'belay', 'boulder'].map((kind) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.style = kind;
      const icon = styleIcons([kind]);
      icon.setAttribute('aria-hidden', 'true');
      b.append(icon, global.ChalkLang.label(document.createElement('span'), { rope: 'Rope', belay: 'Belay', boulder: 'Boulder' }[kind]));
      b.addEventListener('click', () => { only = only === kind ? null : kind; sift(); });
      return b;
    }));
    $('mapTodoBtn').addEventListener('click', () => { undone = !undone; sift(); });

    let outgoing = null; // what the share screen would put in a file: { name, data }

    // Hands a file to the phone's share sheet, or saves it where there is none (a plain http address).
    // The sheet takes .txt but not .json.
    async function sendFile(name, data) {
      const text = JSON.stringify(data);
      const base = name.replace(/[^\w-]+/g, '-').toLowerCase() || 'chalk-map';
      const file = new File([text], `${base}.txt`, { type: 'text/plain' });
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file] });
          return false;
        } catch (e) {
          if (e.name === 'AbortError') return false; // the share sheet was closed
        }
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      a.download = `${base}.json`;
      a.click();
      global.setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      return true;
    }

    // Our own screen for a link: the browser's prompt box cuts long ones short
    function showShare(name, link, warning, file) {
      const local = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(global.location.hostname);
      $('shareTitle').textContent = T`Share “${name}”`;
      $('shareWarning').textContent = warning;
      $('shareWarning').classList.toggle('hidden', !warning);
      $('shareText').value = link;
      $('shareNote').textContent = [T`${link.length} characters.`, link.length > 4096 && T('Too long for one Telegram message.'), local && T('It only opens on your own network.')].filter(Boolean).join(' ');
      $('shareCopyBtn').textContent = T('Copy link');
      $('shareFileBtn').textContent = T('Share file');
      $('shareSendBtn').classList.toggle('hidden', !navigator.share);
      $('shareOverlay').classList.remove('hidden');
      $('shareFileBtn').classList.toggle('hidden', !file);
    }

    // The same screen for the lights of the light board. They fit in a short link, so there is no file
    shareLights = (name, code) => {
      const link = `${global.location.origin}${global.location.pathname}#board=${code}${name ? `.${encodeURIComponent(name)}` : ''}`;
      showShare(name || T('Light board route'), link, '', false);
    };

    async function share(entry, climbs) {
      try {
        // Everyone has the built-in maps: naming one is enough, unless you have a climb to send along
        const brief = entry.kind === 'builtin' && (climbs || C.proof(mapOf(entry))).every(C.isShipped);
        const data = entry.kind === 'builtin'
          ? { map: entry.builtin, climbs: (climbs || C.proof(mapOf(entry))).map(C.slim) }
          : packed(nameOf(entry), mapOf(entry), climbs);
        outgoing = { name: nameOf(entry), data };
        const link = brief ? `${global.location.origin}${global.location.pathname}#map=${entry.builtin}`
          : await shareLink(data);
        showShare(nameOf(entry), link, C.warning(mapOf(entry)), true);
      } catch (_) {
        global.alert(T('This browser cannot make share links. Use the map as text instead.'));
      }
    }

    async function copyLink() {
      const box = $('shareText');
      try {
        await navigator.clipboard.writeText(box.value);
      } catch (_) { // no clipboard on a plain http address: copy the selection instead
        box.select();
        box.setSelectionRange(0, box.value.length);
        if (!document.execCommand('copy')) return;
      }
      $('shareCopyBtn').textContent = T('Copied ✓');
    }

    // A link that brought you here: #map=<the map> or ?map=<address of its JSON>. You are asked first.
    async function importLink() {
      // A route of the light board: #board=<its lights>.<its name>
      const sent = /^#board=([\w-]+)(?:\.(.*))?$/.exec(global.location.hash);
      if (sent) {
        C.stop();
        global.history.replaceState(null, '', global.location.pathname);
        if (!Board.decode(sent[1])) return global.alert(T('Could not open the route: the link is not complete.'));
        let name = '';
        try { name = decodeURIComponent(sent[2] || ''); } catch (_) { /* cut short */ }
        name = name.trim().slice(0, 40) || T('Shared route');
        if (![...Board.routes(), ...Board.mine].some((r) => r.code === sent[1] && !r.unsaved)) Board.saveRoute(name, sent[1]);
        Board.put({ code: sent[1] }, sent[1]);
        return goToBuiltin(Board.ID);
      }
      const code = global.location.hash.startsWith('#map=') ? global.location.hash.slice(5) : '';
      const url = new URLSearchParams(global.location.search).get('map');
      if (!code && !url) return;
      C.stop();
      global.history.replaceState(null, '', global.location.pathname); // so a reload does not ask again
      try {
        let entry;
        if (BUILTIN.some((b) => b.id === code)) return goToBuiltin(code);
        if (SPLIT[code]) return goToBuiltin(SPLIT[code][0]);
        if (code) {
          const shared = await readLink(code);
          if (shared.builtin) {
            takeIn(shared.climbs);
            const id = SPLIT[shared.builtin]
              ? BUILTIN.find((b) => shared.climbs.some((c) => C.proves(c, mapOf(builtinEntry(b.id)))))?.id || SPLIT[shared.builtin][0]
              : shared.builtin;
            goToBuiltin(id);
            const old = outdated(shared.climbs);
            if (old) global.alert(old);
            return;
          }
          entry = { kind: 'own', shared: true, ...shared };
        } else {
          const data = await fetchMap(url);
          entry = { kind: 'url', url, name: data.name || T('Shared map'), data };
        }
        const what = (data) => JSON.stringify(plain(clean(data)));
        const same = list.findIndex((e) => !gearOf(e) && JSON.stringify(plain(mapOf(e))) === what(entry.data));
        if (same >= 0) {
          C.absorb(entry.data.climbs); // you have the map already: keep the proof that came with it
          return goTo(same);
        }
        if (global.confirm(T`Add the map "${entry.name}" to your wall?${caution(entry.data)}`)) add(entry);
      } catch (e) {
        global.alert(T`Could not open the shared map: ${e.message}`);
      }
    }

    // The map at x with just the one climb, so any of them can be sent
    shareOne = (x, climb) => share(list[indexAt(x)], [climb]);

    function open() {
      $('mapsText').value = '';
      $('mapSearch').value = '';
      only = null;
      undone = false;
      render();
      overlay.classList.remove('hidden');
    }

    // Your best climbs of the built-in maps, as one bundle to load on another device or put into the map files
    $('mapClimbsBtn').addEventListener('click', () => {
      const climbs = [...new Set(builtins().flatMap((map) => C.proof(map)))].map(C.slim);
      if (!climbs.length) return global.alert(T('No saved climbs on the built-in maps yet.'));
      sendFile('chalk-climbs', { climbs });
    });

    // All the game keeps on this device, in one file: recordings, maps, light board routes, marks, lessons and settings.
    // Only the built-in maps stay out, which come with the game
    const stored = () => Object.fromEntries(Object.keys(global.localStorage)
      .filter((key) => key.startsWith('chalk.') && key !== 'chalk.builtins').map((key) => [key, global.localStorage.getItem(key)]));
    $('backupBtn').addEventListener('click', () => sendFile(`chalk-backup-${new Date().toISOString().slice(0, 10)}`, { backup: 1, data: stored() }));

    // Puts a backup in the place of everything there is, and opens the game again with it
    function restore(data) {
      const fresh = Object.entries(data || {}).filter(([key, value]) => key.startsWith('chalk.') && typeof value === 'string');
      if (!fresh.length) throw new Error(T('the backup is empty'));
      if (!global.confirm(T('Restore this backup? It replaces all the recordings, maps and settings on this device.'))) return;
      const before = Object.entries(stored());
      const put = (entries) => {
        for (const key of Object.keys(stored())) global.localStorage.removeItem(key);
        for (const [key, value] of entries) global.localStorage.setItem(key, value);
      };
      try {
        put(fresh);
      } catch (_) {
        put(before);
        throw new Error(T('there is no room for it in this browser'));
      }
      global.Storage.prototype.setItem = () => {}; // what this page still has in memory must not be saved over it on the way out
      global.location.reload();
    }

    $('shareCopyBtn').addEventListener('click', copyLink);
    $('shareSendBtn').addEventListener('click', () => {
      navigator.share({ url: $('shareText').value }).catch(() => {}); // closing the sheet is fine
    });
    $('shareFileBtn').addEventListener('click', async () => {
      if (await sendFile(outgoing.name, outgoing.data)) $('shareFileBtn').textContent = T('Saved to Downloads ✓');
    });
    $('shareCloseBtn').addEventListener('click', () => $('shareOverlay').classList.add('hidden'));
    $('mapsCloseBtn').addEventListener('click', () => overlay.classList.add('hidden'));
    $('mapBlankBtn').addEventListener('click', () => {
      const title = ownName(T('New map'));
      if (!title) return;
      add({ kind: 'own', name: title, data: plain(mapOf({ kind: 'own' })) });
      edit(list.length - 1);
    });
    // A pasted or opened map, climbs of a built-in map, a bundle of climbs, or a backup
    function loadText(text) {
      try {
        const data = JSON.parse(text);
        if (data.backup) return restore(data.data);
        if (data.climbs && !data.holds) {
          const climbs = C.clean(data.climbs);
          takeIn(climbs);
          global.alert(T`${climbs.length} climbs loaded. ${outdated(climbs)}`.trim());
          return render();
        }
        const level = clean(data);
        const map = { ...plain(level), climbs: climbsOf(data, level) };
        const warning = caution(map);
        if (warning && !global.confirm(T`Load this map?${warning}`)) return;
        const title = ownName(typeof data.name === 'string' ? data.name : T('Pasted map'));
        if (title) add({ kind: 'own', name: title, data: map });
      } catch (e) {
        global.alert(T`Could not load that map: ${e.message}`);
      }
    }
    $('mapTextBtn').addEventListener('click', () => loadText($('mapsText').value));
    $('mapFile').addEventListener('change', async () => {
      const file = $('mapFile').files[0];
      $('mapFile').value = ''; // so the same file can be picked again
      if (file) loadText(await file.text());
    });
    $('mapUrlBtn').addEventListener('click', async () => {
      const url = $('mapUrl').value.trim();
      if (!url) return;
      try {
        const data = await fetchMap(url);
        const warning = caution(data);
        if (warning && !global.confirm(T`Load this map?${warning}`)) return;
        add({ kind: 'url', url, name: data.name || url.split('/').pop().slice(0, 40), data });
        $('mapUrl').value = '';
      } catch (e) {
        global.alert(T`Could not download the map: ${e.message}\nThe site has to allow it: GitHub "raw" links do.`);
      }
    });

    // Where you were standing, to come back to after closing the game: which map, and how far into it
    const last = read('chalk.spot');
    let kept = '';
    function rememberSpot() {
      const map = indexAt(game.x);
      if (!spans[map]) return;
      const spot = { map, x: Math.round((game.x - spans[map].shift) * 10) / 10 };
      if (JSON.stringify(spot) === kept) return;
      kept = JSON.stringify(spot);
      write('chalk.spot', spot);
    }
    function returnToSpot() {
      if (last && spans[last.map] && Number.isFinite(last.x)) game.travel(last.x + spans[last.map].shift);
    }
    returnToSpot();

    // Travel
    const step = (by) => () => {
      const index = nextTo(indexAt(game.bound), by); // a tap on the way goes one further
      if (index >= 0) walkTo(index);
    };
    // The name of the map you are on, and an arrow for each side that has another
    function showPlace() {
      const index = indexAt(game.bound);
      const title = list[index] ? nameOf(list[index]) : T('Maps');
      if ($('mapNameText').textContent !== title) $('mapNameText').textContent = title;
      $('mapNameBtn').classList.toggle('builtin', list[index]?.kind === 'builtin');
      const fixed = Boolean(list[index] && (gearOf(list[index]) || isBoard(list[index])));
      const climbing = $('mapNav').classList.contains('climbing'); // the game says so
      $('editBtn').disabled = fixed || climbing;
      $('editBtn').title = T(climbing ? 'Come down to edit the wall' : fixed ? 'There is nothing to edit here' : 'Edit the wall');
      $('mapPrevBtn').classList.toggle('hidden', nextTo(index, -1) < 0);
      $('mapNextBtn').classList.toggle('hidden', nextTo(index, 1) < 0);
    }
    $('mapPrevBtn').addEventListener('click', step(-1));
    $('mapNextBtn').addEventListener('click', step(1));
    $('mapNameBtn').addEventListener('click', open);
    C.start();
    global.setInterval(() => {
      $('mapNav').classList.toggle('hidden', editing !== null);
      if (editing !== null) return;
      // a replay's climber is not you
      if (!['watching', 'tutorial'].some((c) => document.body.classList.contains(c))) rememberSpot();
      showPlace();
      // A lesson or the editor has the wall to itself: a link opened meanwhile waits until it is over
      if (linked && $('loading').classList.contains('hidden') && !document.body.classList.contains('tutorial')) {
        linked = false;
        importLink();
      }
    }, 200);
    let linked = false;
    global.addEventListener('hashchange', () => { linked = true; });
    ready = updateBuiltins().then((changed) => {
      $('loading').classList.add('hidden');
      if (changed && editing === null) {
        show(-1); // the start
        returnToSpot(); // the maps have only just arrived
      }
      importLink(); // after the built-ins, so it is not walked away from
    });
    return { open };
  }

  let ready = null;
  let place = null;

  global.ChalkMaps = {
    wall,
    save,
    original,
    start,
    indexAt,
    share: (x, climb) => shareOne(x, climb),
    shareLights: (name, code) => shareLights(name, code),
    get ready() { return ready; },
    place: (id) => place(id),
    get editing() { return editing; },
    // The name of the map in the editor. It is not part of what a recording is checked against
    get name() { return editing === null ? '' : nameOf(list[editing]); },
    rename(name) {
      const title = (name || '').trim().slice(0, 40);
      if (editing === null || !title) return;
      list[editing].name = title;
      persist();
    },
    get rope() { return rope; },
    // Whether the map around x can be climbed on rope
    canRope: (x) => Boolean(spans[indexAt(x)]?.rope),
    setRope(on) { rope = on; write('chalk.rope', on); },
    // Opens map `index` in the editor. A built-in one is never edited: you are offered a copy of it.
    // false: there is no such map. null: you said no.
    // again: the name of the one that was open before a reload, which asks nothing twice
    edit(index, again) {
      const entry = list[index];
      if (!entry) return false;
      if (again !== undefined && (entry.kind === 'builtin' || nameOf(entry) !== again)) return false;
      if (gearOf(entry)) return false;
      if (isBoard(entry)) {
        global.alert(T('The light board has no editor. Stand on its mat and tap the holds to light them.'));
        return null;
      }
      if (entry.kind === 'builtin') {
        if (!global.confirm(T`"${nameOf(entry)}" is built in and cannot be changed. Make your own copy to edit?`)) return null;
        index += 1;
        list.splice(index, 0, { kind: 'own', name: T`${nameOf(entry)} (mine)`, from: entry.builtin, data: plain(mapOf(entry)) });
        persist();
      }
      staked = atStake(index);
      if (staked.length && again === undefined && !global.confirm(T`Any change to the holds, bolts, anchors or belays will delete the ${countOf(staked)} of this map. Edit anyway?`)) return null;
      editing = index;
      return true;
    },
    // Climbs the changes have ended go only now, so undoing a change in the editor saves them
    endEdit() {
      const index = editing;
      editing = null;
      if (index !== null) {
        const map = mapOf(list[index]);
        const gone = staked.filter((c) => !C.proves(c, map));
        staked = [];
        if (gone.length) {
          C.forget(gone);
          global.alert(T`${countOf(gone)} deleted: the map changed.`);
        }
      }
      return index;
    },
    startOf: (index) => spans[index]?.start,
    // The other maps on the wall, the closest to x first: how far along the wall each sits, and the map itself
    others: (x) => spans.map((span, i) => ({ span, i }))
      .filter(({ span, i }) => span && i !== indexAt(x) && !gearOf(list[i]) && !isBoard(list[i]))
      .map(({ span, i }) => ({ shift: span.shift, map: () => mapOf(list[i]), away: Math.max(span.left - x, x - span.right) }))
      .sort((a, b) => a.away - b.away),
    // Whether two places on the wall are on the same map
    together: (a, b) => editing !== null || indexAt(a) === indexAt(b),
    startNear: (x) => spans[indexAt(x)]?.start,
    // For climbs: the map around x, in its own coordinates, and how far along the wall it sits
    mapAt: (x) => mapOf(list[editing ?? indexAt(x)] || {}),
    // A climb saved while its map is being edited can be ended by that edit, like the ones from before
    stake(climb) { if (editing !== null && climb) staked.push(climb); },
    shiftAt: (x) => (editing === null ? spans[indexAt(x)]?.shift || 0 : 0),
    packed: (level) => packed('', level),
    climbsOf,
    icon,
    iconButton,
    styleIcons,
  };
})(window);
