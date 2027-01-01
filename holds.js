/* Chalk — the kinds of hold: how each design is drawn, and where hands and feet go on it. Shared by the wall, the
 * guide, the bot and poses.html.
 * A hold is { color, shape, kind?, sloper?, big?, dir?, both?, size? }, and on the light board also { light, lean } (lightboard.js). No kind means a jug, and any kind can be a sloper.
 * `dir` is how far it is turned, in degrees to the left. An edge turns all the way round, and it is the way it can be
 * loaded: 0 down, 90 right, 180 up (undercling), 270 left. Any other hold only tilts a little, for the looks (level.js);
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
  const path = (points) => (ctx, r) => {
    points.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x * r, y * r));
    ctx.closePath();
  };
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
  // The smooth ones, for slopers. `bolts` as above
  const smooth = (points, bolts) => Object.assign((ctx, r) => flow(ctx, r, points, true), { bolts });

  // The edges, drawn for a downward pull: the top, the belly under it, and how high the lip ends, from left to right.
  // A two-way one has its top mirrored below
  const EDGES = [
    [[[-1.5, -0.2], [-1.25, -0.48], [-0.4, -0.45], [0.5, -0.47], [1.25, -0.48], [1.5, -0.18]], [[1.15, 0.24], [0.4, 0.44], [-0.4, 0.44], [-1.15, 0.24]], [-0.12, -0.1, -0.1, -0.1, -0.12]], // rail
    [[[-1.42, -0.04], [-1.18, -0.34], [-0.4, -0.26], [0.4, -0.26], [1.18, -0.34], [1.42, -0.04]], [[1.12, 0.36], [0.4, 0.58], [-0.4, 0.58], [-1.12, 0.36]], [-0.04, 0, 0.02, 0, -0.04]], // flange
    [[[-1.55, -0.3], [-1.25, -0.56], [-0.4, -0.32], [0.5, -0.26], [1.3, -0.52], [1.55, -0.24]], [[1.1, 0.28], [0.3, 0.56], [-0.5, 0.46], [-1.15, 0.16]], [-0.22, -0.08, 0.08, -0.02, -0.18]], // wave
    [[[-1.35, -0.2], [-1.1, -0.58], [-0.2, -0.64], [0.7, -0.44], [1.3, -0.32], [1.5, -0.02]], [[1.18, 0.4], [0.4, 0.42], [-0.4, 0.32], [-1.1, 0.18]], [-0.1, -0.24, -0.22, -0.04, 0.12]], // chunk
  ];
  const shelf = (both) => ([top, belly, lip]) => {
    const up = both ? 0.24 : 0;
    const high = top.map(([x, y]) => [x, y - up]);
    return moulded([...high, ...(both ? high.map(([x, y]) => [x, -y]).reverse() : belly)], lip.map((y, i) => [(i - 2) * 0.82, y - up]),
      both ? [[0, 0], [-1.05, 0], [1.05, 0]] : [[0, lip[2] + 0.32], [-0.62, lip[1] + 0.28], [0.62, lip[3] + 0.28]]);
  };

  // The normal holds have a lip. The slopers are round all over, with nothing to hook
  const LIPPED = {
    jug: [
      moulded([[-1.48, -0.5], [-1.2, -0.8], [-0.5, -0.74], [0.2, -0.95], [0.85, -0.76], [1.35, -0.74], [1.48, -0.46], [1.02, -0.05], [0.65, 0.5], [0.12, 0.95], [-0.42, 0.62], [-0.75, 0.1], [-1.15, -0.18]],
        [[-1.6, -0.36], [-0.85, -0.3], [0.1, -0.42], [0.85, -0.3], [1.6, -0.4]], [[0.04, 0.2], [-0.4, 0.1], [0.46, 0.06]]), // wing
      moulded([[-1.45, -0.35], [-1.05, -0.82], [-0.3, -0.88], [0.4, -0.58], [1, -0.3], [1.46, 0.2], [1.3, 0.55], [0.6, 0.62], [-0.1, 0.8], [-0.8, 0.55], [-1.2, 0.1]],
        [[-1.6, -0.1], [-0.95, -0.38], [-0.2, -0.38], [0.5, -0.08], [1.6, 0.42]], [[-0.15, 0.2], [-0.65, 0.08], [0.42, 0.34]]), // wave
      moulded([[-1.2, 0.15], [-0.98, -0.55], [-0.3, -0.87], [0.5, -0.83], [1.1, -0.43], [1.24, 0.25], [1.02, 0.65], [1.16, 1.01], [0.6, 1.13], [0, 1.35], [-0.6, 1.23], [-1.05, 0.87]],
        [[-1.4, 0.55], [-0.8, 0.09], [-0.42, -0.31], [0.3, -0.35], [0.78, 0.03], [1.4, 0.49]], [[0, 0.49], [-0.4, 0.51], [0.42, 0.51]]), // fan
      moulded([[-1.42, 0.12], [-0.95, -0.62], [0, -0.96], [0.95, -0.62], [1.42, 0.12], [0.85, 0.66], [0, 0.86], [-0.85, 0.66]],
        [[-1.6, 0.2], [-0.75, -0.24], [0, -0.42], [0.75, -0.24], [1.6, 0.2]], [[0, 0.2], [-0.48, 0.26], [0.48, 0.26]]), // shell
      moulded([[-1.36, 0.36], [-1.2, -0.3], [-0.7, -0.86], [0.1, -1], [0.72, -0.86], [1.34, -0.96], [1.42, -0.68], [1.04, -0.26], [1.04, 0.4], [0.7, 0.9], [0, 0.76], [-0.6, 0.62], [-1.12, 0.7]],
        [[-1.6, 0.42], [-0.8, 0], [-0.36, -0.42], [0.4, -0.48], [1.6, -0.72]], [[0.3, 0.12], [-0.2, 0.26], [0.72, -0.04]]), // corner
      moulded([[-1.5, -0.84], [-1.22, -1.02], [-0.7, -0.62], [0, -0.46], [0.7, -0.62], [1.22, -1.02], [1.5, -0.84], [1.22, -0.2], [0.7, 0.6], [0, 1.02], [-0.7, 0.6], [-1.22, -0.2]],
        [[-1.7, -0.6], [-0.8, -0.14], [0, 0], [0.8, -0.14], [1.7, -0.6]], [[0, 0.5], [-0.5, 0.26], [0.5, 0.26]]), // horseshoe
    ],
    chip: [
      moulded([[-1.08, -0.4], [-0.7, -0.88], [0.1, -0.98], [0.8, -0.8], [1.1, -0.3], [0.86, 0.45], [0.3, 0.95], [-0.36, 0.9], [-0.92, 0.4]],
        [[-1.4, -0.1], [0, -0.26], [1.4, -0.05]], [[0, 0.32]]), // nub
      moulded([[-1.26, -0.6], [-0.8, -0.92], [0, -0.84], [0.8, -0.92], [1.26, -0.6], [0.82, 0.2], [0.24, 0.98], [-0.24, 0.98], [-0.82, 0.2]],
        [[-1.5, -0.3], [0, -0.16], [1.5, -0.3]], [[0, 0.36]]), // drop
      moulded([[-1.24, 0], [-0.86, -0.7], [0, -0.96], [0.94, -0.86], [1.28, -0.36], [1, 0.36], [0.24, 0.78], [-0.76, 0.72]],
        [[-1.5, 0.3], [-0.6, -0.12], [0.3, -0.3], [1.5, -0.1]], [[0.06, 0.26]]), // slab
    ],
    edge: EDGES.map(shelf(false)),
    both: EDGES.map(shelf(true)),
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
  const SMOOTH = {
    jug: [
      smooth([[-1.3, 0.25], [-1.1, -0.6], [-0.35, -1.1], [0.5, -1.05], [1.15, -0.5], [1.3, 0.3], [0.8, 0.9], [0, 1.05], [-0.85, 0.9]], [[0, 0.2], [-0.5, 0.3], [0.5, 0.3]]), // dome
      smooth([[0, -1.3], [0.62, -0.9], [1.02, -0.05], [1.32, 0.6], [0.92, 1.05], [0, 1.12], [-0.92, 1.05], [-1.32, 0.6], [-1.02, -0.05], [-0.62, -0.9]], [[0, 0.25], [-0.5, 0.5], [0.5, 0.5]]), // pear
      smooth([[-1.45, 0.1], [-1.15, -0.65], [-0.4, -0.88], [0.4, -0.7], [1.1, -0.68], [1.48, -0.05], [1.2, 0.6], [0.5, 0.72], [0, 0.56], [-0.6, 0.82], [-1.2, 0.7]], [[0, 0.02], [-0.6, 0.16], [0.6, 0.1]]), // bean
      smooth([[-1.35, 0.4], [-1, -0.35], [-0.2, -0.95], [0.7, -1.08], [1.32, -0.55], [1.25, 0.2], [0.6, 0.8], [-0.3, 1.05], [-1.1, 0.98]], [[0, 0.1], [-0.48, 0.42], [0.5, -0.1]]), // egg
      smooth([[-1.02, 0.3], [-0.95, -0.6], [-0.4, -1.25], [0.35, -1.3], [0.9, -0.7], [1.06, 0.2], [0.85, 1], [0.1, 1.3], [-0.7, 1.08]], [[0, 0.1], [-0.1, 0.62], [0.1, -0.38]]), // tall
      smooth([[-1.55, 0.2], [-1.2, -0.5], [-0.5, -0.8], [0.4, -0.86], [1.2, -0.56], [1.55, 0.15], [1.1, 0.74], [0, 0.86], [-1.1, 0.76]], [[0, 0.14], [-0.6, 0.18], [0.6, 0.18]]), // loaf
    ],
    edge: [loaf(1.35, 0.45, 0.6), loaf(1.25, 0.4, 0.95), loaf(1.45, 0.38, 0.5), loaf(1.3, 0.55, 0.8)],
    both: [loaf(1.5, 0.66, 0.66, 0.45), loaf(1.4, 0.72, 0.72, 0.45), loaf(1.55, 0.58, 0.58, 0.45), loaf(1.35, 0.75, 0.75, 0.45)],
    chip: [
      smooth([[-1.12, 0.1], [-0.8, -0.75], [0, -1.05], [0.8, -0.75], [1.12, 0.1], [0.75, 0.82], [0, 1], [-0.75, 0.82]], [[0, 0.15]]), // button
      smooth([[-1.4, 0.15], [-1, -0.6], [0, -0.85], [1, -0.6], [1.4, 0.15], [0.9, 0.72], [0, 0.8], [-0.9, 0.72]], [[0, 0.12]]), // loaf
      smooth([[-1.15, 0.45], [-0.85, -0.35], [0, -1.02], [0.85, -0.95], [1.18, -0.25], [0.8, 0.62], [-0.1, 1.02], [-0.9, 0.95]], [[0, 0.1]]), // egg
    ],
  };
  const designsOf = (hold) => {
    const kind = kindOf(hold);
    return (hold.sloper ? SMOOTH : LIPPED)[kind === 'edge' && hold.both ? 'both' : kind];
  };
  const numberOf = (hold) => (hold.shape || 0) % designsOf(hold).length;
  const randomShape = (hold) => Math.floor(Math.random() * designsOf(hold).length);
  const radiusOf = (hold) => (hold.kind === 'chip' ? 0.052 : hold.big ? 0.165 : hold.type === 'finish' && !hold.light ? 0.135 : 0.1) * (hold.size || 1);

  // What is drawn, and how it is stretched: a big edge is a longer rail rather than a fatter one
  const designOf = (hold) => designsOf(hold)[numberOf(hold)];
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
  const MATCH = 0.05; // the same on a start or finish of the light board, which has room for both hands however small it is
  const shared = (hold) => Boolean(hold.big || hold.light === 'start' || hold.light === 'finish');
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
    designOf(hold)(pen, radiusOf(hold) * (kindOf(hold) === 'edge' ? 1.15 : 1));
    return points;
  }
  // How far the rock goes from its middle towards (x, y), +y up, before it is turned (m)
  function edgeTowards(hold, x, y) {
    const long = Math.hypot(x, y);
    const points = outlineOf(hold).map(([px, py]) => [(px * x + py * y) / long, (py * x - px * y) / long]); // along it, and aside
    let far = 0;
    points.forEach(([a, b], i) => {
      const [c, d] = points[(i + 1) % points.length];
      if ((b <= 0) !== (d <= 0)) far = Math.max(far, a + (c - a) * b / (b - d));
    });
    return far;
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
    const seats = hold.big ? [-SEAT, SEAT] : shared(hold) ? [-MATCH, MATCH] : [0];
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

    const turn = turnedBy(dir);
    const rock = outline.map(turn);
    // How far up from its middle line the rock goes. Two spots share it, so they stay as far apart however it is turned
    const up = Math.min(...seats.map((along) => Math.min(above(rock, turn([along, 0])),
      above(outline, [along, 0]) / Math.cos(dir * Math.PI / 180))));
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
  // What is on the rock, inside its outline.
  // The side of a sloper edge you use takes a wide, soft light
  function dressSlickEdge(ctx, r, hold, design) {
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
  // Every bolt sits in a hole of its own
  function sunkBolts(ctx, r, [main, ...small], pal) {
    for (const [[x, y], size] of [[main, 0.13], ...small.map((p) => [p, 0.075])]) {
      for (const [wide, style] of [[1.5, pal.dark], [1, 'rgba(15, 23, 42, 0.6)']]) {
        ctx.fillStyle = style;
        ctx.beginPath();
        ctx.arc(x * r, y * r, Math.max(1, size * wide * r), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // A smooth dome: the light on top of it, whichever way it is turned, and its underside in the shade
  function dressSmooth(ctx, r, design, pal, dir = 0) {
    ctx.fillStyle = pal.dark;
    ctx.fillRect(-3 * r, -3 * r, 6 * r, 6 * r);
    const a = dir * Math.PI / 180;
    for (const [size, up, style, alpha] of [[0.97, 0.1, pal.fill, 0.45], [0.92, 0.17, pal.fill, 1], [0.66, 0.34, pal.rim, 0.3], [0.44, 0.46, pal.rim, 0.4], [0.24, 0.55, pal.rim, 0.55]]) {
      ctx.save();
      ctx.translate(up * (Math.sin(a) - 0.35 * Math.cos(a)) * r, -up * (Math.cos(a) + 0.35 * Math.sin(a)) * r);
      ctx.scale(size, size);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = style;
      ctx.beginPath();
      design(ctx, r);
      ctx.fill();
      ctx.restore();
    }
  }
  // The lip and the scoop under it. `thick` is for how much of a lip there is: less on an edge
  function dressLip(ctx, r, { lip }, pal, thick = 1) {
    const along = (down, width, style, alpha) => {
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = style;
      ctx.lineWidth = width * r;
      ctx.beginPath();
      flow(ctx, r, lip.map(([x, y]) => [x, y + down]));
      ctx.stroke();
    };
    // The scoop, darkest right under the lip and fading out below
    for (const [width, alpha] of [[1.15, 0.22], [0.8, 0.28], [0.45, 0.4]]) along(0, width * thick, pal.dark, alpha);
    if (thick < 1) along(0, 0.2, '#0f172a', 0.45); // a slot for the fingers
    // The lip over it, lighter, with the light along its top
    ctx.globalAlpha = 1;
    ctx.beginPath();
    flow(ctx, r, lip);
    ctx.lineTo(3 * r, -3 * r);
    ctx.lineTo(-3 * r, -3 * r);
    ctx.closePath();
    ctx.fillStyle = pal.fill;
    ctx.fill();
    along(-0.24 * thick, 0.26 * thick, pal.rim, 0.35);
    along(-0.27 * thick, 0.12 * thick, pal.rim, 0.75);
    ctx.globalAlpha = 1;
  }
  // What climbing leaves on a hold: chalk from the hands and black rubber from the shoes. Every touch is a thin layer over
  // the ones before, so either can cover the other. Each place on a hold keeps its last `most` touches, of hands and
  // feet together: from then on every new one takes the oldest there away
  // One layer is faint: a hold you use a lot slowly turns white
  const MARKS = { most: 15, chalk: 0.13, rubber: 0.6 }; // how strong one layer is
  // A touch on place number `slot` of spotsOf. A shoe stands on the rim, so what it leaves goes a little further in. `amount`
  // is how much chalk is on the hand, 0 to 1
  function addMark(marks, isHand, hold, slot, amount = 1, seed = Math.floor(Math.random() * 1e9)) {
    const spot = spotsOf(hold, isHand ? 'hand' : 'foot')[slot];
    if (!spot || amount < 0.05) return;
    const [inX, inY] = turnedBy(spot.turn)([0, isHand ? 0 : -0.04]);
    const [x, y] = [spot.x - hold.x + inX, spot.y - hold.y + inY];
    marks.push({ isHand, slot, x, y, amount, spread: Math.min(0.09, 0.9 * radiusOf(hold)), seed });
    const here = marks.filter((m) => m.slot === slot);
    if (here.length > MARKS.most) marks.splice(marks.indexOf(here[0]), 1);
  }
  // To keep them: the rest follows from the hold
  const packMarks = (marks) => marks.map((m) => [m.isHand ? 1 : 0, m.slot, Math.round(m.amount * 100), m.seed]);
  function unpackMarks(hold, packed) {
    const marks = [];
    for (const [isHand, slot, amount, seed] of packed) {
      if ([slot, amount, seed].every(Number.isInteger)) addMark(marks, isHand === 1, hold, slot, Math.min(1, amount / 100), seed);
    }
    return marks;
  }
  // `scale` is pixels per metre
  function drawMarks(ctx, scale, marks) {
    for (const { isHand, x, y, amount, seed, spread } of marks) {
      let n = seed + 1;
      const random = (from, to) => { // the same every time for this mark
        n = (n * 48271) % 2147483647;
        return from + (to - from) * n / 2147483647;
      };
      const dab = (dx, dy, wide, high, turn, alpha) => {
        ctx.globalAlpha = Math.min(1, alpha);
        ctx.beginPath();
        ctx.ellipse((x + dx) * scale, -(y + dy) * scale, wide * scale, high * scale, turn, 0, Math.PI * 2);
        ctx.fill();
      };
      if (isHand) {
        ctx.fillStyle = '#fbfbf8';
        const [ox, oy] = [random(-0.018, 0.018), random(-0.01, 0.01)];
        // The palm, softer towards its rim, then the fingers over the lip and some dust around
        for (const size of [1.35, 1, 0.65]) dab(ox, oy - 0.02, 0.06 * size, 0.04 * size, random(-0.3, 0.3), MARKS.chalk * amount * 0.8);
        for (const i of [-1.5, -0.5, 0.5, 1.5]) dab(ox + i * 0.026, oy + random(0.012, 0.03), 0.011, random(0.018, 0.03), random(-0.2, 0.2), MARKS.chalk * amount * 1.5);
        for (let i = 0; i < 7; i++) dab(random(-0.1, 0.1), random(-0.07, 0.06), random(0.002, 0.006), random(0.002, 0.005), 0, MARKS.chalk * amount * 2.2);
      } else {
        ctx.fillStyle = '#1c1917';
        for (let i = 0; i < 5; i++) dab(random(-spread, spread), random(-0.035, 0.035), random(0.009, 0.016), random(0.007, 0.011), random(-0.6, 0.6), MARKS.rubber);
        dab(random(-0.7, 0.7) * spread, random(-0.02, 0.03), random(0.02, 0.034), 0.005, random(-0.4, 0.4), MARKS.rubber * 0.6); // a scuff
      }
    }
    ctx.globalAlpha = 1;
  }

  // Draws the hold centred on (sx, sy) with a radius of r pixels, and the `marks` on it if there are any
  function drawHold(ctx, sx, sy, r, hold, marks) {
    const scale = r / radiusOf(hold);
    const kind = kindOf(hold);
    const edge = kind === 'edge';
    if (edge) r *= 1.15; // thin shapes need a little more size to read
    const pal = paletteFor(hold.color);
    const design = designOf(hold);
    const round = hold.sloper;
    const place = (dx = 0, dy = 0) => {
      ctx.translate(sx + dx, sy + dy);
      ctx.rotate(-(hold.dir || 0) * Math.PI / 180);
      ctx.scale(...stretchOf(hold));
      ctx.beginPath();
      design(ctx, r);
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
    if (edge && round) { // smooth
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
    if (edge && round) dressSlickEdge(ctx, r, hold, design);
    else {
      if (round) dressSmooth(ctx, r, design, pal, hold.dir);
      else for (const side of hold.both ? [1, -1] : [1]) {
        ctx.save();
        ctx.scale(1, side);
        if (hold.both) { // each lip has its own half
          ctx.beginPath();
          ctx.rect(-3 * r, -3 * r, 6 * r, 3 * r);
          ctx.clip();
        }
        dressLip(ctx, r, design, pal, edge ? 0.55 : 1);
        ctx.restore();
      }
      sunkBolts(ctx, r, design.bolts, pal);
    }
    if (marks?.length) { // within its outline, but upright
      const [wide, high] = stretchOf(hold);
      ctx.scale(1 / wide, 1 / high);
      ctx.rotate((hold.dir || 0) * Math.PI / 180);
      drawMarks(ctx, scale, marks);
    }
    ctx.restore();
  }

  // Draws from a ready-made picture, which costs far less than all its shapes in every frame. `paint(ctx)` makes the picture
  // around (0, 0), up to `half` pixels to each side, and only again when `spec` changes. `pictures` keeps it, by `key`.
  // `sharp` is how many real pixels go in one
  function stamp(ctx, sharp, pictures, key, spec, x, y, half, paint) {
    let picture = pictures.get(key);
    if (!picture) pictures.set(key, picture = { canvas: global.document.createElement('canvas') });
    const middle = Math.ceil(half * sharp);
    const { canvas } = picture;
    if (picture.spec !== spec) {
      picture.spec = spec;
      canvas.width = canvas.height = 2 * middle; // also wipes it
      const own = canvas.getContext('2d');
      own.setTransform(sharp, 0, 0, sharp, middle, middle);
      paint(own);
    }
    // On whole pixels, or it would blur
    const at = (v) => (Math.round(v * sharp) - middle) / sharp;
    ctx.drawImage(canvas, at(x), at(y), 2 * middle / sharp, 2 * middle / sharp);
  }
  // The same as drawHold, from a picture. For holds that stay as they are
  const holdPictures = new WeakMap();
  function stampHold(ctx, sharp, sx, sy, r, hold, marks) {
    const newest = marks?.length ? marks[marks.length - 1].seed : '';
    stamp(ctx, sharp, holdPictures, hold, `${r} ${sharp} ${newest}`, sx, sy, 2.2 * r + 6, (own) => drawHold(own, 0, 0, r, hold, marks));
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

  // Which way a limb loads a hold, where that matters. The arc is where the hold works: green well, and yellow poorer.
  // `angles` is where those end, in degrees from `dir`, the way it works best. The line goes the `way` it is loaded now
  // ([x, y], +y up), in the colour of how well that works: from green it fades to yellow, and is red outside the arc
  const GREEN = [34, 197, 94];
  const YELLOW = [250, 204, 21];
  const RED = [220, 38, 38];
  const DIAL = 0.27; // its radius (m)
  const thick = (scale, least) => Math.max(least, least * scale / 200); // thin, but still there with the wall far away
  const onDial = (dir) => Math.PI / 2 - dir * Math.PI / 180; // on screen, where y points down
  function drawDialArc(ctx, x, y, scale, { dir, angles }) {
    const [good, poor] = angles.map((a) => a * Math.PI / 180);
    const at = onDial(dir);
    ctx.lineCap = 'butt';
    for (const [reach, colour, width] of [[poor + 0.03, '#0f172a', 3.5], [poor, `rgb(${YELLOW})`, 2], [good, `rgb(${GREEN})`, 2]]) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = thick(scale, width);
      ctx.beginPath();
      ctx.arc(x, y, DIAL * scale, at - reach, at + reach);
      ctx.stroke();
    }
  }
  function drawDialLine(ctx, x, y, scale, { dir, angles: [good, poor], way }) {
    const now = Math.atan2(-way[1], way[0]);
    const off = Math.acos(Math.max(-1, Math.min(1, Math.cos(now - onDial(dir))))) * 180 / Math.PI;
    const k = Math.max(0, (off - good) / (poor - good));
    const colour = `rgb(${k > 1 ? RED : GREEN.map((v, i) => Math.round(v + (YELLOW[i] - v) * k))})`;
    const [ex, ey] = [x + Math.cos(now) * DIAL * scale, y + Math.sin(now) * DIAL * scale];
    ctx.lineCap = 'round';
    for (const [style, width] of [['#0f172a', 4], [colour, 2.2]]) {
      ctx.strokeStyle = style;
      ctx.lineWidth = thick(scale, width);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(ex, ey, thick(scale, 3), 0, Math.PI * 2);
    ctx.fillStyle = colour;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = thick(scale, 1.2);
    ctx.fill();
    ctx.stroke();
  }

  global.ChalkHolds = { SEAT, shared, designsOf, paletteFor, radiusOf, randomShape, spotsOf, edgeTowards, gripAt, handles, MARKS, addMark, packMarks, unpackMarks, drawHold, drawMarks, stamp, stampHold, drawTip, drawDialArc, drawDialLine };
})(typeof window === 'undefined' ? globalThis : window);
