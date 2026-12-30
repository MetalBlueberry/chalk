/* Chalk — position drawings and the in-game effort guide.
 * Figures and labels are computed with the game's own physics, so the guide can't drift from the rules.
 */
(function (global) {
  'use strict';
  const P = global.ChalkPhysics;

  function drawPose(canvas, pose, ev, view, marks = {}) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = 240, h = 220;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Fit world around pelvis
    const scale = 84;
    const minY = view ? view.minY : Math.min(0, pose.pelvisY - 1.15);
    const cx = w * 0.5;
    const toX = (wx) => cx + (wx - 1.30) * scale;
    const toY = (wy) => h - 18 - (wy - minY) * scale;

    // Wall T-nut grid
    ctx.fillStyle = '#e0d3bc';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(92,72,48,0.18)';
    for (let y = 0; y <= 3; y += 0.35) {
      for (let x = 0.25; x <= 2.4; x += 0.35) {
        ctx.beginPath();
        ctx.arc(toX(x), toY(y), 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Floor mat if visible
    const matY = toY(0);
    if (matY < h) {
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(0, matY, w, h - matY);
    }

    // Draw holds: all of them for a sequence, otherwise those under anchored limbs
    const holds = view ? view.holds : P.LIMB_KEYS.map((k) => pose.limbs[k])
      .filter((l) => l.anchored && (pose.onWall || l.y !== 0)).map((l) => [l.x, l.y]);
    for (const [hx, hy] of holds) {
      ctx.fillStyle = '#f97316';
      ctx.strokeStyle = '#7c2d12';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(toX(hx), toY(hy), 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // The belay cord ties on at the front, so it goes behind the body
    if (view?.belay) {
      const [bx, by] = view.belay;
      const end = marks.cord === 'waist' ? [ev.body.pelvisX, ev.body.pelvisY + P.CONFIG.harnessRise]
        : marks.cord === 'rest' ? [bx, P.CONFIG.belayClipY]
          : [ev.ik[marks.cord].endX, ev.ik[marks.cord].endY];
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(toX(bx), toY(by));
      ctx.lineTo(toX(end[0]), toY(end[1]));
      ctx.stroke();
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(toX(bx) - 8, toY(by) - 10, 16, 12);
      ctx.restore();
      ctx.beginPath();
      ctx.arc(toX(end[0]), toY(end[1]), 4, 0, Math.PI * 2);
      ctx.strokeStyle = '#0f172a';
      ctx.stroke();
    }

    if (view?.rope) drawRopeScene(ctx, ev, view.rope, marks, toX, toY);

    // Draw legs behind torso
    for (const k of ['LF', 'RF']) drawLimb(ctx, ev, k, toX, toY, scale);

    // Torso
    const b = ev.body;
    ctx.save();
    ctx.translate(toX(b.pelvisX), toY(b.pelvisY));
    ctx.rotate(-pose.tilt);
    const th = P.CONFIG.torsoHeight * scale;
    const sw = P.CONFIG.shoulderHalfWidth * scale;
    const hw = P.CONFIG.hipHalfWidth * scale;
    ctx.fillStyle = '#0ea5e9';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-hw, 0);
    ctx.lineTo(hw, 0);
    ctx.lineTo(sw * 1.06, -th);
    ctx.lineTo(-sw * 1.06, -th);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Arms on top
    for (const k of ['LH', 'RH']) drawLimb(ctx, ev, k, toX, toY, scale);

    // Head
    ctx.fillStyle = '#f1c29b';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(toX(b.headX), toY(b.headY), P.CONFIG.headRadius * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const scene = view?.rope;
    if (scene?.draws) {
      for (const side of [-1, 1]) drawQuickdraw(ctx, toX(b.pelvisX + side * P.CONFIG.holsterOffset), toY(b.pelvisY + 0.02));
      if (marks.draw) drawQuickdraw(ctx, toX(ev.ik[marks.draw].endX), toY(ev.ik[marks.draw].endY));
      if (marks.placed) drawQuickdraw(ctx, toX(scene.bolt[0]), toY(scene.bolt[1]));
    }
    if (marks.knot) drawKnotHint(ctx, 44, 52);
    if (marks.shout) {
      ctx.font = '900 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;
      ctx.strokeText(marks.shout, w / 2, 20);
      ctx.fillText(marks.shout, w / 2, 20);
    }

    // Dashed ring on a posed hand, solid ring on a hold that is about to be grabbed
    const ring = (x, y, r, color, dash) => {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.setLineDash(dash);
      ctx.beginPath();
      ctx.arc(toX(x), toY(y), r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    };
    if (marks.posed) ring(ev.ik[marks.posed].endX, ev.ik[marks.posed].endY, 11, '#0f172a', [3, 3]);
    if (marks.ready) ring(marks.ready[0], marks.ready[1], 14, '#0284c7', []);


    // Balance cue: where the hips hang compared with the span of the feet on holds
    const feet = ['LF', 'RF'].filter((k) => pose.limbs[k].anchored).map((k) => pose.limbs[k]);
    if (pose.onWall && feet.length) {
      const lowY = toY(Math.min(...feet.map((f) => f.y))) + 13;
      const xs = feet.map((f) => toX(f.x));
      ctx.save();
      ctx.strokeStyle = '#0f172a';
      ctx.lineCap = 'round';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(Math.min(...xs) - 9, lowY);
      ctx.lineTo(Math.max(...xs) + 9, lowY);
      ctx.stroke();
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(toX(b.pelvisX), toY(b.pelvisY));
      ctx.lineTo(toX(b.pelvisX), lowY);
      ctx.stroke();
      ctx.restore();
    }

    // CoM dot
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(toX(b.pelvisX), toY(b.pelvisY), 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Rope lessons: the belayer and the rope behind the climber, a bolt on the wall
  function drawRopeScene(ctx, ev, scene, marks, toX, toY) {
    const line = (points, color, width) => {
      ctx.beginPath();
      points.forEach((p, i) => (i ? ctx.lineTo(toX(p[0]), toY(p[1])) : ctx.moveTo(toX(p[0]), toY(p[1]))));
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    };
    const dot = (x, y, r, color) => {
      ctx.beginPath();
      ctx.arc(toX(x), toY(y), r, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    };
    ctx.save();
    ctx.lineCap = 'round';
    if (scene.bolt) dot(scene.bolt[0], scene.bolt[1], 5, '#94a3b8');
    if (scene.belayer) {
      const x = scene.belayer;
      line([[x - 0.1, 0.02], [x, 0.82], [x + 0.1, 0.02]], '#334155', 7);
      line([[x, 0.82], [x, 1.28]], '#a855f7', 15);
      dot(x, 1.47, 8, '#f1c29b');
      dot(x, 1.53, 6, '#facc15');
      const offered = [x - 0.35, 1.05];
      line([[x, 1.28], [x - 0.2, 1.05], marks.rope === 'offer' ? offered : [x - 0.14, 0.86]], '#f1c29b', 4);
      const end = marks.rope === 'offer' ? offered
        : marks.rope === 'tied' ? [ev.body.pelvisX, ev.body.pelvisY + P.CONFIG.harnessRise]
          : [ev.ik[marks.rope].endX, ev.ik[marks.rope].endY];
      line([[x, 0.05], [x - 0.14, 0.86]], '#0284c7', 2.5);
      const via = marks.clipped ? [[scene.bolt[0], scene.bolt[1] - P.CONFIG.drawLength]] : [];
      if (marks.hand) via.push([ev.ik[marks.hand].endX, ev.ik[marks.hand].endY]);
      line([[x - 0.14, 0.86], ...via, end], '#0284c7', 2.5);
      dot(end[0], end[1], 3.5, '#38bdf8');
    }
    ctx.restore();
  }

  function drawQuickdraw(ctx, x, y) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#7c3aed';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, y + 3);
    ctx.lineTo(x, y + 11);
    ctx.stroke();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    for (const dy of [0, 14]) {
      ctx.beginPath();
      ctx.ellipse(x, y + dy, 2.5, 4, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // The figure 8 you draw to tie in, traced over and over
  function drawKnotHint(ctx, x, y) {
    const t = (performance.now() / 2200) % 1;
    ctx.save();
    ctx.fillStyle = 'rgba(21, 27, 34, 0.9)';
    ctx.fillRect(x - 30, y - 42, 60, 84);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 4;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i <= 80; i++) {
      const a = (i / 80) * Math.min(1, t * 1.3) * Math.PI * 2;
      const px = x - Math.sin(2 * a) * 18;
      const py = y - Math.cos(a) * 32;
      if (i) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawLimb(ctx, ev, k, toX, toY, scale) {
    const ik = ev.ik[k];
    const meta = P.LIMB_META[k];
    const col = P.stressToColor(ev.tensions[k]);
    const wu = (meta.isArm ? 0.082 : 0.105) * scale;
    const wl = (meta.isArm ? 0.068 : 0.085) * scale;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = wu + 3.5;
    ctx.beginPath();
    ctx.moveTo(toX(ik.rootX), toY(ik.rootY));
    ctx.lineTo(toX(ik.jointX), toY(ik.jointY));
    ctx.lineTo(toX(ik.endX), toY(ik.endY));
    ctx.stroke();

    ctx.strokeStyle = col;
    ctx.lineWidth = wu;
    ctx.beginPath();
    ctx.moveTo(toX(ik.rootX), toY(ik.rootY));
    ctx.lineTo(toX(ik.jointX), toY(ik.jointY));
    ctx.stroke();
    ctx.lineWidth = wl;
    ctx.beginPath();
    ctx.moveTo(toX(ik.jointX), toY(ik.jointY));
    ctx.lineTo(toX(ik.endX), toY(ik.endY));
    ctx.stroke();
    ctx.restore();
  }

  // Board order: P1, P2, ... then the test-only T poses
  const byId = (a, b) => a.id[0].localeCompare(b.id[0]) || a.id.slice(1) - b.id.slice(1);
  const titleOf = (pose) => `${pose.id} · ${pose.guide ? pose.guide.title : pose.name}`;

  // Lessons: hand-made key positions, played in a loop. Colours and effort come from the game's physics.
  // A frame lists the hips and each limb as [x, y], with a leading 0 for a limb that is on no hold.
  // `swing` names the hand the body turns around, so that arm stays long while the legs push.
  const step = (say, move, wait, hips, lh, rh, lf, rf, swing) => {
    const limb = (p) => (p.length === 3 ? { x: p[1], y: p[2], anchored: false } : { x: p[0], y: p[1], anchored: true });
    return { say, move, wait, hips, swing, LH: limb(lh), RH: limb(rh), LF: limb(lf), RF: limb(rf) };
  };
  // Extra drawing for a frame: a posed limb, a hold about to be grabbed, where the belay cord ends
  const mark = (frame, extra) => Object.assign(frame, extra);
  const pane = (label, minY, frames, belay, rope) => {
    const holds = new Map();
    for (const f of frames) {
      for (const k of ['LH', 'RH', 'LF', 'RF']) if (f[k].anchored && f[k].y > 0) holds.set(`${f[k].x},${f[k].y}`, [f[k].x, f[k].y]);
    }
    return { mark: label, view: { minY, belay, rope, holds: [...holds.values()] }, frames };
  };

  // S3 starting position: four holds, feet wide
  const WIDE = [[1.05, 2.10], [1.55, 2.10], [0.80, 0.50], [1.64, 0.50]];
  // S4 starting position: four holds
  const SQUARE = [[1.05, 2.10], [1.55, 2.10], [1.15, 0.45], [1.45, 0.45]];

  // In lesson order; the ids stay fixed so we can refer to them
  const SEQUENCES = [
    { id: 'S6', title: 'Pose a limb, then move your body',
      note: 'Drag a limb and let go in the air: it stays posed. Now drag your body to carry it to a hold. The hold lights up, ' +
        'and the limb grabs it when you let go, swapping with a limb already there (feet never take your only hand). ' +
        'A posed limb slowly tires and drops, sooner the further out it is.',
      panes: [pane('', 0.40, [
        step('The top hold is out of reach', 0, 1.6, [1.30, 1.05], [0.80, 2.02], [1.52, 2.00], [1.15, 0.60], [1.45, 0.60]),
        mark(step('1. Drag the hand up and let go: it is posed', 0.8, 1.6, [1.30, 1.05], [0.80, 2.02], [0, 1.545, 2.07], [1.15, 0.60], [1.45, 0.60]), { posed: 'RH' }),
        mark(step('2. Drag your body: the hand goes with it', 1.8, 0.4, [1.30, 1.36], [0.80, 2.02], [0, 1.545, 2.38], [1.15, 0.60], [1.45, 0.60]), { posed: 'RH' }),
        mark(step('The hold lights up: it will grab', 0, 1.6, [1.30, 1.36], [0.80, 2.02], [0, 1.545, 2.38], [1.15, 0.60], [1.45, 0.60]), { posed: 'RH', ready: [1.56, 2.38] }),
        step('3. Let go of the body: grabbed!', 0.3, 2.2, [1.30, 1.36], [0.80, 2.02], [1.56, 2.38], [1.15, 0.60], [1.45, 0.60]),
      ])] },
    { id: 'S7', title: 'Auto belay: hook in, then climb',
      note: 'The cord waits near the mat. Rest a free hand on its clip for a moment, then bring it to your waist. ' +
        'Hooked, nothing lets go by itself: take your hands off (or slip) and the belay lowers you. ' +
        'That hand is full until you hook in or put the cord back. To unhook, stand on the mat, hold a hand at your waist for a second, ' +
        'then take the cord back to where it waited and let go. ' +
        'The route is done when you have touched the finish and are hooked in.',
      panes: [pane('', 0, [
        mark(step('The cord waits at the bottom', 0, 1.4, [1.30, 0.80], [0, 0.96, 0.75], [0, 1.64, 0.75], [1.15, 0], [1.45, 0]), { cord: 'rest' }),
        mark(step('Rest a free hand on the clip to take it', 1.0, 0.8, [1.30, 0.80], [0, 0.96, 0.75], [0, 1.75, 0.90], [1.15, 0], [1.45, 0]), { cord: 'RH' }),
        mark(step('Bring it to your waist to hook in', 1.2, 1.0, [1.30, 0.80], [0, 0.96, 0.75], [0, 1.30, 0.93], [1.15, 0], [1.45, 0]), { cord: 'waist' }),
        mark(step('Climb: the cord comes with you', 1.8, 0.6, [1.30, 1.20], [1.10, 2.15], [1.50, 2.15], [1.15, 0.50], [1.45, 0.50]), { cord: 'waist' }),
        mark(step('Let go or slip: you are lowered slowly', 2.6, 1.6, [1.55, 0.80], [0, 1.20, 0.80], [0, 1.90, 0.80], [0, 1.45, 0.12], [0, 1.65, 0.12]), { cord: 'waist' }),
        mark(step('On the mat, hold at your waist: unhooked', 1.4, 1.0, [1.30, 0.80], [0, 0.96, 0.75], [0, 1.30, 0.93], [1.15, 0], [1.45, 0]), { cord: 'RH' }),
        mark(step('Take it back to its place and let go', 1.0, 0.4, [1.30, 0.80], [0, 0.96, 0.75], [0, 1.75, 0.90], [1.15, 0], [1.45, 0]), { cord: 'RH' }),
        mark(step('Unhooked, the cord waits for next time', 0.8, 1.6, [1.30, 0.80], [0, 0.96, 0.75], [0, 1.64, 0.75], [1.15, 0], [1.45, 0]), { cord: 'rest' }),
      ], [1.75, 2.25])] },
    { id: 'S8', title: 'Rope: tie in',
      note: 'In a rope wall your belayer follows you. Rest a free hand on the rope end they hold out, then bring it to your waist ' +
        'and draw a figure 8 in one stroke. The hand keeps the rope when you lift your finger; take it back to the belayer and let go to return it. A bad knot looks tied but will not hold, ' +
        'so listen to your partner. To untie, stand on the mat and hold a free hand at your waist.',
      panes: [pane('', 0, [
        mark(step('Your belayer holds out the rope', 0, 1.4, [1.30, 0.80], [0, 0.96, 0.75], [0, 1.64, 0.75], [1.15, 0], [1.45, 0]), { rope: 'offer' }),
        mark(step('Rest a free hand on the end', 1.0, 0.8, [1.30, 0.80], [0, 0.96, 0.75], [0, 2.00, 1.05], [1.15, 0], [1.45, 0]), { rope: 'RH' }),
        mark(step('Bring it to your waist', 1.2, 0.6, [1.30, 0.80], [0, 0.96, 0.75], [0, 1.30, 0.93], [1.15, 0], [1.45, 0]), { rope: 'RH' }),
        mark(step('Draw a figure 8', 0.3, 3.0, [1.30, 0.80], [0, 0.96, 0.75], [0, 1.64, 0.75], [1.15, 0], [1.45, 0]), { rope: 'tied', knot: true }),
        mark(step('Tied in', 0.3, 1.8, [1.30, 0.80], [0, 0.96, 0.75], [0, 1.64, 0.75], [1.15, 0], [1.45, 0]), { rope: 'tied' }),
      ], undefined, { belayer: 2.35 })] },
    { id: 'S9', title: 'Quickdraws: take one, hang it on a bolt',
      note: 'Each hand takes a quickdraw from its own side: hold it there for a moment. Took one by mistake? Move away and come back. ' +
        'With a quickdraw in hand you cannot grab holds. It hangs the moment you pass it over a bolt, by hand or by carrying your body there. ' +
        'The next lessons clip the rope into it.',
      panes: [pane('', 0, [
        step('Quickdraws hang at your sides', 0, 1.4, [1.30, 0.80], [0, 0.96, 0.75], [0, 1.64, 0.75], [1.15, 0], [1.45, 0]),
        mark(step('Hold a hand there to take one', 0.8, 1.0, [1.30, 0.80], [0, 0.96, 0.75], [0, 1.51, 0.82], [1.15, 0], [1.45, 0]), { draw: 'RH' }),
        mark(step('Reach to a bolt', 1.4, 0.6, [1.30, 0.80], [0, 0.96, 0.75], [0, 1.62, 1.70], [1.15, 0], [1.45, 0]), { draw: 'RH' }),
        mark(step('It hangs on contact', 0.1, 1.2, [1.30, 0.80], [0, 0.96, 0.75], [0, 1.62, 1.70], [1.15, 0], [1.45, 0]), { placed: true }),
        mark(step('Your hand is free again', 0.9, 1.6, [1.30, 0.80], [0, 0.96, 0.75], [0, 1.64, 0.75], [1.15, 0], [1.45, 0]), { placed: true }),
      ], undefined, { bolt: [1.62, 1.70], draws: true })] },
    { id: 'S10', title: 'Rope: clip, fall, take',
      note: 'With a quickdraw on the wall, bring a free hand to your waist to take the rope, and hold it on the quickdraw to clip. ' +
        'Lift your finger to let go of a rope you did not want. If you come off, the highest clip catches you: ' +
        'the further you are above it, the longer the fall. Hanging free you can only swing, not pull yourself up. TAKE! has your belayer hold you tight, but only if a clip ' +
        'is above your waist, or you drop. Held, you need no hands and cannot clip. SLACK! to climb normally again. A bad knot gives way.',
      panes: [pane('', 0, [
        mark(step('A quickdraw waits for the rope', 0, 1.2, [1.30, 0.80], [0, 0.96, 0.75], [0, 1.64, 0.75], [1.15, 0], [1.45, 0]), { rope: 'tied', placed: true }),
        mark(step('Hand to your waist: you have the rope', 0.8, 0.6, [1.30, 0.80], [0, 0.96, 0.75], [0, 1.30, 0.93], [1.15, 0], [1.45, 0]), { rope: 'tied', hand: 'RH', placed: true }),
        mark(step('Hold it on the quickdraw', 1.2, 0.9, [1.30, 0.80], [0, 0.96, 0.75], [0, 1.62, 1.54], [1.15, 0], [1.45, 0]), { rope: 'tied', hand: 'RH', placed: true }),
        mark(step('Clipped! Climb on', 1.8, 0.8, [1.30, 1.45], [1.05, 2.25], [1.55, 2.25], [1.15, 0.80], [1.45, 0.80]), { rope: 'tied', placed: true, clipped: true }),
        mark(step('You slip: the quickdraw catches you', 0.7, 1.6, [1.55, 0.95], [0, 1.25, 0.95], [0, 1.90, 0.95], [0, 1.45, 0.28], [0, 1.65, 0.28]), { rope: 'tied', placed: true, clipped: true, shout: 'CAUGHT!' }),
        mark(step('Hanging, you rest fully', 0.3, 1.8, [1.55, 0.95], [0, 1.25, 0.95], [0, 1.90, 0.95], [0, 1.45, 0.28], [0, 1.65, 0.28]), { rope: 'tied', placed: true, clipped: true }),
      ], undefined, { belayer: 2.35, bolt: [1.62, 1.70], draws: true })] },
    { id: 'S11', title: 'Rope: anchor, lower, clean',
      note: 'At the top, clip the rope straight into the anchor: that finishes the route. Press TAKE!, then LOWER ME!. ' +
        'STOP! holds you where you are, so you can climb again or clean: hold a free hand on a quickdraw for two seconds to take it, ' +
        'then hold it at your side to hang it on your waist.',
      panes: [pane('', 0, [
        mark(step('Sit on the rope', 0, 1.2, [1.55, 0.95], [0, 1.25, 0.95], [0, 1.90, 0.95], [0, 1.45, 0.28], [0, 1.65, 0.28]), { rope: 'tied', placed: true, clipped: true, shout: 'LOWER ME!' }),
        mark(step('STOP! next to a quickdraw', 0.6, 0.8, [1.45, 0.90], [0, 1.15, 0.90], [0, 1.80, 0.90], [0, 1.35, 0.23], [0, 1.55, 0.23]), { rope: 'tied', placed: true, clipped: true, shout: 'STOP!' }),
        mark(step('Hold a hand on it to take it', 0.9, 1.4, [1.45, 0.90], [0, 1.15, 0.90], [0, 1.62, 1.62], [0, 1.35, 0.23], [0, 1.55, 0.23]), { rope: 'tied', placed: true, clipped: true }),
        mark(step('It is yours', 0.1, 0.8, [1.45, 0.90], [0, 1.15, 0.90], [0, 1.62, 1.62], [0, 1.35, 0.23], [0, 1.55, 0.23]), { rope: 'tied', draw: 'RH' }),
        mark(step('Hang it back on your waist', 0.9, 1.4, [1.45, 0.90], [0, 1.15, 0.90], [0, 1.66, 0.92], [0, 1.35, 0.23], [0, 1.55, 0.23]), { rope: 'tied', draw: 'RH' }),
      ], undefined, { belayer: 2.35, bolt: [1.62, 1.70], draws: true })] },
    { id: 'S2', title: 'How to climb up', panes: [pane('', 0.30, [
      step('Hang low on long arms', 0, 1.4, [1.486, 0.969], [0.824, 1.766], [1.78, 2.00], [1.00, 0.36], [1.50, 0.48]),
      step('Step one foot up: the left one', 0.8, 0.5, [1.486, 0.969], [0.824, 1.766], [1.78, 2.00], [1.08, 0.62], [1.50, 0.48]),
      step('Let go with the left hand', 0.5, 0.3, [1.486, 0.969], [0, 0.78, 1.45], [1.78, 2.00], [1.08, 0.62], [1.50, 0.48]),
      step('Push on the high foot. The right arm stays long', 1.6, 0.4, [1.118, 1.203], [0, 0.66, 1.75], [1.78, 2.00], [1.08, 0.62], [1.50, 0.48], 'RH'),
      step('Reach up with the left hand', 0.8, 0.8, [1.118, 1.203], [0.824, 2.234], [1.78, 2.00], [1.08, 0.62], [1.50, 0.48]),
      step('Now step the right foot up', 0.8, 0.5, [1.118, 1.203], [0.824, 2.234], [1.78, 2.00], [1.08, 0.62], [1.45, 0.84]),
      step('Let go with the right hand', 0.5, 0.3, [1.118, 1.203], [0.824, 2.234], [0, 1.72, 1.65], [1.08, 0.62], [1.45, 0.84]),
      step('Push on the right foot. The left arm stays long', 1.6, 0.4, [1.486, 1.437], [0.824, 2.234], [0, 1.96, 1.98], [0, 1.12, 0.70], [1.45, 0.84], 'LH'),
      step('Reach up with the right hand', 0.8, 0.8, [1.486, 1.437], [0.824, 2.234], [1.78, 2.468], [0, 1.12, 0.70], [1.45, 0.84]),
      step('Put the other foot back on', 0.7, 1.6, [1.486, 1.437], [0.824, 2.234], [1.78, 2.468], [1.20, 0.75], [1.45, 0.84]),
    ])] },
    { id: 'S1', title: 'Stand up on a straight arm', panes: [pane('', 0.40, [
      step('High step with the right foot, left foot below', 0, 1.2, [1.57, 1.40], [1.10, 2.25], [1.75, 2.40], [1.28, 0.62], [1.48, 0.90]),
      step('Move the body until the right arm is straight', 0.8, 0.8, [1.555, 1.355], [1.10, 2.25], [1.75, 2.40], [1.28, 0.62], [1.48, 0.90]),
      step('Push up on the right leg, keeping the right arm straight', 2.2, 0.8, [1.062, 1.634], [1.10, 2.25], [1.75, 2.40], [0, 1.00, 0.95], [1.48, 0.90], 'RH'),
      step('Grab the next hold with the left hand', 1.0, 0.7, [1.062, 1.634], [0.80, 2.42], [1.75, 2.40], [0, 1.00, 0.95], [1.48, 0.90]),
      step('Lower the body until both arms are long, and rest', 1.5, 2.0, [1.28, 1.44], [0.80, 2.42], [1.75, 2.40], [0, 1.00, 0.80], [1.48, 0.90]),
    ])] },
    { id: 'S3', title: 'Hips over your foot', panes: [
      pane("✗ Don't", 0.30, [
        step('Four holds', 0, 1.4, [1.30, 1.15], ...WIDE),
        step('Let go with your hips in the middle', 1.2, 0.7, [1.36, 1.10], [0, 1.05, 1.45], WIDE[1], WIDE[2], [0, 1.68, 0.50]),
        step('Your arm takes the weight', 1.0, 2.0, [1.36, 1.10], [0, 1.00, 1.95], WIDE[1], WIDE[2], [0, 1.68, 0.50]),
      ]),
      pane('✓ Do', 0.30, [
        step('Four holds', 0, 1.4, [1.30, 1.15], ...WIDE),
        step('First move your hips towards one foot', 1.2, 0.7, [1.08, 1.15], ...WIDE),
        step('Then let go and reach: easy', 1.0, 2.0, [1.08, 1.15], [0.85, 2.12], WIDE[1], WIDE[2], [0, 1.30, 0.55]),
      ]),
    ] },
    { id: 'S4', title: "Don't pull up with your arms", panes: [
      pane("✗ Don't", 0.30, [
        step('Four holds', 0, 1.2, [1.30, 1.15], ...SQUARE),
        step('Dragging straight up: feet come off', 1.2, 2.4, [1.30, 1.42], SQUARE[0], SQUARE[1], [0, 1.18, 0.72], [0, 1.42, 0.72]),
        step('Your arms burn out', 1.0, 1.5, [1.30, 1.42], SQUARE[0], SQUARE[1], [0, 1.18, 0.72], [0, 1.42, 0.72]),
      ]),
      pane('✓ Do', 0.30, [
        step('Four holds', 0, 1.2, [1.30, 1.15], ...SQUARE),
        step('Step one foot up', 1.0, 0.5, [1.30, 1.15], SQUARE[0], SQUARE[1], [1.05, 0.70], SQUARE[3]),
        step('Push on that leg, one arm long', 1.6, 0.5, [0.918, 1.263], [0, 0.66, 1.60], SQUARE[1], [1.05, 0.70], [0, 1.30, 0.55], 'RH'),
        step('Reach up: easy', 0.9, 1.6, [0.918, 1.263], [0.80, 2.30], SQUARE[1], [1.05, 0.70], [0, 1.30, 0.55]),
      ]),
    ] },
    { id: 'S5', title: 'One hand, one foot: stay long', panes: [
      pane("✗ Folded", 0.30, [
        step('Four holds, close together', 0, 1.6, [1.30, 1.20], [1.05, 2.00], [1.34, 1.28], [1.24, 0.76], [1.50, 0.75]),
        step('One hand, one foot, both bent', 1.0, 3.0, [1.30, 1.20], [0, 1.00, 1.30], [1.34, 1.28], [1.24, 0.76], [0, 1.62, 0.75]),
      ]),
      pane('✓ Long', 0.30, [
        step('Hand hold high, foot hold low', 0, 1.6, [1.30, 1.20], [1.05, 2.00], [1.52, 2.24], [1.24, 0.42], [1.45, 0.45]),
        step('Arm and leg long: easy', 1.0, 3.0, [1.30, 1.20], [0, 1.00, 1.30], [1.52, 2.24], [1.24, 0.42], [0, 1.62, 0.75]),
      ]),
    ] },
  ];

  const smooth = (t) => t * t * (3 - 2 * t);

  // Position of a pane `time` seconds into its loop
  function frameAt(seq, time) {
    const total = seq.frames.reduce((s, f) => s + f.move + f.wait, 0);
    let t = time % total;
    let i = 0;
    while (t >= seq.frames[i].move + seq.frames[i].wait) {
      t -= seq.frames[i].move + seq.frames[i].wait;
      i++;
    }
    const to = seq.frames[i];
    const from = seq.frames[Math.max(0, i - 1)];
    const k = to.move ? smooth(Math.min(1, t / to.move)) : 1;
    const mix = (a, b) => a + (b - a) * k;

    let hips = [mix(from.hips[0], to.hips[0]), mix(from.hips[1], to.hips[1])];
    if (to.swing) {
      // Turn that shoulder around its hand at an even radius, so the arm does not fold on the way
      const hand = to[to.swing];
      const sx = (to.swing === 'RH' ? 1 : -1) * P.CONFIG.shoulderHalfWidth;
      const sy = P.CONFIG.torsoHeight;
      const polar = (h) => [Math.atan2(h[1] + sy - hand.y, h[0] + sx - hand.x), Math.hypot(h[0] + sx - hand.x, h[1] + sy - hand.y)];
      const [a0, r0] = polar(from.hips);
      const [a1, r1] = polar(to.hips);
      hips = [hand.x + Math.cos(mix(a0, a1)) * mix(r0, r1) - sx, hand.y + Math.sin(mix(a0, a1)) * mix(r0, r1) - sy];
    }

    const limbs = {};
    for (const key of P.LIMB_KEYS) {
      limbs[key] = {
        x: mix(from[key].x, to[key].x),
        y: mix(from[key].y, to[key].y),
        // a limb stays on its hold until it moves, and is on the new one once it arrives
        anchored: k >= 1 ? to[key].anchored
          : from[key].anchored && from[key].x === to[key].x && from[key].y === to[key].y && to[key].anchored,
      };
    }
    return { say: to.say, marks: to, pose: { onWall: true, pelvisX: hips[0], pelvisY: hips[1], tilt: 0, limbs } };
  }

  function playSequence(card, seq) {
    const views = [...card.querySelectorAll('.pane')].map((el, i) => ({
      part: seq.panes[i],
      canvas: el.querySelector('canvas'),
      badge: el.querySelector('.effort'),
      caption: el.querySelector('p'),
    }));
    const start = performance.now();
    const tick = (now) => {
      if (!card.isConnected) return; // the guide was rebuilt
      if (getComputedStyle(card).visibility !== 'hidden') {
        for (const { part, canvas, badge, caption } of views) {
          const { say, pose, marks } = frameAt(part, Math.max(0, now - start) / 1000);
          const ev = P.evaluatePose(pose.pelvisX, pose.pelvisY, pose.tilt, pose.limbs, true);
          const effort = P.effortOf(ev);
          drawPose(canvas, pose, ev, part.view, marks);
          badge.textContent = effort;
          badge.hidden = Boolean(part.view.belay || part.view.rope); // equipment lessons are not about effort
          badge.className = `effort effort-${effort.toLowerCase().replace(' ', '-')}`;
          caption.textContent = say;
        }
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  // The kinds of hold, drawn with every variant the wall uses
  const HOLD_GUIDE = [
    { title: 'Jug', tip: 'Easy from any direction. Has a bolt in the middle.', hold: {} },
    { title: 'Sloper', tip: 'Smooth and round. Your hand works much harder; feet stand on it as usual.', hold: { kind: 'sloper' } },
    { title: 'Edge', tip: 'A ledge with a shadowed slot along one side. Pull or stand into the slot: hang below a slot on top, or stand right over it. Any other angle turns red fast, hands and feet. Some have a slot on both sides and work either way.', hold: { kind: 'edge' }, variants: [0, 45, 90, 180].map((dir, shape) => ({ kind: 'edge', shape, dir })).concat({ kind: 'edge', shape: 0, both: true }) },
    { title: 'Foot chip', tip: 'Tiny. Only feet can use it.', hold: { kind: 'chip' } },
    { title: 'Big', tip: 'Any of jug, sloper or edge can be big: two limbs fit, so you can match hands or share with a foot.', hold: { big: true }, variants: [{ big: true }, { big: true, kind: 'sloper' }, { big: true, kind: 'edge' }] },
  ];

  function holdCard({ title, tip, hold, turns, variants }) {
    const H = global.ChalkHolds;
    const list = variants || H.SHAPES[hold.kind || 'jug'].map((_, shape) => ({ ...hold, shape, dir: turns ? turns[shape % turns.length] : 0 }));
    const card = document.createElement('article');
    card.className = 'guide-card hold-card';
    card.innerHTML = `<canvas></canvas><h3>${title}</h3><p>${tip}</p>`;
    const canvas = card.querySelector('canvas');
    const dpr = Math.min(global.devicePixelRatio || 1, 2);
    const w = 240, h = 70;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#e0d3bc';
    ctx.fillRect(0, 0, w, h);
    const step = w / list.length;
    list.forEach((o, i) => {
      // True relative sizes, scaled up to be readable
      H.drawHold(ctx, step * (i + 0.5), h / 2 - (o.kind === 'edge' ? 4 : 0), H.radiusOf(o) * 140, { ...o, color: 'teal' });
    });
    return card;
  }

  // Which way to load an edge: a hand hooks the slot and pulls away, a foot pushes into it
  function drawEdge(canvas) {
    const H = global.ChalkHolds;
    const dpr = Math.min(global.devicePixelRatio || 1, 2);
    const w = 240, h = 200;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#e0d3bc';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(92,72,48,0.3)';
    ctx.fillRect(w / 2, 6, 1, h - 12);
    ctx.fillRect(6, h / 2, w - 12, 1);
    ctx.textAlign = 'center';
    // [panel x, panel y, slot direction, hold, body part, its name, words]
    const panels = [
      [0, 0, 0, [60, 28], [60, 68], 'elbow', 'Hand: hang below'],
      [120, 0, 0, [60, 60], [60, 22], 'knee', 'Foot: stand over'],
      [0, 100, 270, [82, 34], [30, 58], 'elbow', 'Hand: pull away'],
      [120, 100, 270, [38, 56], [86, 30], 'knee', 'Foot: push into'],
    ];
    for (const [px, py, dir, [hx, hy], [bx, by], part, words] of panels) {
      const hand = part === 'elbow';
      ctx.save();
      ctx.translate(px, py);
      H.drawHold(ctx, hx, hy, H.radiusOf({}) * 170, { kind: 'edge', shape: 0, dir, color: 'teal' });
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(hx, hy);
      ctx.stroke();
      ctx.fillStyle = '#0ea5e9';
      ctx.beginPath();
      ctx.arc(bx, by, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.stroke();
      // The force on the hold: a hand pulls towards the elbow, a foot pushes away from the knee
      const angle = hand ? Math.atan2(by - hy, bx - hx) : Math.atan2(hy - by, hx - bx);
      const tip = hand ? 26 : -12;
      const at = [hx + Math.cos(angle) * tip, hy + Math.sin(angle) * tip];
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.moveTo(at[0] + Math.cos(angle) * 9, at[1] + Math.sin(angle) * 9);
      for (const turn of [2.4, -2.4]) ctx.lineTo(at[0] + Math.cos(angle + turn) * 8, at[1] + Math.sin(angle + turn) * 8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 9px system-ui, sans-serif';
      ctx.fillText(part, bx + (dir ? 0 : 30), by + (dir ? (by > hy ? 17 : -11) : 3));
      ctx.font = '900 11px system-ui, sans-serif';
      ctx.fillText(words, 60, 93);
      ctx.restore();
    }
  }

  function edgeCard() {
    const card = document.createElement('article');
    card.className = 'guide-card explained';
    card.innerHTML = '<h3>How to load an edge</h3><div class="panes"><div class="pane"><canvas style="aspect-ratio: 240 / 200"></canvas></div></div>' +
      '<p class="note">A hand hooks the slot and pulls away from it. A foot pushes into it, with your knee on the slot side. What counts is your forearm or shin.</p>';
    drawEdge(card.querySelector('canvas'));
    return card;
  }

  function sequenceCard(seq) {
    const card = document.createElement('article');
    card.className = `guide-card sequence${seq.panes.length > 1 ? ' compare' : ''}${seq.note ? ' explained' : ''}`;
    const panes = seq.panes.map((part) =>
      `<div class="pane">${part.mark ? `<b>${part.mark}</b>` : ''}<canvas></canvas><span class="effort"></span><p></p></div>`).join('');
    card.innerHTML = `<h3>${seq.id} · ${seq.title}</h3><div class="panes">${panes}</div>` +
      (seq.note ? `<p class="note">${seq.note}</p>` : '');
    return card;
  }

  // A faint climber to copy, as a layout image (see level.js). `limbs` says where each hand and foot is;
  // one with `free` set is in the air
  function ghost(hips, limbs) {
    const all = {};
    for (const k of P.LIMB_KEYS) all[k] = { x: limbs[k].x, y: limbs[k].y, anchored: !limbs[k].free };
    const { body, ik } = P.computeSkeleton(hips.x, hips.y, 0, all);
    const head = P.CONFIG.headRadius;
    const points = [[body.headX, body.headY + head]];
    for (const k of P.LIMB_KEYS) points.push([body.anchors[k].x, body.anchors[k].y], [ik[k].jointX, ik[k].jointY], [all[k].x, all[k].y]);
    const pad = 0.12;
    const left = Math.min(...points.map((p) => p[0])) - pad;
    const right = Math.max(...points.map((p) => p[0])) + pad;
    const bottom = Math.min(...points.map((p) => p[1])) - pad;
    const top = Math.max(...points.map((p) => p[1])) + pad;
    const px = 200; // per metre
    const at = (x, y) => `${((x - left) * px).toFixed(1)},${((top - y) * px).toFixed(1)}`;
    const lines = P.LIMB_KEYS.map((k) => `<polyline points="${at(body.anchors[k].x, body.anchors[k].y)} ${at(ik[k].jointX, ik[k].jointY)} ${at(all[k].x, all[k].y)}"/>`);
    const torso = ['LF', 'RF', 'RH', 'LH'].map((k) => at(body.anchors[k].x, body.anchors[k].y)).join(' ');
    const [hx, hy] = at(body.headX, body.headY).split(',');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round((right - left) * px)}" height="${Math.round((top - bottom) * px)}">` +
      `<g opacity="0.4" fill="none" stroke="#0f172a" stroke-width="13" stroke-linecap="round" stroke-linejoin="round">${lines.join('')}` +
      `<polygon points="${torso}" fill="#0f172a"/><circle cx="${hx}" cy="${hy}" r="${head * px - 6}" fill="#0f172a"/></g></svg>`;
    return { x: (left + right) / 2, y: (top + bottom) / 2, w: right - left, src: `data:image/svg+xml,${encodeURIComponent(svg)}` };
  }

  function renderGuide(container) {
    const items = P.BENCHMARK_POSES.filter((pose) => pose.id[0] === 'P')
      .sort(byId)
      .map((pose) => {
        const ev = P.evaluatePose(pose.pelvisX, pose.pelvisY, pose.tilt, pose.limbs, pose.onWall);
        const effort = P.effortOf(ev);
        return { pose, ev, effort };
      });

    container.textContent = '';
    const heading = (text) => {
      const h = document.createElement('h4');
      h.className = 'guide-heading';
      h.textContent = text;
      container.appendChild(h);
    };
    heading('How to climb');
    for (const seq of SEQUENCES) {
      const card = sequenceCard(seq);
      container.appendChild(card);
      playSequence(card, seq);
    }
    heading('Holds');
    for (const entry of HOLD_GUIDE) container.appendChild(holdCard(entry));
    container.appendChild(edgeCard());
    heading('Positions (reference)');
    for (const { pose, ev, effort } of items) {
      const card = document.createElement('article');
      card.className = 'guide-card';
      card.innerHTML = `
        <canvas></canvas>
        <span class="effort effort-${effort.toLowerCase().replace(' ', '-')}">${effort}</span>
        <h3>${titleOf(pose)}</h3>
        <p>${pose.guide.tip}</p>`;
      container.appendChild(card);
      drawPose(card.querySelector('canvas'), pose, ev);
    }
  }

  global.ChalkGuide = { drawPose, renderGuide, byId, titleOf, SEQUENCES, frameAt, edgeCard, ghost };
})(window);

// Run from your own computer, the page is not stamped: read the commit from the repository itself
(async () => {
  const label = document.getElementById('appVersion');
  if (label.textContent !== 'local') return;
  try {
    const read = async (path) => {
      const res = await fetch(path, { cache: 'no-cache' });
      if (!res.ok) throw new Error();
      return (await res.text()).trim();
    };
    const head = await read('.git/HEAD');
    const hash = head.startsWith('ref: ') ? await read(`.git/${head.slice(5)}`) : head;
    label.textContent = `local · ${hash.slice(0, 7)}`;
  } catch (_) { /* no repository to ask */ }
})();

// GitHub Pages lets a browser keep the page for a while, and a phone can keep a tab for days.
// So the published game asks which version is current, when it opens and when you come back to it.
(() => {
  const running = document.getElementById('appVersion').textContent.split(' ')[0];
  if (running === 'local') return;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'update-btn';
  button.textContent = 'New version · tap to update';
  let latest = '';
  // A new address, so no cached copy can answer. A shared map in it is kept.
  button.addEventListener('click', () => location.replace(`${location.pathname}?v=${latest}${location.hash}`));
  async function check() {
    if (document.hidden) return;
    try {
      const res = await fetch(`version.txt?${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return;
      latest = (await res.text()).trim();
      if (latest && latest !== running) document.getElementById('phoneFrame').append(button);
    } catch (_) { /* offline */ }
  }
  document.addEventListener('visibilitychange', check);
  check();
})();
