/* Chalk — what the game, the ? screen and poses.html share: tuning, the body's proportions, 2-bone IK and
 * the benchmark poses. How hard each limb works is in strain.js. Exposed as window.ChalkPhysics.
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
    holdSnapRadius: 0.2,     // letting go of a limb, or of the body, grabs a hold this close
    holdGrabRadius: 0.1,     // a hold pulls a dragged hand or foot in from this close
    holdSightRadius: 0.6,    // a limb in the air shows the hold it is nearing from this far
    floorSnapHeight: 0.24,
    // Allow crisp full extension (100%) before pull-off strain begins
    softStretchRatio: 1.01,
    demoSpeed: 0.6,           // m/s: the hips of your partner showing a step in a lesson; their hands and feet go faster
    grabStretch: 1.08,        // how far past its reach a limb still grabs, let go of itself or left in the air when you let go of the body
    snapStretchRatio: 1.27,
    lastFootStretchRatio: 1.45, // the last foot on holds out longer, so a pull-up is deliberate, but it comes off before your hands do
    lastHandStretchRatio: 1.55,  // ...and so does the last hand
    campusMoveCost: 20,         // core spent moving a hand with no leg helping, however fast you are
    gravitySagRate: 0.09,
    driftFresh: 0.1,         // share of the sag and sideways drift while your limbs are fresh and at ease...
    driftSpent: 0.6,         // ...and when one is at its limit
    // An arm that needs more than all its strength holds for a moment, and then gives way until it is long (RULES.md E19)
    giveDelay: 0.4,          // how long it holds (s), and as long to get that back
    giveSpeed: 0.37,         // how fast you sink at twice its strength (m/s); half of that at one and a half times
    minPelvisY: 0.34,
    maxWallMargin: 0.36,     // the hips stay this far from the ends of the wall, room for a hanging arm (m)

    // Tension is strain (strain.js) on a scale of 0..1, and this is where its colours change: at 25, 35 and 69% strain
    greenMax: 0.34,          // green recovers...
    steadyMax: 0.468,        // ...yellow neither tires nor recovers...
    fullMin: 0.789,          // ...orange tires, and from here red tires as fast as it can
    halfTension: 0.66,       // at half of its strength

    // Energy and recovery
    restThreshold: 0.34,     // a limb working less than this is at ease: no groan, and steady legs with no hand on
    holdRecoveryRate: 0.18,  // recovery/sec while the rope holds you
    freeRecoveryRate: 0.30,  // recovery/sec while dangling free
    wallRecovery: 0.37,      // share of that when hanging on the wall: a bad position has to cost something
    slipFatigueReset: 0.52,
    catchUpSpeed: 0.6,       // once a hold you pulled on lets go, the hips go on to the finger at the pace they had, or this if slower (m/s)
    bodySensitivity: 0.0046,
    dragFine: 90,             // a body drag longer than this (px)...
    dragBoost: 3,             // ...counts this many times over for the rest of the way
    sweatRate: 0.07,          // chalk, then sweat, on a hand in the red: from chalked to soaked in about 14 s; slower the less it works
    sweatPenalty: 1,          // extra fatigue at full sweat: 1 = tires twice as fast
    chalkTime: 0.9,           // seconds in the bag from soaked to fully chalked; less the less the hand needs
    chalkSnapRadius: 0.16,    // how close a dragged hand has to get to the bag (m)
    jumpHeight: 4,            // JUMP! shows up to here (m, your highest hand or foot). A jump never kills
    deadlySlip: 2.4,          // a fall you did not choose kills from higher than this: you are not ready to land
    // How far the hips drop (m) before your legs hurt at all, and where they hurt the most
    hurtJump: [1.3, 2.6],
    hurtSlip: [0.2, 1.2],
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
    belayerSpeed: 2.0,        // m/s along the mat with far to go...
    belayerStroll: 1.1,       // ...and when it is only a step or two
    chalkDrop: 0.04,         // the chalk bag sits this far below the hips...
    harnessRise: 0.13,        // ...and the belay clips on this far above them (m)
    footSupportForRest: 0.4,  // with your feet carrying this share, moving a hand costs no burst of effort
    footMaxAboveHip: 0.10,    // highest a foot can be lifted, relative to the hip (m)
    highFootTireRate: 0.6,    // fatigue/sec for a foot above that, plus this much more
    highFootTireGain: 5,      // per metre further up (see RULES.md E11)
    noHandDrainSlow: 0.12,    // fatigue/sec for the legs with no hand on: straight and balanced
    noHandDrainFast: 1.4,     // and off balance: under a second to move
    belayClipY: 0.9,          // the free end of an auto belay cord waits here, near the mat (m)
    cordUpSpeed: 5,           // a cord let go is pulled up to its device (m/s)...
    cordDownSpeed: 2.5,       // ...and comes back down slower when you ask for it
    litterTime: 3,            // seconds a dropped quickdraw lies on the mat
    // The climbing rope in the gym (RULES.md MK9)
    swingPush: 2.6,           // how hard moving your body swings it (m/s2)
    swingMost: 0.4,           // it never leans more than this (rad)
    swingCalm: 0.28,          // how soon it settles with you on it, and
    swingCalmEmpty: 0.7,      // on its own
    // The brushes for the holds: how long with the stick (m), how far before the boulder and how high they hang, and
    // whether they are for one hand
    brushes: [
      { length: 2.8, before: 0.78, up: 0.15, single: false, color: '#fb923c' },
      { length: 2.2, before: 0.52, up: 0.15, single: false, color: '#2dd4bf' },
      { length: 0.34, before: 0.27, up: 1.15, single: true, color: '#facc15' },
    ],
    brushReach: 0.25,         // how close to the stick a hand must be to take it (m)...
    brushLowReach: 0.4,       // ...and to one on the mat...
    brushStoop: 0.3,          // ...which can be this far past your arm: you bend down for it (m)
    brushHomeReach: 0.35,     // let go this close to its place on the wall, it goes back there (m)
    brushSize: 0.06,          // how far around its tip the brush cleans (m)
    cordReach: 0.14,          // how close a passing hand takes the clip at the end of the cord (m)
    cordDwell: 0.2,           // the hand has to stay on the clip this long, so a passing swipe misses it (s)
    unhookTime: 1,            // a hand has to stay at the waist this long to take the belay off (s)
    tapTime: 0.3,             // a touch on a limb's card longer than this is not a tap (s)...
    tapSlack: 10,             // ...nor is one that moved further than this (px)
    leanMost: 0.8,            // how far you can ask the body to lean with the wheel (rad); by itself it leans up to 0.26
    leanGive: 0.7,            // share of that it gives up when a limb is at its limit
    doubleTap: 0.35,          // after a yellow button, no button takes a tap for this long (s)
    lowerSpeed: 0.7,          // how fast the belay lets you down (m/s)
    // A limb held in the air (see RULES.md C6): for one far out, scaled down nearer to hanging
    poiseEffortDrain: 0.5,    // effort/sec
    poiseMinStrain: 0.25,     // share of it for a limb held close to where it would hang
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

  // Closest a hand/foot can get to its shoulder/hip before the joint folds past its limit
  function minLimbDist(isArm) {
    const L1 = isArm ? CONFIG.upperArm : CONFIG.thigh;
    const L2 = isArm ? CONFIG.foreArm : CONFIG.shin;
    const minAngle = degToRad(isArm ? CONFIG.minElbowDeg : CONFIG.minKneeDeg);
    return Math.sqrt(L1 * L1 + L2 * L2 - 2 * L1 * L2 * Math.cos(minAngle));
  }

  function stressToBand(value) {
    const { greenMax, steadyMax, fullMin } = CONFIG;
    return value <= greenMax ? 'green' : value <= steadyMax ? 'yellow' : value < fullMin ? 'orange' : 'red';
  }

  const BAND_RGB = { green: [34, 197, 94], yellow: [250, 204, 21], orange: [249, 115, 22], red: [220, 38, 38] };
  // For the colour-blind, as a setting: 'green' is blue, and each of the others is further from the next, also in how dark it is
  const BLIND_RGB = { green: [47, 125, 246], yellow: [253, 224, 71], orange: [249, 139, 43], red: [168, 20, 20] };
  const bands = () => (global.ChalkLang?.blind ? BLIND_RGB : BAND_RGB);
  // What else says something by its colour: ready or done, its paler shade, not there yet, and the control in use
  const SIGNALS = { good: '#22c55e', pale: '#86efac', near: '#38bdf8', active: '#2dd4bf' };
  const BLIND_SIGNALS = { good: '#3d8bff', pale: '#93c5fd', near: '#f8fafc', active: '#4f8bff' };
  const signals = () => (global.ChalkLang?.blind ? BLIND_SIGNALS : SIGNALS);
  const stressToColor = (value, alpha = 1) => `rgba(${bands()[stressToBand(value)].join(', ')}, ${alpha})`;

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
    // A knee also wants to be up: with the foot far out to a side, or crossed over, it must not sag below the leg
    const yWeight = isArm ? -0.18 : 0.8;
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
      jointAngleDeg: straight ? 180 : radToDeg(Math.acos(cosInterior)),
      bend,
      bendBlend,
    };
  }

  // Where the body tends to lean when you ask for `asked`: it gives up part of it as its limbs work harder (RULES.md C11).
  // worst: the one that works hardest, or is most tired, 0 to 1
  const leanTowards = (natural, asked, worst) => lerp(natural, asked, 1 - CONFIG.leanGive * Math.min(1, worst) ** 2);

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
      expect: { LH: 'orange', RH: 'orange', LF: 'green', RF: 'green' },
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
      expect: { LH: 'orange', RH: 'orange' },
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
      expect: { LF: 'orange' },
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
      expect: { RH: ['yellow', 'orange'], LF: ['green', 'yellow'], RF: ['green', 'yellow'] },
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
        LH: { x: 1, y: 1.85, anchored: true, grip: { sloper: true } },
        RH: { x: 1.6, y: 1.85, anchored: true, grip: { sloper: true } },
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
      expect: { RH: 'orange' },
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
      expect: { RH: 'orange' },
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
      expect: { RH: 'orange', LF: 'green', RF: 'yellow' },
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
      name: 'Dead hang on slopers',
      id: 'H12', effort: 'Very hard',
      note: 'P10 on slopers',
      onWall: true,
      pelvisX: 1.3, pelvisY: 1.1, tilt: 0,
      limbs: {
        LH: { x: 1.08, y: 2.15, anchored: true, grip: { sloper: true } },
        RH: { x: 1.52, y: 2.15, anchored: true, grip: { sloper: true } },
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
    bands,
    signals,
    solveTwoBoneIK,
    minLimbDist,
    leanTowards,
    getBodyAnchors,
    computeSkeleton,
    BENCHMARK_POSES,
  };
})(window);
