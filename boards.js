/* Chalk — the hangboards and the climbing rope: nothing to win, just something to hang on. Each has its own place on the
 * wall, in the list of maps (maps.js).
 * Their grips are holds like any other (holds.js), so they hold, tire and take chalk the same. Only their looks are here.
 */
(function (global) {
  'use strict';
  const { spotsOf, radiusOf } = global.ChalkHolds;

  const INK = '#0f172a';
  const WOOD = { light: '#f3d6a8', wood: '#dfb47a', dark: '#b07f49', deep: '#5f3d22' };
  // Draws in metres round the middle of a board at (x, y) on the screen, with y up
  function pen(ctx, x, y, s) {
    const at = (u, v) => [x + u * s, y - v * s];
    return {
      // A bar with its light from above: `shades` from top to bottom
      bar(u, v, w, h, shades, round = 0.015, line = 2) {
        const [left, top] = at(u - w / 2, v + h / 2);
        const colour = ctx.createLinearGradient(0, top, 0, top + h * s);
        [].concat(shades).forEach((shade, i, all) => colour.addColorStop(all.length > 1 ? i / (all.length - 1) : 0, shade));
        ctx.beginPath();
        ctx.roundRect(left, top, w * s, h * s, Math.min(round, h / 2, w / 2) * s);
        ctx.fillStyle = colour;
        ctx.fill();
        if (line) Object.assign(ctx, { strokeStyle: INK, lineWidth: line }).stroke();
      },
      oval(u, v, rx, ry, color, line = 2) {
        ctx.beginPath();
        ctx.ellipse(...at(u, v), rx * s, ry * s, 0, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        if (line) Object.assign(ctx, { strokeStyle: INK, lineWidth: line }).stroke();
      },
      grain(u, v, w, n) {
        ctx.strokeStyle = 'rgba(120, 78, 38, 0.3)';
        ctx.lineWidth = Math.max(0.8, 0.006 * s);
        ctx.beginPath();
        for (let i = 0; i <= 8; i++) ctx[i ? 'lineTo' : 'moveTo'](...at(u + (i / 8 - 0.5) * w, v + Math.sin(i * 1.3 + n * 2) * 0.006));
        ctx.stroke();
      },
      // The soft shadow it throws on the wall
      shadow(u, v, w, h) {
        ctx.fillStyle = 'rgba(30, 20, 10, 0.22)';
        ctx.beginPath();
        ctx.roundRect(...at(u - w / 2 + 0.015, v + h / 2 - 0.035), w * s, h * s, 0.03 * s);
        ctx.fill();
      },
    };
  }
  const both = (f) => [-1, 1].forEach(f);
  const screw = (p, u, v) => p.oval(u, v, 0.011, 0.011, '#7c8794', 1);

  // Five in a column, one above the other, from what you reach standing to what you have to climb to
  const ROWS = [0, 1, 2, 3, 4].map((n) => n * 0.27);
  const BALL = 0.1; // how big they are
  // A column of short bars, for one or two hands. The thicker, the easier: a thin one is a slippery edge
  const bars = (name, at, thick, grip) => ({
    name,
    at,
    up: 1.29,
    grips: ROWS.flatMap((v) => [-0.14, 0.14].map((u) => ({ u, v: v + thick / 2, ...grip }))),
    draw(p) {
      ROWS.forEach((v, n) => {
        p.shadow(0, v, 0.54, thick);
        p.bar(0, v, 0.54, thick, [WOOD.light, WOOD.wood, WOOD.dark], 0.012);
        if (thick > 0.05) p.grain(0, v - thick * 0.1, 0.44, n);
        both((k) => screw(p, k * 0.235, v));
      });
    },
  });

  // `grips`: where the fingers go, seen from the middle of the board, and the kind of hold each one is
  const BOARDS = [
    {
      name: 'Wooden board',
      at: -2.5,
      up: 1.74,
      grips: [
        ...[-0.25, 0.25].map((u) => ({ u, v: 0.13 })),
        { u: 0, v: 0.1, kind: 'edge' },
        ...[-0.25, 0.25].map((u) => ({ u, v: -0.065, kind: 'edge' })),
      ],
      draw(p) {
        p.shadow(0, 0, 0.86, 0.36);
        p.bar(0, 0, 0.86, 0.36, [WOOD.light, WOOD.wood, WOOD.wood, WOOD.dark], 0.05);
        [0.02, -0.01, -0.135].forEach((v, n) => p.grain(0, v, 0.76, n));
        both((k) => p.bar(k * 0.25, 0.115, 0.25, 0.085, [WOOD.deep, '#8a5c33'], 0.04)); // jugs
        both((k) => p.bar(k * 0.25, 0.088, 0.22, 0.03, [WOOD.light, WOOD.wood], 0.015, 0));
        p.bar(0, 0.11, 0.17, 0.055, [WOOD.deep, '#8a5c33'], 0.027);
        both((k) => p.bar(k * 0.25, -0.06, 0.22, 0.055, [WOOD.deep, '#8a5c33'], 0.027)); // pockets
        both((k) => both((j) => screw(p, k * 0.4, j * 0.14)));
        both((k) => screw(p, k * 0.05, -0.06));
      },
    },
    {
      name: 'Wooden balls',
      at: -1.5,
      up: 1.29,
      grips: ROWS.flatMap((v) => [-0.2, 0.2].map((u) => ({ u, v: v + BALL * 0.6, sloper: true }))),
      draw(p) {
        for (const v of ROWS) both((k) => {
          const u = k * 0.2;
          p.oval(u + 0.012, v - 0.03, BALL, BALL, 'rgba(15, 23, 42, 0.25)', 0);
          p.oval(u, v, BALL, BALL, WOOD.dark);
          p.oval(u - BALL * 0.08, v + BALL * 0.1, BALL * 0.82, BALL * 0.82, WOOD.wood, 0);
          p.oval(u - BALL * 0.25, v + BALL * 0.35, BALL * 0.42, BALL * 0.34, WOOD.light, 0);
        });
      },
    },
    bars('Thick bars', -0.7, 0.1, {}),
    bars('Thin bars', 0, 0.032, { kind: 'edge', sloper: true }),
  ];

  const WIDE = { boards: 3.2, rope: 1.24 }; // how much wall each needs (m). The rope swings out over more, past the gap to the next
  // Where each hangs, when their piece of wall starts at x. `at` is seen from the last one
  const placed = (x) => BOARDS.map((board) => ({ ...board, x: x + 2.93 + board.at }));

  // Their grips as holds of the game. The rock of the hold is moved so that the fingers end up right on the wood
  const gripsAt = (x) => placed(x).flatMap((board, b) => board.grips.map(({ u, v, ...kind }, i) => {
    const hold = { x: 0, y: 0, color: 'yellow', shape: 0, ...kind };
    const [seat] = spotsOf(hold, 'hand');
    Object.assign(hold, { x: board.x + u - seat.x, y: board.up + v - seat.y });
    return { ...hold, id: `g${b}-${i}`, board: true, r: radiusOf(hold), spots: { hand: spotsOf(hold, 'hand'), foot: spotsOf(hold, 'foot') } };
  }));

  function draw(ctx, x, toX, toY, scale) {
    for (const board of placed(x)) board.draw(pen(ctx, toX(board.x), toY(board.up), scale));
  }

  // The climbing rope: thick, with wooden knobs, on an arm of wood. How it moves is in
  // game.js. A hand or foot can take it almost anywhere: its grips are this close together, each `down` from where it hangs
  const ROPE = { up: 3.65, length: 3.2, every: 0.1, first: 0.3, knobs: 0.4 };
  const ropeX = (x) => x + WIDE.rope / 2;
  const ropeGrips = () => Array.from({ length: Math.round((ROPE.length - ROPE.first) / ROPE.every) + 1 }, (_, i) => ({
    id: `r${i}`, color: 'yellow', shape: 0, board: true, swings: true, r: 0.05, down: ROPE.first + i * ROPE.every,
    x: 0, y: 0, spots: { hand: [{ x: 0, y: 0, turn: 0 }], foot: [{ x: 0, y: 0, turn: 0 }] },
  }));

  // `at(down)` is the place of the rope that far from its top, in metres
  function drawRope(ctx, x, at, toX, toY, scale) {
    const hang = pen(ctx, toX(ropeX(x)), toY(ROPE.up), scale);
    hang.shadow(0, 0.05, 0.5, 0.13);
    hang.bar(0, 0.05, 0.5, 0.13, [WOOD.light, WOOD.wood, WOOD.dark], 0.02);
    hang.grain(0, 0.05, 0.4, 1);
    both((k) => screw(hang, k * 0.2, 0.05));
    const points = Array.from({ length: 33 }, (_, i) => at(i / 32 * ROPE.length)).map((p) => [toX(p.x), toY(p.y)]);
    const line = (color, width, dash = []) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.setLineDash(dash);
      ctx.beginPath();
      points.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](...p));
      ctx.stroke();
    };
    ctx.save();
    ctx.lineCap = ctx.lineJoin = 'round';
    line(INK, 0.05 * scale + 4);
    line('#d8bd8a', 0.05 * scale);
    ctx.lineCap = 'butt';
    line('rgba(120, 78, 38, 0.45)', 0.05 * scale, [0.014 * scale, 0.032 * scale]); // its twist
    ctx.restore();
    const knob = (down, big) => {
      const p = at(down);
      const k = pen(ctx, toX(p.x), toY(p.y), scale);
      k.oval(0, 0, big, big * 0.8, WOOD.dark);
      k.oval(-big * 0.06, big * 0.1, big * 0.8, big * 0.6, WOOD.wood, 0);
      k.oval(-big * 0.25, big * 0.28, big * 0.35, big * 0.2, WOOD.light, 0);
    };
    for (let down = ROPE.knobs; down < ROPE.length - 0.1; down += ROPE.knobs) knob(down, 0.055);
    knob(ROPE.length, 0.085);
  }

  global.ChalkBoards = { BOARDS, WIDE, ROPE, placed, gripsAt, draw, ropeX, ropeGrips, drawRope };
})(typeof window === 'undefined' ? globalThis : window);
