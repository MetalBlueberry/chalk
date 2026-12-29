/* Chalk — the in-game wall editor. Tap the wall to add a block, tap a block to remove it, drag to scroll. */
(function (global) {
  'use strict';
  const game = global.ChalkGame;
  const L = global.ChalkLevel;
  const $ = (id) => document.getElementById(id);
  const canvas = game.canvas;
  const panel = $('editorPanel');

  const COLORS = ['yellow', 'blue', 'red', 'green', 'purple', 'orange', 'teal', 'coral', 'white', 'black'];
  const pick = { tool: 'hold', shape: 0, color: 'yellow', finish: false };
  let open = false;
  let drag = null;

  const commit = (level) => {
    game.setLevel(level);
    L.save(level);
  };
  const round = (v) => Math.round(v * 100) / 100;

  function refresh() {
    for (const b of panel.querySelectorAll('[data-tool]')) {
      const d = b.dataset;
      b.classList.toggle('on', d.tool === pick.tool && (d.shape === undefined || Number(d.shape) === pick.shape));
    }
    $('finishToggle').classList.toggle('on', pick.finish);
    for (const b of panel.querySelectorAll('[data-color]')) b.classList.toggle('on', b.dataset.color === pick.color);
  }

  for (const color of COLORS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'swatch';
    b.dataset.color = color;
    b.setAttribute('aria-label', color);
    b.style.background = game.paletteFor(color).fill;
    b.addEventListener('click', () => { pick.color = color; refresh(); });
    $('editorColors').insertBefore(b, $('customColor'));
  }
  $('customColor').addEventListener('input', (e) => { pick.color = e.target.value; refresh(); });
  for (const b of panel.querySelectorAll('[data-tool]')) {
    b.addEventListener('click', () => {
      pick.tool = b.dataset.tool;
      if (b.dataset.shape !== undefined) pick.shape = Number(b.dataset.shape);
      refresh();
    });
  }
  $('finishToggle').addEventListener('click', () => { pick.finish = !pick.finish; pick.tool = 'hold'; refresh(); });

  // A tap at wall position (x, y) does whatever the selected tool does
  function tap(x, y) {
    const level = L.parse(L.stringify(game.level));
    const { width, height } = level.size;
    if (x < 0 || x > width) return;
    const px = round(x);

    if (pick.tool === 'start') {
      level.spawn.x = px;
    } else if (pick.tool === 'label') {
      const i = level.labels.findIndex((l) => Math.abs(l.x - x) < 0.45);
      const text = global.prompt('Label text (leave empty to remove)', i >= 0 ? level.labels[i].text : '');
      if (text === null) return;
      if (i >= 0) level.labels.splice(i, 1);
      if (text.trim()) level.labels.push({ x: i >= 0 ? game.level.labels[i].x : px, text: text.trim().slice(0, 40), color: pick.color });
    } else {
      let nearest = -1;
      let best = 0.14;
      level.holds.forEach((h, i) => {
        const d = Math.hypot(h.x - x, h.y - y);
        if (d < best) { best = d; nearest = i; }
      });
      if (nearest >= 0) {
        level.holds.splice(nearest, 1);
      } else {
        if (y < 0.1 || y > height) return;
        const hold = { x: px, y: round(y), color: pick.color, shape: pick.shape };
        if (pick.finish) hold.type = 'finish';
        level.holds.push(hold);
      }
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
    drag = { id: e.pointerId, start: p, last: p, moved: false };
    canvas.setPointerCapture?.(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const p = local(e);
    if (Math.hypot(p.x - drag.start.x, p.y - drag.start.y) > 8) drag.moved = true;
    if (drag.moved) game.pan(p.x - drag.last.x, p.y - drag.last.y);
    drag.last = p;
  });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { moved, start } = drag;
    drag = null;
    const world = !moved && e.type === 'pointerup' && game.toWorld(start.x, start.y);
    if (world) tap(world.x, world.y);
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);

  function setOpen(on) {
    open = on;
    drag = null;
    panel.classList.toggle('hidden', !on);
    $('editBtn').classList.toggle('on', on);
    $('layoutBox').classList.add('hidden');
    game.setEditing(on);
  }
  $('editBtn').addEventListener('click', () => setOpen(!open));
  $('editDoneBtn').addEventListener('click', () => setOpen(false));
  // Restart while editing would leave the panel over a live climb
  $('restartBtn').addEventListener('click', () => { if (open) setOpen(false); });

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
      $('layoutBox').classList.add('hidden');
    } catch (e) {
      global.alert(`Could not load that layout: ${e.message}`);
    }
  });
  $('resetLevelBtn').addEventListener('click', () => {
    if (!global.confirm('Throw away your wall and restore the original routes?')) return;
    game.setLevel(L.reset());
  });

  refresh();
})(window);
