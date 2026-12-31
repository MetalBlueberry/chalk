/* Chalk — the in-game wall editor. Tap the wall to add a block, tap a block to remove it, drag to scroll. */
(function (global) {
  'use strict';
  const game = global.ChalkGame;
  const L = global.ChalkLevel;
  const M = global.ChalkMaps;
  const $ = (id) => document.getElementById(id);
  const canvas = game.canvas;
  const panel = $('editorPanel');

  const COLORS = ['yellow', 'blue', 'red', 'green', 'purple', 'teal', 'white', 'black'];
  const pick = { tool: 'hold', color: 'yellow', start: 0, kind: 'jug', big: false, both: false, dir: 0 };
  const H = global.ChalkHolds;
  let tab = 'holds'; // the page of the panel: holds, route or map. With tool 'none' a tap on empty wall adds nothing
  let mixing = false; // the sliders for a colour of your own are out
  let note = null;   // what the last tap did, or why it did nothing: { text, bad }
  let selected = -1;
  let chosenFixture = null; // a selected bolt, anchor or belay: { list, index }
  let open = false;
  let drag = null;
  const touches = new Map(); // fingers on the wall, for pinch zooming
  let pinching = false;
  const history = [];        // earlier layouts, newest last

  // Undo: remember the layout as it was before each change
  function remember(before) {
    if (before === L.stringify(game.level)) return;
    history.push(before);
    if (history.length > 100) history.shift();
    $('undoBtn').disabled = false;
  }
  function undo() {
    if (!history.length || drag) return;
    game.setLevel({ ...L.parse(history.pop()), rope: M.rope });
    M.save(game.level);
    $('undoBtn').disabled = !history.length;
    select(-1);
  }

  const commit = (level) => {
    const before = L.stringify(game.level);
    level.rope = M.rope;
    game.setLevel(level);
    M.save(level);
    remember(before);
    refresh();
  };
  const round = (v) => Math.round(v * 100) / 100;

  const copy = () => L.parse(L.stringify(game.level));

  function select(index) {
    selected = index;
    note = null;
    game.select(index);
    chosenFixture = null;
    game.selectFixture(null);
    if (index >= 0) {
      tab = 'holds';
      pick.tool = 'hold';
      const h = game.level.holds[index];
      pick.color = h.color;
      pick.start = h.start || 0;
      pick.kind = h.kind || 'jug';
      pick.big = Boolean(h.big);
      pick.dir = h.dir || 0;
      pick.both = Boolean(h.both);
    } else {
      pick.start = 0;
    }
    refresh();
  }

  function selectFixture(fixture) {
    select(-1);
    chosenFixture = fixture;
    game.selectFixture(fixture);
    refresh();
  }

  function mark(button, on) {
    button.classList.toggle('on', on);
    button.setAttribute('aria-pressed', on);
  }

  // One line for what you are doing now
  function help() {
    if (note) return note.text;
    if (mixing) return selected >= 0 ? 'Slide to change the colour of this hold.' : 'Slide to mix a colour. What you place next will have it.';
    if (selected >= 0) return `Drag anywhere to move it${pick.kind === 'edge' ? ', or its arrow to turn it' : ''}. Tap away to let go.`;
    if (chosenFixture) return 'Drag anywhere to move it. Tap away to let go.';
    return {
      hold: 'Tap the wall to add a hold, or a hold to change it.',
      belay: 'Tap where the auto belay hangs, above the finish.',
      bolt: 'Tap where a bolt goes, for your quickdraws.',
      anchor: 'Tap where a rope route ends, by its finish. A map can have many.',
      label: 'Tap where the label goes, or a label to change it.',
      first: 'Tap the holds a boulder starts from, one for each hand. A Big one can take both.',
      finish: 'Tap the hold where a route ends. A map can have many.',
      start: 'Tap where the climber stands at first.',
      none: 'Your changes are saved as you make them.',
    }[pick.tool];
  }

  // Each page starts with the tool you most likely want; for the route, the last one you used
  let routeTool = 'finish';
  function setTab(name) {
    tab = name;
    mixing = false;
    pick.tool = { holds: 'hold', route: routeTool, map: 'none' }[name];
    select(-1);
  }

  function refresh() {
    for (const b of panel.querySelectorAll('[data-tab]')) mark(b, b.dataset.tab === tab);
    for (const row of panel.querySelectorAll('[data-page]')) row.classList.toggle('hidden', row.dataset.page !== tab || mixing); // mixing a colour needs the room
    $('editorColors').classList.toggle('hidden', tab !== 'holds' && pick.tool !== 'label');
    const missing = L.styles(game.level);
    for (const b of $('climbAs').children) {
      b.classList.toggle('works', !missing[b.dataset.style]);
      b.setAttribute('aria-label', `${b.textContent}: ${missing[b.dataset.style] ? 'not yet' : 'works'}`);
    }
    $('editorHelp').textContent = help();
    $('editorHelp').classList.toggle('bad', Boolean(note?.bad));
    $('resetLevelBtn').classList.toggle('hidden', !M.original());
    $('editNameBtn').querySelector('span').textContent = M.name;
    for (const b of panel.querySelectorAll('[data-tool]')) mark(b, b.dataset.tool === pick.tool);
    mark($('bigToggle'), pick.big);
    for (const b of panel.querySelectorAll('.edge-only')) b.classList.toggle('hidden', mixing || tab !== 'holds' || pick.kind !== 'edge');
    mark($('bothBtn'), pick.kind === 'edge' && pick.both);
    drawIcons();
    for (const b of panel.querySelectorAll('[data-kind]')) mark(b, b.dataset.kind === pick.kind);
    $('deleteBtn').classList.toggle('hidden', selected < 0 && !chosenFixture);
    for (const b of panel.querySelectorAll('[data-color]')) mark(b, b.dataset.color === pick.color);
    showColor();
  }

  // Changes the selected block, if there is one
  function changeSelected(change) {
    if (selected < 0) return;
    const level = copy();
    const hold = level.holds[selected];
    change(hold);
    commit(level);
    select(level.holds.indexOf(hold));
  }

  function chooseColor(color) {
    pick.color = color;
    if (pick.tool !== 'label') pick.tool = 'hold';
    changeSelected((h) => { h.color = color; });
    refresh();
  }

  // Writes the picked kind, size and edge direction onto a block
  function dress(hold) {
    delete hold.kind;
    delete hold.big;
    delete hold.dir;
    delete hold.both;
    delete hold.start;
    if (pick.kind !== 'jug') hold.kind = pick.kind;
    if (pick.big) hold.big = true;
    if (pick.start) hold.start = pick.start;
    if (pick.kind === 'edge' && pick.dir) hold.dir = pick.dir;
    if (pick.kind === 'edge' && pick.both) hold.both = true;
  }

  for (const b of panel.querySelectorAll('[data-kind]')) {
    b.addEventListener('click', () => {
      pick.tool = 'hold';
      pick.kind = b.dataset.kind;
      if (pick.kind === 'chip') { // hands cannot use it
        pick.big = false;
        pick.start = 0;
      }
      changeSelected((h) => {
        dress(h);
        h.shape = H.randomShape(pick.kind);
        if (pick.kind === 'chip') delete h.type;
      });
      refresh();
    });
  }
  $('bigToggle').addEventListener('click', () => {
    pick.tool = 'hold';
    pick.big = !pick.big;
    if (pick.big && pick.kind === 'chip') pick.kind = 'jug';
    if (!pick.big && pick.start === 2) pick.start = 1; // no room for both hands
    changeSelected(dress);
    refresh();
  });
  $('turnBtn').addEventListener('click', () => {
    pick.dir = (pick.dir + 15) % 360;
    changeSelected(dress);
    refresh();
  });

  $('bothBtn').addEventListener('click', () => {
    pick.both = !pick.both;
    changeSelected(dress);
    refresh();
  });

  // A little picture of each kind on its button, in the colour you are placing
  const icons = [...panel.querySelectorAll('[data-kind], #bigToggle')].map((button) => {
    const icon = document.createElement('canvas');
    icon.className = 'kind-icon';
    button.prepend(icon);
    return { icon, kind: button.dataset.kind };
  });
  function drawIcons() {
    const dpr = Math.min(global.devicePixelRatio || 1, 2);
    for (const { icon, kind } of icons) {
      icon.width = 34 * dpr;
      icon.height = 24 * dpr;
      const ctx = icon.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const hold = kind ? { kind: kind === 'jug' ? undefined : kind } : { big: true };
      const r = kind === 'chip' ? 4.5 : kind ? 8 : 11;
      H.drawHold(ctx, 17, kind === 'edge' ? 10 : 12, r, { ...hold, color: pick.color, shape: 0 });
    }
  }

  for (const color of COLORS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'swatch';
    b.dataset.color = color;
    b.setAttribute('aria-label', color);
    b.style.background = game.paletteFor(color).fill;
    onHold(b, () => {
      chooseColor(color);
      mix(true);
    }, () => {
      mixing = false;
      chooseColor(color);
    });
    $('editorColors').append(b);
  }

  // A press that lasts does one thing, a tap another
  function onHold(button, held, tapped) {
    let timer = null;
    let done = false;
    const cancel = () => clearTimeout(timer);
    button.addEventListener('pointerdown', () => {
      done = false;
      cancel();
      timer = setTimeout(() => { done = true; held(); }, 450);
    });
    for (const type of ['pointerup', 'pointerleave', 'pointercancel']) button.addEventListener(type, cancel);
    button.addEventListener('contextmenu', (e) => e.preventDefault()); // what a long press opens on a phone
    button.addEventListener('click', (e) => {
      cancel();
      if (done) done = false; // the end of the long press
      else tapped(e);
    });
  }

  // A colour of your own, from three sliders. What is selected changes as you slide; undo takes it back in one go
  const sliders = { h: $('mixHue'), s: $('mixStrength'), l: $('mixLight') };
  let mixed = ''; // the colour the sliders stand for
  let unmixed = null; // the layout before this slide
  function toHsl(hex) {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const max = Math.max(r, g, b);
    const d = max - Math.min(r, g, b);
    const l = max - d / 2;
    const h = !d ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return { h: h * 60, s: d ? d / (1 - Math.abs(2 * l - 1)) * 100 : 0, l: l * 100 };
  }
  function toHex(h, s, l) {
    const a = s / 100 * Math.min(l, 100 - l) / 100;
    return `#${[0, 8, 4].map((n) => {
      const k = (n + h / 30) % 12;
      return Math.round((l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255).toString(16).padStart(2, '0');
    }).join('')}`;
  }
  function showColor() {
    const hex = game.paletteFor(pick.color).fill;
    $('currentColor').style.background = hex;
    $('colorMix').classList.toggle('hidden', !mixing);
    if (hex !== mixed) { // else the sliders stay where the finger put them
      const at = toHsl(hex);
      for (const k of ['h', 's', 'l']) sliders[k].value = Math.round(at[k]);
      mixed = hex;
    }
    const hue = Number(sliders.h.value);
    $('colorMix').style.setProperty('--full', toHex(hue, 100, 50));
    $('colorMix').style.setProperty('--grey', toHex(hue, 0, 50));
  }
  function mix(on) {
    mixing = on;
    note = null;
    refresh();
  }
  for (const slider of Object.values(sliders)) {
    slider.addEventListener('input', () => {
      mixed = toHex(...['h', 's', 'l'].map((k) => Number(sliders[k].value)));
      pick.color = mixed;
      if (selected >= 0) {
        unmixed ??= L.stringify(game.level);
        const level = copy();
        level.holds[selected].color = mixed;
        game.setLevel({ ...level, rope: M.rope });
      }
      refresh();
    });
    slider.addEventListener('change', () => {
      if (unmixed === null) return;
      M.save(game.level);
      remember(unmixed);
      unmixed = null;
    });
  }
  $('mixDoneBtn').addEventListener('click', () => mix(false));
  onHold($('currentColor'), () => mix(true), (e) => {
    if (mixing || e.detail === 0) mix(!mixing); // from the keyboard there is no holding it
    else say('This is the colour you place. Press and hold it to change it.');
  });
  for (const b of panel.querySelectorAll('[data-tool]')) {
    b.addEventListener('click', () => {
      pick.tool = tab === 'map' && pick.tool === b.dataset.tool ? 'none' : b.dataset.tool;
      if (tab === 'route') routeTool = pick.tool;
      select(-1);
    });
  }
  for (const b of panel.querySelectorAll('[data-tab]')) b.addEventListener('click', () => setTab(b.dataset.tab));
  $('deleteBtn').addEventListener('click', () => {
    if (chosenFixture) {
      removeFixture(chosenFixture);
      return select(-1);
    }
    if (selected < 0) return;
    const level = copy();
    level.holds.splice(selected, 1);
    select(-1);
    commit(level);
  });

  function blockAt(x, y) {
    let nearest = -1;
    let best = Math.max(0.16, 16 / game.scale);
    game.level.holds.forEach((h, i) => {
      const d = Math.hypot(h.x - x, h.y - y);
      if (d < best) { best = d; nearest = i; }
    });
    return nearest;
  }

  // The nearest belay, bolt or anchor
  function fixtureAt(x, y) {
    let best = Math.max(0.2, 20 / game.scale);
    let found = null;
    for (const list of ['belays', 'bolts', 'anchors']) {
      game.level[list].forEach((b, index) => {
        const d = Math.hypot(b.x - x, b.y - y);
        if (d < best) { best = d; found = { list, index }; }
      });
    }
    return found;
  }

  function removeFixture({ list, index }) {
    const level = copy();
    level[list].splice(index, 1);
    commit(level);
  }

  panel.addEventListener('click', () => { note = null; }, true); // a button is something new
  function say(text, bad = false) {
    note = { text, bad };
    refresh();
  }

  // How the map can be climbed so far. Tap one to know what it still needs
  const STYLES = { boulder: 'Boulder', belay: 'Auto belay', rope: 'Rope' };
  for (const [style, name] of Object.entries(STYLES)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.style = style;
    b.append(M.styleIcons([style]), name);
    b.addEventListener('click', () => {
      const missing = L.styles(game.level)[style];
      if (missing) return say(`${name}: ${missing}`, true);
      say({
        boulder: 'Boulder: ready. You top it with your hands on the finish.',
        belay: 'Auto belay: ready. You clip in on the mat and touch the finish.',
        rope: game.level.bolts.length ? 'Rope: ready. You clip the bolts on the way up, and the anchor ends it.'
          : 'Rope: ready, but there are no bolts to clip on the way up.',
      }[style]);
    });
    $('climbAs').append(b);
  }

  // Marks the hold at (x, y) as the finish or a start, or takes the mark off
  function markHold(x, y) {
    const finish = pick.tool === 'finish';
    const index = blockAt(x, y);
    const level = copy();
    const hold = level.holds[index];
    if (!hold) return say(`There is no hold there. Tap the hold where a ${finish ? 'route ends' : 'boulder starts'}.`, true);
    if (hold.kind === 'chip') return say(`That is a foothold: hands cannot use it, so it cannot be a ${finish ? 'finish' : 'start'}.`, true);
    if (finish && hold.start) return say('That hold is a start. Take that off with Start before making it the finish.', true);
    if (!finish && hold.type === 'finish') return say('That hold is the finish. Take that off with Finish before making it a start.', true);
    if (finish) {
      if (hold.type === 'finish') delete hold.type;
      else hold.type = 'finish';
      commit(level);
      return say(!hold.type ? 'It is an ordinary hold again.'
        : 'A route ends here. Tap it again to take that off.');
    }
    // Only a Big hold has room for both hands
    const hands = ((hold.start || 0) + 1) % (hold.big ? 3 : 2);
    if (hands) hold.start = hands;
    else delete hold.start;
    commit(level);
    if (!hold.big) {
      return say(hands ? 'One hand starts here. There is no room for both: that needs a Big hold.'
        : 'It is an ordinary hold again. Both hands need a Big hold.');
    }
    say(['It is an ordinary hold again.', 'One hand starts here. Tap it again for both hands.', 'Both hands start here. Tap it again to take that off.'][hands]);
  }

  // A tap on empty wall at (x, y) does whatever the selected tool does
  function tap(x, y) {
    // With something selected, tapping elsewhere only lets go of it
    if (selected >= 0 || chosenFixture) return select(-1);
    if (pick.tool === 'none') return;
    const level = copy();
    const px = round(x);

    if (pick.tool === 'start') {
      level.spawn.x = px;
    } else if (['belay', 'bolt', 'anchor'].includes(pick.tool)) {
      level[`${pick.tool}s`].push({ x: px, y: round(Math.max(0.9, y)) });
    } else if (pick.tool === 'label') {
      const text = global.prompt('Label text', '');
      if (!text || !text.trim()) return;
      level.labels.push({ x: px, y: round(Math.max(-0.2, y)), text: text.trim().slice(0, 60), color: pick.color });
    } else {
      if (y < 0.1) return say('That is too low: the mat is there.', true);
      const hold = { x: px, y: round(y), color: pick.color, shape: H.randomShape(pick.kind) };
      dress(hold);
      level.holds.push(hold);
    }
    commit(level);
  }

  // Labels are cards about 20px tall and as wide as their text
  function labelAt(x, y) {
    return game.level.labels.findIndex((l) =>
      Math.abs(l.y - y) < 14 / game.scale && Math.abs(l.x - x) < (l.text.length * 8 + 24) / 2 / game.scale);
  }

  function editLabel(index) {
    const level = copy();
    const label = level.labels[index];
    const text = global.prompt('Label text (leave empty to remove)', label.text);
    if (text === null) return;
    if (text.trim()) {
      label.text = text.trim().slice(0, 60);
      if (pick.tool === 'label') label.color = pick.color;
    } else {
      level.labels.splice(index, 1);
    }
    commit(level);
  }

  const local = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (!open) return;
    const p = local(e);
    canvas.setPointerCapture?.(e.pointerId);
    touches.set(e.pointerId, p);
    if (touches.size === 2) {
      // A second finger means zoom: put back whatever the first one had started to move
      if (drag && drag.moved && drag.level) game.setLevel(L.parse(drag.before));
      drag = null;
      pinching = true;
    }
    if (pinching || drag) return;
    const world = game.toWorld(p.x, p.y);
    drag = { id: e.pointerId, start: p, last: p, moved: false, world, before: L.stringify(game.level), under: world ? blockAt(world.x, world.y) : -1 };
    drag.label = world && drag.under < 0 ? labelAt(world.x, world.y) : -1;
    drag.fixture = world ? fixtureAt(world.x, world.y) : null;
    if (!world) return;
    // With an edge selected, only its handle turns it
    const held = game.level.holds[selected];
    if (held && held.kind === 'edge') {
      const gap = (o) => Math.hypot(o.x - world.x, o.y - world.y);
      const handle = H.handles(held, Math.max(0.45, 40 / game.scale)).sort((a, b) => gap(a) - gap(b))[0];
      if (gap(handle) < Math.max(0.2, 20 / game.scale) && gap(handle) < gap(held)) {
        Object.assign(drag, { turn: handle.turn, block: selected, level: copy() });
        return;
      }
    }
    // What a drag moves: whatever is selected, from anywhere on the wall, so the finger need not cover it.
    // With nothing selected, a belay, bolt, anchor or label under the finger; otherwise the drag scrolls.
    drag.carry = selected >= 0 ? { list: 'holds', index: selected }
      : chosenFixture || drag.fixture || (drag.label >= 0 ? { list: 'labels', index: drag.label } : null);
  });
  // Point the dragged handle at the finger, in steps of 5 degrees
  function turnTo(p) {
    const world = game.toWorld(p.x, p.y);
    if (!world) return;
    const hold = drag.level.holds[drag.block];
    const angle = Math.atan2(world.x - hold.x, hold.y - world.y) * 180 / Math.PI - drag.turn;
    pick.dir = ((Math.round(angle / 5) * 5) % 360 + 360) % 360;
    dress(hold);
    game.setLevel(drag.level);
    drag.moved = true;
  }

  function pinch(id, p) {
    const spread = () => {
      const [a, b] = [...touches.values()];
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) };
    };
    if (touches.size < 2) return touches.set(id, p);
    const from = spread();
    touches.set(id, p);
    const to = spread();
    if (from.d > 10) game.zoomBy(to.d / from.d, from.x, from.y);
    game.pan(to.x - from.x, to.y - from.y);
  }

  canvas.addEventListener('pointermove', (e) => {
    if (pinching && touches.has(e.pointerId)) return pinch(e.pointerId, local(e));
    if (!drag || e.pointerId !== drag.id) return;
    const p = local(e);
    if (drag.turn !== undefined) return turnTo(p);
    if (!drag.moved && Math.hypot(p.x - drag.start.x, p.y - drag.start.y) > 8) {
      drag.moved = true;
      if (drag.carry) {
        // It moves by as much as the finger does, not to where the finger is
        const item = game.level[drag.carry.list][drag.carry.index];
        drag.offset = { x: item.x - drag.world.x, y: item.y - drag.world.y };
        drag.level = copy();
      }
    }
    if (drag.moved) {
      const world = game.toWorld(p.x, p.y);
      if (!drag.carry) {
        game.pan(p.x - drag.last.x, p.y - drag.last.y);
      } else if (world) {
        const item = drag.level[drag.carry.list][drag.carry.index];
        item.x = round(world.x + drag.offset.x);
        item.y = round(Math.max(drag.carry.list === 'holds' ? 0.1 : -0.2, world.y + drag.offset.y));
        game.setLevel(drag.level);
      }
    }
    drag.last = p;
  });
  const end = (e) => {
    touches.delete(e.pointerId);
    if (pinching) {
      if (!touches.size) pinching = false;
      return;
    }
    if (!drag || e.pointerId !== drag.id) return;
    const { moved, label, fixture, world } = drag;
    const block = drag.under;
    const level = drag.level;
    const before = drag.before;
    drag = null;
    if (moved) {
      if (level) {
        M.save(level);
        remember(before);
        refresh();
      }
      return;
    }
    if (e.type !== 'pointerup' || !world) return;
    note = null;
    // These are for holds, so an anchor or a label beside one is not in the way
    if (['first', 'finish'].includes(pick.tool) && (block >= 0 || !fixture) && selected < 0 && !chosenFixture) return markHold(world.x, world.y);
    const gap = (o) => Math.hypot(o.x - world.x, o.y - world.y);
    if (fixture && (block < 0 || gap(game.level[fixture.list][fixture.index]) <= gap(game.level.holds[block]))) return selectFixture(fixture);
    if (block >= 0 && ['hold', 'none'].includes(pick.tool)) select(block);
    else if (label >= 0 && block < 0) editLabel(label);
    else tap(world.x, world.y);
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);

  // Editing shows one map by itself: the one asked for, or the one you are standing on
  function setOpen(on, index) {
    if (on && M.editing === null) {
      const ready = M.edit(index ?? M.indexAt(game.x));
      if (ready === null) return; // a built-in map, and no copy wanted
      if (!ready) return maps.open(); // no maps to edit
      history.length = 0;
      $('undoBtn').disabled = true;
      game.setLevel(M.wall());
      setTab('holds');
      testRope = M.rope;
    }
    open = on;
    drag = null;
    touches.clear();
    pinching = false;
    $('editTools').classList.toggle('hidden', !on);
    $('editNameBtn').classList.toggle('hidden', !on);
    panel.classList.toggle('hidden', !on);
    $('editBtn').classList.toggle('on', on);
    $('layoutBox').classList.add('hidden');
    $('testBar').classList.add('hidden');
    const edited = on ? null : M.endEdit();
    if (!on) game.setLevel(M.wall());
    game.setEditing(on);
    if (!on) game.travel(M.startOf(edited));
    select(-1);
  }
  $('editBtn').addEventListener('click', () => {
    if (open && game.testing) startTest();
    else setOpen(!open);
  });
  $('editDoneBtn').addEventListener('click', () => setOpen(false));
  $('mapsBtn').addEventListener('click', () => { setOpen(false); maps.open(); });
  $('testBackBtn').addEventListener('click', () => setOpen(true));
  $('testBotBtn').addEventListener('click', () => global.ChalkBot.open());
  // You test with the gear the map has. If it has both kinds you choose, just for the test
  let testRope = false;
  function useTestGear() {
    const { belays, bolts, anchors } = game.level;
    const roped = bolts.length > 0 || anchors.length > 0;
    const both = roped && belays.length > 0;
    const rope = both ? testRope : roped;
    $('testRopeLabel').classList.toggle('hidden', !both);
    $('testRopeToggle').checked = testRope;
    if (rope === game.level.rope) return;
    game.setLevel({ ...copy(), rope });
    if (game.testing) game.restart(); // let go of the gear of before
  }
  function startTest() {
    open = false;
    drag = null;
    touches.clear();
    pinching = false;
    $('editTools').classList.add('hidden');
    $('editNameBtn').classList.add('hidden');
    select(-1);
    panel.classList.add('hidden');
    $('editBtn').classList.remove('on');
    $('testBar').classList.remove('hidden');
    if (!game.testing) $('realToggle').checked = false;
    game.startTest();
    useTestGear();
  }
  $('testRopeToggle').addEventListener('change', (e) => {
    testRope = e.target.checked;
    useTestGear();
  });
  $('testBtn').addEventListener('click', startTest);
  $('realToggle').addEventListener('change', (e) => game.setReal(e.target.checked));


  // Layout as text, for keeping or sharing
  $('textBtn').addEventListener('click', () => {
    const warning = global.ChalkClimbs.warning(game.level);
    if (warning) global.alert(warning);
    const { climbs } = M.packed(game.level);
    const layout = L.stringify(game.level);
    $('layoutText').value = climbs.length
      ? layout.replace(/\n\}\s*$/, () => `,\n  "climbs": ${JSON.stringify(climbs)}\n}`)
      : layout;

    $('layoutBox').classList.remove('hidden');
  });
  $('layoutCloseBtn').addEventListener('click', () => $('layoutBox').classList.add('hidden'));
  $('layoutCopyBtn').addEventListener('click', () => {
    $('layoutText').select();
    if (navigator.clipboard) navigator.clipboard.writeText($('layoutText').value).catch(() => document.execCommand('copy'));
    else document.execCommand('copy');
  });
  $('layoutLoadBtn').addEventListener('click', () => {
    try {
      const text = $('layoutText').value;
      const level = L.parse(text);
      commit(level);
      global.ChalkClimbs.absorb(M.climbsOf(JSON.parse(text), level));
      select(-1);
      $('layoutBox').classList.add('hidden');
    } catch (e) {
      global.alert(`Could not load that layout: ${e.message}`);
    }
  });
  $('resetLevelBtn').addEventListener('click', () => {
    if (!global.confirm('Throw away your changes and go back to the built-in map?')) return;
    select(-1);
    commit(L.parse(JSON.stringify(M.original())));
  });

  $('editNameBtn').addEventListener('click', () => {
    M.rename(global.prompt('Name of the map', M.name));
    refresh();
  });
  $('undoBtn').addEventListener('click', undo);
  $('zoomInBtn').addEventListener('click', () => game.zoomBy(1.3));
  $('zoomOutBtn').addEventListener('click', () => game.zoomBy(1 / 1.3));
  canvas.addEventListener('wheel', (e) => {
    if (!open) return;
    e.preventDefault();
    const p = local(e);
    game.zoomBy(Math.exp(-e.deltaY * 0.0015), p.x, p.y);
  }, { passive: false });
  global.addEventListener('keydown', (e) => {
    if (open && (e.ctrlKey || e.metaKey) && e.key === 'z' && e.target.tagName !== 'TEXTAREA') {
      e.preventDefault();
      undo();
    }
  });

  const maps = M.start({ edit: (index) => setOpen(true, index) });
  refresh();
})(window);
