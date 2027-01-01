/* Chalk — the bot's head: which limb goes where, and where the hips should be for it, by the game's own strain model.
 * A stance is what each limb is on, in the order of LIMB_KEYS: the index of a hold, FREE, or a spot on the mat (see floor).
 */
(function (global) {
  'use strict';

  const FREE = -1;
  const MAT = -10; // from here down are the spots on the mat
  const LEANS = [-0.7, -0.35, 0.35, 0.7]; // what it asks of the wheel, in rad as the tilt of the body
  const hypot = Math.hypot;

  // holds: those the bot may use. opt, all of it optional:
  //   grid      how finely hips are tried (m)            reach, slack  part of the full reach it moves and stands with
  //   natural   climbs like a person: feet on, no folded or overstretched limbs; and nw, how much it cares about that
  //   still     how much it minds swinging its hips to the side
  //   loose     what it costs to break those habits, when they get it nowhere; nofeet allows hanging from the hands
  //   dear      how many times more those habits cost, so that it breaks them no more than it must
  //   swap      one hand may take the hold the other is on                 down   it is climbing down
  //   leaning   it may turn the wheel for any move (RULES.md C11). It finds more, and takes three times as long
  function planner(holds, opt = {}) {
    const P = global.ChalkPhysics;
    const { evaluatePose } = global.ChalkStrain;
    const { spotsOf, gripAt, shared } = global.ChalkHolds;
    const { LIMB_KEYS: KEYS, LIMB_META: META, CONFIG } = P;
    const GRID = opt.grid || 0.06;
    const REACH = opt.reach || 0.985;
    const SLACK = opt.slack || 0.995;
    const HUMAN = opt.natural ? opt.nw ?? 1 : 0;
    const LOOSE = opt.loose || 0;
    const FUSS = opt.fuss ?? 0.35;     // what any move costs, so it does not fidget
    const STAY = opt.stay || 1.3;      // how long it takes to make a move (s)...
    const TRAVEL = opt.travel || 1;    // ...and to move the hips
    const COARSE = 2;                  // leaning, the hips are only tried at one place in so many each way
    const LEANING = 2;                             // what it costs to turn the wheel, so that it only does when it is worth it...
    const UPRIGHT = 0.15;              // ...and to tap it, to stand by itself again
    const shortest = { true: P.minLimbDist(true), false: P.minLimbDist(false) };
    const isArm = (i) => i < 2;
    const onMat = (h) => h <= MAT;
    const noHands = (st) => st[0] === FREE && st[1] === FREE;
    const pack = (st) => st.join();
    const put = (st, i, h) => st.map((v, j) => (j === i ? h : v));

    const spotsOnMat = [];
    function floor(x) {
      let i = spotsOnMat.findIndex((v) => Math.abs(v - x) < 0.03);
      if (i < 0) i = spotsOnMat.push(x) - 1;
      return MAT - i;
    }

    // The spot limb i takes on a hold. Of a big one, that on its own side. Of a two-way edge, the lip that suits it:
    // a hand pulls down and in, and a foot pushes down and out
    function spotOf(i, hold) {
      const { side } = META[KEYS[i]];
      const suits = ({ x, y, turn }) => {
        const a = turn * Math.PI / 180;
        return Math.cos(a) + (isArm(i) ? -0.5 : 0.5) * side * Math.sin(a) + ((x - hold.x) * side + (y - hold.y) * side * 0.01) * 0.01;
      };
      return spotsOf(hold, isArm(i) ? 'hand' : 'foot').sort((a, b) => suits(b) - suits(a))[0];
    }
    const spotsOn = holds.map((hold) => KEYS.map((_, i) => spotOf(i, hold)));

    // Where limb i is when it is on h
    const pos = (i, h) => (onMat(h) ? { x: spotsOnMat[MAT - h], y: 0 } : spotsOn[h][i]);

    // The body in a stance with the hips at (x, y), and the wheel at `lean` or, if null, as it is by itself
    // hardest: how hard its worst limb works without leaning, if known
    function build(st, x, y, lean = null, hardest = null) {
      const at = st.map((h, i) => (h === FREE ? null : pos(i, h)));
      const hand = (i) => (at[i] ? at[i].y : y - 0.03);
      const foot = (i, side) => (at[i] ? at[i].x : x + side * 0.17);
      const natural = P.clamp((hand(1) - hand(0)) * 0.14 + ((foot(2, -1) + foot(3, 1)) / 2 - x) * 0.22, -0.26, 0.26);
      if (lean === null || noHands(st)) return bodyAt(st, at, x, y, natural);
      return bodyAt(st, at, x, y, P.leanTowards(natural, lean, hardest ?? worstOf(poseOf(st, x, y, bodyAt(st, at, x, y, natural)))));
    }
    const worstOf = (pose) => Math.max(...KEYS.map((k) => pose.tensions[k]));
    const poseOf = (st, x, y, body) => evaluatePose(x, y, body.tilt, body.limbs, !noHands(st));
    function bodyAt(st, at, x, y, tilt) {
      const { anchors } = P.getBodyAnchors(x, y, tilt);
      const limbs = {};
      KEYS.forEach((k, i) => {
        const h = st[i];
        limbs[k] = at[i]
          ? { x: at[i].x, y: at[i].y, holdId: h >= 0 ? `b${h}` : null, onFloor: onMat(h), grip: h >= 0 ? gripAt(holds[h], at[i].turn) : null }
          : {
            x: anchors[k].x + META[k].side * (isArm(i) ? 0.15 : 0.06),
            y: Math.max(0.02, anchors[k].y - (isArm(i) ? 0.5 : 0.68)),
            holdId: null, onFloor: false, grip: null,
          };
      });
      return { limbs, tilt, anchors };
    }

    const fits = (st, body, y) => st.every((h, i) => {
      if (h === FREE) return true;
      const k = KEYS[i];
      const d = hypot(body.limbs[k].x - body.anchors[k].x, body.limbs[k].y - body.anchors[k].y);
      return d <= META[k].fullReach * SLACK && d >= shortest[isArm(i)] * 0.98 &&
        (isArm(i) || body.limbs[k].y <= y + CONFIG.footMaxAboveHip - 0.01);
    });

    // What a pose costs per second
    // An arm asked for more than all it has gives way, unless it is long already (RULES.md E19)
    const sinking = (st, body, pose) => {
      const arms = [0, 1].filter((i) => st[i] >= 0);
      if (!arms.length || st.some(onMat)) return 0;
      const over = Math.max(...arms.map((i) => pose.strain[KEYS[i]])) - 1;
      if (over <= 0) return 0;
      const room = Math.min(...arms.map((i) => META[KEYS[i]].fullReach * 0.98 -
        hypot(body.limbs[KEYS[i]].x - body.anchors[KEYS[i]].x, body.limbs[KEYS[i]].y - body.anchors[KEYS[i]].y)));
      return room > 0.05 ? 2 + over * 12 : 0;
    };
    const costOf = (pose) => KEYS.reduce((c, k) => c + (pose.tire[k] > 0 ? pose.tire[k] * 9 + pose.tire[k] ** 2 * 50 : 0),
      0.3 + pose.coreDrain * (opt.eff ?? 0.3));

    // How unlike a climber it looks: folded or overstretched limbs, high feet, limbs on the wrong side
    function odd(st, anchors, x, y) {
      let c = 0;
      const feet = [];
      st.forEach((h, i) => {
        if (h === FREE) return;
        const p = pos(i, h);
        const a = anchors[KEYS[i]];
        const { side, fullReach } = META[KEYS[i]];
        const d = hypot(p.x - a.x, p.y - a.y) / fullReach;
        c += Math.max(0, -(p.x - x) * side - 0.03) * 5 + Math.max(0, d - 0.92) * 14;
        if (isArm(i)) c += Math.max(0, 0.5 - d) * 5 + Math.max(0, a.y - 0.08 - p.y) * 5;
        else {
          feet.push(p.x);
          if (p.y > 0) c += Math.max(0, p.y - (y - 0.38)) * (st[0] >= 0 && st[1] >= 0 ? 3 : 6) + Math.max(0, 0.55 - d) * 4;
        }
      });
      if (feet.length) {
        const middle = (Math.min(...feet) + Math.max(...feet)) / 2;
        c += Math.max(0, Math.abs(x - middle) - 0.06) * (feet.length > 1 ? 5 : 2.5);
      }
      return c * HUMAN;
    }

    // Every place the hips can be in a stance, also leaning, with what it costs per second to be there
    const known = new Map();
    function spots(st) {
      const key = pack(st);
      let list = known.get(key);
      if (list) return list;
      list = [];
      known.set(key, list);
      const ground = noHands(st);
      if (ground && !(onMat(st[2]) && onMat(st[3]))) return list; // only the mat holds you with no hand on
      let [x0, x1, y0, y1] = [-1e9, 1e9, CONFIG.minPelvisY, ground ? 0.785 : 1e9];
      st.forEach((h, i) => {
        if (h === FREE) return;
        const p = pos(i, h);
        const wide = META[KEYS[i]].fullReach + (isArm(i) ? 0.32 : 0.13);
        x0 = Math.max(x0, p.x - wide);
        x1 = Math.min(x1, p.x + wide);
        y0 = Math.max(y0, p.y - (isArm(i) ? 1.08 : 0.1));
        y1 = Math.min(y1, p.y + (isArm(i) ? 0.2 : 0.83));
      });
      for (let row = Math.ceil(y0 / GRID); row * GRID <= y1; row++) {
        for (let col = Math.ceil(x0 / GRID); col * GRID <= x1; col++) {
          const [x, y] = [col * GRID, row * GRID];
          const coarse = opt.leaning && !ground && row % COARSE === 0 && col % COARSE === 0;
          let hardest = null;
          for (const lean of coarse ? [null, ...LEANS] : [null]) {
            const body = build(st, x, y, lean, hardest);
            if (!fits(st, body, y)) continue;
            const pose = poseOf(st, x, y, body);
            if (lean === null) hardest = worstOf(pose);
            list.push({ x, y, lean, col, row, anchors: body.anchors, cost: costOf(pose) + sinking(st, body, pose), tire: KEYS.map((k) => pose.tire[k]) });
          }
        }
      }
      if (!opt.natural || ground) return list;
      // A thumb is not exact, so a good spot has good ones around it
      const raw = new Map(list.map((s) => [`${s.col},${s.row},${s.lean}`, s.cost]));
      for (const s of list) {
        const own = s.cost;
        const step = s.lean === null ? 1 : COARSE;
        const around = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => raw.get(`${s.col + dx * step},${s.row + dy * step},${s.lean}`) ?? own + 1.5);
        s.cost = 0.4 * own + 0.3 * (around.reduce((a, b) => a + b) / 4) + 0.3 * Math.max(own, ...around) +
          odd(st, s.anchors, s.x, s.y);
      }
      return list;
    }

    // Just where the hips are, as one of those places. null if the stance cannot be held from there
    const stood = new Map();
    function standing(st, { x, y, lean = null }) {
      if (noHands(st)) return null;
      const key = `${pack(st)}|${x.toFixed(2)}|${y.toFixed(2)}|${lean?.toFixed(1)}`;
      if (!stood.has(key)) stood.set(key, standAt(st, x, y, lean));
      return stood.get(key);
    }
    function standAt(st, x, y, lean) {
      const body = build(st, x, y, lean);
      if (!fits(st, body, y)) return null;
      const pose = poseOf(st, x, y, body);
      return { x, y, lean, anchors: body.anchors, tire: KEYS.map((k) => pose.tire[k]), cost: costOf(pose) + sinking(st, body, pose) + odd(st, body.anchors, x, y) + 0.1 };
    }

    // Turning the wheel from one lean to another
    const turning = (from = null, to = null) => (to === from || (to !== null && from !== null && Math.abs(to - from) < 0.15) ? 0 : to === null ? UPRIGHT : LEANING);

    // The best of them, not too far from where the hips are
    function best(st, near) {
      let found = null;
      for (const s of spots(st)) {
        const score = s.cost + (near ? hypot(s.x - near.x, s.y - near.y) * 0.3 : 0) + turning(near?.lean, s.lean);
        if (!found || score < found.score) found = { ...s, score };
      }
      return found;
    }

    function crossed(st) {
      const x = (i) => (st[i] === FREE ? null : pos(i, st[i]).x);
      const over = (l, r) => x(l) !== null && x(r) !== null && x(l) > x(r) + 0.08;
      return (over(0, 1) ? 1.2 : 0) + (over(2, 3) ? 1.2 : 0);
    }

    // What it costs per second to be at a place on the way, also one that is not on the grid
    const passing = new Map();
    function costAt(st, x, y, lean) {
      const key = `${pack(st)}|${Math.round(x * 25)}|${Math.round(y * 25)}|${lean?.toFixed(1)}`;
      let c = passing.get(key);
      if (c === undefined) {
        const body = build(st, x, y, lean);
        const ground = noHands(st);
        const pose = poseOf(st, x, y, body);
        c = costOf(pose) + sinking(st, body, pose) + (fits(st, body, y) ? 0 : 1);
        if (!ground) c += odd(st, body.anchors, x, y);
        passing.set(key, c);
      }
      return c;
    }

    // The best way to bring limb i to hold h, with the hips now at `here`. `far`: it has to let go before it gets there
    function move(st, i, h, here) {
      const k = KEYS[i];
      const { fullReach } = META[k];
      const lifted = put(st, i, FREE);
      const next = put(st, i, h);
      const to = pos(i, h);
      const from = st[i] === FREE ? null : pos(i, st[i]);
      const top = [];
      const stay = HUMAN ? standing(lifted, here) : null; // a person reaches from where they are, if they can
      for (const s of stay ? [stay, ...spots(lifted)] : spots(lifted)) {
        const a = s.anchors[k];
        const d = hypot(to.x - a.x, to.y - a.y);
        if (d > fullReach * REACH || d < shortest[isArm(i)]) continue;
        if (!isArm(i) && to.y > s.y + CONFIG.footMaxAboveHip - 0.02) continue;
        const far = Boolean(from) && hypot(from.x - a.x, from.y - a.y) > fullReach * 1.02;
        const travel = hypot(s.x - here.x, s.y - here.y);
        let c = s.cost * (STAY + (far ? opt.far ?? 2 : 0)) + travel * 1.2 + (far ? 0.6 : 0) + turning(here.lean, s.lean);
        c += HUMAN * (Math.abs(s.x - here.x) * 2 * (opt.still || 1) + (travel > 0.04 ? 0.5 : 0)); // swinging about, or shuffling
        // A high step, unless both hands hold you well
        const held = st[0] >= 0 && st[1] >= 0 && s.tire[0] < 0.03 && s.tire[1] < 0.03;
        if (!isArm(i)) c += HUMAN * Math.max(0, to.y - (s.y - (held ? 0.12 : 0.36))) * (held ? 12 : 24);
        else if (!noHands(st)) c += HUMAN * Math.max(0, s.y + 0.62 - to.y) * 8; // a low hand
        if (top.length < 5 || c < top[top.length - 1].c) {
          top.push({ c, s, far, travel });
          top.sort((a1, b) => a1.c - b.c);
          top.length = Math.min(top.length, 5);
        }
      }
      let found = null;
      for (const { c, s, far, travel } of top) {
        const time = TRAVEL * (0.35 + 0.8 * travel);
        const cost = c + time * (costAt(st, (here.x + s.x) / 2, (here.y + s.y) / 2, s.lean) + costAt(st, s.x, s.y, s.lean)) / 2 +
          TRAVEL * 0.3 * costAt(next, s.x, s.y, s.lean);
        if (!found || cost < found.cost) found = { i, k, h, x: s.x, y: s.y, lean: s.lean, far, tire: s.tire, next, cost };
      }
      if (!found) return null;
      found.cost += FUSS + (isArm(i) && lifted[2] === FREE && lifted[3] === FREE ? (opt.campus || 8) * (opt.dear || 1) : 0);
      return found;
    }

    const canTake = (st, i, h, letting = -1) => h !== st[i] && !(isArm(i) && (holds[h].kind === 'chip' || (holds[h].light === 'foot' && !opt.down))) &&
      st.filter((v, j) => j !== i && j !== letting && v === h).length < (shared(holds[h]) ? 2 : 1);

    // Whether a person would move limb i from here: hands with both feet on, feet with both hands on
    function habit(st, i) {
      const on = (j) => st[j] !== FREE;
      const settled = isArm(i) ? on(2) && on(3) : st[0] >= 0 && st[1] >= 0;
      if (!settled && !(LOOSE && isArm(i) && (on(2) || on(3) || opt.nofeet))) return false;
      return !isArm(i) || (onMat(st[2]) && onMat(st[3])) || st[1 - i] >= 0;
    }

    function moves(st, here) {
      const out = [];
      const hung = st[0] >= 0 && st[1] >= 0;
      for (let i = 0; i < 4; i++) {
        if (opt.natural && !habit(st, i)) continue;
        if (!isArm(i) && noHands(st)) continue;
        const from = st[i] >= 0 ? holds[st[i]].y : 0;
        for (let h = 0; h < holds.length; h++) {
          if (!canTake(st, i, h)) continue;
          if (!opt.down && !isArm(i) && st[i] >= 0 && holds[h].y < from - 0.6) continue;
          const m = move(st, i, h, here);
          if (!m) continue;
          if (opt.natural) {
            if (m.far && isArm(i)) {
              if (!LOOSE) continue;
              m.cost += 2;
            }
            if (holds[h].y < from && !opt.down) m.cost += 3;
            m.cost += Math.max(0, holds[h].y - from - 0.75) * 6;
            if (isArm(i) && (st[2] === FREE || st[3] === FREE)) m.cost += LOOSE * (opt.dear || 1);
            if (isArm(i) && noHands(st)) m.cost += Math.max(0, m.y + 0.62 - holds[h].y) * 8;
          }
          m.cost += crossed(m.next);
          out.push(m);
        }
        // A foot may also just let go
        const dangle = !opt.natural || (LOOSE && hung && (opt.nofeet || st[5 - i] !== FREE));
        if (!isArm(i) && st[i] !== FREE && !noHands(st) && dangle) {
          const next = put(st, i, FREE);
          const s = best(next, here);
          if (s) out.push({ i, k: KEYS[i], h: FREE, x: here.x, y: here.y, lean: here.lean, next, cost: (opt.natural ? 1.5 * (opt.dear || 1) : 0.5) + s.cost * 0.4, drop: true });
        }
      }
      if (opt.swap) {
        for (const i of [0, 1]) {
          const h = st[1 - i];
          if (h < 0 || shared(holds[h]) || (st[2] === FREE && st[3] === FREE)) continue;
          const m = move(st, i, h, here);
          if (!m) continue;
          m.next = put(m.next, 1 - i, FREE);
          m.cost += costAt(m.next, m.x, m.y, m.lean) * 0.5 + 1;
          out.push(m);
        }
      }
      if (opt.natural && hung) out.push(...surges(st, here));
      return out;
    }

    // One body drag that does several things: a posed hand i (or none) arrives at hold h, and the foot j that is left
    // behind peels off, dangles along and plants on f when the finger lifts
    function surges(st, here) {
      const out = [];
      for (const j of [2, 3]) {
        const foot = KEYS[j];
        const other = st[5 - j];
        if (st[j] === FREE || other === FREE) continue;
        const was = pos(j, st[j]);
        for (const i of [-1, 0, 1]) {
          const lifted = st.map((v, n) => (n === i || n === j ? FREE : v));
          for (const h of i < 0 ? [FREE] : holds.keys()) {
            let hand = null;
            if (i >= 0) {
              if (!canTake(st, i, h, j) || holds[h].y < holds[st[i]].y + 0.1) continue;
              hand = pos(i, h);
            }
            let found = null;
            for (const s of spots(lifted)) {
              const a = s.anchors[foot];
              if (hypot(was.x - a.x, was.y - a.y) < META[foot].fullReach * 1.2) continue; // it would not peel off
              if (hand) {
                const b = s.anchors[KEYS[i]];
                const d = hypot(hand.x - b.x, hand.y - b.y) / META[KEYS[i]].fullReach;
                if (d > 0.93 || d < 0.4) continue;
              }
              const hangs = { x: a.x + META[foot].side * 0.06, y: Math.max(0.02, a.y - 0.68) };
              let f = -1;
              let gap = 0.2;
              holds.forEach((v, n) => {
                const spot = pos(j, n);
                const d = hypot(spot.x - hangs.x, spot.y - hangs.y);
                if (d < gap) [gap, f] = [d, n];
              });
              if (f < 0 || f === st[j] || f === other) continue;
              if (!shared(holds[f]) && (f === h || (st.includes(f) && !(i >= 0 && f === st[i])))) continue;
              const c = s.cost * 1.1 + hypot(s.x - here.x, s.y - here.y) * 0.8 + gap * 3 + Math.max(0, Math.max(...s.tire) - 0.04) * 60 + turning(here.lean, s.lean);
              if (!found || c < found.c) found = { c, s, f };
            }
            if (!found) continue;
            const { s, f } = found;
            const next = st.map((v, n) => (n === j ? f : n === i ? h : v));
            out.push({
              surge: true, i, h, j, f, k: i >= 0 ? KEYS[i] : foot, x: s.x, y: s.y, lean: s.lean, next, tire: s.tire,
              cost: found.c + costAt(next, s.x, s.y, s.lean) * 0.6 + FUSS * (i >= 0 ? 1.3 : 0.6) + crossed(next),
            });
          }
        }
      }
      return out;
    }

    // The cheapest moves from a stance to one that is a goal: { steps }, or null if there are none.
    // With so many holds that it runs out of patience, the steps go as far as it got.
    // fall(x, y) is how far you would drop from there (m): on rope, what is hard gets dearer the further that is
    // tired: how tired each limb is now. It then works out how tired they get, and keeps clear of what would wear one out
    // topY is where the hands are heading, up or down, or `toward` a place to any side; avoid makes moves that went wrong dearer
    function plan(st0, here, { goal, topY, toward = null, max = 700, avoid = new Map(), weight = 3, down = false, fall = null, tired = null }) {
      const height = (h) => (h >= 0 ? holds[h].y : 0.9);
      const away = (h) => (h >= 0 ? hypot(holds[h].x - toward.x, holds[h].y - toward.y) : hypot(here.x - toward.x, 0.9 - toward.y));
      const left = (st) => weight * Math.max(0, toward ? away(st[0]) + away(st[1]) - 0.5 : (down ? -1 : 1) * (topY * 2 - height(st[0]) - height(st[1])) - 0.5);
      const open = heap();
      open.push({ st: st0, here, spent: 0, f: left(st0), step: null, tired, worst: 0 });
      const seen = new Set();
      const stepsTo = (e) => (e.step ? [...stepsTo(e.before), e.step] : []);
      let closest = null;
      for (let e = open.pop(); e; e = open.pop()) {
        if (seen.size >= max) {
          const gain = left(st0) - closest.left;
          return gain > weight * 0.2 ? { steps: stepsTo(closest.e), worst: closest.e.worst } : null;
        }
        const key = pack(e.st);
        if (seen.has(key)) continue;
        seen.add(key);
        if (goal(e.st)) return { steps: stepsTo(e), worst: e.worst };
        const settled = e.st.every((h) => h !== FREE);
        if (!closest || (settled && left(e.st) < closest.left)) closest = { e, left: left(e.st) };
        for (const m of moves(e.st, e.here)) {
          const to = pack(m.next);
          if (seen.has(to)) continue;
          const drop = fall ? Math.max(0, fall(m.x, m.y) - 1.2) : 0;
          const risk = drop * (0.25 + Math.max(0, ...(m.tire || [])) * 14);
          let [after, worn, worst] = [null, 0, e.worst];
          if (e.tired) {
            const time = 1.5 + 0.8 * hypot(m.x - e.here.x, m.y - e.here.y);
            after = e.tired.map((t, i) => Math.min(1.2, Math.max(0, t + (m.tire ? m.tire[i] : 0) * time)));
            const most = Math.max(...after);
            worst = Math.max(worst, most);
            worn = Math.max(0, most - 0.55) * 25;
          }
          const spent = e.spent + m.cost + risk + worn + (avoid.get(`${key}>${to}`) || 0);
          open.push({ st: m.next, here: { x: m.x, y: m.y, lean: m.lean }, spent, f: spent + left(m.next), step: { ...m, from: e.st }, before: e, tired: after, worst });
        }
      }
      return null;
    }

    return { natural: Boolean(opt.natural), plan, move, spots, best, build, pos, floor };
  }

  // Takes out the entry with the smallest f first
  function heap() {
    const a = [];
    const swap = (i, j) => { [a[i], a[j]] = [a[j], a[i]]; };
    return {
      push(e) {
        let i = a.push(e) - 1;
        for (let up = (i - 1) >> 1; i && a[up].f > a[i].f; up = (i - 1) >> 1) {
          swap(i, up);
          i = up;
        }
      },
      pop() {
        if (a.length < 2) return a.pop();
        const first = a[0];
        a[0] = a.pop();
        for (let i = 0; ;) {
          let c = 2 * i + 1;
          if (c + 1 < a.length && a[c + 1].f < a[c].f) c++;
          if (c >= a.length || a[c].f >= a[i].f) return first;
          swap(i, c);
          i = c;
        }
      },
    };
  }

  global.ChalkBotPlan = { planner, FREE, MAT };
})(typeof window === 'undefined' ? globalThis : window);
