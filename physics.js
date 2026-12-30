/* Chalk — Shared Physics, 2-Bone IK & Load-Based Tension Model
 * Exposed as window.ChalkPhysics so both index.html (game) and poses.html (pose validator)
 * execute the exact same math.
 */
(function (global) {
  'use strict';

  const CONFIG = {
    charHeight: 1.75,
    viewportHeights: 2.5,
    topSplitRatio: 0.57,

    // Skeleton proportions (meters)
    hipHalfWidth: 0.115,
    shoulderHalfWidth: 0.195,
    torsoHeight: 0.47,
    neckLength: 0.095,
    headRadius: 0.108,
    upperArm: 0.30,
    foreArm: 0.28,
    thigh: 0.40,
    shin: 0.39,

    // Gameplay / feel tuning
    holdSnapRadius: 0.24,
    holdGrabRadius: 0.14,     // a dragged hand or foot takes a hold only from this close; farther it is only shown
    holdSightRadius: 0.6,     // a posed limb carried by the body shows the hold it is nearing from this far
    floorSnapHeight: 0.24,
    // Allow crisp full extension (100%) before pull-off strain begins
    softStretchRatio: 1.01,
    snapStretchRatio: 1.22,
    lastFootStretchRatio: 1.8, // the last foot on holds out much longer, so a pull-up has to be deliberate
    lastHandStretchRatio: 1.5,  // ...and so does the last hand
    campusMoveCost: 20,         // core spent moving a hand with no leg helping, however fast you are
    gravitySagRate: 0.09,
    driftFresh: 0.1,         // share of the sag and sideways drift while your limbs are fresh and at ease...
    driftSpent: 0.6,         // ...and when one is at its limit
    minPelvisY: 0.34,
    maxWallMargin: 0.18,

    // Tension color thresholds (0..1)
    greenMax: 0.34,
    yellowMax: 0.66,

    // Two-tier energy & recovery tuning
    restThreshold: 0.34,     // <= green recovers limb fatigue, but only in a true rest
    healElbowDeg: 135,       // a limb this long, on a good hold and in the green, recovers...
    healKneeDeg: 125,        // ...even outside a true rest
    holdingTension: 0.4,     // what a hand that cannot recover shows at least: a little yellow
    steadyMax: 0.42,         // up to here a limb neither tires nor recovers
    fatigueRate: 0.30,       // fatigue/sec at max stress
    holdRecoveryRate: 0.18,  // recovery/sec while resting on hold
    freeRecoveryRate: 0.30,  // recovery/sec while dangling free
    wallRecovery: 0.37,      // share of that when hanging on the wall: a bad position has to cost something
    slipFatigueReset: 0.52,
    stressCoreDrain: 6.8,    // spillover core drain/sec per stressed limb
    bodySensitivity: 0.0046,
    dragFine: 90,             // a body drag longer than this (px)...
    dragBoost: 3,             // ...counts this many times over for the rest of the way
    straightJointDeg: 150,    // at or above this a limb counts as extended (see RULES.md)
    bentJointDeg: 115,        // at or below this it counts as fully bent
    straightMaxTension: 0.52, // an extended limb never works harder than this (medium)
    restKneeDeg: 90,          // resting needs both knees at least this open
    restFootMargin: 0.06,     // how far past a foot the hips may hang and still rest (m)
    sweatRate: 0.07,          // chalk, then sweat, on a hand in the red: from chalked to soaked in about 14 s; slower the less it works
    sweatPenalty: 1,          // extra fatigue at full sweat: 1 = tires twice as fast
    chalkTime: 0.9,           // seconds a hand stays in the bag to get dry
    chalkSnapRadius: 0.16,    // how close a dragged hand has to get to the bag (m)
    deadlyHeight: 4,          // a jump from higher than this (m, your highest hand or foot) kills
    deadlySlip: 2.4,          // the same for a fall you did not choose: you are not ready to land
    soreRecoveryRate: 0.15,   // legs hurt by a survived fall recover this fast (per sec)
    holsterOffset: 0.21,      // quickdraws hang this far to each side of the hips (m)
    holsterRadius: 0.12,
    drawTakeTime: 0.5,        // hold a hand on the holster this long to take a quickdraw
    drawReturnTime: 0.25,     // and this long, coming back, to hang it up again
    boltSnapRadius: 0.14,     // how close a quickdraw must be to a bolt to hang on it
    ropeReach: 0.2,           // how close a hand must pass to take the rope end
    drawLength: 0.16,         // a quickdraw hangs this far below its bolt (m)
    clipReach: 0.14,          // how close the rope must be to a quickdraw to clip it
    clipTime: 0.25,           // and how long it has to stay there (s)
    catchSlack: 0.3,          // you always drop at least this far before the rope holds (m)
    swingAngle: 0.6,          // hanging free, how far you can swing from straight below the clip (radians)
    cleanTime: 2,             // hold a hand on a quickdraw this long to take it off the bolt (s)
    belayerSpeed: 2.0,        // m/s along the mat
    chalkDrop: 0.04,         // the chalk bag sits this far below the hips...
    harnessRise: 0.13,        // ...and the belay clips on this far above them (m)
    sloperGrip: 1.45,         // a hand on a sloper works this much harder...
    sloperExtra: 0.08,        // ...plus this, so it never feels like a jug
    edgeHandCone: 45,         // degrees off the good direction an edge still feels like a jug (hands)
    edgeFootCone: 60,         // ...and for feet
    edgeFalloff: 45,          // degrees past the cone until it is as bad as it gets
    edgePenalty: 0.7,         // tension added on a badly loaded edge
    workDrain: 0.6,           // every other position on the wall costs at least this (core/sec)
    // One hand and one foot: effort rises as the arm and leg fold (see RULES.md E10)
    foldedElbowDeg: 95,       // at or below this the arm counts as fully bent
    foldedKneeDeg: 80,        // ...and the leg
    oneLimbFoldDrain: 2.9,    // extra effort/sec for each of the two that is fully bent
    bothFoldedDrain: 0.8,     // ...and a bit more when both are
    swingFull: 0.26,          // hips this far past your feet (m) is as bad as a swing gets
    swingArm: 0.75,           // extra tension on the arm opposite the lean, at the worst
    swingLeg: 0.3,            // ...and on the leg carrying you
    footSupportForRest: 0.4,  // feet must carry this share before a straight arm counts as resting
    twoArmHangDrain: 2.5,     // extra core drain/sec hanging with no foot support
    oneArmHangDrain: 8,       // ...and when only one hand is on
    footMaxAboveHip: 0.10,    // highest a foot can be lifted, relative to the hip (m)
    highFootTireRate: 0.6,    // fatigue/sec for a foot above that, plus this much more
    highFootTireGain: 5,      // per metre further up (see RULES.md E11)
    noHandDrainSlow: 0.12,    // fatigue/sec for the legs with no hand on: straight and balanced
    noHandDrainFast: 2.2,     // and already strained: about half a second to react
    belayClipY: 0.9,          // the free end of an auto belay cord waits here, near the mat (m)
    cordReach: 0.14,          // how close a passing hand takes the clip at the end of the cord (m)
    cordDwell: 0.2,           // the hand has to stay on the clip this long, so a passing swipe misses it (s)
    unhookTime: 1,            // a hand has to stay at the waist this long to take the belay off (s)
    lowerSpeed: 0.7,          // how fast the belay lets you down (m/s)
    // A limb held in the air (see RULES.md C6): these are for one far out, scaled down nearer to hanging
    poiseTireRate: 0.1,       // fatigue/sec: it drops after about 10 s
    poiseEffortDrain: 0.5,    // effort/sec
    poiseMinStrain: 0.25,     // share of both for a limb held close to where it would hang
    walkDragPx: 45,           // body drag beyond this (px) starts walking on the mat
    walkSpeed: 2.4,           // m/s with a short drag...
    walkBoost: 1.8,           // ...up to this many times that with a long one

    // Limb shape: tightest interior joint angle (deg) and elbow/knee side memory
    minElbowDeg: 40,
    minKneeDeg: 38,
    bendHysteresis: 0.08,     // the other side must score this much better to flip
    bendEaseRate: 14,         // how fast a flipping joint swings across (1/sec)
  };

  CONFIG.armFullReach = CONFIG.upperArm + CONFIG.foreArm;
  CONFIG.legFullReach = CONFIG.thigh + CONFIG.shin;
  // Slightly inside full reach for aim clamping so IK still solves cleanly straight
  CONFIG.armMaxReach = CONFIG.armFullReach * 0.999;
  CONFIG.legMaxReach = CONFIG.legFullReach * 0.999;

  const HOLD_PALETTE = {
    teal:   { fill: '#14b8a6', dark: '#0f766e', rim: '#5eead4' },
    orange: { fill: '#f97316', dark: '#c2410c', rim: '#fdba74' },
    yellow: { fill: '#eab308', dark: '#a16207', rim: '#fde047' },
    blue:   { fill: '#3b82f6', dark: '#1d4ed8', rim: '#93c5fd' },
    coral:  { fill: '#f43f5e', dark: '#be123c', rim: '#fda4af' },
    red:    { fill: '#dc2626', dark: '#7f1d1d', rim: '#fca5a5' },
    green:  { fill: '#22c55e', dark: '#15803d', rim: '#86efac' },
    purple: { fill: '#a855f7', dark: '#6b21a8', rim: '#d8b4fe' },
    white:  { fill: '#f1f5f9', dark: '#64748b', rim: '#ffffff' },
    black:  { fill: '#334155', dark: '#0f172a', rim: '#94a3b8' },
  };

  const LIMB_KEYS = ['LH', 'RH', 'LF', 'RF'];
  const LIMB_META = {
    LH: { label: 'LH', isArm: true,  side: -1, L1: CONFIG.upperArm, L2: CONFIG.foreArm, fullReach: CONFIG.armFullReach, maxReach: CONFIG.armMaxReach },
    RH: { label: 'RH', isArm: true,  side:  1, L1: CONFIG.upperArm, L2: CONFIG.foreArm, fullReach: CONFIG.armFullReach, maxReach: CONFIG.armMaxReach },
    LF: { label: 'LF', isArm: false, side: -1, L1: CONFIG.thigh,    L2: CONFIG.shin,    fullReach: CONFIG.legFullReach, maxReach: CONFIG.legMaxReach },
    RF: { label: 'RF', isArm: false, side:  1, L1: CONFIG.thigh,    L2: CONFIG.shin,    fullReach: CONFIG.legFullReach, maxReach: CONFIG.legMaxReach },
  };

  const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
  const radToDeg = (r) => (r * 180) / Math.PI;
  const degToRad = (d) => (d * Math.PI) / 180;

  // How tiring a position is, as shown to the player
  function effortOf(ev) {
    const peak = Math.max(...Object.values(ev.tensions));
    if (ev.coreDrain < 0.5 && peak <= CONFIG.greenMax) return 'Rest';
    if (ev.coreDrain < 2) return 'Easy';
    if (ev.coreDrain < 5) return 'Tiring';
    if (ev.coreDrain < 10) return 'Hard';
    return 'Very hard';
  }

  // Extended limbs rest on the skeleton: cap their tension, fading out as the joint bends
  function relieveStraightLimb(tension, jointAngleDeg) {
    const bent = clamp(
      (CONFIG.straightJointDeg - jointAngleDeg) / (CONFIG.straightJointDeg - CONFIG.bentJointDeg),
      0,
      1
    );
    return lerp(Math.min(tension, CONFIG.straightMaxTension), tension, bent);
  }

  // Closest a hand/foot can get to its shoulder/hip before the joint folds past its limit
  function minLimbDist(isArm) {
    const L1 = isArm ? CONFIG.upperArm : CONFIG.thigh;
    const L2 = isArm ? CONFIG.foreArm : CONFIG.shin;
    const minAngle = degToRad(isArm ? CONFIG.minElbowDeg : CONFIG.minKneeDeg);
    return Math.sqrt(L1 * L1 + L2 * L2 - 2 * L1 * L2 * Math.cos(minAngle));
  }

  function stressToBand(value) {
    if (value <= CONFIG.greenMax) return 'green';
    if (value <= CONFIG.yellowMax) return 'yellow';
    return 'red';
  }

  function stressToColor(value) {
    const t = clamp(value, 0, 1);
    let r, g, b;
    if (t < 0.5) {
      const k = t / 0.5;
      r = lerp(34, 250, k);
      g = lerp(197, 204, k);
      b = lerp(94, 21, k);
    } else {
      const k = (t - 0.5) / 0.5;
      r = lerp(250, 239, k);
      g = lerp(204, 68, k);
      b = lerp(21, 68, k);
    }
    return `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`;
  }

  function stressToRGBA(value, alpha) {
    const t = clamp(value, 0, 1);
    let r, g, b;
    if (t < 0.5) {
      const k = t / 0.5;
      r = lerp(34, 250, k);
      g = lerp(197, 204, k);
      b = lerp(94, 21, k);
    } else {
      const k = (t - 0.5) / 0.5;
      r = lerp(250, 239, k);
      g = lerp(204, 68, k);
      b = lerp(21, 68, k);
    }
    return `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${alpha})`;
  }

  // Analytical 2-bone IK solver (allows crisp full extension to 100% of L1 + L2)
  // opts.prev     - last frame's result, so the elbow/knee keeps its side and swings smoothly
  // opts.dt       - frame time used to ease a side change
  // opts.anchored - keep the hand/foot exactly on its target even inside the fold limit
  function solveTwoBoneIK(rootX, rootY, targetX, targetY, L1, L2, side, isArm, opts = {}) {
    const { prev, dt = 0, anchored = false } = opts;
    const rawDist = Math.hypot(targetX - rootX, targetY - rootY);
    const minDist = minLimbDist(isArm);
    const fullLen = L1 + L2;

    let nx = rawDist > 1e-5 ? (targetX - rootX) / rawDist : 0;
    let ny = rawDist > 1e-5 ? (targetY - rootY) / rawDist : 0;

    // Close to the shoulder/hip the aim direction spins wildly: fade toward a rest direction
    if (rawDist < minDist) {
      const t = rawDist / minDist;
      const restLen = Math.hypot(1, 0.3);
      const restX = (isArm ? side : side * 0.3) / restLen;
      const restY = (isArm ? 0.3 : -1) / restLen;
      const bx = nx * t + restX * (1 - t);
      const by = ny * t + restY * (1 - t);
      const len = Math.hypot(bx, by);
      nx = len > 1e-5 ? bx / len : restX;
      ny = len > 1e-5 ? by / len : restY;
    }

    const d = clamp(rawDist, minDist, fullLen);
    // Full extension: snap cleanly to a straight line instead of staying artificially bent
    const straight = rawDist >= fullLen * 0.992;

    const cosAlpha = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
    const sinAlpha = Math.sqrt(1 - cosAlpha * cosAlpha);

    // Outward X strongly preferred (prevents elbows/knees from flipping across torso).
    // lean >= 0 means the +1 side of the root->target line is the better looking one.
    const yWeight = isArm ? -0.18 : 0.18;
    const lean = -ny * side * 1.4 + nx * yWeight;

    let bend = lean >= 0 ? 1 : -1;
    // Keep last frame's side unless the other one is clearly better (or the limb is nearly straight)
    if (prev && rawDist < fullLen * 0.97 && bend !== prev.bend) {
      const gain = 2 * L1 * sinAlpha * Math.abs(lean);
      if (gain < CONFIG.bendHysteresis) bend = prev.bend;
    }
    const bendBlend = prev
      ? lerp(prev.bendBlend, bend, Math.min(1, dt * CONFIG.bendEaseRate))
      : bend;

    const along = straight ? L1 : L1 * cosAlpha;
    const across = straight ? 0 : L1 * sinAlpha * bendBlend;
    const onTarget = anchored && rawDist < minDist;

    // True interior joint angle (180 deg = straight, 90 deg = right angle)
    const cosInterior = clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1);

    return {
      rootX,
      rootY,
      jointX: rootX + nx * along - ny * across,
      jointY: rootY + ny * along + nx * across,
      endX: onTarget ? targetX : rootX + nx * d,
      endY: onTarget ? targetY : rootY + ny * d,
      rawDist,
      straightness: clamp(rawDist / fullLen, 0, 1),
      jointAngleDeg: straight ? 180 : radToDeg(Math.acos(cosInterior)),
      bend,
      bendBlend,
    };
  }

  function getBodyAnchors(pelvisX, pelvisY, tilt) {
    const cosT = Math.cos(tilt);
    const sinT = Math.sin(tilt);

    const hipRightX = cosT * CONFIG.hipHalfWidth;
    const hipRightY = sinT * CONFIG.hipHalfWidth;
    const chestX = pelvisX - sinT * CONFIG.torsoHeight;
    const chestY = pelvisY + cosT * CONFIG.torsoHeight;
    const shRightX = cosT * CONFIG.shoulderHalfWidth;
    const shRightY = sinT * CONFIG.shoulderHalfWidth;
    const headX = chestX - sinT * (CONFIG.neckLength + CONFIG.headRadius);
    const headY = chestY + cosT * (CONFIG.neckLength + CONFIG.headRadius);

    return {
      pelvisX,
      pelvisY,
      chestX,
      chestY,
      headX,
      headY,
      anchors: {
        LH: { x: chestX - shRightX, y: chestY - shRightY },
        RH: { x: chestX + shRightX, y: chestY + shRightY },
        LF: { x: pelvisX - hipRightX, y: pelvisY - hipRightY },
        RF: { x: pelvisX + hipRightX, y: pelvisY + hipRightY },
      },
    };
  }

  function computeSkeleton(pelvisX, pelvisY, tilt, limbs) {
    const body = getBodyAnchors(pelvisX, pelvisY, tilt);
    const ik = {};
    for (const k of LIMB_KEYS) {
      const meta = LIMB_META[k];
      const anchor = body.anchors[k];
      const limb = limbs[k];
      ik[k] = solveTwoBoneIK(
        anchor.x,
        anchor.y,
        limb.x,
        limb.y,
        meta.L1,
        meta.L2,
        meta.side,
        meta.isArm,
        { anchored: limb.anchored ?? (limb.holdId != null || limb.onFloor) }
      );
    }
    return { body, ik };
  }

  // 0 when the limb loads an edge the right way, up to 1 the further off it is (see holds.js for `dir`).
  // The force goes along the forearm or shin: a hand pulls from the hold towards its elbow, a foot
  // pushes from its knee into the hold.
  function edgeMisload(dir, limb, joint, isArm) {
    const sign = isArm ? 1 : -1;
    const lx = (joint.jointX - limb.x) * sign;
    const ly = (joint.jointY - limb.y) * sign;
    const want = degToRad(dir);
    const cos = (lx * Math.sin(want) - ly * Math.cos(want)) / (Math.hypot(lx, ly) || 1);
    const off = radToDeg(Math.acos(clamp(cos, -1, 1)));
    const cone = isArm ? CONFIG.edgeHandCone : CONFIG.edgeFootCone;
    return clamp((off - cone) / CONFIG.edgeFalloff, 0, 1);
  }

  /* Load x Leverage tension evaluator
   * Core principles:
   *   1. When feet are beneath the CoM, feet carry most of the weight so hands stay light/green.
   *   2. Straight-arm dead hang (no feet) = yellow (tiring, not red).
   *   3. Bent-arm lock-off under heavy load = red.
   *   4. Athletic crouch (~90-140 deg knee under hips) stays green; deep cramped high-step or wide splay turns yellow/red.
   *   5. Moderate bent arms while crouching on solid feet stay green with only a slight slow core drain.
   */
  function evaluatePose(pelvisX, pelvisY, tilt, limbs, onWall) {
    const { body, ik } = computeSkeleton(pelvisX, pelvisY, tilt, limbs);
    const result = {
      body,
      ik,
      tensions: { LH: 0, RH: 0, LF: 0, RF: 0 },
      bands: { LH: 'green', RH: 'green', LF: 'green', RF: 'green' },
      footSupport: 0,
      handLoad: 0,
      outsidePenalty: 0,
      coreDrain: 0,
      offAngle: {},     // 0..1 per limb on a badly loaded edge
      resting: true,    // a true rest: every limb recovers (see below)
      heals: {},        // outside one, the limbs that still recover
    };

    if (!onWall) {
      result.tensions = { LH: 0.04, RH: 0.04, LF: 0.06, RF: 0.06 };
      return result;
    }

    const activeFeet = LIMB_KEYS.filter(
      (k) => !LIMB_META[k].isArm && (limbs[k].anchored ?? (limbs[k].holdId !== null || limbs[k].onFloor))
    );
    const activeHands = LIMB_KEYS.filter(
      (k) => LIMB_META[k].isArm && (limbs[k].anchored ?? (limbs[k].holdId !== null))
    );

    // 1. Horizontal balance relative to feet base of support
    //    Key invariant: adding another foot ONLY adds support (never hurts an already-balanced pose).
    let footSupport = 0;
    let outsidePenalty = 0;
    let supportCenterX = pelvisX;
    const footShares = {};
    const footCaps = {};

    if (activeFeet.length > 0) {
      const fxs = activeFeet.map((k) => limbs[k].x);
      const minFX = Math.min(...fxs);
      const maxFX = Math.max(...fxs);
      supportCenterX = fxs.reduce((a, b) => a + b, 0) / fxs.length;

      // Comfortable stance margin around the feet. The same for one foot or two: a second foot must never narrow it (E5)
      const margin = 0.12;
      const distOutside =
        pelvisX < minFX - margin ? (minFX - margin) - pelvisX :
        pelvisX > maxFX + margin ? pelvisX - (maxFX + margin) : 0;
      outsidePenalty = clamp(distOutside / CONFIG.swingFull, 0, 1);

      let totalWeight = 0;
      const capList = [];

      for (const k of activeFeet) {
        const f = limbs[k];
        const anchor = body.anchors[k];
        const dx = Math.abs(f.x - anchor.x);
        const dy = Math.max(0.05, pelvisY - f.y);
        const angleFromVertDeg = radToDeg(Math.atan2(dx, dy));

        // How cleanly this single foot sits beneath the CoM and can hold weight
        const belowFactor = f.y < pelvisY - 0.10
          ? 1
          : clamp(1 - (f.y - (pelvisY - 0.10)) / 0.42, 0.06, 1);
        const vertFactor = clamp(1 - (angleFromVertDeg - 26) / 48, 0.08, 1);
        const horizProx = 1 / (0.16 + Math.abs(f.x - pelvisX) * 2.2);
        const cap = belowFactor * vertFactor;
        footCaps[k] = cap;
        capList.push(cap);

        // Actual weight share: well-positioned feet right under CoM carry the load;
        // high/wide free feet added onto a hold carry very little until you shift weight onto them!
        const w = Math.pow(belowFactor, 1.8) * Math.pow(vertFactor, 1.6) * horizProx;
        footShares[k] = w;
        totalWeight += w;
      }

      // A deeply bent high leg carries little while a lower leg is still on a hold.
      // Take that lower foot off and the bent leg gets all of it.
      totalWeight = 0;
      for (const k of activeFeet) {
        const deepBend = clamp((100 - ik[k].jointAngleDeg) / 50, 0, 1);
        const backup = Math.max(
          0,
          ...activeFeet.filter((o) => limbs[o].y < limbs[k].y - 0.2).map((o) => footCaps[o])
        );
        footShares[k] *= 1 - 0.92 * deepBend * clamp(backup / 0.5, 0, 1);
        totalWeight += footShares[k];
      }

      for (const k of activeFeet) {
        footShares[k] /= Math.max(0.0001, totalWeight);
      }

      // Best foot carries up to 68%; a second foot only ADDS support (never averages it down!)
      capList.sort((a, b) => b - a);
      const rawSupport = capList.length === 1
        ? capList[0] * 0.68
        : Math.min(0.86, capList[0] * 0.68 + capList[1] * 0.28);
      footSupport = clamp(rawSupport * (1 - 0.60 * outsidePenalty), 0, 0.86);
    }

    const handLoad = activeHands.length > 0 ? clamp(1 - footSupport, 0.14, 1.0) : 0;
    result.footSupport = footSupport;
    result.handLoad = handLoad;
    result.outsidePenalty = outsidePenalty;

    // 0 = hanging from the arms alone, 1 = legs carrying enough for a straight arm to rest
    const legHelp = clamp(footSupport / CONFIG.footSupportForRest, 0, 1);

    // 2. Per-limb tension from load × leverage
    let coreDrain = 0;
    let totalArmBendDrain = 0;

    for (const k of activeHands) {
      const limb = limbs[k];
      const meta = LIMB_META[k];
      const limbIK = ik[k];

      // Off-balance barn-door pulls disproportionately on the opposite-side arm
      const comDir = Math.sign(pelvisX - supportCenterX);
      const isCounterArm = outsidePenalty > 0.1 && meta.side === -comDir;
      const baseShare = handLoad / activeHands.length;

      // Elbow bend cost: straight (>=150°) = 0, slight bend = tiny, sharp lock-off (<115°) = high
      const elbowDeg = limbIK.jointAngleDeg;
      const bendCost =
        elbowDeg >= 150 ? 0 :
        elbowDeg >= 115 ? ((150 - elbowDeg) / 35) * 0.28 :
        clamp(0.28 + ((115 - elbowDeg) / 68) * 0.72, 0.28, 1);

      // Hand below shoulder = mantle/push awkwardness
      const belowShoulder = limb.y < limbIK.rootY - 0.04
        ? clamp((limbIK.rootY - 0.04 - limb.y) / 0.34, 0, 0.42)
        : 0;

      // Base hang load gives ~0.46 (solid YELLOW) on 2-arm straight dead hang
      // and ~0.92 (RED) on 1-arm straight hang
      const baseHang = baseShare * 0.92;
      const lockOff = baseShare * bendCost * 1.15;
      const mantle = baseShare * belowShoulder * 0.50;
      const sidePull = outsidePenalty * (isCounterArm ? CONFIG.swingArm : 0.15);

      // A straight arm saves muscle on your weight, but not on holding you against a swing
      const rawTension = clamp(baseHang + lockOff + mantle, 0, 1);
      const tension = clamp(lerp(rawTension, relieveStraightLimb(rawTension, elbowDeg), legHelp) + sidePull, 0, 1);
      result.tensions[k] = tension;
      result.bands[k] = stressToBand(tension);

      // Mild slow drain if arms are bent even while balanced on feet
      if (bendCost > 0.18 && footSupport > 0.55) {
        totalArmBendDrain += (bendCost - 0.18) * 0.9;
      }

      if (tension > CONFIG.restThreshold) {
        const spill = (tension - CONFIG.restThreshold) / (1 - CONFIG.restThreshold);
        coreDrain += Math.pow(spill, 1.35) * CONFIG.stressCoreDrain;
      }
    }

    for (const k of activeFeet) {
      const limb = limbs[k];
      const limbIK = ik[k];
      const kneeDeg = limbIK.jointAngleDeg;

      // Knee bend comfort zone: standing (180°) down to athletic crouch (~92°) stays low/green!
      const squatCost =
        kneeDeg >= 100 ? 0 :
        kneeDeg >= 72 ? ((100 - kneeDeg) / 28) * 0.22 :
        clamp(0.22 + ((72 - kneeDeg) / 38) * 0.78, 0.22, 1);

      // Foot near or above pelvis height = demanding high-step
      const highStep = limb.y > pelvisY - 0.20
        ? clamp((limb.y - (pelvisY - 0.20)) / 0.34, 0, 0.72)
        : 0;

      // Angle of hip -> foot vector from straight vertical down (wide splay penalty)
      const fdx = Math.abs(limb.x - limbIK.rootX);
      const fdy = Math.max(0.05, limbIK.rootY - limb.y);
      const angleFromVertDeg = radToDeg(Math.atan2(fdx, fdy));
      const splayCost = angleFromVertDeg <= 30 ? 0 : clamp((angleFromVertDeg - 30) / 30, 0, 1);

      const share = footShares[k] || 0;
      // True fraction of body weight carried by this foot (no artificial load floor on unloaded feet!)
      const actualLoad = footSupport * share;
      const loadFactor = clamp(actualLoad / 0.44, 0, 1.35);

      const baseStand = 0.11;
      const rawTension = clamp(
        loadFactor * (baseStand + 0.52 * squatCost + 0.62 * highStep + 0.92 * splayCost) +
        outsidePenalty * CONFIG.swingLeg * share,
        0,
        1
      );
      const tension = relieveStraightLimb(rawTension, kneeDeg);
      result.tensions[k] = tension;
      result.bands[k] = stressToBand(tension);

      if (tension > CONFIG.restThreshold) {
        const spill = (tension - CONFIG.restThreshold) / (1 - CONFIG.restThreshold);
        coreDrain += Math.pow(spill, 1.35) * CONFIG.stressCoreDrain;
      }
    }

    // Small base core cost if dead hanging or holding bent arms in a crouch
    const anyStressed = LIMB_KEYS.some((k) => result.tensions[k] > CONFIG.restThreshold);
    coreDrain += totalArmBendDrain;
    if (activeHands.length > 0) {
      const hangDrain = activeHands.length === 1 ? CONFIG.oneArmHangDrain : CONFIG.twoArmHangDrain;
      coreDrain += (1 - legHelp) * hangDrain;
    }
    if (!anyStressed && footSupport < 0.4) {
      coreDrain += 0.6;
    }

    // A true rest: four holds, hips between the feet, and either long arms over open knees, or straight
    // legs (then the arms may bend). Anything less is Easy at best.
    const feetX = activeFeet.map((k) => limbs[k].x);
    const open = (keys, deg) => keys.every((k) => ik[k].jointAngleDeg >= deg);
    const resting = activeHands.length === 2 && activeFeet.length === 2 &&
      ((open(activeHands, CONFIG.straightJointDeg) && open(activeFeet, CONFIG.restKneeDeg)) ||
        open(activeFeet, CONFIG.straightJointDeg)) &&
      pelvisX >= Math.min(...feetX) - CONFIG.restFootMargin &&
      pelvisX <= Math.max(...feetX) + CONFIG.restFootMargin;
    if (resting) {
      for (const k of LIMB_KEYS) {
        result.tensions[k] = Math.min(result.tensions[k], CONFIG.greenMax);
        result.bands[k] = 'green';
      }
      coreDrain = 0;
    } else {
      coreDrain = Math.max(coreDrain, CONFIG.workDrain);
    }

    // A long body hangs from one hand and stands on one foot; a compact one has to be held by muscle
    if (activeHands.length === 1 && activeFeet.length === 1) {
      const folded = (deg, at) => clamp((CONFIG.straightJointDeg - deg) / (CONFIG.straightJointDeg - at), 0, 1);
      const arm = folded(ik[activeHands[0]].jointAngleDeg, CONFIG.foldedElbowDeg);
      const leg = folded(ik[activeFeet[0]].jointAngleDeg, CONFIG.foldedKneeDeg);
      coreDrain = Math.max(
        coreDrain,
        CONFIG.workDrain + CONFIG.oneLimbFoldDrain * (arm + leg) + CONFIG.bothFoldedDrain * arm * leg
      );
    }

    // Harder holds push the limb towards red (see holds.js). The extra also counts as effort.
    const spillDrain = (t) => (t > CONFIG.restThreshold
      ? Math.pow((t - CONFIG.restThreshold) / (1 - CONFIG.restThreshold), 1.35) * CONFIG.stressCoreDrain
      : 0);
    for (const k of [...activeHands, ...activeFeet]) {
      const grip = limbs[k].grip;
      if (!grip || !grip.kind) continue;
      const isArm = LIMB_META[k].isArm;
      const before = result.tensions[k];
      let after = before;
      if (grip.kind === 'sloper' && isArm) {
        after = before * CONFIG.sloperGrip + CONFIG.sloperExtra;
      } else if (grip.kind === 'edge') {
        const misload = (dir) => edgeMisload(dir, limbs[k], ik[k], isArm);
        let wrong = misload(grip.dir || 0);
        if (grip.both) wrong = Math.min(wrong, misload((grip.dir || 0) + 180));
        result.offAngle[k] = wrong;
        // A foot that carries nothing does not care how it sits
        const loaded = isArm ? 1 : clamp(footSupport * (footShares[k] || 0) / 0.15, 0, 1);
        after = before + wrong * loaded * CONFIG.edgePenalty;
      }
      after = clamp(after, 0, 1);
      result.tensions[k] = after;
      result.bands[k] = stressToBand(after);
      coreDrain += spillDrain(after) - spillDrain(before);
    }

    // Outside a true rest a limb still recovers if it is long enough, on a good hold and not working hard.
    // A hand that does not is shown working, if only a little
    result.resting = resting;
    for (const k of [...activeHands, ...activeFeet]) {
      const isArm = LIMB_META[k].isArm;
      result.heals[k] = ik[k].jointAngleDeg >= (isArm ? CONFIG.healElbowDeg : CONFIG.healKneeDeg) &&
        result.tensions[k] <= CONFIG.restThreshold && (result.offAngle[k] || 0) < 0.2 &&
        !(isArm && limbs[k].grip?.kind === 'sloper');
    }
    if (!resting) {
      for (const k of activeHands.filter((key) => !result.heals[key])) {
        result.tensions[k] = Math.max(result.tensions[k], CONFIG.holdingTension);
        result.bands[k] = stressToBand(result.tensions[k]);
      }
    }

    result.coreDrain = coreDrain;
    return result;
  }

  // Readable benchmark pose truth table (used by poses.html)
  const BENCHMARK_POSES = [
    {
      name: 'Long arm, one crouched leg',
      id: 'P20', effort: 'Tiring',
      note: 'Arm long but the leg is folded: halfway between P6 and P19',
      guide: { title: 'Long arm, crouched leg', tip: 'Better than tucked in. Straighten the leg to make it easy.' },
      onWall: true,
      pelvisX: 1.30, pelvisY: 0.90, tilt: 0,
      limbs: {
        LH: { x: 1.00, y: 0.95, anchored: false },
        RH: { x: 1.52, y: 1.95, anchored: true },
        LF: { x: 1.24, y: 0.46, anchored: true },
        RF: { x: 1.62, y: 0.45, anchored: false },
      },
      expect: {},
    },
    {
      name: 'Bent arm by the body, one crouched leg',
      id: 'P19', effort: 'Very hard',
      note: 'Hand and foot close together, both bent: the opposite of P6',
      guide: { title: 'Crouched, arm tucked in', tip: 'Hand and foot close together: your muscles hold everything.' },
      onWall: true,
      pelvisX: 1.30, pelvisY: 0.90, tilt: 0,
      limbs: {
        LH: { x: 1.00, y: 0.95, anchored: false },
        RH: { x: 1.34, y: 0.98, anchored: true },
        LF: { x: 1.24, y: 0.46, anchored: true },
        RF: { x: 1.62, y: 0.45, anchored: false },
      },
      expect: {},
    },
    {
      name: 'One-arm reach, arm to the side',
      id: 'P18', effort: 'Hard',
      note: 'Same-side hand and foot: most of the weight is on the bent leg',
      guide: { title: 'One-arm reach', tip: 'The arm hangs long, so the bent right leg holds most of you. Straighten it and this gets easy.' },
      onWall: true,
      pelvisX: 1.30, pelvisY: 1.05, tilt: 0,
      limbs: {
        LH: { x: 1.13, y: 2.10, anchored: false },
        RH: { x: 1.97, y: 1.85, anchored: true },
        LF: { x: 0.79, y: 0.36, anchored: false },
        RF: { x: 1.60, y: 0.55, anchored: true },
      },
      expect: {},
    },
    {
      name: 'Straight arm, straight leg far out',
      id: 'P17', effort: 'Tiring',
      note: 'A straight leg costs less than a bent one',
      guide: { title: 'Straight arm + straight leg far out', tip: 'Same hips as P15, but the long leg holds you with less work.' },
      onWall: true,
      pelvisX: 1.30, pelvisY: 1.05, tilt: 0,
      limbs: {
        LH: { x: 1.00, y: 1.00, anchored: false },
        RH: { x: 1.52, y: 2.10, anchored: true },
        LF: { x: 0.79, y: 0.36, anchored: true },
        RF: { x: 1.60, y: 0.55, anchored: false },
      },
      expect: {},
    },
    {
      name: 'Bent arm, one leg under',
      id: 'P14', effort: 'Tiring',
      note: 'One leg under the hips, the arm pulling',
      guide: { title: 'Bent arm + one leg', tip: 'Leg under your hips, but the arm is pulling.' },
      onWall: true,
      pelvisX: 1.30, pelvisY: 1.30, tilt: 0,
      limbs: {
        LH: { x: 1.00, y: 1.00, anchored: false },
        RH: { x: 1.52, y: 1.98, anchored: true },
        LF: { x: 1.30, y: 0.53, anchored: true },
        RF: { x: 1.60, y: 0.55, anchored: false },
      },
      expect: {},
    },
    {
      name: 'Straight arm, one leg far out',
      id: 'P15', effort: 'Tiring',
      note: 'Bent leg far out to the side on one arm',
      guide: { title: 'Straight arm + leg far out', tip: 'Long arm, but the foot is well off to the side.' },
      onWall: true,
      pelvisX: 1.30, pelvisY: 1.05, tilt: 0,
      limbs: {
        LH: { x: 1.00, y: 1.00, anchored: false },
        RH: { x: 1.52, y: 2.10, anchored: true },
        LF: { x: 0.74, y: 0.50, anchored: true },
        RF: { x: 1.60, y: 0.55, anchored: false },
      },
      expect: {},
    },
    {
      name: 'Bent arm, one leg far out',
      id: 'P16', effort: 'Very hard',
      note: 'Bent arm and bent leg far out',
      guide: { title: 'Bent arm + leg far out', tip: 'Pulling on a bent arm with the foot far away.' },
      onWall: true,
      pelvisX: 1.30, pelvisY: 1.30, tilt: 0,
      limbs: {
        LH: { x: 1.00, y: 1.00, anchored: false },
        RH: { x: 1.52, y: 1.98, anchored: true },
        LF: { x: 0.74, y: 0.74, anchored: true },
        RF: { x: 1.60, y: 0.55, anchored: false },
      },
      expect: {},
    },
    {
      name: 'One leg, hips far out',
      id: 'P8', effort: 'Tiring',
      note: 'Two long arms help, but the only foot is far out',
      guide: { title: 'One leg, hips far out', tip: 'The only foot is well off to one side, so the leg works hard.' },
      onWall: true,
      pelvisX: 1.55, pelvisY: 1.05, tilt: 0,
      limbs: {
        LH: { x: 1.31, y: 2.09, anchored: true },
        RH: { x: 1.79, y: 2.09, anchored: true },
        LF: { x: 0.92, y: 0.48, anchored: true },
        RF: { x: 1.72, y: 0.45, anchored: false },
      },
      expect: {},
    },
    {
      name: 'Standing on mat',
      id: 'T1',
      effort: 'Rest',
      note: 'Relaxed upright stance at base',
      onWall: false,
      pelvisX: 1.30, pelvisY: 0.72, tilt: 0,
      limbs: {
        LH: { x: 0.96, y: 0.70, anchored: false },
        RH: { x: 1.64, y: 0.70, anchored: false },
        LF: { x: 1.16, y: 0.00, anchored: true },
        RF: { x: 1.44, y: 0.00, anchored: true },
      },
      expect: { LH: 'green', RH: 'green', LF: 'green', RF: 'green' },
    },
    {
      name: 'Rest stance (straight)',
      id: 'P1',
      effort: 'Rest', guide: { title: 'Standing tall', tip: 'Arms long, feet under you. Recover here.' },
      note: 'Straight legs under CoM, straight arms above',
      onWall: true,
      pelvisX: 1.30, pelvisY: 1.06, tilt: 0,
      limbs: {
        LH: { x: 1.06, y: 2.11, anchored: true },
        RH: { x: 1.54, y: 2.11, anchored: true },
        LF: { x: 1.16, y: 0.27, anchored: true },
        RF: { x: 1.44, y: 0.27, anchored: true },
      },
      expect: { LH: 'green', RH: 'green', LF: 'green', RF: 'green' },
    },
    {
      name: 'Starter 4-hold crouch',
      id: 'P3',
      effort: 'Tiring', guide: { title: 'Frog crouch', tip: 'Hips low over both feet, arms relaxed.' },
      note: 'Feet under core, slight bent arms = green + mild slow drain',
      onWall: true,
      pelvisX: 1.30, pelvisY: 0.84, tilt: 0,
      limbs: {
        LH: { x: 0.94, y: 1.56, anchored: true },
        RH: { x: 1.62, y: 1.62, anchored: true },
        LF: { x: 1.00, y: 0.30, anchored: true },
        RF: { x: 1.60, y: 0.38, anchored: true },
      },
      expect: { LH: 'green', RH: 'green', LF: 'yellow', RF: 'yellow' },
    },
    {
      name: 'Straight-arm dead hang',
      id: 'P10',
      effort: 'Tiring', guide: { title: 'Dead hang', tip: 'No feet. Fine for a moment, get a foot on.' },
      note: 'No feet, full weight on straight arms = YELLOW',
      onWall: true,
      pelvisX: 1.30, pelvisY: 1.10, tilt: 0,
      limbs: {
        LH: { x: 1.08, y: 2.15, anchored: true },
        RH: { x: 1.52, y: 2.15, anchored: true },
        LF: { x: 1.20, y: 0.36, anchored: false },
        RF: { x: 1.40, y: 0.36, anchored: false },
      },
      expect: { LH: 'yellow', RH: 'yellow', LF: 'green', RF: 'green' },
    },
    {
      name: 'Bent-arm lock-off',
      id: 'P13',
      effort: 'Hard', guide: { title: 'Lock-off, no feet', tip: 'Bent arms holding all your weight.' },
      note: 'No feet, chest pulled up sharply',
      onWall: true,
      pelvisX: 1.30, pelvisY: 1.38, tilt: 0,
      limbs: {
        LH: { x: 0.96, y: 1.88, anchored: true },
        RH: { x: 1.64, y: 1.88, anchored: true },
        LF: { x: 1.20, y: 0.72, anchored: false },
        RF: { x: 1.40, y: 0.72, anchored: false },
      },
      expect: { LH: 'yellow', RH: 'yellow' },
    },
    {
      name: '3-hold stance (LF under CoM)',
      id: 'P4',
      effort: 'Easy', guide: { title: 'Three points', tip: 'One foot under the hips. Easy, but not a full rest.' },
      note: 'Two long arms + one foot under the hips = easy, not rest',
      onWall: true,
      pelvisX: 1.18, pelvisY: 1.04, tilt: 0,
      limbs: {
        LH: { x: 0.98, y: 2.08, anchored: true },
        RH: { x: 1.54, y: 2.06, anchored: true },
        LF: { x: 1.14, y: 0.28, anchored: true },
        RF: { x: 1.40, y: 0.48, anchored: false },
      },
      expect: { LH: 'green', RH: 'yellow', LF: 'yellow', RF: 'green' },
    },
    {
      name: 'Adding unloaded RF (high/wide)',
      id: 'T2',
      effort: 'Easy',
      note: 'Weight stays on LF; placing RF must NOT turn red or hurt!',
      onWall: true,
      pelvisX: 1.18, pelvisY: 1.04, tilt: 0,
      limbs: {
        LH: { x: 0.98, y: 2.08, anchored: true },
        RH: { x: 1.54, y: 1.88, anchored: true },
        LF: { x: 1.14, y: 0.28, anchored: true },
        RF: { x: 1.72, y: 0.90, anchored: true },
      },
      expect: { LH: 'green', RH: 'green', LF: 'green', RF: 'green' },
    },
    {
      name: 'High step, lower foot on',
      id: 'P5',
      note: 'Bent high leg, but the lower leg still shares the weight',
      effort: 'Tiring', guide: { title: 'High step, foot below', tip: 'Lower foot still on: it carries you, the bent leg waits.' },
      onWall: true,
      pelvisX: 1.08, pelvisY: 1.20, tilt: 0,
      limbs: {
        LH: { x: 0.96, y: 2.02, anchored: true },
        RH: { x: 1.52, y: 2.06, anchored: true },
        LF: { x: 1.12, y: 0.98, anchored: true },
        RF: { x: 1.45, y: 0.52, anchored: true },
      },
      expect: { LH: 'yellow', RH: 'green', LF: 'yellow', RF: ['green', 'yellow'] },
    },
    {
      name: 'High-step loaded (weight on LF)',
      id: 'P11',
      note: 'Lower foot released: everything is on the bent leg = RED',
      effort: 'Very hard', guide: { title: 'Stand up on a high step', tip: 'Lower foot off: one deeply bent leg lifts you.' },
      onWall: true,
      pelvisX: 1.08, pelvisY: 1.20, tilt: 0,
      limbs: {
        LH: { x: 0.96, y: 2.02, anchored: true },
        RH: { x: 1.52, y: 2.06, anchored: true },
        LF: { x: 1.12, y: 0.98, anchored: true },
        RF: { x: 1.45, y: 0.52, anchored: false },
      },
      expect: { LF: 'red' },
    },
    {
      name: 'Wide split (weight centered)',
      id: 'P2',
      effort: 'Easy', guide: { title: 'Wide split', tip: 'Hips centered, arms long. Close to a rest, but wide legs push sideways.' },
      note: 'Wide but centered with long arms = nearly a rest',
      onWall: true,
      pelvisX: 1.30, pelvisY: 0.96, tilt: 0,
      limbs: {
        LH: { x: 0.95, y: 1.98, anchored: true },
        RH: { x: 1.65, y: 1.98, anchored: true },
        LF: { x: 0.66, y: 0.44, anchored: true },
        RF: { x: 1.94, y: 0.44, anchored: true },
      },
      expect: { LF: 'green', RF: 'green' },
    },
    {
      name: 'Side pull on straight right arm',
      id: 'P7', guide: { title: 'Side pull', tip: 'One long arm, both legs off to one side.' },
      effort: 'Easy',
      note: 'Hanging off to the left, right arm and legs extended = comfortable, not RED',
      onWall: true,
      pelvisX: 1.30, pelvisY: 1.05, tilt: 0,
      limbs: {
        LH: { x: 1.00, y: 1.00, anchored: false },
        RH: { x: 1.90, y: 1.93, anchored: true },
        LF: { x: 1.60, y: 0.39, anchored: true },
        RF: { x: 1.83, y: 0.39, anchored: true },
      },
      expect: { RH: ['green', 'yellow'], LF: ['green', 'yellow'], RF: ['green', 'yellow'] },
    },
    {
      name: 'Straight arm over one leg',
      id: 'P6',
      note: 'One leg under the hips, one long arm overhead = easy way to pull up',
      effort: 'Easy', guide: { title: 'Straight arm + one leg', tip: 'Leg under your hips, arm long. Let the leg do the work.' },
      onWall: true,
      pelvisX: 1.30, pelvisY: 1.05, tilt: 0,
      limbs: {
        LH: { x: 1.00, y: 1.00, anchored: false },
        RH: { x: 1.52, y: 2.10, anchored: true },
        LF: { x: 1.30, y: 0.28, anchored: true },
        RF: { x: 1.52, y: 0.55, anchored: false },
      },
      expect: { RH: ['green', 'yellow'], LF: 'green' },
    },
    {
      name: 'One straight arm, no feet',
      id: 'P12',
      note: 'Lose the leg and a straight arm can barely hold you: climbing this way must not work',
      effort: 'Very hard', guide: { title: 'One arm, no feet', tip: 'You can barely hold on. This burns a lot of effort.' },
      onWall: true,
      pelvisX: 1.30, pelvisY: 1.05, tilt: 0,
      limbs: {
        LH: { x: 1.00, y: 1.00, anchored: false },
        RH: { x: 1.60, y: 2.09, anchored: true },
        LF: { x: 1.20, y: 0.31, anchored: false },
        RF: { x: 1.40, y: 0.31, anchored: false },
      },
      expect: { RH: 'red' },
    },
    {
      name: 'Off-balance barn door',
      id: 'P9',
      effort: 'Tiring', guide: { title: 'Barn door', tip: 'Body far out from your feet, legs barely helping.' },
      note: 'CoM swung far right outside feet = counter-arm LH stressed',
      onWall: true,
      pelvisX: 1.66, pelvisY: 1.10, tilt: 0.14,
      limbs: {
        LH: { x: 1.04, y: 1.96, anchored: true },
        RH: { x: 1.68, y: 2.08, anchored: true },
        LF: { x: 0.94, y: 0.42, anchored: true },
        RF: { x: 1.22, y: 0.40, anchored: true },
      },
      expect: { LH: ['yellow', 'red'] },
    },
    // Kinds of hold: the same few stances, changing only what you hold or stand on
    {
      name: 'Jugs',
      id: 'H1', effort: 'Tiring',
      note: 'The stance to compare the next ones with',
      onWall: true,
      pelvisX: 1.3, pelvisY: 1, tilt: 0,
      limbs: {
        LH: { x: 1, y: 1.85, anchored: true },
        RH: { x: 1.6, y: 1.85, anchored: true },
        LF: { x: 1.1, y: 0.4, anchored: true },
        RF: { x: 1.5, y: 0.4, anchored: true },
      },
      expect: { LH: 'green', RH: 'green', LF: 'yellow', RF: 'yellow' },
    },
    {
      name: 'Slopers',
      id: 'H2', effort: 'Tiring',
      note: 'Nothing to hook: pulling yourself in is what tires',
      onWall: true,
      pelvisX: 1.3, pelvisY: 1, tilt: 0,
      limbs: {
        LH: { x: 1, y: 1.85, anchored: true, grip: { kind: 'sloper' } },
        RH: { x: 1.6, y: 1.85, anchored: true, grip: { kind: 'sloper' } },
        LF: { x: 1.1, y: 0.4, anchored: true },
        RF: { x: 1.5, y: 0.4, anchored: true },
      },
      expect: { LH: 'yellow', RH: 'yellow', LF: 'yellow', RF: 'yellow' },
    },
    {
      name: 'Edges, slot on top',
      id: 'H3', effort: 'Tiring',
      note: 'You pull down on them: as good as it gets for an edge',
      onWall: true,
      pelvisX: 1.3, pelvisY: 1, tilt: 0,
      limbs: {
        LH: { x: 1, y: 1.85, anchored: true, grip: { kind: 'edge', dir: 0 } },
        RH: { x: 1.6, y: 1.85, anchored: true, grip: { kind: 'edge', dir: 0 } },
        LF: { x: 1.1, y: 0.4, anchored: true },
        RF: { x: 1.5, y: 0.4, anchored: true },
      },
      expect: { LH: 'green', RH: 'green', LF: 'yellow', RF: 'yellow' },
    },
    {
      name: 'Side pull, bent arm',
      id: 'H4', effort: 'Hard',
      note: 'The hand pulls in, towards your body. Compare with H5',
      onWall: true,
      pelvisX: 1.3, pelvisY: 1.02, tilt: 0,
      limbs: {
        LH: { x: 1, y: 1, anchored: false },
        RH: { x: 1.6, y: 1.55, anchored: true, grip: { kind: 'edge', dir: 270 } },
        LF: { x: 1.4, y: 0.4, anchored: true },
        RF: { x: 1.7, y: 0.4, anchored: true },
      },
      expect: { RH: 'yellow' },
    },
    {
      name: 'Gaston, bent arm',
      id: 'H5', effort: 'Hard',
      note: 'The opposite of H4: same hold and arm, but the hand pulls out, as if opening a lift door. Arms are weaker that way',
      onWall: true,
      pelvisX: 1.3, pelvisY: 1.02, tilt: 0,
      limbs: {
        LH: { x: 1, y: 1, anchored: false },
        RH: { x: 1.6, y: 1.55, anchored: true, grip: { kind: 'edge', dir: 90 } },
        LF: { x: 0.9, y: 0.4, anchored: true },
        RF: { x: 1.2, y: 0.4, anchored: true },
      },
      expect: { RH: 'red' },
    },
    {
      name: 'Edges, slots inside and tilted',
      id: 'H6', effort: 'Tiring',
      note: 'The holds of Tilted (white 7b): pull down and outwards at once',
      onWall: true,
      pelvisX: 1.3, pelvisY: 1, tilt: 0,
      limbs: {
        LH: { x: 1, y: 1.85, anchored: true, grip: { kind: 'edge', dir: 310 } },
        RH: { x: 1.6, y: 1.85, anchored: true, grip: { kind: 'edge', dir: 50 } },
        LF: { x: 1.1, y: 0.4, anchored: true },
        RF: { x: 1.5, y: 0.4, anchored: true },
      },
      expect: { LH: 'green', RH: 'green', LF: 'yellow', RF: 'yellow' },
    },
    {
      name: 'Edges upside down, overhead',
      id: 'H7', effort: 'Tiring',
      note: 'Underclings above you: nothing to pull on',
      onWall: true,
      pelvisX: 1.3, pelvisY: 1, tilt: 0,
      limbs: {
        LH: { x: 1, y: 1.85, anchored: true, grip: { kind: 'edge', dir: 180 } },
        RH: { x: 1.6, y: 1.85, anchored: true, grip: { kind: 'edge', dir: 180 } },
        LF: { x: 1.1, y: 0.4, anchored: true },
        RF: { x: 1.5, y: 0.4, anchored: true },
      },
      expect: { LH: 'yellow', RH: 'yellow', LF: 'yellow', RF: 'yellow' },
    },
    {
      name: 'Edges upside down, at the waist',
      id: 'H8', effort: 'Tiring',
      note: 'Underclings where they work: fingers curled behind them, you pull up and your legs push',
      onWall: true,
      pelvisX: 1.3, pelvisY: 1, tilt: 0,
      limbs: {
        LH: { x: 1.05, y: 1.2, anchored: true, grip: { kind: 'edge', dir: 180 } },
        RH: { x: 1.55, y: 1.2, anchored: true, grip: { kind: 'edge', dir: 180 } },
        LF: { x: 1.1, y: 0.4, anchored: true },
        RF: { x: 1.5, y: 0.4, anchored: true },
      },
      expect: { LH: 'green', RH: 'green', LF: 'yellow', RF: 'yellow' },
    },
    {
      name: 'Side pull, leaning away',
      id: 'H9', effort: 'Tiring',
      note: 'The edge loads towards you: lean back on a long arm',
      onWall: true,
      pelvisX: 1.3, pelvisY: 1.05, tilt: 0,
      limbs: {
        LH: { x: 1, y: 1, anchored: false },
        RH: { x: 1.9, y: 1.93, anchored: true, grip: { kind: 'edge', dir: 270 } },
        LF: { x: 1.6, y: 0.39, anchored: true },
        RF: { x: 1.83, y: 0.39, anchored: true },
      },
      expect: { RH: 'red', LF: 'green', RF: 'yellow' },
    },
    {
      name: 'Side pull, wrong side',
      id: 'H10', effort: 'Very hard',
      note: 'Same position, but the slot faces you',
      onWall: true,
      pelvisX: 1.3, pelvisY: 1.05, tilt: 0,
      limbs: {
        LH: { x: 1, y: 1, anchored: false },
        RH: { x: 1.9, y: 1.93, anchored: true, grip: { kind: 'edge', dir: 90 } },
        LF: { x: 1.6, y: 0.39, anchored: true },
        RF: { x: 1.83, y: 0.39, anchored: true },
      },
      expect: { RH: 'red', LF: 'red', RF: 'green' },
    },
    {
      name: 'Side pull, two-way edge',
      id: 'H11', effort: 'Tiring',
      note: 'Works whichever side you hang on',
      onWall: true,
      pelvisX: 1.3, pelvisY: 1.05, tilt: 0,
      limbs: {
        LH: { x: 1, y: 1, anchored: false },
        RH: { x: 1.9, y: 1.93, anchored: true, grip: { kind: 'edge', dir: 90, both: true } },
        LF: { x: 1.6, y: 0.39, anchored: true },
        RF: { x: 1.83, y: 0.39, anchored: true },
      },
      expect: { RH: 'red', LF: 'green', RF: 'yellow' },
    },
    {
      name: 'Dead hang on slopers',
      id: 'H12', effort: 'Very hard',
      note: 'P10 on slopers',
      onWall: true,
      pelvisX: 1.3, pelvisY: 1.1, tilt: 0,
      limbs: {
        LH: { x: 1.08, y: 2.15, anchored: true, grip: { kind: 'sloper' } },
        RH: { x: 1.52, y: 2.15, anchored: true, grip: { kind: 'sloper' } },
        LF: { x: 1.2, y: 0.36, anchored: false },
        RF: { x: 1.4, y: 0.36, anchored: false },
      },
      expect: { LH: 'red', RH: 'red' },
    },
    {
      name: 'Wide feet on jugs',
      id: 'H13', effort: 'Tiring',
      note: 'The stance to compare the next two with',
      onWall: true,
      pelvisX: 1.3, pelvisY: 0.95, tilt: 0,
      limbs: {
        LH: { x: 1, y: 1.85, anchored: true },
        RH: { x: 1.6, y: 1.85, anchored: true },
        LF: { x: 0.85, y: 0.45, anchored: true },
        RF: { x: 1.75, y: 0.45, anchored: true },
      },
      expect: { LH: 'green', RH: 'green', LF: 'green', RF: 'green' },
    },
    {
      name: 'Wide feet, edges the right way',
      id: 'H14', effort: 'Tiring',
      note: 'Each foot pushes out into its slot, but your weight still goes mostly down, across it',
      onWall: true,
      pelvisX: 1.3, pelvisY: 0.95, tilt: 0,
      limbs: {
        LH: { x: 1, y: 1.85, anchored: true },
        RH: { x: 1.6, y: 1.85, anchored: true },
        LF: { x: 0.85, y: 0.45, anchored: true, grip: { kind: 'edge', dir: 270 } },
        RF: { x: 1.75, y: 0.45, anchored: true, grip: { kind: 'edge', dir: 90 } },
      },
      expect: { LH: 'green', RH: 'green', LF: 'yellow', RF: 'yellow' },
    },
    {
      name: 'Wide feet, edges the wrong way',
      id: 'H15', effort: 'Tiring',
      note: 'Barely worse: with the slot sideways, a foot mostly stands on friction either way',
      onWall: true,
      pelvisX: 1.3, pelvisY: 0.95, tilt: 0,
      limbs: {
        LH: { x: 1, y: 1.85, anchored: true },
        RH: { x: 1.6, y: 1.85, anchored: true },
        LF: { x: 0.85, y: 0.45, anchored: true, grip: { kind: 'edge', dir: 90 } },
        RF: { x: 1.75, y: 0.45, anchored: true, grip: { kind: 'edge', dir: 270 } },
      },
      expect: { LH: 'yellow', RH: 'yellow', LF: 'yellow', RF: 'yellow' },
    },
    {
      name: 'Feet on chips',
      id: 'H16', effort: 'Tiring',
      note: 'Chips are small, but a foot stands on them like on a jug',
      onWall: true,
      pelvisX: 1.3, pelvisY: 1, tilt: 0,
      limbs: {
        LH: { x: 1, y: 1.85, anchored: true },
        RH: { x: 1.6, y: 1.85, anchored: true },
        LF: { x: 1.1, y: 0.4, anchored: true, grip: { kind: 'chip' } },
        RF: { x: 1.5, y: 0.4, anchored: true, grip: { kind: 'chip' } },
      },
      expect: { LH: 'green', RH: 'green', LF: 'yellow', RF: 'yellow' },
    },
  ];

  global.ChalkPhysics = {
    CONFIG,
    HOLD_PALETTE,
    LIMB_KEYS,
    LIMB_META,
    clamp,
    lerp,
    dist,
    stressToBand,
    stressToColor,
    stressToRGBA,
    solveTwoBoneIK,
    minLimbDist,
    getBodyAnchors,
    computeSkeleton,
    evaluatePose,
    effortOf,
    BENCHMARK_POSES,
  };
})(window);
