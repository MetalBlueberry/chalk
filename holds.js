/* Chalk — the kinds of hold: how each design is drawn, and where hands and feet go on it. Shared by the wall, the
 * guide, the bot and poses.html.
 * A hold is { color, shape, kind?, sloper?, big?, dir?, both? }. No kind means a jug, and any kind can be a sloper.
 * For an edge, `dir` is the way it can be loaded, in degrees: 0 down, 90 right, 180 up (undercling), 270 left;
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
  // to x, y
  const jug = (points, hole, lip, bolt = 0.42) => Object.assign(cornered(points), {
    hole: typeof hole === 'function' ? hole : cornered(hole, 0.18), lip, bolt,
  });
  const under = (top, wide) => [[-wide, 0.2 - top], [wide, 0.2 - top], [wide * 0.84, 0.76 - top], [-wide * 0.84, 0.76 - top]];

  // Corners are a normal hold, and round is a sloper, with nothing to hook
  const SQUARE = {
    jug: [
      cornered([[-1.2, -0.62], [1.05, -0.9], [1.2, 0.58], [-1.05, 0.86]], 0.42), // pebble
      cornered([[-1, -0.88], [0.95, -0.95], [1.08, 0.8], [-0.92, 0.92]], 0.42), // knob
      cornered([[-1.2, -0.74], [1.2, -0.74], [1.2, 0.74], [-1.2, 0.74]], 0.36), // bucket
      cornered([[-1.35, -0.75], [-0.8, -0.72], [-0.5, -0.36], [0.5, -0.36], [0.8, -0.72], [1.35, -0.75], [1.08, 0.95], [-1.08, 0.95]], 0.3), // horns
      cornered([[-1.25, -0.55], [-0.45, -1.02], [1.05, -0.86], [1.25, 0.3], [0.3, 0.62], [-0.5, 1.12], [-1.15, 0.5]], 0.34), // kidney
      jug([[-1.25, -0.8], [1.25, -0.8], [0.88, 0.9], [-0.88, 0.9]], under(0.8, 0.9), [-0.9, 0.9, -0.71]), // cup
      jug([[-1.3, -0.8], [1.3, -0.8], [1.2, 0.15], [0.6, 0.95], [-0.6, 0.95], [-1.2, 0.15]], (ctx, r) => { // smile
        ctx.moveTo(-0.95 * r, -0.52 * r);
        ctx.lineTo(0.95 * r, -0.52 * r);
        ctx.bezierCurveTo(0.85 * r, 0.45 * r, -0.85 * r, 0.45 * r, -0.95 * r, -0.52 * r);
        ctx.closePath();
      }, [-1, 1, -0.7], 0.6),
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

  // Where the editor's rotation handles sit: one for each way the edge can be loaded
  const handles = (hold, reach = 0.45) => (hold.both ? [0, 180] : [0]).map((turn) => {
    const a = ((hold.dir || 0) + turn) * Math.PI / 180;
    return { turn, x: hold.x + Math.sin(a) * reach, y: hold.y - Math.cos(a) * reach };
  });

  // ---------------------------------------------------------------------------
  // Where hands and feet go
  // ---------------------------------------------------------------------------
  const SEAT = 0.085; // from the middle of a big hold to each of its spots (m)
  // How far the outline of each design reaches above its middle, in hold radii: left, middle and right. For an
  // edge, its lip
  const TOPS = {
    jug: [[0.7, 0.76, 0.82], [0.9, 0.91, 0.93], [0.74, 0.74, 0.74], [0.36, 0.36, 0.36], [1, 0.97, 0.92],
      [0.32, 0.32, 0.32], [0.2, 0.2, 0.2], [1.17, 1.3, 1.17]], // the two with a hole: the middle of it
    edge: [[0.42, 0.42, 0.4], [0.25, 0.26, 0.27], [0.25, 0.24, 0.26], [0.58, 0.55, 0.47]],
    chip: [[0.85, 0.85, 0.85], [0.7, 0.7, 0.7], [1.05, 1.05, 1.05]],
  };
  const ROUND_TOPS = {
    jug: [[1.07, 1.15, 1.07], [1.1, 1.31, 1.1], [0.95, 1.08, 1.09], [1.18, 1.3, 1.18], [0.9, 0.95, 0.9]],
    edge: [[0.44, 0.45, 0.44], [0.39, 0.4, 0.39], [0.37, 0.38, 0.37], [0.54, 0.55, 0.54]],
    both: [[0.44, 0.44, 0.44], [0.46, 0.48, 0.46], [0.39, 0.4, 0.39], [0.48, 0.5, 0.48]],
    chip: [[1, 1, 1], [0.85, 0.85, 0.85], [1.2, 1.2, 1.2]],
  };
  // And how far the plain side of an edge reaches the other way
  const BACKS = [0.41, 0.8, 0.42, 0.58];
  const ROUND_BACKS = [0.6, 0.95, 0.5, 0.8];
  // Up from that line (m)
  const PLACE = { hand: { jug: -0.025, edge: 0 }, foot: { jug: 0.02, edge: 0.02, chip: 0.02 } };
  // On a sloper jug, the share of the way there: the palm lies on the round part
  const ON_ROUND = { hand: 0.5, foot: 0.75 };

  // Every spot of a hold for a 'hand' or a 'foot': [{ x, y, turn }], where `turn` is the way its lip faces, as `dir`.
  // A big one has two along it, and a two-way edge has them on both lips. The same number is the same place for both
  function spotsOf(hold, limb) {
    const kind = kindOf(hold);
    if (kind === 'chip' && limb === 'hand') return [];
    const edge = kind === 'edge';
    const round = hold.sloper;
    const n = numberOf(hold);
    const r = radiusOf(hold) * (edge ? 1.15 : 1) * (hold.big ? (edge ? 0.7 : 0.92) : 1) * (edge && hold.both ? 1.5 : 1);
    const tops = (round ? ROUND_TOPS[edge && hold.both ? 'both' : kind] : TOPS[kind])[n];
    const by = designsOf(hold)[n].hole ? 0 : PLACE[limb][kind] - (edge && round && limb === 'hand' ? 0.02 : 0);
    const at = (along, up, turn) => {
      const a = turn * Math.PI / 180;
      return { x: hold.x + along * Math.cos(a) - up * Math.sin(a), y: hold.y + along * Math.sin(a) + up * Math.cos(a), turn };
    };
    const dir = edge ? hold.dir || 0 : 0;
    // No foot stands under an edge: with the lip facing down it goes on the plain side, which is then on top
    if (edge && !hold.both && limb === 'foot' && Math.cos(dir * Math.PI / 180) < -0.2) {
      const up = (round ? ROUND_BACKS : BACKS)[n] * r + by;
      return (hold.big ? [SEAT, -SEAT] : [0]).map((along) => at(along, up, (dir + 180) % 360));
    }
    return (edge && hold.both ? [0, 180] : [0]).flatMap((flip) =>
      // Turned over, the left of a design is on the right; a two-way edge has the same lip mirrored underneath
      (hold.big ? [[-SEAT, flip ? 2 : 0], [SEAT, flip ? 0 : 2]] : [[0, 1]]).map(([along, i]) =>
        at(along, round && kind === 'jug' ? tops[i] * r * ON_ROUND[limb] : tops[i] * r + by, (dir + flip) % 360)));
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
    const design = designsOf(hold)[numberOf(hold)];
    const round = hold.sloper;
    const outline = edge && !round ? edgeBody(design, hold.both) : design;
    const place = (dx = 0, dy = 0) => {
      ctx.translate(sx + dx, sy + dy);
      if (edge) ctx.rotate(-(hold.dir || 0) * Math.PI / 180);
      // A big edge is a longer rail rather than a fatter one
      if (hold.big) ctx.scale(...(edge ? [1.15, 0.7] : [1.12, 0.92]));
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
      ctx.fillStyle = ctx.createRadialGradient(sx - r * 0.4, sy - r * 0.5, r * 0.1, sx, sy, r * 1.6);
      ctx.fillStyle.addColorStop(0, pal.rim);
      ctx.fillStyle.addColorStop(0.5, pal.fill);
      ctx.fillStyle.addColorStop(1, pal.dark);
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
