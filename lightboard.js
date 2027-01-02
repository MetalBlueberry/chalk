/* Chalk — the light board: a boulder wall with a fixed grid of holds, each with a light of its own (RULES.md LB1-LB11). The
 * lights say which holds are in the route and what for. You tap them, or take the route of the day or a random one. Its
 * holds are in maps/light-board.json; this file has the lights, the routes, the tilt, and how the board looks.
 */
(function (global) {
  'use strict';
  const { T } = global.ChalkLang;
  const { drawHold, radiusOf } = global.ChalkHolds;

  const ID = 'light-board';
  const LIGHTS = { hand: '#22e0ff', foot: '#ff9f1a', start: '#22e65b', finish: '#ff3df2' };
  const BLIND_LIGHTS = { hand: '#22e0ff', foot: '#ff9f1a', start: '#3b6cff', finish: '#d61f1f' }; // with the colour-blind colours
  const lights = () => (global.ChalkLang.blind ? BLIND_LIGHTS : LIGHTS);
  const TAPS = ['hand', 'foot', 'start', 'finish'];
  const WORDS = { hand: 'HAND', foot: 'FEET ONLY', start: 'START', finish: 'FINISH', off: 'OFF' };
  const TILT = { most: 70, step: 5, usual: 20, sweep: 270 }; // degrees; `sweep` is how far the dial turns for all of it
  const STORE = 'chalk.lights';
  const isSmall = (hold) => hold.kind === 'chip';

  // ---------------------------------------------------------------------------
  // What is lit. By the place of each hold in the map: { 12: 'hand', ... }
  // ---------------------------------------------------------------------------
  // `from`: 'daily', 'random', the id of a route of the menu, or 'mine' once you have changed a light
  let now = { tilt: TILT.usual, lit: null, from: 'daily' };
  try {
    const saved = JSON.parse(global.localStorage.getItem(STORE));
    if (saved && saved.lit && typeof saved.lit === 'object') {
      const tilt = Math.round(Number(saved.tilt) / TILT.step) * TILT.step;
      now = {
        tilt: tilt >= 0 && tilt <= TILT.most ? tilt : TILT.usual,
        lit: Object.fromEntries(Object.entries(saved.lit).filter(([, role]) => LIGHTS[role])),
        from: typeof saved.from === 'string' ? saved.from : 'mine',
      };
    }
  } catch (_) { /* none yet, or unreadable: the route of the day */ }
  function save() {
    try { global.localStorage.setItem(STORE, JSON.stringify(now)); } catch (_) { /* only until it is closed */ }
  }

  // Puts the lights and the tilt on the holds of the board, in the order of the map. An end is a finish and a start is a
  // start as on any boulder (RULES.md BL1, BL5): with one start hold both hands go on it
  function dress(holds, setup = now) {
    if (setup === now && !now.lit && holds.length) daily(); // the first time. From then on it stays as you left it
    const lit = setup.lit || {};
    const starts = Object.values(lit).filter((role) => role === 'start').length;
    holds.forEach((hold, i) => {
      const role = lit[i] || 'off';
      hold.light = role;
      hold.lean = setup.tilt;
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
  // Puts on a route: { lit, tilt }. Lights of your own that you did not save stay in the menu until the next ones (LB9)
  function light({ lit, tilt = now.tilt }, from) {
    if (now.from === 'mine' && Object.keys(now.lit || {}).length > 2 && !mine.some((r) => r.code === encode(now))) {
      mine = [...mine.filter((r) => !r.unsaved), { name: 'Not saved', code: encode(now), unsaved: true }];
      keep();
    }
    Object.assign(now, { lit: { ...lit }, tilt, from });
    save();
  }
  const clear = () => light({ lit: {} }, 'mine');

  // ---------------------------------------------------------------------------
  // A route as a short text, to save it and to send it in a link: a digit for the tilt and two for each light. They count the
  // holds as they are in maps/light-board.json, so that list must never change its order
  // ---------------------------------------------------------------------------
  const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const HOLDS = 476;
  function encode({ lit, tilt }) {
    return DIGITS[tilt / TILT.step] + Object.entries(lit).map(([i, role]) => {
      const n = i * 4 + TAPS.indexOf(role);
      return DIGITS[n >> 6] + DIGITS[n & 63];
    }).join('');
  }
  // null if it is not one
  function decode(code) {
    if (!/^[A-O]([\w-]{2})*$/.test(code) || code.length > 2 * HOLDS + 1) return null;
    const lit = {};
    for (let at = 1; at < code.length; at += 2) {
      const n = DIGITS.indexOf(code[at]) * 64 + DIGITS.indexOf(code[at + 1]);
      if (n >> 2 >= HOLDS) return null;
      lit[n >> 2] = TAPS[n & 3];
    }
    const count = (role) => Object.values(lit).filter((r) => r === role).length;
    return count('start') > 2 || count('finish') > 2 ? null : { lit, tilt: DIGITS.indexOf(code[0]) * TILT.step };
  }

  // ---------------------------------------------------------------------------
  // The routes of the menu (lightroutes.js), and the ones you saved: { name, code }
  // ---------------------------------------------------------------------------
  const routes = () => global.ChalkLightRoutes || [];
  const SAVED = 'chalk.boardroutes';
  let mine = [];
  try {
    mine = JSON.parse(global.localStorage.getItem(SAVED)).filter((r) => typeof r.name === 'string' && decode(r.code));
  } catch (_) { /* none yet */ }
  function keep() {
    called = null;
    try {
      global.localStorage.setItem(SAVED, JSON.stringify(mine));
      return true;
    } catch (_) { return false; }
  }
  // Adds one, or gives the one with these lights this name
  function saveRoute(name, code = encode(now)) {
    mine = [...mine.filter((r) => r.code !== code), { name, code }];
    return keep();
  }
  function forget(code) {
    mine = mine.filter((r) => r.code !== code);
    keep();
  }
  // What the lights are called: a route keeps its name at another tilt. '' with no lights on
  let called = null; // { code, name }, for it is asked for every frame
  function nameNow() {
    const code = encode({ tilt: 0, lit: now.lit || {} }).slice(1);
    if (called?.code !== code) {
      const route = [...mine.filter((r) => !r.unsaved), ...routes()].find((r) => r.code.slice(1) === code);
      called = { code, name: !code ? '' : route ? route.name : 'Your own lights' };
    }
    return called.name;
  }
  const put = (route, from) => light(decode(route.code), from);
  // Each date has its own, the same for everybody and every year. They count as in a leap year, so 1 March is always the 61st
  function daily() {
    const d = new Date();
    const n = (Date.UTC(2024, d.getMonth(), d.getDate()) - Date.UTC(2024, 0, 1)) / 864e5;
    if (routes().length) put(routes()[n % routes().length], 'daily');
    else light({ lit: {} }, 'daily');
  }
  function random() {
    const code = encode(now);
    const others = routes().filter((r) => r.code !== code);
    if (others.length) put(others[Math.floor(Math.random() * others.length)], 'random');
  }
  function setTilt(tilt) {
    now.tilt = tilt;
    save();
  }

  // ---------------------------------------------------------------------------
  // The board and the controls beside it, in metres from the middle of the board
  // ---------------------------------------------------------------------------
  const BOARD = { half: 2.51, top: 5.37 };
  const SIDE = { x: -3.05, half: 0.36, dial: 1.2, radius: 0.17 }; // the controls: `dial` is how high it is
  const BUTTONS = [
    { does: 'menu', text: 'ROUTES', y: 2.53 },
    { does: 'daily', text: 'TODAY', y: 2.28 },
    { does: 'random', text: 'RANDOM', y: 2.03 },
    { does: 'clear', text: 'ALL OFF', y: 1.78 },
  ];
  const ROOM = { left: 3.55, right: 2.7 }; // the wall it needs to each side of its middle
  const dialAt = (x) => ({ x: x + SIDE.x, y: SIDE.dial });
  const buttonAt = (x, px, py) => BUTTONS.find((b) => Math.abs(px - x - SIDE.x) < SIDE.half && Math.abs(py - b.y) < 0.125)?.does;
  // Where the dial points, in radians to the right from straight up
  const dialTurn = (tilt) => (tilt / TILT.most - 0.5) * TILT.sweep * Math.PI / 180;

  // The board with all its holds is one picture: painting them one by one would be too slow while you zoom. Its parts are
  // kept, so turning the dial, or new chalk on a hold, only lays them on each other again
  let parts = null;  // { wall, holds, dark: [the shape of the small ones, and of the others], marks: [what each hold had on it] }
  let picture = null;
  let made = '';
  function layer(w, h, paint) {
    const canvas = global.document.createElement('canvas');
    Object.assign(canvas, { width: w, height: h });
    paint(canvas.getContext('2d'));
    return canvas;
  }
  // How far down something `out` metres from the board throws its shadow (m). The lamps hang high up in front of it, so it
  // gets longer and longer as the board leans over
  const shadowOf = (out, tilt) => out * Math.min(7, Math.tan(Math.min(82, 22 + tilt * 0.85) * Math.PI / 180));
  const OUT = [0.018, 0.045]; // how far a small hold and any other stands out (m)
  function boardAt(holds, x, sharp, tilt) {
    const [w, h] = [Math.ceil(2 * BOARD.half * sharp), Math.ceil(BOARD.top * sharp)];
    const size = `${sharp} ${holds.length}`;
    const place = (c, hold, marks) => drawHold(c, (hold.x - x + BOARD.half) * sharp, (BOARD.top - hold.y) * sharp, radiusOf(hold) * sharp, hold, marks);
    const marksOn = ({ marks }) => (marks?.length ? `${marks.length} ${marks[marks.length - 1].seed}` : '');
    if (parts?.size !== size) {
      // Painting the holds is what takes long, so each is painted once: their shadows are made from that picture
      const painted = [holds.filter(isSmall), holds.filter((hold) => !isSmall(hold))]
        .map((list) => layer(w, h, (c) => { for (const hold of list) place(c, hold); }));
      const dark = (shape) => layer(w, h, (c) => {
        c.drawImage(shape, 0, 0);
        c.globalCompositeOperation = 'source-in';
        c.fillStyle = '#040812';
        c.fillRect(0, 0, w, h);
      });
      parts = {
        size,
        wall: layer(w, h, (c) => {
          c.fillStyle = '#2b3444';
          c.fillRect(0, 0, w, h);
          c.fillStyle = 'rgba(15, 23, 42, 0.55)'; // where its panels meet
          for (const y of [0.52, 2.1, 3.7]) c.fillRect(0, (BOARD.top - y) * sharp, w, Math.max(1, 0.012 * sharp));
        }),
        holds: layer(w, h, (c) => {
          for (const shape of painted) c.drawImage(shape, 0, 0);
          for (const hold of holds) if (hold.marks?.length) place(c, hold, hold.marks);
        }),
        marks: holds.map(marksOn),
        dark: painted.map(dark),
      };
    }
    const spec = `${size} ${tilt}`;
    holds.forEach((hold, i) => {
      const marks = marksOn(hold);
      if (marks === parts.marks[i]) return;
      parts.marks[i] = marks;
      place(parts.holds.getContext('2d'), hold, hold.marks);
      made = '';
    });
    if (made === spec) return picture;
    made = spec;
    picture ||= global.document.createElement('canvas');
    Object.assign(picture, { width: w, height: h }); // also wipes it
    const c = picture.getContext('2d');
    c.drawImage(parts.wall, 0, 0);
    parts.dark.forEach((shape, k) => {
      const far = shadowOf(OUT[k], tilt) * sharp;
      const steps = Math.max(1, Math.ceil(far / (0.03 * sharp)));
      c.globalAlpha = 0.42 / Math.sqrt(steps);
      for (let n = steps; n > 0; n--) c.drawImage(shape, 0, far * n / steps);
    });
    c.globalAlpha = 1;
    c.drawImage(parts.holds, 0, 0);
    if (tilt) { // it turns away from the lamps
      const shade = c.createLinearGradient(0, 0, 0, h);
      shade.addColorStop(0, `rgba(6, 10, 22, ${0.28 * tilt / TILT.most})`);
      shade.addColorStop(1, `rgba(6, 10, 22, ${0.72 * tilt / TILT.most})`);
      c.fillStyle = shade;
      c.fillRect(0, 0, w, h);
    }
    return picture;
  }

  // What the board leaning over does around it: a shadow on the wall beside it, widest at the top, and one on the mat
  function drawAround(ctx, [left, right, top, floor], s, out) {
    ctx.fillStyle = 'rgba(40, 28, 16, 0.11)';
    for (let i = 5; i > 0; i--) {
      const wide = out * 0.75 * s * i / 5;
      ctx.beginPath(); // only what shows beside it: painting behind the whole board too made zooming slow
      for (const [edge, way] of [[left, -1], [right, 1]]) {
        ctx.moveTo(edge, floor);
        ctx.lineTo(edge + way * wide, top + wide * 0.4);
        ctx.lineTo(edge, top + wide * 0.4);
      }
      ctx.fill();
    }
    const deep = out * 0.6 * s;
    const mat = ctx.createLinearGradient(0, floor, 0, floor + deep + 1);
    mat.addColorStop(0, 'rgba(8, 20, 40, 0.5)');
    mat.addColorStop(0.7, 'rgba(8, 20, 40, 0.3)');
    mat.addColorStop(1, 'rgba(8, 20, 40, 0)');
    ctx.fillStyle = mat;
    ctx.beginPath();
    ctx.moveTo(left, floor);
    ctx.lineTo(right, floor);
    ctx.lineTo(right + deep * 0.5, floor + deep);
    ctx.lineTo(left - deep * 0.5, floor + deep);
    ctx.fill();
  }

  // `x` is the middle of the board, `base` the usual scale, and `hand` is on the dial. The shadows come before the lights,
  // which shine by themselves: nothing makes them darker
  function draw(ctx, { x, holds, toX, toY, scale, base, dpr, width, hand, time }) {
    const [left, top] = [toX(x - BOARD.half), toY(BOARD.top)];
    const [w, h] = [2 * BOARD.half * scale, BOARD.top * scale];
    const out = Math.sin(now.tilt * Math.PI / 180);
    if (left + w + scale < 0 || toX(x - ROOM.left) - scale > width) return; // out of view
    ctx.save();
    if (out) drawAround(ctx, [left - 4, left + w + 4, top, top + h], scale, out);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(left - 4, top - 4, w + 8, h + 4);
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, top, w, h);
    ctx.clip();
    ctx.drawImage(boardAt(holds, x, base * dpr, now.tilt), left, top, w, h);
    for (const hold of holds) {
      if (!lights()[hold.light]) continue;
      const [hx, hy, r] = [toX(hold.x), toY(hold.y), (isSmall(hold) ? 0.12 : 0.2) * scale];
      const glow = ctx.createRadialGradient(hx, hy, r * 0.2, hx, hy, r);
      glow.addColorStop(0, lights()[hold.light]);
      glow.addColorStop(0.55, `${lights()[hold.light]}cc`);
      glow.addColorStop(1, `${lights()[hold.light]}00`);
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(hx, hy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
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
    box(1.745, 2 * SIDE.half, 1.91, '#3b4658', 2.5);
    for (const { does, text, y } of BUTTONS) {
      const on = now.from === does;
      box(y, 0.62, 0.2, on ? '#22e0ff' : '#e2e8f0', 2);
      write(T(text), y, 0.105, '#0f172a');
    }
    write(T('TILT'), 1.52, 0.1, '#cbd5e1');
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
    Object.assign(ctx, { strokeStyle: hand ? global.ChalkPhysics.signals().good : '#0f172a', lineWidth: hand ? 4 + Math.sin(time * 8) : 2.5 }).stroke();
    spoke(dialTurn(now.tilt), 0.3, 0.85, '#0f172a', 0.035 * s);
  }

  global.ChalkLightBoard = {
    get LIGHTS() { return lights(); },
    ID, WORDS, TILT, SIDE, ROOM, dress, tap, daily, random, clear, setTilt, put, encode, decode, saveRoute, forget, routes, dialAt, dialTurn, buttonAt, draw,
    get tilt() { return now.tilt; },
    get name() { return nameNow(); },
    get code() { return encode({ ...now, lit: now.lit || {} }); },
    get mine() { return mine; },
  };
})(typeof window === 'undefined' ? globalThis : window);
