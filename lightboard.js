/* Chalk — the light board: a boulder wall with a fixed grid of holds, each with a light of its own (RULES.md LB1-LB8). The
 * lights say which holds are in the route and what for. You tap them, or take the route of the day or a random one. Its
 * holds are in maps/light-board.json; this file has the lights, the routes, the tilt, and how the board looks.
 */
(function (global) {
  'use strict';
  const { drawHold, radiusOf } = global.ChalkHolds;

  const ID = 'light-board';
  const LIGHTS = { hand: '#22e0ff', foot: '#ff9f1a', start: '#22e65b', finish: '#ff3df2' };
  const TAPS = ['hand', 'foot', 'start', 'finish'];
  const WORDS = { hand: 'HAND', foot: 'FEET ONLY', start: 'START', finish: 'FINISH', off: 'OFF' };
  const TILT = { most: 70, step: 5, usual: 20, sweep: 270 }; // degrees; `sweep` is how far the dial turns for all of it
  const STORE = 'chalk.lights';
  const isSmall = (hold) => hold.kind === 'chip';

  // ---------------------------------------------------------------------------
  // What is lit. By the place of each hold in the map: { 12: 'hand', ... }
  // ---------------------------------------------------------------------------
  let now = { tilt: TILT.usual, lit: null, from: 'daily', day: '' };
  try {
    const saved = JSON.parse(global.localStorage.getItem(STORE));
    if (saved && saved.lit && typeof saved.lit === 'object') {
      const tilt = Math.round(Number(saved.tilt) / TILT.step) * TILT.step;
      now = {
        tilt: tilt >= 0 && tilt <= TILT.most ? tilt : TILT.usual,
        lit: Object.fromEntries(Object.entries(saved.lit).filter(([, role]) => LIGHTS[role])),
        from: ['daily', 'random'].includes(saved.from) ? saved.from : 'mine',
        day: String(saved.day),
      };
    }
  } catch (_) { /* none yet, or unreadable: the route of the day */ }
  function save() {
    try { global.localStorage.setItem(STORE, JSON.stringify(now)); } catch (_) { /* only until it is closed */ }
  }
  const today = () => {
    const d = new Date();
    return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  };

  // Puts the lights and the tilt on the holds of the board, in the order of the map. An end is a finish and a start is a
  // start as on any boulder (RULES.md BL1, BL5): with one start hold both hands go on it
  let fresh = false; // yesterday's route is only replaced when the game opens, never while you climb
  function dress(holds) {
    if (!fresh && holds.length) {
      fresh = true;
      if (!now.lit || (now.from === 'daily' && now.day !== String(today()))) daily(holds);
    }
    const lit = now.lit || {};
    const starts = Object.values(lit).filter((role) => role === 'start').length;
    holds.forEach((hold, i) => {
      const role = lit[i] || 'off';
      hold.light = role;
      hold.lean = now.tilt;
      delete hold.type;
      delete hold.start;
      if (role === 'finish') hold.type = 'finish';
      if (role === 'start') hold.start = starts === 1 ? 2 : 1;
    });
    return holds;
  }

  // The next light of a hold. There are two hands, so at most two starts and two ends. Small ones are for feet only
  function tap(holds, i) {
    const order = isSmall(holds[i]) ? ['foot'] : TAPS;
    const full = (role) => ['start', 'finish'].includes(role) && Object.values(now.lit).filter((r) => r === role).length >= 2;
    const was = now.lit[i];
    const next = order.slice(was ? order.indexOf(was) + 1 : 0).find((role) => !full(role));
    if (next) now.lit[i] = next;
    else delete now.lit[i];
    now.from = 'mine';
    save();
    return next || 'off';
  }
  const light = (lit, from) => {
    Object.assign(now, { lit, from, day: String(today()) });
    save();
  };
  // The numbers of routes (see `route`) that the bot has topped at 20 degrees. Any change to `route` or to the holds of the
  // board makes other routes of them, and then they have to be tried again
  const PROVEN = [
    1, 5, 12, 22, 30, 33, 40, 44, 54, 56, 57, 65, 73, 76, 78, 91, 103, 110, 113, 129, 135, 170,
    172, 173, 174, 179, 182, 186, 189, 191, 194, 209, 211, 219, 223, 227, 231, 239, 248, 250, 260, 266, 272, 274,
    283, 285, 294, 302, 332, 333, 335, 350,
  ];
  let shown = -1;
  function daily(holds) {
    const d = new Date();
    shown = Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5) % PROVEN.length;
    light(route(holds, PROVEN[shown]), 'daily');
  }
  function random(holds) {
    const by = 1 + Math.floor(Math.random() * (PROVEN.length - 1)); // never the same one again
    shown = shown < 0 ? Math.floor(Math.random() * PROVEN.length) : (shown + by) % PROVEN.length;
    light(route(holds, PROVEN[shown]), 'random');
  }
  const clear = () => light({}, 'mine');
  function setTilt(tilt) {
    now.tilt = tilt;
    save();
  }

  // ---------------------------------------------------------------------------
  // Making a route: always the same one from the same number, so the one of the day is the same for everybody
  // ---------------------------------------------------------------------------
  function dice(seed) {
    let n = (seed * 48271 + 11) % 2147483647 || 1;
    for (let i = 0; i < 5; i++) n = n * 48271 % 2147483647; // days in a row start far apart
    return () => (n = n * 48271 % 2147483647) / 2147483647;
  }
  // How good a hold is to pull down on, 0 to 1
  function worth(hold) {
    const down = Math.cos((hold.dir || 0) * Math.PI / 180);
    const way = hold.kind !== 'edge' ? 1 : Math.max(0, hold.both ? Math.abs(down) : down) ** 2;
    return way * (hold.sloper ? 0.15 : 1);
  }
  function route(holds, seed) {
    const all = holds.map((hold, i) => ({ i, x: hold.x, y: hold.y, good: worth(hold), small: isSmall(hold) }));
    const mid = (Math.min(...all.map((h) => h.x)) + Math.max(...all.map((h) => h.x))) / 2;
    const top = Math.max(...all.map((h) => h.y));
    const main = all.filter((h) => !h.small && h.good > 0.1);
    const next = dice(seed);
    for (let tries = 0; tries < 400; tries++) {
      const lit = attempt(next, all, main, mid, top);
      if (lit) return lit;
    }
    return {};
  }
  function attempt(next, all, main, mid, top) {
    // One of them by chance, the better ones more often
    const pick = (list, weigh) => {
      const weights = list.map(weigh);
      let at = next() * weights.reduce((sum, w) => sum + w, 0);
      return list.find((_, i) => (at -= weights[i]) <= 0) || null;
    };
    const left = pick(main.filter((h) => h.y > 1.3 && h.y < 1.75 && Math.abs(h.x - mid) < 1.4), (h) => h.good);
    const right = pick(main.filter((h) => h.x - left.x > 0.2 && h.x - left.x < 0.6 && Math.abs(h.y - left.y) < 0.3), (h) => h.good);
    if (!right) return null;
    const lit = { [left.i]: 'start', [right.i]: 'start' };
    const hands = [left, right];
    const stances = [[...hands]];
    let side = next() < 0.5 ? 0 : 1;
    for (let n = 0; n < 18; n++) {
      const other = hands[1 - side];
      const free = (h) => !lit[h.i];
      // Both hands end on one hold at the top
      const end = pick(main.filter((h) => free(h) && h.y > top - 0.35 && h.y - other.y < 0.48 && Math.abs(h.x - other.x) < 0.3 &&
        Math.hypot(h.x - hands[side].x, h.y - hands[side].y) < 0.85), (h) => h.good ** 2);
      if (end) {
        lit[end.i] = 'finish';
        stances.push([end, end]);
        return n > 4 && addFeet(next, all, lit, stances) ? lit : null;
      }
      const way = side ? 1 : -1;
      const to = pick(main.filter((h) => free(h) && h.y < top - 0.3 && h.y - other.y > 0.1 && h.y - other.y < 0.5 &&
        (h.x - other.x) * way > -0.08 && (h.x - other.x) * way < 0.5 && Math.abs(h.x - mid) < 2.1 &&
        Math.hypot(h.x - hands[side].x, h.y - hands[side].y) < 0.85),
      (h) => h.good * (h.y - other.y > 0.2 ? 1 : 0.35));
      if (!to) return null;
      lit[to.i] = 'hand';
      hands[side] = to;
      stances.push([...hands]);
      side = 1 - side;
    }
    return null;
  }
  // Something to stand on under every position, for each foot: a hold that is lit already, or else a small one
  function addFeet(next, all, lit, stances) {
    for (const [a, b] of stances) {
      const x = (a.x + b.x) / 2;
      const y = Math.max(0.24, Math.min(a.y, b.y) - 1.05);
      for (const way of [-1, 1]) {
        const far = (h) => Math.hypot(h.x - (x + way * 0.2), (h.y - y) * 0.8);
        if (all.some((h) => lit[h.i] && far(h) < 0.2)) continue;
        const [foot] = all.filter((h) => h.small && !lit[h.i] && far(h) < 0.35).sort((p, q) => far(p) - far(q));
        if (!foot) return false;
        lit[foot.i] = 'foot';
      }
    }
    return true;
  }

  // ---------------------------------------------------------------------------
  // The board and the controls beside it, in metres from the middle of the board
  // ---------------------------------------------------------------------------
  const BOARD = { half: 2.51, top: 5.37 };
  const SIDE = { x: -3.05, half: 0.36, dial: 1.2, radius: 0.17 }; // the controls: `dial` is how high it is
  const BUTTONS = [
    { does: 'daily', text: 'TODAY', y: 2.28 },
    { does: 'random', text: 'RANDOM', y: 2.03 },
    { does: 'clear', text: 'ALL OFF', y: 1.78 },
  ];
  const ROOM = { left: 3.55, right: 2.7 }; // the wall it needs to each side of its middle
  const dialAt = (x) => ({ x: x + SIDE.x, y: SIDE.dial });
  const buttonAt = (x, px, py) => BUTTONS.find((b) => Math.abs(px - x - SIDE.x) < SIDE.half && Math.abs(py - b.y) < 0.125)?.does;
  // Where the dial points, in radians to the right from straight up
  const dialTurn = (tilt) => (tilt / TILT.most - 0.5) * TILT.sweep * Math.PI / 180;

  // The board with all its holds is one picture: painting them one by one would be too slow while you zoom
  let picture = null;
  let made = '';
  function boardAt(holds, x, sharp) {
    const spec = `${sharp} ${holds.length}`;
    if (made === spec) return picture;
    made = spec;
    picture ||= global.document.createElement('canvas');
    picture.width = Math.ceil(2 * BOARD.half * sharp);
    picture.height = Math.ceil(BOARD.top * sharp);
    const c = picture.getContext('2d');
    c.fillStyle = '#2b3444';
    c.fillRect(0, 0, picture.width, picture.height);
    c.fillStyle = 'rgba(15, 23, 42, 0.55)'; // where its panels meet
    for (const y of [0.52, 2.1, 3.7]) c.fillRect(0, (BOARD.top - y) * sharp, picture.width, Math.max(1, 0.012 * sharp));
    for (const hold of holds) drawHold(c, (hold.x - x + BOARD.half) * sharp, (BOARD.top - hold.y) * sharp, radiusOf(hold) * sharp, hold);
    return picture;
  }

  // `x` is the middle of the board, `base` the usual scale, and `hand` is on the dial
  function draw(ctx, { x, holds, toX, toY, scale, base, dpr, hand, time }) {
    const [left, top] = [toX(x - BOARD.half), toY(BOARD.top)];
    const [w, h] = [2 * BOARD.half * scale, BOARD.top * scale];
    ctx.save();
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(left - 4, top - 4, w + 8, h + 4);
    ctx.drawImage(boardAt(holds, x, base * dpr), left, top, w, h);
    for (const hold of holds) {
      if (!LIGHTS[hold.light]) continue;
      const [hx, hy, r] = [toX(hold.x), toY(hold.y), (isSmall(hold) ? 0.12 : 0.2) * scale];
      const glow = ctx.createRadialGradient(hx, hy, r * 0.2, hx, hy, r);
      glow.addColorStop(0, LIGHTS[hold.light]);
      glow.addColorStop(0.55, `${LIGHTS[hold.light]}cc`);
      glow.addColorStop(1, `${LIGHTS[hold.light]}00`);
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(hx, hy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    drawSide(ctx, toX(x + SIDE.x), toY, scale, hand, time);
    ctx.restore();
  }

  function drawSide(ctx, x, toY, s, hand, time) {
    const box = (y, w, h, color, line) => {
      ctx.beginPath();
      ctx.roundRect(x - w * s / 2, toY(y) - h * s / 2, w * s, h * s, 0.04 * s);
      ctx.fillStyle = color;
      ctx.fill();
      Object.assign(ctx, { strokeStyle: '#0f172a', lineWidth: line }).stroke();
    };
    const write = (text, y, size, color) => {
      ctx.font = `800 ${size * s}px system-ui, sans-serif`;
      ctx.fillStyle = color;
      ctx.fillText(text, x, toY(y));
    };
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    box(1.62, 2 * SIDE.half, 1.66, '#3b4658', 2.5);
    for (const { does, text, y } of BUTTONS) {
      const on = now.from === does;
      box(y, 0.62, 0.2, on ? '#22e0ff' : '#e2e8f0', 2);
      write(text, y, 0.105, '#0f172a');
    }
    write('TILT', 1.52, 0.1, '#cbd5e1');
    write(`${now.tilt}°`, 0.9, 0.15, '#ffffff');
    const y = toY(SIDE.dial);
    const r = SIDE.radius * s;
    const spoke = (turn, from, to, color, width) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x + Math.sin(turn) * from * r, y - Math.cos(turn) * from * r);
      ctx.lineTo(x + Math.sin(turn) * to * r, y - Math.cos(turn) * to * r);
      ctx.stroke();
    };
    for (let tilt = 0; tilt <= TILT.most; tilt += 10) spoke(dialTurn(tilt), 1.14, 1.32, tilt <= now.tilt ? '#22e0ff' : '#94a3b8', 0.016 * s);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = '#e0a458';
    ctx.fill();
    Object.assign(ctx, { strokeStyle: hand ? '#22c55e' : '#0f172a', lineWidth: hand ? 4 + Math.sin(time * 8) : 2.5 }).stroke();
    spoke(dialTurn(now.tilt), 0.3, 0.85, '#0f172a', 0.035 * s);
  }

  global.ChalkLightBoard = {
    ID, LIGHTS, WORDS, TILT, SIDE, ROOM, dress, tap, daily, random, clear, setTilt, route, dialAt, dialTurn, buttonAt, draw,
    get tilt() { return now.tilt; },
  };
})(typeof window === 'undefined' ? globalThis : window);
