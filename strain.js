/* Chalk — how hard each limb works, from the forces that hold you up.
 *
 * Every hand and foot on a hold pushes or pulls on it. Together they must carry your weight and keep you from
 * turning over. Of all the ways to share that out, your body picks the one that costs its muscles least. What a
 * limb feels is then the turning force at its two joints (none when it is straight and in line with the pull),
 * plus holding on. Forces are in body weights, distances in metres.
 */
(function (global) {
  'use strict';
  const P = global.ChalkPhysics;

  // The most each part of a fit climber can do: joints in body weights x metres, holding on in body weights.
  // Rough human values (an elbow of 0.13 is about 90 Nm at 70 kg). NOT fitted to the benchmark poses: if a
  // pose comes out differently from its label, question the label first
  // To make everything harder or easier, change FITNESS and leave the balance between the parts alone.
  const FITNESS = 0.9;
  const STRENGTH = {
    elbow: 0.13,
    shoulder: 0.17,
    turnIn: 0.09,   // turning a bent arm at the shoulder: pulling in towards your body...
    turnOut: 0.06,  // ...or out, away from it (a gaston), about two thirds as strong
    grip: 1.4,      // on a good hold
    knee: 0.33,
    hip: 0.36,
    foot: 6,        // standing is carried by the bones, not by muscle
    footSide: 1.5,
    swing: 0.1,     // how much of being off balance you can put up with
  };
  // What a hold gives, as strength in body weights. A sloper has nothing to hook. An edge is as good as a jug
  // along the way it loads, poor across it, and only friction backwards
  const SLOPER = 0.67;
  // Any hold can be a sloper. A hand holds that much less of it in every direction, and a foot half as much sideways
  const SLICK = { hand: SLOPER / STRENGTH.grip, foot: 0.5 };
  const EDGE = { hand: { across: SLOPER, back: 0.35 }, foot: { across: 1, back: 0.6 } };
  // Your weight hangs this far out from the wall (m), so your hands always have to pull you in while your feet
  // push. How hard a hand can pull straight out from each hold, in body weights:
  const DEPTH = 0.22;
  const PULL_OUT = { jug: 1, edge: 0.6, sloper: 0.33 };
  // Fingers only stay hooked behind an edge while it is loaded its own way, by at least this much of that pull
  const HOOK = 1;
  // Upside down, and below your shoulders, the fingers curl up behind the edge with the elbow low: it needs only this
  // much of the pull, and holds you in as well as a jug. That fades out up to the top of your head
  const HOOK_LOW = 0.35;
  const HOOK_SLIP = 0.25; // how badly missing it counts
  const LEAN = 0.03;      // how little of tipping backwards you can put up with
  // How much of the lean of a board counts. Its holds are shaped for it, and keep much of their bite where one of these would
  // open up. With less, the tilt would make no difference on good holds
  const TILTED = 0.5;
  // Tiring, per second. TIRE_MOST is the 6 s of the worst. Recovering is slower still, so a mistake costs you time
  // rather than the climb
  const TIRE_MOST = 0.17;
  const RECOVER = 0.065; // at up to three quarters of GREEN: 15 s from spent to fresh
  // The effort score: per second and unit of cost, over what simply standing on the wall takes
  const EFFORT_RATE = 8;
  const EFFORT_FREE = 0.05;
  const EFFORT_MOST = 12;
  // Share of your weight in each part; the rest is in the trunk and head
  const ARM_WEIGHT = 0.05;
  const LEG_WEIGHT = 0.16;
  // Strain is the share of a part's full strength in use. Up to GREEN a limb recovers, the more the less it does. Up to
  // STEADY nothing happens. From there it tires, evenly faster up to FULL, and from FULL on as fast as it can
  const GREEN = 0.25;
  const STEADY = 0.35;
  const FULL = 0.69;
  const HALF = 0.5;
  // How far from the way it loads an edge still holds much like a jug, and where it is no better than a sloper (degrees).
  // A foot on a round hold that is no edge has to stand right over it: from the second on it slips in seconds
  const ANGLES = { edge: [31, 90], round: [15, 40] };
  // Names for the total, in round numbers: standing tall is a rest (0.05), a dead hang is where tiring
  // starts (0.26), a two-arm lock-off is hard (0.64)
  const LEVELS = [[0.1, 'Rest'], [0.25, 'Easy'], [0.6, 'Tiring'], [1, 'Hard'], [Infinity, 'Very hard']];

  function colour(strain) {
    const { greenMax, halfTension } = P.CONFIG;
    if (strain <= GREEN) return strain / GREEN * greenMax;
    if (strain <= HALF) return P.lerp(greenMax, halfTension, (strain - GREEN) / (HALF - GREEN));
    return P.lerp(halfTension, 1, Math.min(1, (strain - HALF) / (1 - HALF)));
  }

  // Fatigue per second at this strain, where 1 is a slip; below 0 it recovers
  function tireRate(strain) {
    return strain <= GREEN
      ? -RECOVER * Math.min(1, 4 * (1 - strain / GREEN))
      : TIRE_MOST * P.clamp((strain - STEADY) / (FULL - STEADY), 0, 1);
  }

  // Solves a small set of linear equations, or null when there is no single answer
  function solve(rows) {
    const n = rows.length;
    for (let i = 0; i < n; i++) {
      let pivot = i;
      for (let j = i + 1; j < n; j++) if (Math.abs(rows[j][i]) > Math.abs(rows[pivot][i])) pivot = j;
      if (Math.abs(rows[pivot][i]) < 1e-12) return null;
      [rows[i], rows[pivot]] = [rows[pivot], rows[i]];
      for (let j = 0; j < n; j++) {
        if (j === i) continue;
        const f = rows[j][i] / rows[i][i];
        for (let k = i; k <= n; k++) rows[j][k] -= f * rows[i][k];
      }
    }
    return rows.map((row, i) => row[n] / row[i]);
  }

  function centreOfMass(body, ik) {
    let trunk = 1;
    let x = 0;
    let y = 0;
    for (const k of P.LIMB_KEYS) {
      const share = P.LIMB_META[k].isArm ? ARM_WEIGHT : LEG_WEIGHT;
      trunk -= share;
      x += share * ik[k].jointX;
      y += share * ik[k].jointY;
    }
    return {
      x: x + trunk * (body.pelvisX * 0.45 + body.chestX * 0.55),
      y: y + trunk * (body.pelvisY * 0.45 + body.chestY * 0.55),
    };
  }

  // How strongly a limb can hold on, along and across the axis `u` of its hold (the way the hold pushes you)
  // `low`: 1 below the shoulders, 0 above the head
  function holdOn(k, limb, backwards, low) {
    const isArm = P.LIMB_META[k].isArm;
    const grip = limb.grip;
    if (grip?.kind === 'edge') {
      const a = (grip.dir || 0) * Math.PI / 180;
      const under = low * Math.max(0, -Math.cos(a)); // how much of a low, upside-down edge this is
      const poor = isArm ? EDGE.hand : EDGE.foot;
      if (grip.sloper) {
        const less = isArm ? SLICK.hand : SLICK.foot;
        const own = isArm ? STRENGTH.grip * less : STRENGTH.foot;
        return { u: [-Math.sin(a), Math.cos(a)], along: backwards ? poor.back * less : own, across: poor.across * less, pullOut: PULL_OUT.sloper };
      }
      return { u: [-Math.sin(a), Math.cos(a)], along: backwards ? poor.back : isArm ? STRENGTH.grip : STRENGTH.foot, across: poor.across,
        hook: P.lerp(HOOK, HOOK_LOW, under), pullOut: P.lerp(PULL_OUT.edge, PULL_OUT.jug, under) };
    }
    if (!isArm) return { u: [0, 1], along: STRENGTH.foot, across: STRENGTH.footSide * (grip?.sloper ? SLICK.foot : 1) };
    const grippy = grip?.sloper ? SLOPER : STRENGTH.grip;
    return { u: [0, 1], along: grippy, across: grippy, pullOut: grip?.sloper ? PULL_OUT.sloper : PULL_OUT.jug };
  }

  // Where the green and the yellow of a limb's arc end, if its angle matters
  const anglesOf = (k, grip) => (grip?.kind === 'edge' ? ANGLES.edge : grip?.sloper && !P.LIMB_META[k].isArm ? ANGLES.round : null);

  // The parts of a limb's strain: its two joints, the turn of a bent arm, then holding on. Each is per unit of [fx, fy, pull], where the
  // pull is towards the wall: hands pull you in, feet push you out
  function partsOf(k, limb, joint, hold, state) {
    const isArm = P.LIMB_META[k].isArm;
    const { x, y } = limb;
    const per = (vx, vy, vz, strength) => [vx, vy, vz].map((v) => v / (strength * FITNESS));
    // Pulled sideways, the forearm is a lever that turns the arm at the shoulder; a straight arm has none
    const lever = isArm ? P.CONFIG.foreArm * Math.sin(joint.jointAngleDeg * Math.PI / 180) : 0;
    const parts = [
      per(joint.jointY - y, x - joint.jointX, 0, isArm ? STRENGTH.elbow : STRENGTH.knee),
      per(joint.rootY - y, x - joint.rootX, 0, isArm ? STRENGTH.shoulder : STRENGTH.hip),
      per(lever, 0, 0, state.opening.has(k) ? STRENGTH.turnOut : STRENGTH.turnIn),
      per(hold.u[0], hold.u[1], 0, hold.along),
      per(-hold.u[1], hold.u[0], 0, hold.across),
      per(0, 0, 1, isArm ? hold.pullOut : state.sticking.has(k) ? 0.001 : STRENGTH.foot),
    ];
    if (state.slipping.has(k)) parts.push(per(-hold.u[0], -hold.u[1], hold.hook, HOOK_SLIP));
    return parts;
  }

  // The force on you at each limb, as [x, y, pull, x, y, pull, ...], that costs least. `parts` and `at` go limb
  // by limb; `depth` is how far out your weight hangs, and `lean` how far the wall leans over you (radians): it turns part
  // of your weight into a pull straight out of the wall, and leaves less of it to stand on
  function share(parts, at, com, depth, lean) {
    const n = parts.length * 3;
    const cost = Array.from({ length: n }, () => Array(n + 1).fill(0));
    parts.forEach((list, i) => {
      for (const v of list) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) cost[3 * i + a][3 * i + b] += v[a] * v[b];
    });
    // Turning over sideways, and tipping back off the wall: both should come to nothing
    const turning = at.flatMap(({ x, y }) => [com.y - y, x - com.x, 0]);
    const tipping = at.flatMap(({ y }) => [0, 0, y - com.y]);
    for (const [list, aim, most] of [[turning, 0, STRENGTH.swing], [tipping, depth * Math.cos(lean), LEAN]]) {
      for (let a = 0; a < n; a++) {
        for (let b = 0; b < n; b++) cost[a][b] += list[a] * list[b] / most ** 2;
        cost[a][n] += list[a] * aim / most ** 2;
      }
    }
    // Least cost, with the forces adding up to exactly your weight, and the pulls and pushes cancelling out
    const is = (i, axis) => (i % 3 === axis ? 1 : 0);
    const rows = cost.map((row, i) => [...row.slice(0, n), is(i, 0), is(i, 1), is(i, 2), row[n]]);
    for (const axis of [0, 1, 2]) rows.push([...cost.map((_, i) => is(i, axis)), 0, 0, 0, [0, Math.cos(lean), Math.sin(lean)][axis]]);
    const forces = solve(rows);
    const sum = (list) => list.reduce((total, v, i) => total + v * forces[i], 0);
    return forces && { forces, swing: Math.abs(sum(turning)), lean: Math.abs(sum(tipping) - depth * Math.cos(lean)) };
  }

  // Everything the game needs to know about a position. `limbs` as in the game's state, or a benchmark pose's
  function evaluatePose(pelvisX, pelvisY, tilt, limbs, onWall) {
    const { body, ik } = P.computeSkeleton(pelvisX, pelvisY, tilt, limbs);
    const each = (v) => ({ LH: v, RH: v, LF: v, RF: v });
    const result = {
      body, ik, cost: 0, swing: 0, effort: 'Rest', coreDrain: 0,
      footSupport: 0,                     // share of your weight on your feet
      forces: {},                         // what each hold does to you
      pull: {},                           // and how hard it pulls you to the wall
      strain: each(0),                    // share of full strength in use
      tensions: each(0),                  // the same on the game's green, yellow and red scale
      bands: each('green'),
      tire: each(-RECOVER), // fatigue per second; negative recovers
      offAngle: {},                       // 0..1, how far it loads its hold outside the green of its arc
      parts: {},                          // strain of each part of a limb, by the names in `weakest`
      weakest: {},                        // what gives out first: 'joint' (elbow, knee), 'root' (shoulder, hip), 'turn' (of the arm) or 'hold'
    };
    if (!onWall) return result;

    const com = centreOfMass(body, ik);
    result.com = com;
    let on = P.LIMB_KEYS.filter((k) => limbs[k].anchored ?? (limbs[k].holdId !== null || limbs[k].onFloor));
    // Things a hold cannot do, found out on the way: an edge pulled off its wrong side, fingers not hooked behind
    // one, a foot that would have to pull you in, an arm pulling outwards
    const state = { backwards: new Set(), slipping: new Set(), sticking: new Set(), opening: new Set() };
    const shoulders = (body.anchors.LH.y + body.anchors.RH.y) / 2;
    const top = body.headY + P.CONFIG.headRadius;
    const lowOf = (k) => P.clamp((top - limbs[k].y) / (top - shoulders), 0, 1);
    let holds = [];
    let parts = [];
    let found = null;
    for (let tries = 0; on.length && tries < 12; tries++) {
      const isHand = (k) => P.LIMB_META[k].isArm;
      holds = on.map((k) => holdOn(k, limbs[k], state.backwards.has(k), lowOf(k)));
      parts = on.map((k, i) => partsOf(k, limbs[k], ik[k], holds[i], state));
      // Hanging from your hands alone you swing in under them; with no hands see noHandDrain in game.js
      const depth = on.some(isHand) && !on.every(isHand) ? DEPTH : 0;
      // Standing on the mat, or with only your feet on (E12), how far the wall leans does not matter
      const tilted = on.some(isHand) && !on.some((k) => limbs[k].onFloor);
      const lean = tilted ? Math.max(...on.map((k) => limbs[k].grip?.lean || 0)) * TILTED * Math.PI / 180 : 0;
      found = share(parts, on.map((k) => limbs[k]), com, depth, lean);
      if (!found) return result;
      const force = (i) => found.forces.slice(3 * i, 3 * i + 3);
      const alongOf = (i) => force(i)[0] * holds[i].u[0] + force(i)[1] * holds[i].u[1];
      const isEdge = (k) => limbs[k].grip?.kind === 'edge';
      // A foot cannot pull down on its hold: one that would have to carries nothing
      const lifting = on.filter((k, i) => !isHand(k) && force(i)[1] < -1e-6);
      const wrong = on.filter((k, i) => isEdge(k) && !state.backwards.has(k) && alongOf(i) < -1e-6);
      const loose = on.filter((k, i) => isEdge(k) && holds[i].hook && isHand(k) && !state.slipping.has(k) &&
        force(i)[2] * holds[i].hook - alongOf(i) > 1e-6);
      const pulling = on.filter((k, i) => !isHand(k) && !state.sticking.has(k) && force(i)[2] > 1e-6);
      // The hold pushes you the other way from your pull: a right hand pulling out pushes you left
      const opening = on.filter((k, i) => isHand(k) && !state.opening.has(k) && force(i)[0] * P.LIMB_META[k].side < -1e-6);
      if (!lifting.length && !wrong.length && !loose.length && !pulling.length && !opening.length) break;
      on = on.filter((k) => !lifting.includes(k));
      for (const k of wrong) state.backwards.add(k);
      for (const k of loose) state.slipping.add(k);
      for (const k of pulling) state.sticking.add(k);
      for (const k of opening) state.opening.add(k);
    }
    if (!on.length) return result;

    on.forEach((k, i) => {
      const isArm = P.LIMB_META[k].isArm;
      const f = found.forces.slice(3 * i, 3 * i + 2);
      const pull = found.forces[3 * i + 2];
      const used = parts[i].map(([px, py, pz]) => Math.abs(px * f[0] + py * f[1] + pz * pull));
      const holding = Math.hypot(...used.slice(3));
      const strain = Math.max(used[0], used[1], used[2], holding); // a limb gives out at its weakest part
      result.parts[k] = { joint: used[0], root: used[1], turn: used[2], hold: holding };
      result.weakest[k] = strain === holding ? 'hold' : strain === used[0] ? 'joint' : strain === used[1] ? 'root' : 'turn';
      result.cost += used.reduce((sum, part) => sum + part ** 2, 0);
      result.forces[k] = f;
      result.pull[k] = pull;
      result.strain[k] = strain;
      result.tensions[k] = colour(strain);
      result.bands[k] = P.stressToBand(result.tensions[k]);
      result.tire[k] = tireRate(strain);
      if (!isArm) result.footSupport += f[1];
      const size = Math.hypot(...f);
      const angles = anglesOf(k, limbs[k].grip);
      if (angles && size > 0.08) {
        const off = Math.acos(P.clamp((f[0] * holds[i].u[0] + f[1] * holds[i].u[1]) / size, -1, 1)) * 180 / Math.PI;
        result.offAngle[k] = P.clamp((off - angles[0]) / (angles[1] - angles[0]), 0, 1);
      }
    });
    result.swing = found.swing;
    result.cost += (found.swing / STRENGTH.swing) ** 2 + (found.lean / LEAN) ** 2;
    result.effort = LEVELS.find(([most]) => result.cost < most)[1];
    result.coreDrain = P.clamp((result.cost - EFFORT_FREE) * EFFORT_RATE, 0, EFFORT_MOST);
    return result;
  }

  const evaluate = (pose) => evaluatePose(pose.pelvisX, pose.pelvisY, pose.tilt, pose.limbs, pose.onWall);

  // Why each limb that tires works hard, and what would help: { LH: { why, fix } }. Moving the hips is
  // tried out rather than guessed: the fix is the way that eases this limb most without loading another one more
  const SIDES = [[1, 0, '→ HIPS RIGHT'], [1, 1, '↗ HIPS UP RIGHT'], [0, 1, '↑ HIPS UP'], [-1, 1, '↖ HIPS UP LEFT'],
    [-1, 0, '← HIPS LEFT'], [-1, -1, '↙ HIPS DOWN LEFT'], [0, -1, '↓ HIPS DOWN'], [1, -1, '↘ HIPS DOWN RIGHT']];
  const TRY = [0.1, 0.2];      // how far the hips are tried (m)
  const WORTH = 0.15;          // the least share of its strain a move must take off to be worth saying
  const STAY = 0.05;           // keep the last advice unless another is better by this share, so it doesn't flicker

  function advise(pelvisX, pelvisY, tilt, limbs, last = {}) {
    const now = evaluatePose(pelvisX, pelvisY, tilt, limbs, true);
    const on = P.LIMB_KEYS.filter((k) => limbs[k].anchored ?? (limbs[k].holdId !== null || limbs[k].onFloor));
    const tense = on.filter((k) => now.tire[k] > 0);
    const advice = {};
    if (!tense.length) return advice;

    const canStay = (x, y) => {
      const { anchors } = P.getBodyAnchors(x, y, tilt);
      return y >= P.CONFIG.minPelvisY && on.every((k) => {
        const meta = P.LIMB_META[k];
        const reach = Math.hypot(limbs[k].x - anchors[k].x, limbs[k].y - anchors[k].y);
        return reach <= meta.fullReach && reach >= P.minLimbDist(meta.isArm) &&
          (meta.isArm || limbs[k].y <= y + P.CONFIG.footMaxAboveHip);
      });
    };
    const moves = [];
    for (const [dx, dy, text] of SIDES) {
      for (const far of TRY) {
        const step = far / Math.hypot(dx, dy);
        const [x, y] = [pelvisX + dx * step, pelvisY + dy * step];
        if (canStay(x, y)) moves.push({ text, strain: evaluatePose(x, y, tilt, limbs, true).strain });
      }
    }

    const hands = on.filter((k) => P.LIMB_META[k].isArm).length;
    const feet = on.length - hands;
    for (const k of tense) {
      const isArm = P.LIMB_META[k].isArm;
      const strain = now.strain[k];
      const why = now.weakest[k] === 'hold'
        ? limbs[k].grip?.kind === 'edge' && now.offAngle[k] > 0 ? 'BAD ANGLE' : limbs[k].grip?.sloper ? 'SLIPPERY HOLD' : isArm && limbs[k].grip?.kind === 'edge' ? 'THIN HOLD' : 'TOO MUCH WEIGHT'
        : now.weakest[k] === 'turn' ? (now.forces[k][0] * P.LIMB_META[k].side < 0 ? 'PULLING OUTWARDS' : 'PULLING INWARDS')
        : now.ik[k].jointAngleDeg < (now.weakest[k] === 'joint' ? 150 : 110) ? (isArm ? 'BENT ARM' : 'BENT LEG')
        : isArm ? 'PULLING SIDEWAYS' : 'HIPS OFF THE FOOT';

      let best = null;
      for (const move of moves) {
        if (move.strain[k] > strain * (1 - WORTH)) continue;
        if (on.some((o) => o !== k && move.strain[o] > Math.max(now.strain[o], move.strain[k], GREEN) + 0.02)) continue;
        // Counting the other tense limbs too, so the cards agree on where the hips should go
        const others = tense.reduce((sum, o) => sum + (o === k ? 0 : move.strain[o]), 0);
        const score = move.strain[k] + others - (move.text === last[k]?.fix ? strain * STAY : 0);
        if (!best || score < best.score) best = { score, text: move.text };
      }
      const fix = best ? best.text
        : feet === 0 ? 'PUT A FOOT ON'
        : isArm && hands === 1 ? 'ADD THE OTHER HAND'
        : feet === 1 ? 'ADD THE OTHER FOOT'
        : now.weakest[k] === 'hold' && why !== 'TOO MUCH WEIGHT' ? 'TRY ANOTHER HOLD' : 'AS GOOD AS IT GETS';
      advice[k] = { why, fix };
    }
    return advice;
  }

  // For the help screen: how many times harder each kind of hold is. A hand's against a jug: loaded its own way, across,
  // backwards, and pulling you in to the wall. A foot's against a normal hold: under your weight, sideways, and backwards
  const HARDER = {
    hands: [
      ['Jug', STRENGTH.grip, STRENGTH.grip, STRENGTH.grip, PULL_OUT.jug],
      ['Edge', STRENGTH.grip, EDGE.hand.across, EDGE.hand.back, PULL_OUT.edge],
      ['Sloper', SLOPER, SLOPER, SLOPER, PULL_OUT.sloper],
      ['Sloping edge', SLOPER, EDGE.hand.across * SLICK.hand, EDGE.hand.back * SLICK.hand, PULL_OUT.sloper],
    ].map(([name, way, across, back, inwards]) => [name, STRENGTH.grip / way, STRENGTH.grip / across, STRENGTH.grip / back, PULL_OUT.jug / inwards]),
    feet: [
      ['Jug, foot chip', STRENGTH.foot, STRENGTH.footSide, STRENGTH.footSide],
      ['Edge', STRENGTH.foot, EDGE.foot.across, EDGE.foot.back],
      ['Sloper, sloping chip', STRENGTH.foot, STRENGTH.footSide * SLICK.foot, STRENGTH.footSide * SLICK.foot],
      ['Sloping edge', STRENGTH.foot, EDGE.foot.across * SLICK.foot, EDGE.foot.back * SLICK.foot],
    ].map(([name, down, side, back]) => [name, STRENGTH.foot / down, STRENGTH.footSide / side, STRENGTH.footSide / back]),
  };

  global.ChalkStrain = { LEVELS, GREEN, STEADY, FULL, HALF, TIRE_MOST, RECOVER, ANGLES, HARDER, anglesOf, colour, tireRate, evaluate, evaluatePose, advise };
})(window);
