/* Chalk — the kinds of hold: how each design is drawn, and where hands and feet go on it. Shared by the wall, the
 * guide, the bot and poses.html.
 * A hold is { color, shape, kind?, sloper?, big?, dir?, both? }. No kind means a jug, and any kind can be a sloper.
 * `dir` is how far it is turned, in degrees to the left. It only matters for the looks, except on an edge, where it is
 * the way it can be loaded: 0 down, 90 right, 180 up (undercling), 270 left;
 * `both` loads the opposite way too.
 */
(function (global) {
  'use strict';
  const { HOLD_PALETTE } = global.ChalkPhysics;

  const kindOf = (hold) => hold.kind || 'jug';

  function paletteFor(color) {
    if (HOLD_PALETTE[color]) return HOLD_PALETTE[color];
    if (!/^#[0-9a-f]{6}$/i.test(color)) return HOLD_PALETTE.teal;
    const mix = (to, k) => '#' + [1, 3, 5]
      .map((i) => parseInt(color.slice(i, i + 2), 16))
      .map((v) => Math.round(v + (to - v) * k).toString(16).padStart(2, '0'))
      .join('');
    return { fill: color, dark: mix(0, 0.4), rim: mix(255, 0.45) };
  }

  // Each variant traces its outline around (0, 0) in units of the hold radius r. +y is down.
  const oval = (rx, ry, tilt = 0) => (ctx, r) => ctx.ellipse(0, 0, r * rx, r * ry, tilt, 0, Math.PI * 2);
  const path = (points) => (ctx, r) => {
    points.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x * r, y * r));
    ctx.closePath();
  };
  // A rounded outline through the midpoints of a ring of points
  const blob = (points) => (ctx, r) => {
    const mid = (a, b) => [(a[0] + b[0]) / 2 * r, (a[1] + b[1]) / 2 * r];
    ctx.moveTo(...mid(points[points.length - 1], points[0]));
    points.forEach((p, i) => ctx.quadraticCurveTo(p[0] * r, p[1] * r, ...mid(p, points[(i + 1) % points.length])));
    ctx.closePath();
  };

  // An outline through `points` with its corners just taken off
  const cornered = (points, soft = 0.22) => (ctx, r) => {
    const towards = ([ax, ay], [bx, by]) => {
      const k = Math.min(0.5, soft / Math.hypot(bx - ax, by - ay));
      return [(ax + (bx - ax) * k) * r, (ay + (by - ay) * k) * r];
    };
    points.forEach((p, i) => {
      ctx[i ? 'lineTo' : 'moveTo'](...towards(p, points[(i || points.length) - 1]));
      ctx.quadraticCurveTo(p[0] * r, p[1] * r, ...towards(p, points[(i + 1) % points.length]));
    });
    ctx.closePath();
  };
  // A jug with a hole your hand fits in, and that is where it is grabbed. `lip` is the light along its rim: from x,
  // to x, y; `grab` how far up the middle of the hole is
  const jug = (points, hole, lip, grab, bolt = 0.42) => Object.assign(cornered(points), {
    hole: typeof hole === 'function' ? hole : cornered(hole, 0.18), lip, grab, bolt,
  });
  const under = (top, wide) => [[-wide, 0.2 - top], [wide, 0.2 - top], [wide * 0.84, 0.76 - top], [-wide * 0.84, 0.76 - top]];

  // A smooth line through `points`: closed, or from the first to the last
  const flow = (ctx, r, points, closed) => {
    const n = points.length;
    const at = (i) => points[closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
    ctx.moveTo(at(0)[0] * r, at(0)[1] * r);
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      ctx.bezierCurveTo((b[0] + (c[0] - a[0]) / 6) * r, (b[1] + (c[1] - a[1]) / 6) * r,
        (c[0] - (d[0] - b[0]) / 6) * r, (c[1] - (d[1] - b[1]) / 6) * r, c[0] * r, c[1] * r);
    }
    if (closed) ctx.closePath();
  };
  // A jug as they are moulded: a thick lip rolled over the top, and the rock scooped out under it. `lip` is where the
  // lip ends and the scoop begins, from left to right; `bolts` the big one and the two small ones
  const moulded = (points, lip, bolts) => Object.assign((ctx, r) => flow(ctx, r, points, true), { lip, bolts });
  // Only on poses.html for now, to choose from
  const MOULDED = [
    moulded([[-1.48, -0.5], [-1.2, -0.8], [-0.5, -0.74], [0.2, -0.95], [0.85, -0.76], [1.35, -0.74], [1.48, -0.46], [1.02, -0.05], [0.65, 0.5], [0.12, 0.95], [-0.42, 0.62], [-0.75, 0.1], [-1.15, -0.18]],
      [[-1.6, -0.36], [-0.85, -0.3], [0.1, -0.42], [0.85, -0.3], [1.6, -0.4]], [[0.04, 0.2], [-0.4, 0.1], [0.46, 0.06]]), // wing
    moulded([[-1.45, -0.35], [-1.05, -0.82], [-0.3, -0.88], [0.4, -0.58], [1, -0.3], [1.46, 0.2], [1.3, 0.55], [0.6, 0.62], [-0.1, 0.8], [-0.8, 0.55], [-1.2, 0.1]],
      [[-1.6, -0.1], [-0.95, -0.38], [-0.2, -0.38], [0.5, -0.08], [1.6, 0.42]], [[-0.15, 0.2], [-0.65, 0.08], [0.42, 0.34]]), // wave
    moulded([[-1.2, -0.1], [-0.98, -0.8], [-0.3, -1.12], [0.5, -1.08], [1.1, -0.68], [1.24, 0], [1.02, 0.4], [1.16, 0.76], [0.6, 0.88], [0, 1.1], [-0.6, 0.98], [-1.05, 0.62]],
      [[-1.4, 0.3], [-0.8, -0.16], [-0.42, -0.56], [0.3, -0.6], [0.78, -0.22], [1.4, 0.24]], [[0, 0.24], [-0.4, 0.26], [0.42, 0.26]]), // fan
    moulded([[-1.42, 0.12], [-0.95, -0.62], [0, -0.96], [0.95, -0.62], [1.42, 0.12], [0.85, 0.66], [0, 0.86], [-0.85, 0.66]],
      [[-1.6, 0.2], [-0.75, -0.24], [0, -0.42], [0.75, -0.24], [1.6, 0.2]], [[0, 0.2], [-0.48, 0.26], [0.48, 0.26]]), // shell
    moulded([[-1.36, 0.36], [-1.2, -0.3], [-0.7, -0.86], [0.1, -1], [0.72, -0.86], [1.34, -0.96], [1.42, -0.68], [1.04, -0.26], [1.04, 0.4], [0.7, 0.9], [0, 0.76], [-0.6, 0.62], [-1.12, 0.7]],
      [[-1.6, 0.42], [-0.8, 0], [-0.36, -0.42], [0.4, -0.48], [1.6, -0.72]], [[0.3, 0.12], [-0.2, 0.26], [0.72, -0.04]]), // corner
    moulded([[-1.5, -0.84], [-1.22, -1.02], [-0.7, -0.62], [0, -0.46], [0.7, -0.62], [1.22, -1.02], [1.5, -0.84], [1.22, -0.2], [0.7, 0.6], [0, 1.02], [-0.7, 0.6], [-1.22, -0.2]],
      [[-1.7, -0.6], [-0.8, -0.14], [0, 0], [0.8, -0.14], [1.7, -0.6]], [[0, 0.5], [-0.5, 0.26], [0.5, 0.26]]), // horseshoe
  ];

  // Corners are a normal hold, and round is a sloper, with nothing to hook
  const SQUARE = {
    jug: [
      cornered([[-1.2, -0.62], [1.05, -0.9], [1.2, 0.58], [-1.05, 0.86]], 0.42), // pebble
      cornered([[-1, -0.88], [0.95, -0.95], [1.08, 0.8], [-0.92, 0.92]], 0.42), // knob
      cornered([[-1.2, -0.74], [1.2, -0.74], [1.2, 0.74], [-1.2, 0.74]], 0.36), // bucket
      cornered([[-1.35, -0.75], [-0.8, -0.72], [-0.5, -0.36], [0.5, -0.36], [0.8, -0.72], [1.35, -0.75], [1.08, 0.95], [-1.08, 0.95]], 0.3), // horns
      cornered([[-1.25, -0.55], [-0.45, -1.02], [1.05, -0.86], [1.25, 0.3], [0.3, 0.62], [-0.5, 1.12], [-1.15, 0.5]], 0.34), // kidney
      jug([[-1.25, -0.8], [1.25, -0.8], [0.88, 0.9], [-0.88, 0.9]], under(0.8, 0.9), [-0.9, 0.9, -0.71], 0.32), // cup
      jug([[-1.3, -0.8], [1.3, -0.8], [1.2, 0.15], [0.6, 0.95], [-0.6, 0.95], [-1.2, 0.15]], (ctx, r) => { // smile
        ctx.moveTo(-0.95 * r, -0.52 * r);
        ctx.lineTo(0.95 * r, -0.52 * r);
        ctx.bezierCurveTo(0.85 * r, 0.45 * r, -0.85 * r, 0.45 * r, -0.95 * r, -0.52 * r);
        ctx.closePath();
      }, [-1, 1, -0.7], 0.2, 0.6),
      cornered([[-0.42, -1.3], [0.42, -1.3], [1.42, 0.62], [1.05, 1.02], [-1.05, 1.02], [-1.42, 0.62]], 0.42), // triangle
    ],
    chip: [
      cornered([[-1, -0.85], [1, -0.85], [1, 0.85], [-1, 0.85]]),
      cornered([[-1.2, -0.7], [1.2, -0.7], [0, 1.1]]),
      cornered([[0, -1.15], [1.2, 0], [0, 1.15], [-1.2, 0]]),
    ],
    // Drawn for a downward pull, with the catching side on top. `lip` is that side's rim as a curve
    // (start, control, end); `belly` shapes the rest of the rock, from the right end back to the left.
    edge: [
      { lip: [-1.4, -0.35, 0, -0.52, 1.4, -0.3], belly: [1.65, 0.6, -1.55, 0.7] },  // rail
      { lip: [-1.35, -0.3, 0, -0.18, 1.35, -0.36], belly: [1.25, 1.2, -1.15, 1.15] }, // flange
      { lip: [-1.5, -0.4, 0.2, -0.05, 1.45, -0.46], belly: [1.6, 0.85, -1.3, 0.55] }, // wave
      { lip: [-1.2, -0.5, -0.2, -0.75, 1.3, -0.22], belly: [1.55, 0.55, -0.6, 1.25] }, // chunk
    ],
  };
  // A sloper edge: like a normal one, flattish on the side you use and with its belly behind, but all rounded over.
  // `w` to each side, `up` to the side you use and `down` to the back
  const half = (w, high, square, from, to) => Array.from({ length: 17 }, (_, i) => {
    const angle = from + (to - from) * i / 16;
    return [w * Math.cos(angle), high * Math.sin(angle) ** square];
  });
  const loaf = (w, up, down, square = 1) => Object.assign(
    path([...half(w, -up, 0.45, Math.PI, 0), ...half(w, down, square, 0, Math.PI)]),
    { lip: half(w - 0.16, -(up - 0.17), 0.45, Math.PI * 0.94, Math.PI * 0.06) }); // where the soft light on it runs
  const ROUND = {
    jug: [oval(1.25, 1.15), blob([[0, -1.55], [1.05, -0.6], [1.35, 0.6], [0, 1.2], [-1.35, 0.6], [-1.05, -0.6]]), oval(1.4, 1.05, -0.3), oval(1.1, 1.3), oval(1.5, 0.95)],
    edge: [loaf(1.35, 0.45, 0.6), loaf(1.25, 0.4, 0.95), loaf(1.45, 0.38, 0.5), loaf(1.3, 0.55, 0.8)],
    both: [loaf(1.5, 0.66, 0.66, 0.45), loaf(1.4, 0.72, 0.72, 0.45), loaf(1.55, 0.58, 0.58, 0.45), loaf(1.35, 0.75, 0.75, 0.45)],
    chip: [oval(1.05, 1), oval(1.35, 0.85), oval(0.95, 1.2)],
  };
  const designsOf = (hold) => {
    const kind = kindOf(hold);
    if (hold.moulded && kind === 'jug' && !hold.sloper) return MOULDED;
    return !hold.sloper ? SQUARE[kind] : ROUND[kind === 'edge' && hold.both ? 'both' : kind];
  };
  const numberOf = (hold) => (hold.shape || 0) % designsOf(hold).length;
  const randomShape = (hold) => Math.floor(Math.random() * designsOf(hold).length);
  const radiusOf = (hold) => (hold.kind === 'chip' ? 0.052 : hold.big ? 0.165 : hold.type === 'finish' ? 0.135 : 0.1);

  // The outline of an edge; a two-way one has the same rim mirrored underneath
  const edgeBody = ({ lip: [x0, y0, cx, cy, x1, y1], belly }, both) => (ctx, r) => {
    const tall = both ? 1.5 : 1;
    ctx.moveTo(x0 * r, y0 * tall * r);
    ctx.quadraticCurveTo(cx * r, cy * tall * r, x1 * r, y1 * tall * r);
    if (both) {
      ctx.quadraticCurveTo((x1 + 0.4) * r, 0, x1 * r, -y1 * tall * r);
      ctx.quadraticCurveTo(cx * r, -cy * tall * r, x0 * r, -y0 * tall * r);
      ctx.quadraticCurveTo((x0 - 0.4) * r, 0, x0 * r, y0 * tall * r);
    } else {
      const [ax, ay, bx, by] = belly;
      ctx.bezierCurveTo(ax * r, ay * r, bx * r, by * r, x0 * r, y0 * r);
    }
    ctx.closePath();
  };

  // What is drawn, and how it is stretched: a big edge is a longer rail rather than a fatter one
  const designOf = (hold) => designsOf(hold)[numberOf(hold)];
  const shapeOf = (hold) => (kindOf(hold) === 'edge' && !hold.sloper ? edgeBody(designOf(hold), hold.both) : designOf(hold));
  const stretchOf = (hold) => (!hold.big ? [1, 1] : kindOf(hold) === 'edge' ? [1.15, 0.7] : [1.12, 0.92]);

  // Where the editor's rotation handles sit: one, or one for each way a two-way edge can be loaded
  const handles = (hold, reach = 0.45) => (hold.both ? [0, 180] : [0]).map((turn) => {
    const a = ((hold.dir || 0) + turn) * Math.PI / 180;
    return { turn, x: hold.x + Math.sin(a) * reach, y: hold.y - Math.cos(a) * reach };
  });

  // ---------------------------------------------------------------------------
  // Where hands and feet go
  // ---------------------------------------------------------------------------
  const SEAT = 0.085; // from the middle of a big hold to each of its spots (m)
  // Up from the edge of the rock (m)
  const PLACE = { hand: { jug: -0.025, edge: 0 }, foot: { jug: 0.02, edge: 0.02, chip: 0.02 } };
  // On a sloper jug, the share of the way there: the palm lies on the round part
  const ON_ROUND = { hand: 0.5, foot: 0.75 };

  // The outline of a hold as points in metres round its middle, +y up, before it is turned
  function outlineOf(hold) {
    const points = [];
    const [wide, tall] = stretchOf(hold);
    const add = (x, y) => points.push([x * wide, -y * tall]);
    let at = [0, 0];
    const curve = (...p) => { // through its control points, by halving
      const all = [at, ...p];
      for (let i = 1; i <= 8; i++) {
        let left = all;
        while (left.length > 1) left = left.slice(1).map(([x, y], n) => [left[n][0] + (x - left[n][0]) * i / 8, left[n][1] + (y - left[n][1]) * i / 8]);
        add(...left[0]);
      }
      at = p[p.length - 1];
    };
    const pen = {
      moveTo: (x, y) => curve([x, y]),
      lineTo: (x, y) => curve([x, y]),
      quadraticCurveTo: (a, b, x, y) => curve([a, b], [x, y]),
      bezierCurveTo: (a, b, c, d, x, y) => curve([a, b], [c, d], [x, y]),
      ellipse(x, y, rx, ry, tilt) {
        for (let i = 0; i < 48; i++) {
          const [c, d] = [rx * Math.cos(i * Math.PI / 24), ry * Math.sin(i * Math.PI / 24)];
          add(x + c * Math.cos(tilt) - d * Math.sin(tilt), y + c * Math.sin(tilt) + d * Math.cos(tilt));
        }
      },
      closePath() {},
    };
    // The first step goes there without drawing
    const move = pen.moveTo;
    pen.moveTo = (x, y) => { at = [x, y]; add(x, y); pen.moveTo = move; };
    shapeOf(hold)(pen, radiusOf(hold) * (kindOf(hold) === 'edge' ? 1.15 : 1));
    return points;
  }
  const turnedBy = (degrees) => {
    const [cos, sin] = [Math.cos(degrees * Math.PI / 180), Math.sin(degrees * Math.PI / 180)];
    return ([x, y]) => [x * cos - y * sin, x * sin + y * cos];
  };
  // How high the rock goes over a place in it
  function above(points, [x, y]) {
    let top = y;
    points.forEach(([ax, ay], i) => {
      const [bx, by] = points[(i + 1) % points.length];
      if ((ax <= x) !== (bx <= x)) top = Math.max(top, ay + (by - ay) * (x - ax) / (bx - ax));
    });
    return top - y;
  }

  // Every spot of a hold for a 'hand' or a 'foot': [{ x, y, turn }], where `turn` is the way the hand or foot is turned:
  // with the lip of an edge, and else upright. A big one has two along it, and a two-way edge has them on both lips.
  // The same number is the same place for both
  function spotsOf(hold, limb) {
    const kind = kindOf(hold);
    if (kind === 'chip' && limb === 'hand') return [];
    const dir = hold.dir || 0;
    const outline = outlineOf(hold);
    const seats = hold.big ? [-SEAT, SEAT] : [0];
    const spot = ([x, y], turn) => ({ x: hold.x + x, y: hold.y + y, turn });

    if (kind === 'edge') {
      // The lip that faces `turn`, with the rock turned so that it is on top
      const lip = (turn, along) => {
        const up = above(outline.map(turnedBy(dir - turn)), [along, 0]);
        return spot(turnedBy(turn)([along, up + PLACE[limb].edge - (hold.sloper && limb === 'hand' ? 0.02 : 0)]), turn % 360);
      };
      // No foot stands under an edge: with the lip facing down it goes on the plain side, which is then on top
      const under = !hold.both && limb === 'foot' && Math.cos(dir * Math.PI / 180) < -0.2;
      if (under) return seats.map((along) => lip(dir + 180, -along));
      return (hold.both ? [0, 180] : [0]).flatMap((flip) => seats.map((along) => lip(dir + flip, along)));
    }

    const { grab } = designOf(hold);
    const [, tall] = stretchOf(hold);
    const turn = turnedBy(dir);
    if (grab) return seats.map((along) => spot(turn([along, grab * radiusOf(hold) * tall]), 0));
    const rock = outline.map(turn);
    const steep = Math.max(0.6, Math.abs(Math.cos(dir * Math.PI / 180)));
    const upright = Math.cos(dir * Math.PI / 180) < 0 ? 180 : 0;
    // How far up from its middle line the rock goes. Two spots share it, so they stay as far apart however it is turned
    const standing = outline.map(turnedBy(upright));
    const up = Math.min(...seats.map((along) => (hold.big
      ? Math.min(above(standing, [upright ? -along : along, 0]) / steep, above(rock, turn([along, 0])))
      : above(rock, turn([along, 0])))));
    return seats.map((along) => {
      const [x, y] = turn([along, 0]);
      return spot([x, y + (hold.sloper && kind === 'jug' ? up * ON_ROUND[limb] : up + PLACE[limb][kind])], 0);
    });
  }
  // What a limb feels of a hold on the spot with this `turn`: of a two-way edge, only the lip it is on
  const gripAt = (hold, turn) => (hold.both ? { ...hold, both: false, dir: turn } : hold);

  // ---------------------------------------------------------------------------
  // Drawing
  // ---------------------------------------------------------------------------
  // One bolt in the middle at height `y`, the same for every kind of hold. An edge has two small ones too, `far` to each side
  function bolts(ctx, r, [y, sideY, far]) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
    for (const [x, down, size] of [[0, y, 0.13], ...(far ? [[-far, sideY, 0.07], [far, sideY, 0.07]] : [])]) {
      ctx.beginPath();
      ctx.arc(x * r, down * r, Math.max(size > 0.1 ? 1.5 : 1, r * size), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Where they go on a normal edge: in the rock behind the slot
  const EDGE_BOLTS = [[0.21, 0.17, 0.6], [0.5, 0.4, 0.6], [0.35, 0.3, 0.55], [0.24, 0.24, 0.55]];

  // What is on the rock, inside its outline. The side of a sloper edge you use takes a wide, soft light
  function dressRound(ctx, r, hold, design) {
    if (kindOf(hold) !== 'edge') return bolts(ctx, r, [0.1]);
    for (const side of hold.both ? [1, -1] : [1]) {
      for (const [width, alpha] of [[0.3, 0.35], [0.15, 0.4]]) {
        ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
        ctx.lineWidth = width * r;
        ctx.beginPath();
        design.lip.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x * r, side * y * r));
        ctx.stroke();
      }
    }
    return bolts(ctx, r, hold.both ? [0, 0, 0.8] : [0.24, 0.18, 0.6]);
  }
  // Each lip of an edge: a rim that takes the light, and the shadowed slot your fingers go into
  function dressEdge(ctx, r, hold, { lip: [x0, y0, cx, cy, x1, y1] }, pal) {
    const tall = hold.both ? 1.5 : 1;
    for (const side of hold.both ? [1, -1] : [1]) {
      for (const [down, width, style] of [[0.33, 0.34, pal.dark], [0.3, 0.16, 'rgba(15, 23, 42, 0.55)'], [0.04, 0.14, pal.rim]]) {
        ctx.strokeStyle = style;
        ctx.lineWidth = width * r;
        ctx.beginPath();
        ctx.moveTo(x0 * 0.82 * r, side * (y0 * tall + down) * r);
        ctx.quadraticCurveTo(cx * r, side * (cy * tall + down) * r, x1 * 0.82 * r, side * (y1 * tall + down) * r);
        ctx.stroke();
      }
    }
    bolts(ctx, r, hold.both ? [0, 0, 1.3] : EDGE_BOLTS[numberOf(hold)]);
  }
  function dressMoulded(ctx, r, { lip, bolts: [main, ...small] }, pal) {
    const along = (down, width, style, alpha) => {
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = style;
      ctx.lineWidth = width * r;
      ctx.beginPath();
      flow(ctx, r, lip.map(([x, y]) => [x, y + down]));
      ctx.stroke();
    };
    // The scoop, darkest right under the lip and fading out below
    for (const [width, alpha] of [[1.15, 0.22], [0.8, 0.28], [0.45, 0.4]]) along(0, width, pal.dark, alpha);
    // The lip over it, lighter, with the light along its top
    ctx.globalAlpha = 1;
    ctx.beginPath();
    flow(ctx, r, lip);
    ctx.lineTo(3 * r, -3 * r);
    ctx.lineTo(-3 * r, -3 * r);
    ctx.closePath();
    ctx.fillStyle = pal.fill;
    ctx.fill();
    along(-0.24, 0.26, pal.rim, 0.35);
    along(-0.27, 0.12, pal.rim, 0.75);
    ctx.globalAlpha = 1;
    // Every bolt sits in a hole of its own
    for (const [[x, y], size] of [[main, 0.13], ...small.map((p) => [p, 0.075])]) {
      for (const [wide, style] of [[1.5, pal.dark], [1, 'rgba(15, 23, 42, 0.6)']]) {
        ctx.fillStyle = style;
        ctx.beginPath();
        ctx.arc(x * r, y * r, Math.max(1, size * wide * r), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  function dressJug(ctx, r, design, pal, chip) {
    const lip = ([from, to, y], width) => {
      ctx.strokeStyle = pal.rim;
      ctx.lineWidth = width * r;
      ctx.beginPath();
      ctx.moveTo(from * r, y * r);
      ctx.lineTo(to * r, y * r);
      ctx.stroke();
    };
    if (chip) {
      lip([-0.45, 0.45, -0.5], 0.24);
      return bolts(ctx, r, [0.15]);
    }
    if (!design.hole) {
      ctx.fillStyle = pal.rim;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.ellipse(-r * 0.18, -r * 0.28, r * 0.62, r * 0.22, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      return bolts(ctx, r, [0.08]);
    }
    lip(design.lip, 0.13);
    bolts(ctx, r, [design.bolt]);
    // The hole, darker inside than the rock and darkest under the rim
    ctx.beginPath();
    design.hole(ctx, r);
    ctx.fillStyle = pal.dark;
    ctx.fill();
    ctx.clip();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.4)';
    ctx.beginPath();
    ctx.rect(-2 * r, -2 * r, 4 * r, (2 + design.lip[2] + 0.41) * r);
    return ctx.fill();
  }

  // Draws the hold centred on (sx, sy) with a radius of r pixels
  function drawHold(ctx, sx, sy, r, hold) {
    const kind = kindOf(hold);
    const edge = kind === 'edge';
    if (edge) r *= 1.15; // thin shapes need a little more size to read
    const pal = paletteFor(hold.color);
    const design = designOf(hold);
    const round = hold.sloper;
    const outline = shapeOf(hold);
    const place = (dx = 0, dy = 0) => {
      ctx.translate(sx + dx, sy + dy);
      ctx.rotate(-(hold.dir || 0) * Math.PI / 180);
      ctx.scale(...stretchOf(hold));
      ctx.beginPath();
      outline(ctx, r);
    };

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.save();
    place(2, kind === 'chip' ? 2 : 4);
    ctx.restore();
    ctx.fillStyle = 'rgba(40, 28, 16, 0.28)';
    ctx.fill();

    ctx.save();
    place();
    ctx.restore();
    ctx.fillStyle = pal.fill;
    if (round) { // a smooth dome
      const dome = ctx.createRadialGradient(sx - r * 0.4, sy - r * 0.5, r * 0.1, sx, sy, r * 1.6);
      dome.addColorStop(0, pal.rim);
      dome.addColorStop(0.5, pal.fill);
      dome.addColorStop(1, pal.dark);
      ctx.fillStyle = dome;
    }
    ctx.strokeStyle = pal.dark;
    ctx.lineWidth = 2;
    ctx.fill();
    ctx.stroke();

    place();
    ctx.clip();
    ctx.lineCap = 'round';
    if (round) dressRound(ctx, r, hold, design);
    else if (edge) dressEdge(ctx, r, hold, design, pal);
    else if (hold.moulded && kind === 'jug') dressMoulded(ctx, r, design, pal);
    else dressJug(ctx, r, design, pal, kind === 'chip');
    ctx.restore();
  }

  // The hand or shoe at the end of a limb, turned with what it is on. `turn` as in spotsOf: at 0 the fingers point up
  function drawTip(ctx, x, y, scale, { isHand, turn = 0, skin = '#f1c29b', line = '#0f172a' }) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-turn * Math.PI / 180);
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (isHand) {
      // Four fingers over the lip, and the back of the hand below it
      for (const i of [-1.5, -0.5, 0.5, 1.5]) {
        ctx.moveTo(i * 0.024 * scale, 0.02 * scale);
        ctx.lineTo(i * 0.024 * scale, -(Math.abs(i) > 1 ? 0.018 : 0.026) * scale);
      }
      for (const [style, extra] of [[line, 3], [skin, 0]]) {
        ctx.strokeStyle = style;
        ctx.lineWidth = 0.022 * scale + extra;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.ellipse(0, 0.04 * scale, 0.054 * scale, 0.038 * scale, 0, 0, Math.PI * 2);
    } else ctx.ellipse(0, 0, 0.076 * scale, 0.0475 * scale, 0, 0, Math.PI * 2);
    ctx.fillStyle = isHand ? skin : '#1e293b';
    ctx.strokeStyle = line;
    ctx.lineWidth = 2;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  global.ChalkHolds = { SEAT, designsOf, paletteFor, radiusOf, randomShape, spotsOf, gripAt, handles, drawHold, drawTip };
})(typeof window === 'undefined' ? globalThis : window);
