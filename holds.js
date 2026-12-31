/* Chalk — the kinds of hold and how each variant is drawn. Shared by the wall and the guide.
 * A hold is { color, shape, kind?, big?, dir? }. No kind means a jug. For an edge, `dir` is the way
 * it can be loaded, in degrees: 0 down, 90 right, 180 up (undercling), 270 left.
 */
(function (global) {
  'use strict';
  const { HOLD_PALETTE } = global.ChalkPhysics;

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

  const SHAPES = {
    jug: [
      oval(1.18, 0.85, -0.18), // pebble
      oval(1.05, 0.92, 0.25),  // knob
      (ctx, r) => ctx.roundRect(-r * 1.18, -r * 0.72, r * 2.36, r * 1.44, r * 0.65), // bucket
      blob([[-1.35, -0.55], [0, -0.2], [1.35, -0.55], [1.1, 0.95], [0, 1.15], [-1.1, 0.95]]), // horns
      blob([[-1.3, -0.3], [-0.4, -1.05], [1.0, -0.8], [1.3, 0.3], [0.4, 0.55], [-0.5, 1.2]]), // kidney
    ],
    sloper: [
      oval(1.25, 1.2),
      blob([[0, -1.55], [1.05, -0.6], [1.35, 0.6], [0, 1.2], [-1.35, 0.6], [-1.05, -0.6]]), // pear
      oval(1.45, 1.0, -0.35),
      blob([[-1.4, 0.2], [-0.9, -1.1], [0.5, -1.35], [1.45, -0.2], [0.8, 1.05], [-0.7, 1.05]]),
    ],
    // Drawn for a downward pull, with the catching side on top. `lip` is that side's rim as a curve
    // (start, control, end); `belly` shapes the rest of the rock, from the right end back to the left.
    edge: [
      { lip: [-1.4, -0.35, 0, -0.52, 1.4, -0.3], belly: [1.65, 0.6, -1.55, 0.7] },  // rail
      { lip: [-1.35, -0.3, 0, -0.18, 1.35, -0.36], belly: [1.25, 1.2, -1.15, 1.15] }, // flange
      { lip: [-1.5, -0.4, 0.2, -0.05, 1.45, -0.46], belly: [1.6, 0.85, -1.3, 0.55] }, // wave
      { lip: [-1.2, -0.5, -0.2, -0.75, 1.3, -0.22], belly: [1.55, 0.55, -0.6, 1.25] }, // chunk
    ],
    chip: [
      oval(1, 1),
      path([[-1.15, -0.65], [1.15, -0.65], [0, 1.1]]),
      path([[0, -1.1], [1.15, 0], [0, 1.1], [-1.15, 0]]),
    ],
  };
  const kindOf = (hold) => hold.kind || 'jug';
  const radiusOf = (hold) => (hold.kind === 'chip' ? 0.052 : hold.big ? 0.165 : hold.type === 'finish' ? 0.135 : 0.1);
  const randomShape = (kind) => Math.floor(Math.random() * SHAPES[kind || 'jug'].length);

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

  // The shapes poses.html proposes (`fresh`). Corners are a normal hold, and round is a sloper, with nothing to hook.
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
  const jug = (points, hole, lip, bolts = [[0, 0.42]]) => Object.assign(cornered(points), {
    hole: typeof hole === 'function' ? hole : cornered(hole, 0.18), lip, bolts,
  });
  const under = (top, wide) => [[-wide, 0.2 - top], [wide, 0.2 - top], [wide * 0.84, 0.76 - top], [-wide * 0.84, 0.76 - top]];
  const SQUARE = {
    jug: [
      // The game's five, a bit squarer
      cornered([[-1.2, -0.62], [1.05, -0.9], [1.2, 0.58], [-1.05, 0.86]], 0.42), // pebble
      cornered([[-1, -0.88], [0.95, -0.95], [1.08, 0.8], [-0.92, 0.92]], 0.42), // knob
      cornered([[-1.2, -0.74], [1.2, -0.74], [1.2, 0.74], [-1.2, 0.74]], 0.36), // bucket
      cornered([[-1.35, -0.75], [-0.8, -0.72], [-0.5, -0.36], [0.5, -0.36], [0.8, -0.72], [1.35, -0.75], [1.08, 0.95], [-1.08, 0.95]], 0.3), // horns
      cornered([[-1.25, -0.55], [-0.45, -1.02], [1.05, -0.86], [1.25, 0.3], [0.3, 0.62], [-0.5, 1.12], [-1.15, 0.5]], 0.34), // kidney
      // And cups, with a hole
      jug([[-1.25, -0.8], [1.25, -0.8], [0.88, 0.9], [-0.88, 0.9]], under(0.8, 0.9), [-0.9, 0.9, -0.71]), // cup
      jug([[-1.3, -0.8], [1.3, -0.8], [1.2, 0.15], [0.6, 0.95], [-0.6, 0.95], [-1.2, 0.15]], (ctx, r) => { // smile
        ctx.moveTo(-0.95 * r, -0.52 * r);
        ctx.lineTo(0.95 * r, -0.52 * r);
        ctx.bezierCurveTo(0.85 * r, 0.45 * r, -0.85 * r, 0.45 * r, -0.95 * r, -0.52 * r);
        ctx.closePath();
      }, [-1, 1, -0.7], [[0, 0.6]]),
      cornered([[-0.42, -1.3], [0.42, -1.3], [1.42, 0.62], [1.05, 1.02], [-1.05, 1.02], [-1.42, 0.62]], 0.42), // triangle
    ],
    chip: [
      cornered([[-1, -0.85], [1, -0.85], [1, 0.85], [-1, 0.85]]),
      cornered([[-1.2, -0.7], [1.2, -0.7], [0, 1.1]]),
      cornered([[0, -1.15], [1.2, 0], [0, 1.15], [-1.2, 0]]),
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
    // The second is the triangle the game has always had there
    sloper: [oval(1.25, 1.15), SHAPES.sloper[1], oval(1.4, 1.05, -0.3), oval(1.1, 1.3), oval(1.5, 0.95)],
    edge: [loaf(1.35, 0.45, 0.6), loaf(1.25, 0.4, 0.95), loaf(1.45, 0.38, 0.5), loaf(1.3, 0.55, 0.8)],
    both: [loaf(1.5, 0.66, 0.66, 0.45), loaf(1.4, 0.72, 0.72, 0.45), loaf(1.55, 0.58, 0.58, 0.45), loaf(1.35, 0.75, 0.75, 0.45)],
    chip: [oval(1.05, 1), oval(1.35, 0.85), oval(0.95, 1.2)],
  };

  // One bolt in the middle at height `y`, the same for every kind of hold. An edge has two small ones too, `far` to each side
  function bolts(ctx, r, hold, [y, sideY, far]) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
    for (const [x, down, size] of [[0, y, 0.13], ...(hold.kind === 'edge' ? [[-far, sideY, 0.07], [far, sideY, 0.07]] : [])]) {
      ctx.beginPath();
      ctx.arc(x * r, down * r, Math.max(size > 0.1 ? 1.5 : 1, r * size), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Where they go on a normal edge: in the rock behind the slot
  const EDGE_BOLTS = [[0.21, 0.17, 0.6], [0.5, 0.4, 0.6], [0.35, 0.3, 0.55], [0.24, 0.24, 0.55]];

  // Draws the hold centred on (sx, sy) with a radius of r pixels
  function drawHold(ctx, sx, sy, r, hold) {
    if (hold.kind === 'edge') r *= 1.15; // thin shapes need a little more size to read
    const kind = kindOf(hold);
    const pal = paletteFor(hold.color);
    const variant = SHAPES[kind][(hold.shape || 0) % SHAPES[kind].length];
    const round = hold.fresh && (kind === 'sloper' || hold.sloper) && ROUND[kind === 'edge' && hold.both ? 'both' : kind];
    const square = hold.fresh && !round && SQUARE[kind];
    const shape = round || square ? (round || square)[(hold.shape || 0) % (round || square).length] : kind === 'edge' ? edgeBody(variant, hold.both) : variant;
    const turn = kind === 'edge' ? -(hold.dir || 0) * Math.PI / 180 : 0;
    // A big edge is a longer rail rather than a fatter one
    const stretch = hold.big && kind === 'edge' ? [1.15, 0.7] : hold.big ? [1.12, 0.92] : [1, 1];
    const trace = (dx, dy) => {
      ctx.save();
      ctx.translate(sx + dx, sy + dy);
      ctx.rotate(turn);
      ctx.scale(...stretch);
      ctx.beginPath();
      shape(ctx, r);
      ctx.restore();
    };

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.fillStyle = 'rgba(40, 28, 16, 0.28)';
    trace(2, kind === 'chip' ? 2 : 4);
    ctx.fill();

    const smooth = kind === 'sloper' || hold.sloper; // `sloper` on an edge or chip: only poses.html tries it yet
    if (smooth) {
      // A smooth dome: shaded round, with nothing to catch
      const dome = ctx.createRadialGradient(sx - r * 0.4, sy - r * 0.5, r * 0.1, sx, sy, r * 1.6);
      dome.addColorStop(0, pal.rim);
      dome.addColorStop(0.5, pal.fill);
      dome.addColorStop(1, pal.dark);
      ctx.fillStyle = dome;
    } else {
      ctx.fillStyle = pal.fill;
    }
    ctx.strokeStyle = pal.dark;
    ctx.lineWidth = 2;
    trace(0, 0);
    ctx.fill();
    ctx.stroke();

    if (round) {
      ctx.translate(sx, sy);
      ctx.rotate(turn);
      ctx.scale(...stretch);
      ctx.beginPath();
      shape(ctx, r);
      ctx.clip();
      // The side of an edge you use takes the light, as the rim of a normal one does, only wide and soft
      ctx.lineCap = ctx.lineJoin = 'round';
      for (const side of kind !== 'edge' ? [] : hold.both ? [1, -1] : [1]) {
        for (const [width, alpha] of [[0.3, 0.35], [0.15, 0.4]]) {
          ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
          ctx.lineWidth = width * r;
          ctx.beginPath();
          shape.lip.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x * r, side * y * r));
          ctx.stroke();
        }
      }
      bolts(ctx, r, hold, kind !== 'edge' ? [0.1] : hold.both ? [0, 0, 0.8] : [0.24, 0.18, 0.6]);
    } else if (kind === 'sloper') {
      // Grainy skin
      ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
      for (const [x, y] of [[-0.5, 0.1], [0.15, -0.35], [0.55, 0.2], [-0.05, 0.35], [0.35, -0.05], [-0.35, -0.4]]) {
        ctx.beginPath();
        ctx.arc(sx + x * r, sy + y * r, Math.max(0.8, r * 0.07), 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (kind === 'edge') {
      ctx.translate(sx, sy);
      ctx.rotate(turn);
      ctx.scale(...stretch);
      ctx.beginPath();
      shape(ctx, r);
      ctx.clip();
      // Each catching side: a rim that takes the light, and the shadowed slot your fingers go into
      const [x0, y0, cx, cy, x1, y1] = variant.lip;
      const tall = hold.both ? 1.5 : 1;
      ctx.lineCap = 'round';
      for (const side of hold.both ? [1, -1] : [1]) {
        const rim = (down, width, style) => {
          ctx.strokeStyle = style;
          ctx.lineWidth = width * r;
          ctx.beginPath();
          ctx.moveTo(x0 * 0.82 * r, side * (y0 * tall + down) * r);
          ctx.quadraticCurveTo(cx * r, side * (cy * tall + down) * r, x1 * 0.82 * r, side * (y1 * tall + down) * r);
          ctx.stroke();
        };
        if (smooth) { // rounded over, without a slot
          rim(0.1, 0.3, 'rgba(255, 255, 255, 0.4)');
          continue;
        }
        rim(0.33, 0.34, pal.dark);
        rim(0.3, 0.16, 'rgba(15, 23, 42, 0.55)');
        rim(0.04, 0.14, pal.rim);
      }
      if (smooth) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
        for (const [x, y] of [[-0.9, 0.12], [-0.45, 0.02], [0.45, 0.18], [0.95, 0.05]]) {
          ctx.beginPath();
          ctx.arc(x * r, y * r, Math.max(0.8, r * 0.07), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (hold.fresh) {
        bolts(ctx, r, hold, hold.both ? [0, 0, 1.3] : EDGE_BOLTS[(hold.shape || 0) % EDGE_BOLTS.length]);
      } else { // Bolt, in the body of the rock
        ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
        ctx.beginPath();
        ctx.arc(0, hold.both ? 0 : r * 0.38, Math.max(1.5, r * 0.13), 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (smooth) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
      for (const [x, y] of [[-0.35, -0.3], [0.35, -0.2], [0, 0.25]]) {
        ctx.beginPath();
        ctx.arc(sx + x * r, sy + y * r, Math.max(0.8, r * 0.12), 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (square && (kind !== 'jug' || shape.hole)) {
      ctx.translate(sx, sy);
      ctx.scale(...stretch);
      ctx.beginPath();
      shape(ctx, r);
      ctx.clip();
      ctx.lineCap = 'round';
      const lip = ([from, to, y], width) => {
        ctx.strokeStyle = pal.rim;
        ctx.lineWidth = width * r;
        ctx.beginPath();
        ctx.moveTo(from * r, y * r);
        ctx.lineTo(to * r, y * r);
        ctx.stroke();
      };
      if (kind === 'jug') {
        lip(shape.lip, 0.13);
        for (const [x, y] of shape.bolts) {
          ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
          ctx.beginPath();
          ctx.arc(x * r, y * r, Math.max(1.5, r * 0.13), 0, Math.PI * 2);
          ctx.fill();
        }
        // The hole, darker inside than the rock and darkest under the rim
        ctx.beginPath();
        shape.hole(ctx, r);
        ctx.fillStyle = pal.dark;
        ctx.fill();
        ctx.clip();
        ctx.translate(0, r * 0.28);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.4)';
        ctx.beginPath();
        ctx.rect(-2 * r, -3 * r, 4 * r, (3 + shape.lip[2] + 0.13) * r);
        ctx.fill();
      } else {
        lip([-0.45, 0.45, -0.5], 0.24);
      }
      ctx.restore();
      ctx.save();
    } else {
      ctx.fillStyle = pal.rim;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.ellipse(sx - r * 0.18, sy - r * 0.28, r * 0.62, r * 0.22, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      if (kind === 'jug') {
        // Bolt
        ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
        ctx.beginPath();
        ctx.arc(sx, sy + r * 0.08, Math.max(2, r * 0.16), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  global.ChalkHolds = { SHAPES, paletteFor, radiusOf, randomShape, handles, drawHold };
})(window);
