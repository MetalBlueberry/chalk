/* Chalk — the bot's hands: climbs a route of the wall in the real game, with real drags on the control pad.
 * It follows the moves of plan.js, and plans again whenever something did not go as planned.
 */
(function (global) {
  'use strict';

  const hypot = Math.hypot;
  const TOO_LONG = 480; // seconds of climbing after which it is not getting anywhere

  // The same seed makes the same attempt
  function dice(seed) {
    let s = seed | 0;
    return () => {
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  class Off extends Error {} // the attempt is over

  // One attempt at the route that ends at `end` (one of ChalkLevel.ends). page: from page.js. manner:
  //   seed, plans (options of plan.js, from how a person climbs to anything goes: the next only when one sees no way), weight (how greedy the plan is), colour (only the holds of the route's colour),
  //   leans (it looks for a way that leans as soon as the usual one is hard or there is none. Else only before it gives up),
  //   aside (how far from the usual spot it starts, m), tempo and calm (how slowly it thinks and moves)
  // Gives { ok, time, effort, slips, height, why, climb }; the climb of a failed attempt ends where it came off
  function climb(page, end, manner = {}, late = () => false) {
    const { seed = 1, plans = [{}], weight = 3, colour = true, aside = 0, tempo = 1.3, calm = 1.2, leans = false } = manner;
    const REST_AT = 0.42;
    const CHALK_AT = 0.7;
    const { ChalkGame, ChalkPhysics, ChalkClimbs, ChalkBotPlan } = global;
    const { LIMB_KEYS: KEYS, LIMB_META: META, CONFIG } = ChalkPhysics;
    const { FREE, MAT, planner } = ChalkBotPlan;
    const { practice, level } = ChalkGame;
    const { beside } = global.ChalkLevel;
    const { spotsOf, shared } = global.ChalkHolds;
    const now = () => page.state;
    const limb = (i) => now().limbs[KEYS[i]];
    const arms = [0, 1];

    const random = dice(seed);
    global.Math.random = dice(seed + 99); // the game's own chances
    const off = (size) => size * Math.sqrt(-2 * Math.log(random() + 1e-9)) * Math.cos(2 * Math.PI * random()); // a thumb is not exact

    const anchor = level.anchors.findIndex((a) => beside(end, a));
    const belay = level.belays.findIndex((b) => beside(end, b));
    const rope = level.rope && anchor >= 0;
    const boulder = !rope && belay < 0;
    const bolts = rope ? lineOf(level.anchors[anchor]) : [];
    const from = bolts.length ? bolts[0].x : end.x; // where the route starts, if no tape says so: under its first quickdraw

    // The quickdraws of this route, in the order they come. However it winds, each is the nearest to the one after it, so
    // they are followed down from the anchor, until the only ones left are those of the routes beside it
    function lineOf(last) {
      const left = level.bolts.map((b, i) => ({ ...b, i }));
      const line = [];
      for (let at = last; left.length;) {
        const far = (b) => hypot(b.x - at.x, b.y - at.y) + Math.max(0, b.y - at.y);
        left.sort((a, b) => far(a) - far(b));
        if (far(left[0]) > 2.6 || (at.y < 2.7 && left[0].y > at.y - 0.3)) break;
        at = left.shift();
        line.unshift(at);
      }
      return line;
    }

    const everyHold = level.holds.map((h, i) => ({ ...h, i, id: `b${i}`, spots: { hand: spotsOf(h, 'hand'), foot: spotsOf(h, 'foot') } }));
    const inRoute = everyHold.filter((h) => h.light !== 'off'); // on the light board, only what is lit
    let holds = colour && end.color ? inRoute.filter((h) => h.color === end.color) : inRoute;
    let stage = 0; // which of its plans it is on
    const brains = [];
    // Each plan has a second one that may also lean
    const use = (n, leaning = false) => { brain = brains[leaning ? n + plans.length : n] ||= planner(holds, leaning ? { ...plans[n], leaning } : plans[n]); };
    let brain = null;
    use(0);
    const topY = end.kind === 'anchor' ? end.y - 0.6 : end.y;
    const top = holds.findIndex((h) => h.x === end.x && h.y === end.y);

    // -------------------------------------------------------------------------
    // Fingers
    // -------------------------------------------------------------------------
    let clock = 0;
    const tick = () => {
      page.tick();
      clock += page.STEP;
    };
    const stay = () => {
      if (now().mode !== 'playing') throw new Off('fell');
      if (rope && now().rope.length !== null && !now().done) throw new Off('fell onto the rope');
      if (clock > TOO_LONG || late()) throw new Off('too long');
    };
    function pause(seconds, until = () => false) {
      for (let t = 0; t < seconds && now().mode === 'playing' && !until(); t += page.STEP) tick();
    }
    const think = (least = 0.12, most = 0.35) => {
      pause((least + random() * (most - least)) * tempo);
      stay();
    };
    const middle = () => [page.view.centerX, page.view.centerY];
    function slide(from, to, seconds) {
      for (let t = page.STEP; t < seconds; t += page.STEP) {
        const u = t / seconds;
        const e = u * u * u * (10 - 15 * u + 6 * u * u);
        page.move(from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e);
        tick();
      }
      page.move(...to);
      tick();
    }

    // Drags the body control until the hips are at (x, y), more or less. peel: a foot should come off on the way
    function body(x, y, { err = 0.02, peel = null } = {}) {
      x += off(err);
      y += off(err);
      let dx = x - now().pelvisX;
      let dy = y - now().pelvisY;
      const far = hypot(dx, dy);
      if (far < 0.03) return;
      const aim = [dx, dy];
      const c = middle();
      const finger = () => {
        const p = practice.bodyPixels(dx, dy);
        return [c[0] + p.x, c[1] - p.y];
      };
      page.down(...c);
      let at = finger();
      slide(c, at, (0.2 + 0.42 * far) * calm);
      pause(0.06);
      for (let n = 0; n < 3 && now().mode === 'playing'; n++) { // not there yet: a little more
        if (peel !== null && limb(peel).holdId === null) { // the foot held it back until it came off: no pulling past the place
          [dx, dy] = aim;
          const back = finger();
          slide(at, back, 0.1);
          at = back;
          break;
        }
        const ex = x - now().pelvisX;
        const ey = y - now().pelvisY;
        const straining = !now().isOnFloor && KEYS.some((k, i) => i !== peel && limb(i).pullStrain > 0.25);
        if (hypot(ex, ey) < 0.045 || straining) break;
        dx += ex;
        dy += ey;
        const next = finger();
        slide(at, next, 0.12);
        at = next;
        pause(0.08);
      }
      if (peel !== null) pause(0.3);
      page.up(...at);
      tick();
      stay();
    }

    // Turns the wheel until it asks for `lean` (RULES.md C11), or with a tap lets the body lean by itself again
    function leanTo(lean = null) {
      const asked = now().lean;
      if (lean === asked || (lean !== null && asked !== null && Math.abs(lean - asked) < 0.08)) return;
      const c = middle();
      const rim = (page.view.centerRadius + page.view.wheelRadius) / 2;
      let at = -Math.PI / 2 - now().tilt + off(0.15); // where its dot is, more or less
      const finger = (angle) => [c[0] + Math.cos(angle) * rim, c[1] + Math.sin(angle) * rim];
      page.down(...finger(at));
      if (lean === null) pause(0.08);
      else {
        const to = lean + off(0.03);
        for (let n = 0; n < 90 && (now().lean === null || Math.abs(now().lean - to) > 0.02); n++) {
          const left = (now().lean ?? now().tilt) - to;
          at += Math.sign(left) * Math.min(0.09, Math.max(0.015, Math.abs(left) * 0.3)) / calm;
          page.move(...finger(at));
          tick();
        }
      }
      page.up(...finger(at));
      pause(0.3); // the body follows
      stay();
    }

    // The hips to one of the planner's places, leaning as it says
    function settle({ x, y, lean }, options) {
      leanTo(lean);
      body(x, y, options);
    }

    // Drags limb i to (x, y), and without lifting the finger on through `then`: [{ to, until, when }]
    function drag(i, x, y, { hold = 0.05, err = 0.02, then = [] } = {}) {
      const { side, isArm, fullReach } = META[KEYS[i]];
      const [cx, cy] = middle();
      const pad = [cx + side * 62, cy + (isArm ? -62 : 62)];
      const c = [pad[0] - side * 8, pad[1] + (isArm ? 8 : -8)]; // just enough to start the joystick
      page.down(...pad);
      slide(pad, c, 0.1);
      tick();
      const { aimStartX, aimStartY, originPx, originPy } = now().input;
      const scale = page.view.joystickRadius / (fullReach * 2.2);
      const finger = (p) => [originPx + (p.x - aimStartX) * scale, originPy - (p.y - aimStartY) * scale];
      let at = finger({ x: x + off(err), y: y + off(err) });
      slide(c, at, (0.18 + 0.2 * hypot(x - aimStartX, y - aimStartY)) * calm);
      pause(0.35, () => hypot(limb(i).x - now().input.aimTargetX, limb(i).y - now().input.aimTargetY) < 0.02);
      pause(hold);
      for (const leg of then) {
        if (now().mode !== 'playing' || (leg.when && !leg.when())) break;
        const next = finger(leg.to());
        slide(at, next, 0.45 * tempo);
        at = next;
        pause(1.3, leg.until);
        pause(0.08);
      }
      page.up(...at);
      tick();
      stay();
    }

    const press = (id) => page.get(id).fire('pointerdown');

    // -------------------------------------------------------------------------
    // Where it is
    // -------------------------------------------------------------------------
    const stance = () => KEYS.map((_, i) => (limb(i).onFloor ? brain.floor(limb(i).x)
      : limb(i).holdId === null ? FREE : holds.findIndex((h) => h.id === limb(i).holdId)));
    const same = (a, b) => a.join() === b.join();
    const here = () => ({ x: now().pelvisX, y: now().pelvisY, lean: now().lean });
    const hips = (k) => now().body.anchors[KEYS[k]];
    const tired = () => Math.max(...KEYS.map((_, i) => limb(i).fatigue));
    const sweat = () => Math.max(limb(0).sweat, limb(1).sweat);
    const lift = (st, i) => st.map((v, j) => (j === i ? FREE : v));
    let height = 0;

    // A hand that took the rope by accident on its way past the waist puts it back there, or it could grab nothing
    function putBack() {
      for (const i of arms) {
        for (let n = 0; n < 3 && rope && now().rope.carry === KEYS[i]; n++) {
          const waist = practice.harness();
          drag(i, waist.x, waist.y, { hold: 0.05 + n * 0.25, err: 0.01 });
        }
      }
    }

    // Brings limb i to hold h, with a few tries
    function grab(i, h, tries = 3) {
      const to = brain.pos(i, h);
      const reach = META[KEYS[i]].fullReach * 0.99;
      const last = () => i < 2 && !now().isOnFloor && limb(i).holdId !== null && limb(1 - i).holdId === null; // the only hand on
      for (let n = 0; n < tries && stance()[i] !== h && !last(); n++) {
        const a = hips(i);
        const d = hypot(to.x - a.x, to.y - a.y);
        if (n && d > reach) { // a touch closer first
          const u = (d - reach + 0.03) / d;
          body(now().pelvisX + (to.x - a.x) * u, now().pelvisY + (to.y - a.y) * u, { err: 0.008 });
        }
        drag(i, to.x, to.y);
      }
      return stance()[i] === h;
    }

    function chalkUp(i) {
      const bag = practice.chalkBag();
      drag(i, bag.x, bag.y, { hold: 0.95, err: 0.01 });
      pause(0.1);
    }
    const mayChalk = (i) => limb(i).chalk < CHALK_AT && (now().isOnFloor || limb(1 - i).holdId !== null) && KEYS.every((_, j) => j === i || limb(j).fatigue < 0.3);

    // Where limb i can hang beside the body, with the hips at p, and take no hold by accident
    const LOOSE = { arm: [[0.16, -0.42], [0.24, -0.36], [0.1, -0.5], [0.3, -0.2], [0.02, -0.4], [0.34, 0.05]], leg: [[0.06, -0.68], [0.16, -0.62], [-0.06, -0.66], [0.26, -0.55], [0.06, -0.5], [-0.16, -0.55]] };
    function airFor(i, p, [dx, dy] = [0, 0], target = -1) { // and then goes along by (dx, dy)
      const a = hips(i);
      const { side, isArm } = META[KEYS[i]];
      const [x, y] = [a.x + p.x - now().pelvisX, a.y + p.y - now().pelvisY];
      return LOOSE[isArm ? 'arm' : 'leg'].map(([ox, oy]) => ({ x: x + side * ox, y: y + oy }))
        .find((q) => q.y > 0.25 && clearOf(i, q.x, q.y, -1, 0.21) && clearOf(i, q.x + dx, q.y + dy, target, 0.21) && (!isArm || hypot(q.x - p.x, q.y - p.y) > 0.25));
    }

    // Moves the hips, and first takes a hand that hangs in the air out of the way of holds it is not meant to take
    function carry(m, options) {
      const [dx, dy] = [m.x - now().pelvisX, m.y - now().pelvisY];
      for (const i of arms) {
        if (limb(i).holdId !== null || limb(i).onFloor || (i === m.i && m.posed)) continue;
        if ([0.5, 1].every((u) => clearOf(i, limb(i).x + dx * u, limb(i).y + dy * u, i === m.i ? holds[m.h]?.i : -1, 0.3))) continue;
        const air = airFor(i, here(), [dx, dy], i === m.i ? holds[m.h]?.i : -1);
        if (air) drag(i, air.x, air.y, { hold: 0.02 });
      }
      settle(m, options);
    }

    // Lets a tired arm hang and shakes it out, if the other one and the feet can hold on without it
    function shakeOut(st, at) {
      for (const i of [...arms].sort((a, b) => limb(b).fatigue - limb(a).fatigue)) {
        if (limb(i).fatigue < at || st[1 - i] < 0 || limb(1 - i).fatigue > 0.5) continue;
        const back = brain.pos(i, st[i]);
        const [spot] = brain.spots(lift(st, i))
          .filter((s) => s.tire.every((t) => t < 0.004) && hypot(back.x - s.anchors[KEYS[i]].x, back.y - s.anchors[KEYS[i]].y) < META[KEYS[i]].fullReach * 0.96)
          .sort((a, b) => hypot(a.x - now().pelvisX, a.y - now().pelvisY) - hypot(b.x - now().pelvisX, b.y - now().pelvisY));
        if (!spot) continue;
        const air = airFor(i, spot);
        if (!air) continue;
        settle(spot, { err: 0.012 });
        drag(i, air.x, air.y, { hold: 0.02 });
        pause(12, () => limb(i).fatigue <= 0.05 || KEYS.some((_, j) => j !== i && limb(j).fatigue > 0.6));
        stay();
        grab(i, st[i]);
        return true;
      }
      return false;
    }

    // Tired: stay where everything recovers, if this stance has such a place
    let rested = ''; // where it has done so last, for once in a stance is enough
    function rest(st, at = REST_AT) {
      if (tired() < at || st[0] === FREE || st[1] === FREE || st.some((h) => h <= MAT) || rested === st.join()) return false;
      rested = st.join();
      const worn = KEYS.map((_, i) => i).filter((i) => limb(i).fatigue > at * 0.9);
      const relief = (s) => worn.reduce((sum, i) => sum + s.tire[i], 0);
      // Leaning only when it is that tired, and no other place will do
      const good = brain.spots(st)
        .filter((s) => worn.every((i) => s.tire[i] < -0.015) && s.tire.every((t) => t < 0.004))
        .sort((a, b) => relief(a) - relief(b));
      const spot = good.find((s) => s.lean === null) || (at >= REST_AT && good[0]);
      if (!spot) return shakeOut(st, at);
      settle(spot, { err: 0.012 });
      // Until it is fresh, or the place turns out to wear something down
      const begun = KEYS.map((_, i) => limb(i).fatigue);
      pause(30, () => tired() <= 0.05 || begun.some((was, i) => limb(i).fatigue > Math.max(0.1, was + 0.04)));
      stay();
      return true;
    }

    // Sweaty: chalk one hand and put it back on its hold
    function dryHands(st) {
      if (st[0] < 0 || st[1] < 0) return false;
      for (const i of arms) {
        if (limb(i).sweat <= 0.3) continue;
        const back = brain.pos(i, st[i]);
        const [spot] = brain.spots(lift(st, i))
          .filter((s) => hypot(back.x - s.anchors[KEYS[i]].x, back.y - s.anchors[KEYS[i]].y) < META[KEYS[i]].fullReach * 0.98)
          .sort((a, b) => a.cost - b.cost);
        const strain = spot && Math.max(...spot.tire);
        if (!spot || strain > 0.05 || strain * 2.6 + limb(1 - i).fatigue > 0.85) continue;
        settle(spot);
        chalkUp(i);
        drag(i, back.x, back.y);
        return true;
      }
      return false;
    }

    // -------------------------------------------------------------------------
    // Rope work
    // -------------------------------------------------------------------------
    const LAST = { anchor: true, x: rope ? level.anchors[anchor].x : end.x, y: rope ? level.anchors[anchor].y : end.y };
    const clipAt = (b) => (b.anchor ? practice.anchorSpot(anchor) : { x: b.x, y: b.y - CONFIG.drawLength });

    // How hard a place to clip a quickdraw from may be. It looks for a comfortable one first: both feet on, hips over them
    const EASY = { strain: 0.06 };
    const PLACES = [EASY, { strain: 0.12, awkward: true }, { strain: 0.17, awkward: true, oneFoot: true }];

    // The hand and hips to clip b with from a stance, or null. strain: how fast the tiredest limb wears down there
    function clipFrom(st, b, from = null, place = EASY) {
      const on = clipAt(b);
      let found = null;
      for (const i of arms) {
        if (st[1 - i] < 0 || (st[2] === FREE && st[3] === FREE)) continue;
        if (!b.anchor && !place.oneFoot && (st[2] === FREE || st[3] === FREE)) continue;
        const feet = [2, 3].filter((j) => st[j] !== FREE).map((j) => brain.pos(j, st[j]));
        if (!b.anchor && !place.awkward && feet[0].x > feet[1].x + 0.08) continue;
        const left = Math.min(...feet.map((p) => p.x)) - 0.08;
        const right = Math.max(...feet.map((p) => p.x)) + 0.08;
        const high = Math.max(...feet.map((p) => p.y));
        const k = KEYS[i];
        const { fullReach } = META[k];
        for (const s of brain.spots(lift(st, i))) {
          if (!b.anchor && !place.oneFoot && Math.abs(on.x - s.x) > 0.75) continue; // leaning out to it
          if (hypot(on.x - s.x, on.y - s.y) > 1.22 || on.y - s.y < 0.5) continue;
          const crouched = Math.max(0, high - s.y + 0.4);
          const leaning = Math.max(0, left - s.x, s.x - right);
          if (!b.anchor && !place.awkward && (crouched || leaning)) continue;
          const a = s.anchors[k];
          const d = hypot(on.x - a.x, on.y - a.y) / fullReach;
          if (d > 0.93 || d < 0.33) continue;
          if (!b.anchor && hypot(b.x - a.x, b.y - a.y) > fullReach * 0.96) continue; // the quickdraw goes on first
          const strain = Math.max(...s.tire);
          if (strain > (b.anchor ? 0.12 : place.strain)) continue;
          const cost = s.cost + (crouched + leaning) * 8 + Math.max(0, strain) * 40 + Math.max(0, d - 0.85) * 8 +
            (from ? hypot(s.x - from.x, s.y - from.y) * 1.5 : 0.3) + (st[2] === FREE || st[3] === FREE ? 8 : 0);
          if (!found || cost < found.cost) found = { cost, i, x: s.x, y: s.y, lean: s.lean, strain, tire: s.tire };
        }
      }
      return found;
    }

    function clip(b, spot) {
      const { i } = spot;
      const k = KEYS[i];
      const id = b.anchor ? 1000 + anchor : b.i;
      const clipped = () => now().clipped.includes(id);
      const toRope = { to: () => practice.harness(), until: () => now().rope.carry === k };
      const toClip = { when: () => now().rope.carry === k, to: () => clipAt(b), until: clipped };
      settle(spot, { err: 0.012 });
      think(0.1, 0.3);
      if (!b.anchor) {
        for (let n = 0; n < 3 && !now().draws[k]; n++) {
          const waist = practice.holster(k);
          drag(i, waist.x, waist.y, { hold: 0.62, err: 0.01 });
        }
        for (let n = 0; n < 3 && now().draws[k]; n++) {
          drag(i, b.x, b.y, { hold: 0.2, err: 0.015, then: [{ ...toRope, when: () => !now().draws[k] }, toClip] });
          if (!now().draws[k]) break;
          const a = hips(i);
          const d = hypot(b.x - a.x, b.y - a.y);
          const over = (d - META[k].fullReach * 0.97 + 0.03) / d;
          if (over > 0) body(now().pelvisX + (b.x - a.x) * over, now().pelvisY + (b.y - a.y) * over, { err: 0.008 });
        }
      }
      for (let n = 0; n < 3 && !clipped(); n++) {
        const carrying = now().rope.carry === k;
        const p = carrying ? clipAt(b) : practice.harness();
        drag(i, p.x, p.y, { hold: carrying ? 0.4 : 0.25, err: 0.01, then: carrying ? [] : [toClip] });
      }
      if (!clipped()) throw new Off('could not clip');
      putBack();
    }

    const waits = new Map(); // how often it has rested to clip each one
    // What the rope goes through next, the anchor at the end
    const upNext = () => bolts.find((b) => !b.skip && !now().clipped.includes(b.i)) || LAST;

    // How far down the rope would catch you, coming off with the hips at (x, y) (RULES.md RP9). With nothing clipped, to the mat
    function fallFrom(x, y) {
      const last = now().clipped.slice(-1)[0];
      if (last === undefined) return y - 0.72;
      if (last >= 1000) return 0;
      const clip = clipAt(level.bolts[last]);
      const waist = y + CONFIG.harnessRise;
      const low = clip.y - hypot(x - clip.x, waist - clip.y) - CONFIG.catchSlack;
      return Math.min(y - 0.72, waist - low) + (low - CONFIG.harnessRise < 0.8 ? 1 : 0); // it would not hold you in time
    }
    const LONG_FALL = 3.2; // m
    // May it go past b without clipping it? Only if it would not fall far before the one after that
    function maySkip(b) {
      if (b.anchor || !now().clipped.length) return false;
      const after = bolts.slice(bolts.indexOf(b) + 1).find((c) => !now().clipped.includes(c.i)) || LAST;
      const { x, y } = clipAt(after);
      return fallFrom(x, y - 0.6) < LONG_FALL;
    }
    const placeFor = (b) => PLACES[b.place || 0];
    const canClip = (st) => clipFrom(st, upNext(), null, placeFor(upNext())) !== null;

    // Clips the next one if it can from here. True if it did something
    function clipping(st) {
      const what = upNext();
      const at = clipFrom(st, what, here(), placeFor(what));
      if (!at) return false;
      const waited = waits.get(what) || 0;
      if (KEYS.some((_, j) => j !== at.i && Math.max(0, at.tire[j]) * 5.5 * (1 + sweat()) + limb(j).fatigue > 0.65) && waited < 3) {
        waits.set(what, waited + 1);
        rested = '';
        if (rest(st, 0.15)) return true;
        const sum = (s) => s.tire.reduce((a, c) => a + c);
        const [spot] = brain.spots(st).filter((s) => s.tire.every((t) => t < 0.002)).sort((a, c) => sum(a) - sum(c));
        if (spot) {
          settle(spot, { err: 0.012 });
          pause(3);
          stay();
          return true;
        }
      }
      think(0.15, 0.4);
      clip(what, at);
      return true;
    }

    // -------------------------------------------------------------------------
    // On the mat
    // -------------------------------------------------------------------------
    function clipIn() {
      const cord = practice.cordEnd(belay);
      // Hold the clip where no hold is close, so the hand does not take that instead
      let spot = null;
      for (let dx = -0.09; dx <= 0.09; dx += 0.01) {
        for (let dy = -0.09; dy <= 0.09; dy += 0.01) {
          const far = hypot(dx, dy);
          if (far > 0.09) continue;
          const [x, y] = [cord.x + dx, cord.y + dy];
          const v = Math.min(0.2, ...inRoute.flatMap((h) => h.spots.hand).map((h) => hypot(h.x - x, h.y - y))) - far / 4;
          if (!spot || v > spot.v) spot = { x, y, v };
        }
      }
      drag(1, spot.x, spot.y, { hold: 0.5, err: 0.01, then: [{ to: () => practice.harness(), until: () => now().hooked !== null }] });
      if (now().hooked === null) throw new Off('could not clip in');
    }

    function tieIn() {
      pause(6, () => now().belayer.here && Math.abs(now().belayer.x - now().pelvisX) < 1.1); // they walk in
      pause(0.8);
      const rightSide = now().belayer.x >= now().pelvisX;
      const offered = practice.ropeEnd();
      drag(rightSide ? 1 : 0, offered.x, offered.y, { hold: 0.4, err: 0.01, then: [{ to: () => practice.harness(), until: () => now().knot }] });
      if (!now().knot) throw new Off('could not take the rope');
      pause(0.4);
      const c = middle();
      const eight = (t) => [c[0] + 44 * Math.sin(4 * Math.PI * t) + off(1.2), c[1] - 62 * Math.cos(2 * Math.PI * t) + off(1.2)];
      page.down(...eight(0));
      for (let t = 0; t < 1; t += page.STEP / 1.7) {
        page.move(...eight(t));
        tick();
      }
      page.up(...eight(1));
      tick();
      if (!now().rope.secure) throw new Off('tied a bad knot');
    }

    function walkTo(x) {
      const c = middle();
      const gap = () => x - now().pelvisX;
      if (Math.abs(gap()) < 0.06) return;
      if (Math.abs(gap()) < 0.2) return body(x, now().pelvisY, { err: 0 });
      const side = Math.sign(gap());
      const to = [c[0] + side * 75, c[1]];
      page.down(...c);
      slide(c, to, 0.2);
      pause(5, () => side * gap() < 0.12);
      page.up(...to);
      pause(0.35);
    }

    const tape = startOf(holds, end);
    const mean = (list) => list.reduce((sum, h) => sum + h.x, 0) / list.length;
    const lowest = () => [...holds].sort((a, b) => (a.y + Math.abs(a.x - from) * 0.7) - (b.y + Math.abs(b.x - from) * 0.7)).slice(0, 3);

    // A map can have many boulders: the marks nearest to this finish, its own colour before others
    function startOf(all, finish) {
      const far = (h) => Math.abs(h.x - finish.x) + (h.color === finish.color ? 0 : 1);
      const [first, ...rest] = all.filter((h) => h.start).sort((a, b) => far(a) - far(b));
      if (!first || first.start === 2) return first ? [first] : [];
      const gap = (h) => hypot(h.x - first.x, h.y - first.y);
      const [partner] = rest.filter((h) => h.start === 1 && gap(h) < 2).sort((a, b) => gap(a) - gap(b));
      return partner ? [first, partner].sort((a, b) => a.x - b.x) : [first];
    }

    // A taped start: hands on the marks, then the feet leave the mat
    function pullOn() {
      const marks = tape.flatMap((h) => Array(h.start).fill(holds.indexOf(h))).slice(0, 2);
      const hands = marks.length === 2 ? marks : random() < 0.5 ? [marks[0], FREE] : [FREE, marks[0]];
      for (const i of random() < 0.5 ? [0, 1] : [1, 0]) {
        if (hands[i] === FREE) continue;
        const to = brain.pos(i, hands[i]);
        for (let n = 0; n < 5 && stance()[i] !== hands[i]; n++) {
          const a = hips(i);
          if (hypot(to.x - a.x, to.y - a.y) > META[KEYS[i]].fullReach * 0.97) {
            body(now().pelvisX + (to.x - a.x) * 0.3, Math.min(0.8, now().pelvisY + 0.05));
          }
          drag(i, to.x, to.y);
        }
        if (stance()[i] !== hands[i]) throw new Off('could not reach the start');
        think(0.2, 0.5);
      }
      const low = [...holds.keys()].filter((h) => holds[h].y < Math.min(...tape.map((q) => q.y)) - 0.2 && !hands.includes(h));
      const careful = planner(holds, { ...plans[0], nw: 1 }); // whatever comes later, it starts like anybody
      let start = null;
      for (const l of [...low, FREE]) {
        for (const r of [...low, FREE]) {
          if ((l === FREE && r === FREE) || (l === r && !shared(holds[l]))) continue;
          const st = [...hands, l, r];
          const spot = careful.best(st);
          const cost = spot && spot.score + (l === FREE || r === FREE ? 3 : 0);
          if (spot && (!start || cost < start.cost)) start = { st, spot, cost };
        }
      }
      if (!start) throw new Off('found no way to start');
      const feet = start.st[2] === FREE ? [3, 2] : [2, 3];
      for (const i of feet) {
        const h = start.st[i];
        for (let n = 0; n < 4 && (h === FREE ? limb(i).onFloor : stance()[i] !== h); n++) {
          const a = hips(i);
          if (h === FREE) drag(i, a.x + META[KEYS[i]].side * 0.05, Math.max(0.2, a.y - 0.42));
          else {
            const to = brain.pos(i, h);
            drag(i, to.x, to.y);
            if (stance()[i] !== h) body(now().pelvisX + (to.x - a.x) * 0.3, now().pelvisY + (n % 2 ? 0.06 : -0.04));
          }
        }
        if (i === feet[0]) {
          if (stance()[i] !== h) throw new Off('could not reach the start');
          settle(start.spot);
        }
      }
      if (!now().launch) throw new Off('could not pull on');
      think(0.4, 0.9);
    }

    // -------------------------------------------------------------------------
    // On the wall
    // -------------------------------------------------------------------------
    // Clear of every other hold, or the hand would take one on the way
    const clearOf = (i, x, y, target, gap) => inRoute.every((h) => h.i === target ||
      h.spots[i < 2 ? 'hand' : 'foot'].every((spot) => hypot(spot.x - x, spot.y - y) > gap));

    // Where to let a limb go into the air, on the way to a hold it cannot reach yet
    function halfway(i, to) {
      const l = limb(i);
      const a = hips(i);
      let found = null;
      for (let u = 0.15; u <= 1; u += 0.05) {
        for (const v of [-0.25, -0.12, 0, 0.12, 0.25]) {
          const x = l.x + (to.x - l.x) * u + v;
          const y = l.y + (to.y - l.y) * u - Math.abs(v) * 0.3;
          if (hypot(x - a.x, y - a.y) > META[KEYS[i]].fullReach * 0.95 || hypot(x - now().pelvisX, y - now().pelvisY) < 0.25) continue;
          const left = hypot(x - to.x, y - to.y);
          if ((!found || left < found.left) && clearOf(i, x, y, -1, 0.21)) found = { x, y, left };
        }
      }
      return found;
    }

    // Does one step of the plan. It may not work out: the caller looks at where that leaves us
    function doStep(m) {
      if (!now().isOnFloor) leanTo(m.lean);
      if (m.surge) {
        if (m.i >= 0) { // pose the hand so that the body brings it to its hold
          if (mayChalk(m.i)) chalkUp(m.i);
          const to = brain.pos(m.i, m.h);
          const then = brain.build(lift(lift(m.from, m.i), m.j), m.x, m.y, m.lean).anchors[m.k];
          const a = hips(m.i);
          drag(m.i, a.x + to.x - then.x, a.y + to.y - then.y);
          pause(0.08 + random() * 0.15);
        }
        return settle(m, { peel: m.j });
      }
      const a = hips(m.i);
      if (m.drop) {
        const air = !limb(m.i).onFloor && airFor(m.i, here());
        return air ? drag(m.i, air.x, air.y, { hold: 0.02 }) : drag(m.i, a.x + META[m.k].side * 0.06, a.y - 0.45);
      }
      const isArm = m.i < 2;
      const { fullReach } = META[m.k];
      const to = brain.pos(m.i, m.h);
      let posed = false;
      // A foot that has to come along stays on until the body takes it off, and then goes to its hold
      if (!isArm && m.far && !now().isOnFloor && limb(m.i).holdId !== null) {
        carry(m, { peel: m.i });
        if (stance()[m.i] === m.h) return undefined;
        pause(0.03 + random() * 0.1);
        return grab(m.i, m.h);
      }
      if (brain.natural && !now().isOnFloor) { // pose it in the air, then bring it to the hold with the body
        const then = brain.build(lift(m.from, m.i), m.x, m.y, m.lean).anchors[m.k];
        const x = a.x + to.x - then.x;
        const y = Math.max(0.05, a.y + to.y - then.y);
        const reachable = hypot(to.x - a.x, to.y - a.y) <= fullReach * 0.95 && (isArm || to.y < a.y - 0.25);
        const shift = hypot(m.x - now().pelvisX, m.y - now().pelvisY);
        const worth = m.far || (!reachable && shift > 0.05 && shift < (isArm ? 0.25 : 0.6) && (!isArm || limb(m.i).chalk >= CHALK_AT));
        const overWaist = isArm && hypot(x - now().pelvisX, y - now().pelvisY) < 0.3;
        if (worth && !overWaist && clearOf(m.i, x, y, holds[m.h].i, 0.19)) {
          drag(m.i, x, y, { hold: 0.02 });
          posed = limb(m.i).holdId === null;
          pause(0.05 + random() * 0.12);
        }
      }
      if (!posed && m.far && limb(m.i).holdId !== null) {
        const air = halfway(m.i, to);
        if (air) drag(m.i, air.x, air.y, { hold: 0.02 });
      }
      carry({ ...m, posed });
      if (isArm && !now().isOnFloor && limb(m.i).holdId !== null && stance()[m.i] !== m.h && mayChalk(m.i) && m.tire.every((t) => t < 0.04)) {
        think(0.1, 0.3);
        chalkUp(m.i);
      }
      if (stance()[m.i] === m.h) return undefined;
      pause(0.03 + random() * 0.1);
      return grab(m.i, m.h);
    }

    // Moves that went wrong get dearer, so the next plan may go another way
    const avoid = new Map();
    const blame = (m, much) => {
      const key = `${m.from.join()}>${m.next.join()}`;
      avoid.set(key, (avoid.get(key) || 0) + much);
    };

    const arrived = rope ? canClip : (st) => st[0] === top || st[1] === top;

    // The way to the top, or on rope to where the next quickdraw can be clipped. As a person would go, if it can: then it
    // looks for an awkward place to clip from, then whether it may go past that one, and only then for harder moves
    // How tired the most tired limb gets on the way: to rest before it, and to look for one that leans
    const HARD = 0.5;
    const WEARING = 0.8;
    const SLOW = 300; // planning with leans is slow, so it does not look as far
    function wayOn() {
      const plan = (max) => brain.plan(stance(), here(), {
        max, goal: arrived, topY, weight, avoid, toward: rope ? upNext() : boulder ? end : null, fall: rope ? fallFrom : null,
        tired: KEYS.map((_, i) => limb(i).fatigue),
      });
      const begun = stage;
      for (const leaning of [false, true]) { // the second time round, before it gives up
        for (stage = begun; stage < plans.length; stage++) {
          use(stage, leaning);
          const next = rope ? upNext() : LAST;
          const most = next.anchor ? 0 : stage ? 2 : 1;
          for (let place = 0; place <= most; place++) {
            next.place = place;
            const way = plan(leaning ? SLOW : undefined);
            if (way && (!leans || leaning || way.worst <= WEARING)) return way;
            if (!leans || leaning) continue;
            use(stage, true);
            const leant = plan(SLOW);
            if (leant && (!way || leant.worst < way.worst * 0.8)) return leant;
            use(stage);
            if (way) return way;
          }
          if (rope && maySkip(next)) {
            next.skip = true;
            const way = plan(leaning ? SLOW : undefined);
            if (way) return way;
            next.skip = false;
          }
        }
      }
      stage = plans.length;
      throw new Off(rope && !upNext().anchor ? 'saw no safe way to the next quickdraw' : 'saw no way on');
    }

    function up() {
      let steps = [];
      let matches = 0;
      let wrong = 0; // moves that did not work out at this level
      while (!now().done) {
        stay();
        const st = stance();
        if (st.every((h) => h === FREE)) throw new Off('fell onto the rope');
        height = Math.max(height, ...arms.filter((i) => st[i] >= 0).map((i) => limb(i).y));
        const holding = arms.find((i) => st[i] === top);
        if (boulder && holding !== undefined) { // a boulder wants both hands on its top
          if (matches++ > 5) throw new Off('could not match the top');
          const both = st.map((v, i) => (i < 2 ? top : v));
          const spot = brain.best(both, here());
          if (!spot) throw new Off('could not match the top');
          settle(spot);
          const to = brain.pos(1 - holding, top);
          drag(1 - holding, to.x, to.y);
          continue;
        }
        if (rest(st)) continue;
        if (dryHands(st)) {
          steps = [];
          continue;
        }
        if (!steps.length || !same(steps[0].from, st)) {
          if (wrong > 4 && stage < plans.length - 1) {
            stage++;
            wrong = 0;
          }
          const way = wayOn();
          steps = way.steps;
          if (way.worst > HARD && rest(stance(), 0.12)) { // what comes is hard: it gets its breath back first
            steps = [];
            continue;
          }
        }
        if (rope && !now().isOnFloor && clipping(stance())) {
          steps = [];
          [stage, wrong] = [0, 0]; // from here on like a person again
          use(0);
          continue;
        }
        const m = steps[0];
        if (!m) throw new Off('saw no way on');
        putBack();
        const easy = now().isOnFloor || (st.every((h) => h !== FREE) && KEYS.every((_, i) => limb(i).tension < 0.5));
        think(...(easy ? [0.25, 0.8] : [0.05, 0.2]));
        if (!same(stance(), m.from)) {
          steps = [];
          continue;
        }
        doStep(m);
        if (same(stance(), m.next)) steps = steps.slice(1);
        else {
          steps = [];
          wrong++;
          blame(m, m.surge ? 3 : 4);
        }
      }
    }

    // Down a boulder, with any hold there is, until it is low enough to jump
    function downBoulder() {
      holds = everyHold.filter((h) => h.light !== 'off'); // the light board has hundreds more, too many to think through
      brain = planner(holds, { ...plans[0], down: true, swap: true });
      avoid.clear();
      const low = CONFIG.jumpHeight;
      for (let n = 0; n < 40 && !now().isOnFloor; n++) {
        if (page.shows('shoutBtn') && page.get('shoutBtn').textContent === 'JUMP!') {
          press('shoutBtn');
          for (let i = 0; i < 240; i++) page.tick();
          return;
        }
        const goal = (st) => st.every((h) => h < 0 || holds[h].y <= low) && (st[0] >= 0 || st[1] >= 0);
        const way = brain.plan(stance(), here(), { goal, topY: low / 2, weight, avoid, down: true });
        const m = way?.steps[0];
        if (!m) throw new Off('topped, but saw no way down');
        doStep(m);
        if (!same(stance(), m.next)) blame(m, 3);
        think(0.1, 0.3);
      }
    }

    function comeDown() {
      if (rope) {
        if (page.get('shoutBtn').textContent === 'TAKE!') press('shoutBtn'); // unless the rope holds it already
        for (let i = 0; i < 48; i++) page.tick();
        press(page.shows('lowerBtn') ? 'lowerBtn' : 'shoutBtn'); // LOWER ME!
      } else if (boulder) downBoulder();
      else press('shoutBtn'); // JUMP!
      for (let i = 0; i < 60 * 25 && !now().sent; i++) page.tick();
      for (let i = 0; i < 10; i++) page.tick();
    }

    page.forget();
    try {
      ChalkGame.travel(belay >= 0 && !rope ? level.belays[belay].x - 0.28 : tape.length ? mean(tape) : mean(lowest()) + aside);
      pause(0.4);
      if (rope) tieIn();
      else if (!boulder) clipIn();
      think();
      walkTo((tape.length ? mean(tape) : mean(lowest())) + aside);
      if (boulder && tape.length) pullOn();
      up();
      const { time, effort } = now().top;
      height = Math.max(height, end.y);
      const slips = now().slipCount;
      think(0.4, 0.7);
      comeDown();
      ChalkClimbs.settle(true);
      const [climbed] = page.saved().slice(-1);
      if (!climbed) throw new Off('topped, but it did not count');
      return { ok: true, time, effort, slips, height, climb: climbed };
    } catch (e) {
      if (!(e instanceof Off)) throw e;
      return { ok: false, why: e.message, height, climb: ChalkClimbs.soFar(end) };
    }
  }

  global.ChalkBotClimber = { climb };
})(typeof window === 'undefined' ? globalThis : window);
