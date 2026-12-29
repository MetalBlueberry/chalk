/* Chalk — the in-game wall editor. Tap the wall to add a block, tap a block to remove it, drag to scroll. */
(function (global) {
  'use strict';
  const game = global.ChalkGame;
  const L = global.ChalkLevel;
  const $ = (id) => document.getElementById(id);
  const canvas = game.canvas;
  const panel = $('editorPanel');

  const COLORS = ['yellow', 'blue', 'red', 'green', 'purple', 'orange', 'teal', 'coral', 'white', 'black'];
  const pick = { tool: 'hold', color: 'yellow', finish: false, kind: 'jug', big: false, both: false, dir: 0 };
  const H = global.ChalkHolds;
  let selected = -1;
  let open = false;
  let drag = null;

  const commit = (level) => {
    game.setLevel(level);
    L.save(level);
  };
  const round = (v) => Math.round(v * 100) / 100;

  const copy = () => L.parse(L.stringify(game.level));

  function select(index) {
    selected = index;
    game.select(index);
    if (index >= 0) {
      const h = game.level.holds[index];
      pick.color = h.color;
      pick.finish = h.type === 'finish';
      pick.kind = h.kind || 'jug';
      pick.big = Boolean(h.big);
      pick.dir = h.dir || 0;
      pick.both = Boolean(h.both);
    } else {
      pick.finish = false;
    }
    refresh();
  }

  function refresh() {
    for (const b of panel.querySelectorAll('[data-tool]')) b.classList.toggle('on', b.dataset.tool === pick.tool);
    $('finishToggle').classList.toggle('on', pick.finish);
    $('bigToggle').classList.toggle('on', pick.big);
    $('turnBtn').disabled = pick.kind !== 'edge';
    $('bothBtn').disabled = pick.kind !== 'edge';
    $('bothBtn').classList.toggle('on', pick.kind === 'edge' && pick.both);
    drawIcons();
    for (const b of panel.querySelectorAll('[data-kind]')) b.classList.toggle('on', b.dataset.kind === pick.kind);
    $('deleteBtn').disabled = selected < 0;
    for (const b of panel.querySelectorAll('[data-color]')) b.classList.toggle('on', b.dataset.color === pick.color);
  }

  // There is one finish block per colour: the newest one wins, so placing another moves it
  function keepOneFinish(level, keep) {
    if (keep.type === 'finish') {
      level.holds = level.holds.filter((h) => h === keep || h.type !== 'finish' || h.color !== keep.color);
    }
  }

  // Recolour the selected block, or turn it into (or back from) a finish
  function changeSelected(change) {
    if (selected < 0) return;
    const level = copy();
    const hold = level.holds[selected];
    change(hold);
    keepOneFinish(level, hold);
    commit(level);
    select(level.holds.indexOf(hold));
  }

  function chooseColor(color) {
    pick.color = color;
    pick.tool = 'hold';
    changeSelected((h) => { h.color = color; });
    refresh();
  }

  // Writes the picked kind, size and edge direction onto a block
  function dress(hold) {
    delete hold.kind;
    delete hold.big;
    delete hold.dir;
    delete hold.both;
    if (pick.kind !== 'jug') hold.kind = pick.kind;
    if (pick.big) hold.big = true;
    if (pick.kind === 'edge' && pick.dir) hold.dir = pick.dir;
    if (pick.kind === 'edge' && pick.both) hold.both = true;
  }

  for (const b of panel.querySelectorAll('[data-kind]')) {
    b.addEventListener('click', () => {
      pick.tool = 'hold';
      pick.kind = b.dataset.kind;
      if (pick.kind === 'chip') pick.big = pick.finish = false; // hands cannot use it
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
    b.addEventListener('click', () => chooseColor(color));
    $('editorColors').insertBefore(b, $('editorColors').lastElementChild);
  }
  $('customColor').addEventListener('change', (e) => chooseColor(e.target.value));
  for (const b of panel.querySelectorAll('[data-tool]')) {
    b.addEventListener('click', () => {
      select(-1);
      pick.tool = b.dataset.tool;
      refresh();
    });
  }
  $('finishToggle').addEventListener('click', () => {
    pick.tool = 'hold';
    pick.finish = !pick.finish;
    if (pick.finish && pick.kind === 'chip') pick.kind = 'jug';
    const finish = pick.finish;
    changeSelected((h) => { dress(h); if (finish) h.type = 'finish'; else delete h.type; });
    refresh();
  });
  $('deleteBtn').addEventListener('click', () => {
    if (selected < 0) return;
    const level = copy();
    level.holds.splice(selected, 1);
    select(-1);
    commit(level);
  });

  function blockAt(x, y) {
    let nearest = -1;
    let best = 0.16;
    game.level.holds.forEach((h, i) => {
      const d = Math.hypot(h.x - x, h.y - y);
      if (d < best) { best = d; nearest = i; }
    });
    return nearest;
  }

  // A tap on empty wall at (x, y) does whatever the selected tool does
  function tap(x, y) {
    const level = copy();
    const { width, height } = level.size;
    if (x < 0 || x > width) return;
    const px = round(x);

    if (pick.tool === 'start') {
      level.spawn.x = px;
    } else if (pick.tool === 'label') {
      const i = level.labels.findIndex((l) => Math.abs(l.x - x) < 0.45);
      const text = global.prompt('Label text (leave empty to remove)', i >= 0 ? level.labels[i].text : '');
      if (text === null) return;
      const at = i >= 0 ? level.labels[i].x : px;
      if (i >= 0) level.labels.splice(i, 1);
      if (text.trim()) level.labels.push({ x: at, text: text.trim().slice(0, 40), color: pick.color });
    } else {
      // With a block selected, tapping elsewhere only lets go of it
      if (selected >= 0) return select(-1);
      if (y < 0.1 || y > height) return;
      const hold = { x: px, y: round(y), color: pick.color, shape: H.randomShape(pick.kind) };
      dress(hold);
      if (pick.finish) hold.type = 'finish';
      level.holds.push(hold);
      keepOneFinish(level, hold);
    }
    commit(level);
  }

  const local = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (!open || drag) return;
    const p = local(e);
    const world = game.toWorld(p.x, p.y);
    drag = { id: e.pointerId, start: p, last: p, moved: false, world, block: world ? blockAt(world.x, world.y) : -1 };
    // With an edge selected, a drag on its handle, or on empty wall around it, turns it
    const held = game.level.holds[selected];
    if (world && held && held.kind === 'edge') {
      const gap = (o) => Math.hypot(o.x - world.x, o.y - world.y);
      const handle = H.handles(held).sort((a, b) => gap(a) - gap(b))[0];
      const onHandle = gap(handle) < 0.26 && gap(handle) < gap(held);
      if (onHandle || (drag.block < 0 && gap(held) < 0.6)) {
        Object.assign(drag, { turn: handle.turn, block: selected, level: copy() });
      }
    }
    canvas.setPointerCapture?.(e.pointerId);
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

  canvas.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const p = local(e);
    if (drag.turn !== undefined) return turnTo(p);
    if (!drag.moved && Math.hypot(p.x - drag.start.x, p.y - drag.start.y) > 8) {
      drag.moved = true;
      if (drag.block >= 0) {
        select(drag.block);
        // Keep the block where it was under the finger, not snapped to it
        const h = game.level.holds[drag.block];
        drag.offset = { x: h.x - drag.world.x, y: h.y - drag.world.y };
        drag.level = copy();
      }
    }
    if (drag.moved) {
      const world = game.toWorld(p.x, p.y);
      if (drag.block < 0) {
        game.pan(p.x - drag.last.x, p.y - drag.last.y);
      } else if (world) {
        const { width, height } = drag.level.size;
        const h = drag.level.holds[drag.block];
        h.x = round(Math.min(width, Math.max(0, world.x + drag.offset.x)));
        h.y = round(Math.min(height, Math.max(0.1, world.y + drag.offset.y)));
        game.setLevel(drag.level);
      }
    }
    drag.last = p;
  });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { moved, block, world } = drag;
    const level = drag.level;
    drag = null;
    if (moved) {
      if (level) L.save(level);
      return;
    }
    if (e.type !== 'pointerup' || !world) return;
    if (block >= 0 && pick.tool === 'hold') select(block);
    else tap(world.x, world.y);
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);

  function setOpen(on) {
    open = on;
    drag = null;
    panel.classList.toggle('hidden', !on);
    $('editBtn').classList.toggle('on', on);
    $('layoutBox').classList.add('hidden');
    $('testBar').classList.add('hidden');
    game.setEditing(on);
    select(-1);
  }
  $('editBtn').addEventListener('click', () => {
    if (open && game.testing) startTest();
    else setOpen(!open);
  });
  $('editDoneBtn').addEventListener('click', () => setOpen(false));
  $('testBackBtn').addEventListener('click', () => setOpen(true));
  function startTest() {
    open = false;
    drag = null;
    select(-1);
    panel.classList.add('hidden');
    $('editBtn').classList.remove('on');
    $('testBar').classList.remove('hidden');
    if (!game.testing) $('realToggle').checked = false;
    game.startTest();
  }
  $('testBtn').addEventListener('click', startTest);
  $('realToggle').addEventListener('change', (e) => game.setReal(e.target.checked));

  $('sizeBtn').addEventListener('click', () => {
    const { width, height } = game.level.size;
    const answer = global.prompt('Board size in metres: width x height', `${width} x ${height}`);
    if (answer === null) return;
    const [w, h] = answer.split(/x/i).map(Number);
    const level = L.parse(L.stringify(game.level));
    level.size = { width: w, height: h };
    // Keep what still fits on the smaller board
    level.holds = level.holds.filter((o) => o.x <= w && o.y <= h);
    level.labels = level.labels.filter((o) => o.x <= w);
    level.spawn.x = Math.min(level.spawn.x, w);
    const lost = game.level.holds.length - level.holds.length;
    try {
      const checked = L.parse(L.stringify(level));
      if (lost && !global.confirm(`${lost} blocks fall outside that size and will be removed. Continue?`)) return;
      commit(checked);
      select(-1);
    } catch (e) {
      global.alert(e.message);
    }
  });

  // Layout as text, for keeping or sharing
  $('textBtn').addEventListener('click', () => {
    $('layoutText').value = L.stringify(game.level);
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
      commit(L.parse($('layoutText').value));
      select(-1);
      $('layoutBox').classList.add('hidden');
    } catch (e) {
      global.alert(`Could not load that layout: ${e.message}`);
    }
  });
  $('resetLevelBtn').addEventListener('click', () => {
    if (!global.confirm('Throw away your wall and restore the original routes?')) return;
    game.setLevel(L.reset());
    select(-1);
  });

  refresh();
})(window);
