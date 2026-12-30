/* Chalk — the maps that make up your wall.
 * Each map is a small layout of its own (see level.js). The wall is every loaded map side by side, in list order.
 * Built-in maps live in maps/*.json and are read-only: editing one makes your own copy.
 */
(function (global) {
  'use strict';
  const L = global.ChalkLevel;

  const BUILTIN = [
    { id: 'grade5', name: 'Grade 5 and easier' },
    { id: 'grade6', name: 'Grade 6' },
    { id: 'grade7', name: 'Grade 7' },
    { id: 'grade8', name: 'Grade 8 and up' },
    { id: 'boulders', name: 'Boulders' },
  ];
  const GAP = 2.4;     // bare wall between two maps (m)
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

  const cache = read('chalk.builtins') || {}; // the built-in maps as last fetched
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
        list.push({ kind: 'own', name: 'My wall', data: plain(level) });
      } catch (_) { /* unreadable: leave it where it is */ }
    }
  }
  let warned = false; // said once, until saving works again
  function persist() {
    const saved = write('chalk.maps', list);
    if (!saved && !warned) {
      global.alert('Your maps could not be saved in this browser: there may be no room left. Copy or share this map before closing the game, or delete some old climbs or maps.');
    }
    warned = !saved;
  }

  let editing = null; // index of the map in the editor, which then is the whole wall
  let staked = [];    // your climbs that this edit can end
  let spans = [];     // where each map landed on the wall: { left, right, start }

  const nameOf = (e) => (e.kind === 'builtin' ? BUILTIN.find((b) => b.id === e.builtin)?.name || e.builtin : e.name);
  const dataOf = (e) => (e.kind === 'builtin' ? cache[e.builtin] : e.data);

  function mapOf(entry) {
    try {
      if (dataOf(entry)) return clean(dataOf(entry));
    } catch (_) { /* a broken map shows as bare wall */ }
    return clean({ version: 1, spawn: { x: EMPTY / 2 }, holds: [], belays: [], bolts: [], anchors: [] });
  }

  function compose() {
    const wall = { version: 1, spawn: { x: 2 }, rope, holds: [], labels: [], belays: [], bolts: [], anchors: [], images: [] };
    let cursor = 0;
    spans = list.map((entry) => {
      const map = mapOf(entry);
      const xs = LISTS.flatMap((k) => (map[k] || []).map((i) => i.x));
      const min = xs.length ? Math.min(...xs) : 0;
      const width = xs.length ? Math.max(...xs) - min : EMPTY;
      const shift = (x) => Math.round((x + cursor - min) * 100) / 100;
      for (const k of LISTS) wall[k].push(...(map[k] || []).map((i) => ({ ...i, x: shift(i.x) })));
      const span = { left: cursor, right: cursor + width, start: shift(map.spawn.x), shift: Math.round((cursor - min) * 100) / 100 };
      cursor += width + GAP;
      return span;
    });
    if (spans.length) wall.spawn.x = spans[0].start;
    return wall;
  }

  const wall = () => (editing === null ? compose() : { ...mapOf(list[editing]), rope });

  function indexAt(x) {
    const away = (s) => Math.max(0, s.left - x, x - s.right);
    return spans.reduce((best, s, i) => (away(s) < away(spans[best]) ? i : best), 0);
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
      list[editing] = { kind: 'own', name: `${nameOf(entry)} (mine)`, from: entry.builtin };
    }
    list[editing].data = plain(level);
    persist();
  }

  // Your climbs that count for map `index` and for no other map there is: changing it can end them
  function atStake(index) {
    const others = [...list.filter((_, i) => i !== index), ...BUILTIN.map((b) => builtinEntry(b.id))].map(mapOf);
    return C.yours(mapOf(list[index])).filter((c) => !others.some((map) => C.proves(c, map)));
  }
  const countOf = (climbs) => (climbs.length === 1 ? '1 recorded climb' : `${climbs.length} recorded climbs`);
  // What to add when climbs that came in no longer count for any map here
  const outdated = (climbs) => {
    const maps = [...list, ...BUILTIN.map((b) => builtinEntry(b.id))].map(mapOf);
    const old = climbs.filter((c) => !maps.some((map) => C.proves(c, map)));
    return old.length ? `${countOf(old)} will not show: made on another version of the map.` : '';
  };

  // The built-in map your copy started from, if it did
  const original = () => (editing !== null && list[editing].from ? cache[list[editing].from] : null);

  // ---------------------------------------------------------------------------
  // Loading
  // ---------------------------------------------------------------------------
  async function fetchMap(url) {
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`The address answered ${res.status}.`);
    const data = JSON.parse(await res.text());
    const level = clean(data);
    return { ...plain(level), name: typeof data.name === 'string' ? data.name.slice(0, 40) : '', climbs: C.clean(data.climbs).map(C.slim) };
  }

  async function loadClimbs() {
    try {
      const data = await (await fetch('maps/climbs.json', { cache: 'no-cache' })).json();
      C.ship(data.climbs); // links need not carry these: everyone has them
    } catch (_) { /* none to be had */ }
  }

  async function updateBuiltins() {
    let changed = false;
    await Promise.all([loadClimbs(), ...BUILTIN.map(async ({ id }) => {
      try {
        const data = await fetchMap(`maps/${id}.json`);
        if (JSON.stringify(data) === JSON.stringify(cache[id])) return;
        cache[id] = data;
        C.absorb(data.climbs);
        changed = true;
      } catch (_) { /* offline or opened as a file: keep what we had */ }
    })]);
    if (changed) write('chalk.builtins', cache);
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
    if (BUILTIN.some((b) => b.id === data.map)) return { builtin: data.map, climbs: C.clean(data.climbs) };
    return { name: typeof data.name === 'string' ? data.name.slice(0, 40) : 'Shared map', data: { ...plain(clean(data)), climbs: C.clean(data.climbs).map(C.slim) } };
  }

  // ---------------------------------------------------------------------------
  // The screen: the arrows to travel between maps, and the list of maps
  // ---------------------------------------------------------------------------
  let shareOne = () => {}; // set up with the screen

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

    // What to tell someone loading a map that nobody is known to have climbed
    const caution = (data) => {
      const warning = C.warning(clean(data), data.climbs);
      return warning ? `\n\nWARNING: ${warning}` : '';
    };

    function add(entry) {
      C.absorb(dataOf(entry)?.climbs);
      list.push(entry);
      persist();
      overlay.classList.add('hidden');
      show(list.length - 1);
    }

    const button = (text, label, action, disabled) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      b.title = label;
      b.setAttribute('aria-label', label);
      b.disabled = Boolean(disabled);
      b.addEventListener('click', action);
      return b;
    };

    const ownName = (fallback) => (global.prompt('Name of the map', fallback) || '').trim().slice(0, 40);

    function render() {
      $('mapsList').replaceChildren(...list.map((entry, i) => {
        const row = document.createElement('div');
        row.className = 'map-row';
        const name = button(nameOf(entry), `Go to ${nameOf(entry)}`, () => {
          overlay.classList.add('hidden');
          show(i);
        });
        name.className = 'map-name';
        const tag = document.createElement('small');
        tag.textContent = { builtin: 'built-in', url: 'from a link', own: 'yours' }[entry.kind];
        const { total, done } = C.status(mapOf(entry));
        if (!total) tag.textContent += ' · ⚠ no finish';
        else tag.textContent += done === total ? ' · ✓ climbed' : ` · ⚠ ${done}/${total} climbed`;
        name.append(tag);
        const move = (to) => () => {
          list.splice(to, 0, ...list.splice(i, 1));
          persist();
          show(to);
          render();
        };
        row.append(
          name,
          button('▲', 'Move left', move(i - 1), i === 0),
          button('▼', 'Move right', move(i + 1), i === list.length - 1),
          button('✎', 'Edit', () => { overlay.classList.add('hidden'); edit(i); }),
          button('🔗', 'Share a link', () => share(entry)),
          button('⧉', 'Make your own copy', () => {
            const title = ownName(`${nameOf(entry)} copy`);
            if (title) add({ kind: 'own', name: title, from: entry.builtin || entry.from, data: plain(mapOf(entry)) });
          }),
        );
        if (entry.kind === 'url') {
          row.append(button('↻', 'Download again', async () => {
            try {
              entry.data = await fetchMap(entry.url);
              C.absorb(entry.data.climbs);
              persist();
              show(i);
            } catch (e) {
              global.alert(`Could not download the map: ${e.message}`);
            }
          }));
        }
        row.append(button('✕', 'Remove from the wall', () => {
          if (entry.kind === 'own' && !global.confirm(`Delete "${entry.name}"? Copy its text first if you want to keep it.`)) return;
          list.splice(i, 1);
          persist();
          show(Math.max(0, i - 1));
          render();
        }));
        return row;
      }));
      $('mapsBuiltin').replaceChildren(...BUILTIN
        .filter((b) => !list.some((e) => e.builtin === b.id && e.kind === 'builtin'))
        .map((b) => button(`+ ${b.name}`, `Add ${b.name}`, () => add(builtinEntry(b.id)))));
    }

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
        const warning = C.warning(mapOf(entry));
        const local = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(global.location.hostname);
        $('shareTitle').textContent = `Share “${nameOf(entry)}”`;
        $('shareWarning').textContent = warning;
        $('shareWarning').classList.toggle('hidden', !warning);
        $('shareText').value = link;
        $('shareNote').textContent = `${link.length} characters.${link.length > 4096 ? ' Too long for one Telegram message.' : ''}${local ? ' It only opens on your own network.' : ''}`;
        $('shareCopyBtn').textContent = 'Copy link';
        $('shareFileBtn').textContent = 'Share file';
        $('shareSendBtn').classList.toggle('hidden', !navigator.share);
        $('shareOverlay').classList.remove('hidden');
      } catch (_) {
        global.alert('This browser cannot make share links. Use the map as text instead.');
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
      $('shareCopyBtn').textContent = 'Copied ✓';
    }

    // A link that brought you here: #map=<the map> or ?map=<address of its JSON>. You are asked first.
    async function importLink() {
      const code = global.location.hash.startsWith('#map=') ? global.location.hash.slice(5) : '';
      const url = new URLSearchParams(global.location.search).get('map');
      if (!code && !url) return;
      C.stop();
      global.history.replaceState(null, '', global.location.pathname); // so a reload does not ask again
      try {
        let entry;
        const open = (id) => {
          const have = list.findIndex((e) => e.kind === 'builtin' && e.builtin === id);
          if (have >= 0) return show(have);
          if (global.confirm(`Add the map "${BUILTIN.find((b) => b.id === id).name}" to your wall?`)) add(builtinEntry(id));
        };
        if (BUILTIN.some((b) => b.id === code)) return open(code);
        if (code) {
          const shared = await readLink(code);
          if (shared.builtin) {
            C.absorb(shared.climbs);
            open(shared.builtin);
            const old = outdated(shared.climbs);
            if (old) global.alert(old);
            return;
          }
          entry = { kind: 'own', ...shared };
        } else {
          const data = await fetchMap(url);
          entry = { kind: 'url', url, name: data.name || 'Shared map', data };
        }
        const what = (data) => JSON.stringify(plain(clean(data)));
        const same = list.findIndex((e) => JSON.stringify(plain(mapOf(e))) === what(entry.data));
        if (same >= 0) {
          C.absorb(entry.data.climbs); // you have the map already: keep the proof that came with it
          return show(same);
        }
        if (global.confirm(`Add the map "${entry.name}" to your wall?${caution(entry.data)}`)) add(entry);
      } catch (e) {
        global.alert(`Could not open the shared map: ${e.message}`);
      }
    }

    // The map at x with just the one climb, so any of them can be sent
    shareOne = (x, climb) => share(list[indexAt(x)], [climb]);

    function open() {
      $('mapsText').value = '';
      render();
      overlay.classList.remove('hidden');
    }

    // Your best climbs of the built-in maps, as the file the game ships them in
    $('mapClimbsBtn').addEventListener('click', () => {
      const climbs = [...new Set(BUILTIN.flatMap((b) => C.proof(mapOf(builtinEntry(b.id)))))].map(C.slim);
      if (!climbs.length) return global.alert('No saved climbs on the built-in maps yet.');
      sendFile('chalk-climbs', { climbs });
    });

    $('shareCopyBtn').addEventListener('click', copyLink);
    $('shareSendBtn').addEventListener('click', () => {
      navigator.share({ url: $('shareText').value }).catch(() => {}); // closing the sheet is fine
    });
    $('shareFileBtn').addEventListener('click', async () => {
      if (await sendFile(outgoing.name, outgoing.data)) $('shareFileBtn').textContent = 'Saved to Downloads ✓';
    });
    $('shareCloseBtn').addEventListener('click', () => $('shareOverlay').classList.add('hidden'));
    $('mapsCloseBtn').addEventListener('click', () => overlay.classList.add('hidden'));
    $('mapBlankBtn').addEventListener('click', () => {
      const title = ownName('New map');
      if (!title) return;
      add({ kind: 'own', name: title, data: plain(mapOf({ kind: 'own' })) });
      edit(list.length - 1);
    });
    // A pasted or opened map, climbs of a built-in map, or a bundle of climbs
    function loadText(text) {
      try {
        const data = JSON.parse(text);
        if (data.climbs && !data.holds) {
          const climbs = C.clean(data.climbs);
          C.absorb(climbs);
          const known = BUILTIN.find((b) => b.id === data.map);
          if (known && !list.some((e) => e.kind === 'builtin' && e.builtin === known.id)) return add(builtinEntry(known.id));
          global.alert(`${climbs.length} climbs loaded. ${outdated(climbs)}`.trim());
          return render();
        }
        const map = { ...plain(clean(data)), climbs: C.clean(data.climbs).map(C.slim) };
        const warning = caution(map);
        if (warning && !global.confirm(`Load this map?${warning}`)) return;
        const title = ownName(typeof data.name === 'string' ? data.name : 'Pasted map');
        if (title) add({ kind: 'own', name: title, data: map });
      } catch (e) {
        global.alert(`Could not load that map: ${e.message}`);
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
        if (warning && !global.confirm(`Load this map?${warning}`)) return;
        add({ kind: 'url', url, name: data.name || url.split('/').pop().slice(0, 40), data });
        $('mapUrl').value = '';
      } catch (e) {
        global.alert(`Could not download the map: ${e.message}\nThe site has to allow it: GitHub "raw" links do.`);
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
      const index = indexAt(game.x) + by;
      if (spans[index]) game.travel(spans[index].start);
    };
    $('mapPrevBtn').addEventListener('click', step(-1));
    $('mapNextBtn').addEventListener('click', step(1));
    $('mapNameBtn').addEventListener('click', open);
    C.start();
    global.setInterval(() => {
      $('mapNav').classList.toggle('hidden', editing !== null);
      if (editing !== null) return;
      // a replay's climber is not you
      if (!['watching', 'tutorial'].some((c) => document.body.classList.contains(c))) rememberSpot();
      const index = indexAt(game.x);
      const title = list[index] ? nameOf(list[index]) : 'Maps';
      if ($('mapNameBtn').textContent !== title) $('mapNameBtn').textContent = title;
      $('mapPrevBtn').disabled = index <= 0;
      $('mapNextBtn').disabled = index >= list.length - 1;
    }, 200);

    // A lesson has the wall to itself: what would change it waits until the lesson is over
    const waiting = [];
    const whenFree = (action) => (document.body.classList.contains('tutorial') ? waiting.push(action) : action());
    global.addEventListener('hashchange', () => whenFree(() => { if (editing === null) importLink(); }));
    ready = updateBuiltins().then((changed) => whenFree(() => {
      if (changed && editing === null) {
        show(0);
        returnToSpot(); // the maps may only just have arrived
      }
      importLink(); // after the built-ins, so it is not walked away from
    }));
    // Put the wall back after a lesson
    back = (x) => {
      game.setLevel(wall());
      game.travel(x);
      for (const action of waiting.splice(0)) action();
    };
    return { open };
  }

  let ready = null;
  let back = null;

  global.ChalkMaps = {
    wall,
    save,
    original,
    start,
    indexAt,
    share: (x, climb) => shareOne(x, climb),
    get ready() { return ready; },
    back: (x) => back(x),
    get editing() { return editing; },
    get rope() { return rope; },
    setRope(on) { rope = on; write('chalk.rope', on); },
    // Opens map `index` in the editor. A built-in one is never edited: you are offered a copy of it.
    // false: there is no such map. null: you said no.
    edit(index) {
      const entry = list[index];
      if (!entry) return false;
      if (entry.kind === 'builtin') {
        if (!global.confirm(`"${nameOf(entry)}" is built in and cannot be changed. Make your own copy to edit?`)) return null;
        index += 1;
        list.splice(index, 0, { kind: 'own', name: `${nameOf(entry)} (mine)`, from: entry.builtin, data: plain(mapOf(entry)) });
        persist();
      }
      staked = atStake(index);
      if (staked.length && !global.confirm(`${countOf(staked)} of yours only exist${staked.length === 1 ? 's' : ''} for this map. ` +
        'Moving or changing a hold, bolt, anchor or belay that a climb uses will delete that climb. Edit anyway?')) return null;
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
          global.alert(`${countOf(gone)} deleted: the map changed.`);
        }
      }
      return index;
    },
    startOf: (index) => spans[index]?.start,
    startNear: (x) => spans[indexAt(x)]?.start,
    // For climbs: the map around x, in its own coordinates, and how far along the wall it sits
    mapAt: (x) => mapOf(list[indexAt(x)] || {}),
    shiftAt: (x) => (editing === null ? spans[indexAt(x)]?.shift || 0 : 0),
    packed: (level) => packed('', level),
  };
})(window);
