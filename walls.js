/* Chalk — the painted wall behind the holds, and the mat below it. Only for the looks.
 * You pick one of them in the settings, for the whole game, and this phone remembers it.
 */
(function (global) {
  'use strict';

  // One tile of wall, 4 x 4 panels, that repeats in both directions. It is painted in metres with y down
  const PANEL = [1.3, 1.2];
  const TILE = [5.2, 4.8];
  const random = (seed) => () => (seed = seed * 48271 % 2147483647) / 2147483647;
  const ink = (rgb, alpha) => `rgba(${rgb}, ${alpha})`;
  const fillAll = (c, color) => { c.fillStyle = color; c.fillRect(0, 0, ...TILE); };
  // Again on the other side of the tile, so what crosses its border goes on in the next one
  const around = (c, draw) => {
    for (const dx of [-TILE[0], 0, TILE[0]]) for (const dy of [-TILE[1], 0, TILE[1]]) {
      c.save();
      c.translate(dx, dy);
      draw();
      c.restore();
    }
  };
  const shape = (c, points, color) => {
    c.fillStyle = color;
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    c.fill();
  };
  const stroke = (c, points, color, width) => {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.stroke();
  };
  const panels = (draw) => {
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) draw(i * PANEL[0], j * PANEL[1], i, j);
  };
  // A dark gap with a lit edge under and beside it
  const seams = (c, dark, lit, width = 0.018) => panels((x, y) => {
    c.fillStyle = lit;
    c.fillRect(x + width / 2, y + width / 2, PANEL[0], 0.012);
    c.fillRect(x + width / 2, y + width / 2, 0.012, PANEL[1]);
    c.fillStyle = dark;
    c.fillRect(x, y, PANEL[0], width / 2);
    c.fillRect(x, y + PANEL[1] - width / 2, PANEL[0], width / 2);
    c.fillRect(x, y, width / 2, PANEL[1]);
    c.fillRect(x + PANEL[0] - width / 2, y, width / 2, PANEL[1]);
  });
  const holes = (c, dark, lit) => {
    for (const [color, drop] of [[lit, 0.008], [dark, 0]]) {
      c.fillStyle = color;
      c.beginPath();
      for (let y = 0.12; y < TILE[1]; y += 0.24) for (let x = 0.13; x < TILE[0]; x += 0.26) {
        c.moveTo(x + 0.02, y + drop);
        c.arc(x, y + drop, 0.02, 0, Math.PI * 2);
      }
      c.fill();
    }
  };
  const specks = (c, next, count, size, color) => {
    c.fillStyle = color;
    c.beginPath();
    for (let n = 0; n < count; n++) {
      const s = size * (0.5 + next());
      c.rect(next() * TILE[0], next() * TILE[1], s, s);
    }
    c.fill();
  };
  const blob = (next, x, y, rx, ry = rx, rough = 0.35, points = 11) => Array.from({ length: points }, (_, i) => {
    const a = i / points * Math.PI * 2;
    const far = 1 - rough / 2 + next() * rough;
    return [x + Math.cos(a) * rx * far, y + Math.sin(a) * ry * far];
  });
  // Wood: every panel its own shade, with long uneven grain that bends around a knot
  const wood = (c, next, base, shades, grain, lines) => {
    fillAll(c, base);
    panels((x, y) => {
      c.save();
      c.beginPath();
      c.rect(x, y, ...PANEL);
      c.clip();
      c.fillStyle = ink(shades[Math.floor(next() * shades.length)], 0.1 + next() * 0.22);
      c.fillRect(x, y, ...PANEL);
      const knot = [x + 0.2 + next() * 0.9, y + 0.25 + next() * 0.7];
      const has = next() < 0.6;
      const wave = next() * 6;
      for (let n = 0; n < lines; n++) {
        const at = y + (n + next() * 0.7) / lines * PANEL[1];
        const points = [];
        for (let u = -0.02; u <= PANEL[0] + 0.05; u += 0.065) {
          let v = at + Math.sin(u * 2.2 + wave + n * 0.13) * 0.022;
          const [dx, dy] = [x + u - knot[0], v - knot[1]];
          if (has) v += (Math.sign(dy) || 1) * 0.065 * Math.exp(-(dx * dx) / 0.035 - Math.abs(dy) / 0.13);
          points.push([x + u, v]);
        }
        stroke(c, points, ink(grain, 0.08 + next() * 0.16), 0.006 + next() * 0.012);
      }
      if (has) {
        for (const [r, a] of [[0.05, 0.16], [0.032, 0.25], [0.015, 0.4]]) {
          c.fillStyle = ink(grain, a);
          c.beginPath();
          c.ellipse(...knot, r * 1.35, r, 0, 0, Math.PI * 2);
          c.fill();
        }
      }
      c.restore();
    });
  };
  const screws = (c, color) => panels((x, y) => {
    c.fillStyle = color;
    c.beginPath();
    for (const u of [0.05, 0.65, 1.25]) for (const v of [0.05, 1.15]) {
      c.moveTo(x + u + 0.011, y + v);
      c.arc(x + u, y + v, 0.011, 0, Math.PI * 2);
    }
    c.fill();
  });

  const birch = (c, next) => {
    wood(c, next, '#e3d3b4', ['255, 246, 224', '196, 160, 108', '222, 184, 130'], '140, 98, 52', 26);
    seams(c, 'rgba(88, 62, 34, 0.45)', 'rgba(255, 250, 235, 0.5)');
    screws(c, 'rgba(80, 62, 44, 0.45)');
    holes(c, 'rgba(78, 56, 34, 0.42)', 'rgba(255, 250, 235, 0.5)');
  };

  // Clean, modern gym: big areas of colour
  function painted(c, next) {
    fillAll(c, '#eee7da');
    around(c, () => {
      shape(c, [[-0.4, 1.5], [1.5, 0.2], [2.5, 1.9], [0.9, 3.0]], 'rgb(226, 178, 140)');
      shape(c, [[2.3, 2.5], [4.6, 1.5], [5.0, 3.6], [3.4, 4.3]], 'rgb(150, 180, 172)');
      shape(c, [[0.6, 3.3], [2.4, 3.0], [2.0, 5.3], [0.3, 4.9]], 'rgb(158, 176, 200)');
      c.fillStyle = 'rgb(232, 205, 140)';
      c.beginPath();
      c.arc(3.7, 0.55, 0.85, 0, Math.PI * 2);
      c.fill();
      stroke(c, [[-0.2, 3.0], [2.6, 0.9], [5.0, 3.0]], 'rgb(255, 255, 255)', 0.07);
    });
    specks(c, next, 2600, 0.009, 'rgba(110, 96, 78, 0.32)');
    seams(c, 'rgba(96, 84, 68, 0.56)', 'rgba(255, 255, 255, 0.8)', 0.014);
    holes(c, 'rgba(80, 70, 58, 0.76)', 'rgb(255, 255, 255)');
  }

  // Angled faces that catch the light
  function folded(c, next) {
    fillAll(c, '#dfcfb2');
    const grid = Array.from({ length: 16 }, () => [(next() - 0.5) * 0.75, (next() - 0.5) * 0.7]);
    const at = (i, j) => {
      const [dx, dy] = grid[(j + 4) % 4 * 4 + (i + 4) % 4];
      return [(i + 0.5) * 1.3 + dx, (j + 0.5) * 1.2 + dy];
    };
    const shade = Array.from({ length: 32 }, () => next());
    const face = (points, value) => {
      shape(c, points, value > 0.5 ? ink('255, 249, 232', (value - 0.5) * 1.2) : ink('120, 88, 52', (0.5 - value) * 0.62));
    };
    const faces = [];
    for (let j = -1; j < 4; j++) for (let i = -1; i < 4; i++) {
      const n = ((j + 4) % 4 * 4 + (i + 4) % 4) * 2;
      faces.push([[at(i, j), at(i + 1, j), at(i, j + 1)], shade[n]], [[at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], shade[n + 1]]);
    }
    for (const [points, value] of faces) face(points, value);
    holes(c, 'rgba(84, 62, 38, 0.36)', 'rgba(255, 250, 235, 0.35)');
    for (const [points] of faces) {
      stroke(c, points.slice(0, 2), 'rgba(92, 66, 38, 0.35)', 0.014);
      stroke(c, points.slice(1), 'rgba(92, 66, 38, 0.35)', 0.014);
      stroke(c, points.slice(0, 2).map(([x, y]) => [x, y + 0.013]), 'rgba(255, 250, 235, 0.45)', 0.01);
    }
  }

  // Dark blue, where the holds stand out
  function night(c, next) {
    fillAll(c, '#5f7488');
    around(c, () => {
      shape(c, [[0.2, 4.6], [2.3, 1.3], [3.2, 4.9]], 'rgba(255, 255, 255, 0.07)');
      shape(c, [[2.6, 0.2], [5.3, 0.9], [4.1, 3.3]], 'rgba(20, 34, 54, 0.13)');
    });
    specks(c, next, 5000, 0.01, 'rgba(20, 30, 44, 0.22)');
    specks(c, next, 3500, 0.009, 'rgba(225, 236, 246, 0.24)');
    seams(c, 'rgba(18, 28, 42, 0.45)', 'rgba(225, 236, 246, 0.22)');
    holes(c, 'rgba(14, 22, 34, 0.6)', 'rgba(225, 236, 246, 0.25)');
  }

  // Birch after years of climbing: clouds of chalk, shoe marks and pale spots where old holds were
  function used(c, next) {
    birch(c, next);
    const spots = (count, draw) => {
      for (let n = 0; n < count; n++) {
        const [x, y, seed] = [next() * TILE[0], next() * TILE[1], Math.floor(next() * 1e6) + 1];
        around(c, () => draw(x, y, random(seed)));
      }
    };
    spots(9, (x, y, own) => {
      const r = 0.09 + own() * 0.05;
      shape(c, blob(own, x, y, r * 1.25, r * 1.2, 0.2), 'rgba(112, 84, 54, 0.14)');
      shape(c, blob(own, x, y, r, r * 0.95, 0.2), 'rgba(255, 246, 224, 0.6)');
    });
    spots(16, (x, y, own) => {
      for (let k = 0; k < 6; k++) shape(c, blob(own, x + (own() - 0.5) * 0.12, y + (own() - 0.5) * 0.12, 0.05 + k * 0.03, 0.05 + k * 0.025, 0.5), 'rgba(255, 255, 255, 0.13)');
    });
    c.lineCap = 'round';
    spots(26, (x, y, own) => {
      const lean = (own() - 0.5) * 0.08;
      for (let k = 0; k < 3; k++) stroke(c, [[x + k * 0.018, y + own() * 0.03], [x + k * 0.018 + lean, y + 0.07 + own() * 0.1]], 'rgba(34, 30, 28, 0.17)', 0.014);
    });
  }

  const WALLS = [
    { id: 'painted', name: 'Painted', paint: painted },
    { id: 'folded', name: 'Folded', paint: folded },
    { id: 'night', name: 'Night', paint: night },
    { id: 'used', name: 'Used', paint: used },
  ];
  const STORE = 'chalk.wall';
  let current = WALLS[0];
  try { current = WALLS.find((w) => w.id === global.localStorage.getItem(STORE)) || current; } catch (_) { /* the first one */ }

  // The tile in use, painted again only for another wall or another size of screen
  let tile = null;
  let made = '';
  function tileAt(sharp) {
    const spec = `${current.id} ${sharp}`;
    if (made !== spec) {
      made = spec;
      tile ||= global.document.createElement('canvas');
      tile.width = Math.round(TILE[0] * sharp);
      tile.height = Math.round(TILE[1] * sharp);
      const c = tile.getContext('2d');
      c.setTransform(tile.width / TILE[0], 0, 0, tile.height / TILE[1], 0, 0);
      current.paint(c, random(4711));
    }
    return tile;
  }

  // Fills the wall view. (x, y) is where the bottom left corner of the wall is on the screen. `scale` is pixels per metre
  // and `base` the same without the editor's zoom, so zooming stretches the tile instead of painting it all the time
  function drawWall(ctx, { width, height, x, y, scale, base, dpr }) {
    const picture = tileAt(base * dpr);
    // Whole pixels, and every tile exactly after the one before it: no blur and no gaps
    const [w, h] = TILE.map((v) => Math.round(v * scale * dpr));
    const [left, bottom] = [Math.round(x * dpr), Math.round(y * dpr)];
    const first = ((left % w) - w) % w;
    const lowest = Math.ceil((height * dpr - bottom) / h) * h + bottom;
    for (let py = lowest; py > 0; py -= h) {
      for (let px = first; px < width * dpr; px += w) ctx.drawImage(picture, px / dpr, (py - h) / dpr, w / dpr, h / dpr);
    }

    const light = ctx.createLinearGradient(0, 0, 0, height);
    light.addColorStop(0, 'rgba(255, 252, 240, 0.24)');
    light.addColorStop(0.45, 'rgba(255, 252, 240, 0)');
    light.addColorStop(1, 'rgba(40, 28, 16, 0.16)');
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, width, height);
  }

  // Big cushions side by side: a lit top you land on, the front below it, and a gap at each joint
  const CUSHION = 1.6;
  function drawMat(ctx, { width, height, x, y, scale, base }) {
    if (y > height + 4) return;
    const k = scale / base;
    const shadow = ctx.createLinearGradient(0, y - 12, 0, y + 4);
    shadow.addColorStop(0, 'rgba(30, 24, 16, 0)');
    shadow.addColorStop(1, 'rgba(30, 24, 16, 0.25)');
    ctx.fillStyle = shadow;
    ctx.fillRect(0, y - 12, width, 16);
    const bar = (color, from, high) => {
      ctx.fillStyle = color;
      ctx.fillRect(0, y + from, width, high);
    };
    const down = height - y + 4;
    bar('#0b78b4', 0, down);
    bar('#3fb4ea', 0, 13 * k);
    bar('rgba(255, 255, 255, 0.4)', 1.5, 2.5);
    bar('rgba(8, 40, 66, 0.3)', 13 * k, 3 * k);
    const step = CUSHION * scale;
    for (let at = ((x % step) - step) % step; at < width + 4; at += step) {
      ctx.fillStyle = 'rgba(8, 40, 66, 0.55)';
      ctx.fillRect(at - 1.5, y, 3, down);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.fillRect(at + 1.5, y + 16 * k, 2, down);
    }
    bar('#0f172a', -1.2, 2.4);
  }

  // Where the board ends (side -1 or 1, at x on the screen): its cut edge, painted grey, and past it the rest of the gym,
  // with tall windows and another boulder across the hall. That is far away, so it looks smaller and moves less than the wall
  const EDGE = 0.14; // how thick the wall is (m)
  const FAR = 0.62; // the size of things across the hall
  const FAR_HOLDS = [
    ['#2f9e8f', 0.75, 0.6], ['#2f9e8f', 0.9, 1.2], ['#e9c04f', 1, 1.9], ['#5b6fb5', 1.55, 0.9], ['#5b6fb5', 1.75, 1.6], ['#e9c04f', 1.4, 2.1],
  ];
  function drawSide(ctx, { width, height, x, y, scale: s, side }) {
    // The edge keeps the light off the board beside it
    const soft = 0.4 * s;
    const from = side < 0 ? x : x - soft;
    if (from > width || from + soft < 0) return;
    const fade = (at, wide, alpha) => {
      const g = ctx.createLinearGradient(at, 0, at + wide, 0);
      g.addColorStop(0, `rgba(15, 23, 42, ${alpha})`);
      g.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(Math.min(at, at + wide), 0, Math.abs(wide), height);
    };
    fade(x, -side * soft, 0.28);
    const w = side < 0 ? x : width - x; // how much there is to see past it
    if (w <= 0) return;

    ctx.save();
    ctx.translate(x, 0);
    ctx.scale(side, 1); // from here on, away from the board is to the right
    ctx.beginPath();
    ctx.rect(0, 0, w, height);
    ctx.clip();
    const bar = (at, top, wide, high, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(at, top, wide, high);
    };
    const edge = EDGE * s;
    const far = (up) => y * 0.75 + height * 0.1 - up * s * FAR;

    bar(0, 0, w, height, '#a9bcc4');
    const frame = '#7f959e';
    for (let n = -1; edge + (0.28 + n) * s < w; n++) {
      const at = edge + (0.28 + n) * s;
      for (let up = 3.1; far(up) + 1.15 * s > 0; up += 2.9) {
        const top = far(up);
        if (top > height) continue;
        bar(at, top, 0.72 * s, 1.15 * s, '#e9f3f4');
        shape(ctx, [[at, top + 0.8 * s], [at + 0.5 * s, top], [at + 0.72 * s, top], [at, top + 1.15 * s]], '#ffffff');
        stroke(ctx, [[at + 0.36 * s, top], [at + 0.36 * s, top + 1.15 * s]], frame, 0.022 * s);
        stroke(ctx, [[at, top + 0.55 * s], [at + 0.72 * s, top + 0.55 * s]], frame, 0.022 * s);
      }
    }
    const ground = far(0);
    if (far(2.5) < height) {
      const rock = (points, color) => shape(ctx, points.map(([u, up]) => [edge + u * s, far(up)]), color);
      rock([[0.5, 0], [0.35, 1.5], [0.8, 2.5], [2.1, 2.35], [2.4, 0]], '#d99a6c');
      rock([[1.25, 0], [1.1, 1.6], [2.1, 2.35], [2.4, 0]], '#c2835a');
      for (const [color, u, up] of FAR_HOLDS) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(edge + u * s, far(up), 0.055 * s, 0, Math.PI * 2);
        ctx.fill();
      }
      bar(0, ground, w, Math.max(0, height - ground), '#5f8fae'); // the mat over there
    }
    fade(edge, 0.5 * s, 0.35);
    const floor = y - 0.02 * s; // the floor at the end of your mat
    if (floor < height) {
      bar(0, floor, w, height - floor, '#6d6a68');
      stroke(ctx, [[0, floor], [w, floor]], '#0f172a', 2);
    }
    bar(0, 0, edge, height, '#8b939c');
    bar(edge * 0.22, 0, edge * 0.22, height, '#b7bec5');
    stroke(ctx, [[0, 0], [0, height]], '#0f172a', 5); // half of it is clipped
    stroke(ctx, [[edge, 0], [edge, height]], '#0f172a', 2.5);
    ctx.restore();
  }

  // The settings: a small picture of each wall to tap
  const SMALL = 116; // pixels, for half a tile
  const choices = global.document.getElementById('wallChoices');
  const buttons = WALLS.map((wall) => {
    const button = global.document.createElement('button');
    const picture = global.document.createElement('canvas');
    const name = global.document.createElement('span');
    button.type = 'button';
    global.ChalkLang.label(name, wall.name);
    button.append(picture, name);
    button.addEventListener('click', () => {
      current = wall;
      try { global.localStorage.setItem(STORE, wall.id); } catch (_) { /* not remembered, but still applied */ }
      mark();
    });
    choices.append(button);
    return { wall, button, picture };
  });
  function mark() {
    for (const { wall, button } of buttons) button.setAttribute('aria-pressed', String(wall === current));
  }
  mark();
  // Painted the first time you open them
  global.document.getElementById('settingsBtn').addEventListener('click', () => {
    for (const { wall, picture } of buttons) {
      const c = picture.getContext('2d');
      picture.width = picture.height = SMALL;
      const half = SMALL / (TILE[0] / 2);
      c.setTransform(half, 0, 0, half, 0, 0);
      wall.paint(c, random(4711));
    }
  }, { once: true });

  global.ChalkWalls = { WALLS, drawWall, drawMat, drawSide };
})(window);
