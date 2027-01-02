/* Chalk — Mobile-first 2D IK Climbing Demo
 * Decoupled subsystems:
 *   1. Config & Route Data
 *   2. Analytical 2-Bone IK Solver
 *   3. Per-Limb Tension, Recovery, Pull-Off Strain & Effort
 *   4. Pointer Input & '+' Control Pad State Machine
 *   5. Indoor Climbing Gym Renderer & Camera
 *   6. Main Loop & HUD Sync
 */

(() => {
  'use strict';

  // ---------------------------------------------------------------------------
  // 1. Shared Physics, Config, Route & IK (from physics.js)
  // ---------------------------------------------------------------------------
  const {
    CONFIG,
    LIMB_KEYS,
    LIMB_META,
    clamp,
    lerp,
    dist,
    stressToColor,
    signals,
    solveTwoBoneIK,
    minLimbDist,
    leanTowards,
    getBodyAnchors,
  } = window.ChalkPhysics;
  const { evaluatePose, advise, anglesOf, colour, TIRE_MOST } = window.ChalkStrain;

  const { paletteFor, radiusOf, spotsOf, edgeTowards, shared, gripAt, addMark, packMarks, unpackMarks, drawHold, stamp, stampHold, drawTip, drawDialArc, drawDialLine } = window.ChalkHolds;

  // The wall layout (see level.js). The editor changes `level` and calls applyLevel().
  let level = window.ChalkMaps.wall(); // every loaded map, side by side
  let HOLDS = [];
  let boardsAt = null; // where the piece of wall with the hangboards starts, if this wall has them...
  let ropeAt = null;   // ...and the one with the climbing rope
  let bounds = null;  // edges of the board, from what is on it
  let editing = false;
  let selected = -1;  // block picked in the editor
  let group = [];     // everything picked at once in the editor: { list, index } each
  let pivot = null;   // what they turn round: { x, y }
  const PIVOT_ARM = 44; // px from there down to the knob that moves it, so the finger does not cover it
  let box = null;     // being drawn round what to pick: { x0, y0, x1, y1 }
  let picked = null;  // bolt, anchor or belay picked in the editor: { list, index }
  let zoom = 1;       // editor only: how far in or out the wall is
  let baseScale = 100; // px per metre at zoom 1, which the climb always uses
  let show = null;    // watching a recorded climb: what to put back afterwards
  let look = null;    // you are looking around the wall: { fingers on it, strayed, active } (see lookDown)
  let test = null;    // test mode: { x, y, real } where the climber was dropped
  let coach = null; // a lesson is running (tutorial.js)
  let guest = null;     // somebody else climbing in the gym (gymbot.js): { state, show, belays: those of their climb,
                        // rope: whether it is out, ropeShow: how much of it shows (0..1), edges: of what you see (viewEdges) }
  let hosting = false;  // what runs now is about them (asGuest)
  const sandbox = () => test !== null && !test.real; // nothing can slip or fall. Never in a lesson: it is the same game

  // The chalk and rubber on the holds, remembered on this device. Only for the looks, so it is never saved with a map.
  // Kept by the place of a hold in its own map, which stays the same when the maps move along the wall. The holds
  // used last come last. What was saved stays packed, as { packed }, until its hold is on the wall
  const MARKS_KEPT = 'chalk.marks';
  const MOST_KEPT = 6000; // marks in all, about 120 kB. Past that, the holds not used for longest lose theirs
  const marksOn = new Map();
  let trip = null;       // where you are on your way to (setOff)
  let marksNew = false;   // some are not saved yet
  let marksSaved = 0;     // how long ago they were (s)
  try {
    for (const [key, list] of JSON.parse(window.localStorage.getItem(MARKS_KEPT)) || []) {
      if (typeof key === 'string' && Array.isArray(list)) marksOn.set(key, { packed: list.filter(Array.isArray) });
    }
  } catch (_) { /* none yet, or unreadable: a clean wall */ }

  function saveMarks() {
    if (!marksNew || window.ChalkHeadless) return;
    marksNew = false;
    let room = MOST_KEPT;
    const kept = [];
    for (const [key, marks] of [...marksOn].reverse()) {
      const list = marks.packed || packMarks(marks);
      room -= list.length;
      if (room < 0) break;
      if (list.length) kept.push([key, list]);
    }
    try { window.localStorage.setItem(MARKS_KEPT, JSON.stringify(kept.reverse())); } catch (_) { /* no room: only until it is closed */ }
  }
  window.addEventListener('pagehide', saveMarks);
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveMarks(); });

  const markKey = (h) => [Math.round((h.x - window.ChalkMaps.shiftAt(h.x)) * 100), Math.round(h.y * 100), h.color, h.kind, h.shape, h.dir, h.big, h.both, h.sloper].join();

  // The marks on a hold, if it has any
  function marksOf(hold) {
    const key = markKey(hold);
    const marks = marksOn.get(key);
    if (marks?.packed) marksOn.set(key, unpackMarks(hold, marks.packed)); // keeps its turn
    return marksOn.get(key);
  }

  const Board = window.ChalkLightBoard;
  const { T } = window.ChalkLang;
  function applyLevel() {
    HOLDS = level.holds.map((h, i) => ({ ...h, id: `b${i}`, r: radiusOf(h), marks: marksOf(h), spots: { hand: spotsOf(h, 'hand'), foot: spotsOf(h, 'foot') } }));
    bounds = window.ChalkLevel.bounds(level);
    boardsAt = level.gear?.boards ?? null;
    ropeAt = level.gear?.rope ?? null;
    if (boardsAt !== null) HOLDS.push(...window.ChalkBoards.gripsAt(boardsAt).map((h) => ({ ...h, marks: marksOf(h) })));
    if (ropeAt !== null) HOLDS.push(...window.ChalkBoards.ropeGrips());
  }
  applyLevel();


  // ---------------------------------------------------------------------------
  // Game State
  // ---------------------------------------------------------------------------
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const effortMeterEl = document.getElementById('effortMeter');
  const effortValueEl = document.getElementById('effortValue');
  const heightPillEl = document.getElementById('heightPill');
  const endOverlayEl = document.getElementById('endOverlay');
  const endBadgeEl = document.getElementById('endBadge');
  const endTitleEl = document.getElementById('endTitle');
  const endStatsEl = document.getElementById('endStats');
  const playAgainBtn = document.getElementById('playAgainBtn');
  const endChoiceEl = document.getElementById('endChoice'); // save or discard, in its place
  const topBannerEl = document.getElementById('topBanner');
  const shoutBtn = document.getElementById('shoutBtn');
  const lowerBtn = document.getElementById('lowerBtn');
  const howBtn = document.getElementById('howBtn');
  const askRopeBtn = document.getElementById('askRopeBtn');
  const boardBtn = document.getElementById('boardBtn');
  const mapNavEl = document.getElementById('mapNav');

  let view = {
    width: 390,
    height: 820,
    dpr: 1,
    wallHeightPx: 468,
    padTop: 468,
    padHeight: 352,
    centerX: 195,
    centerY: 644,
    centerRadius: 46,
    wheelRadius: 69, // the outside of the wheel round the body button
    joystickRadius: 112,
    scale: 100, // px per meter
  };

  let state = null;
  let lastTime = 0;
  // The hips ease towards their target by a share of dt each frame. A drift added to that target must
  // therefore not be scaled by dt too, or it would depend on the screen's refresh rate
  const DRIFT_STEP = 1 / 60;

  function createLimbState(key, x, y, onFloor = false) {
    return {
      key,
      x,
      y,
      holdId: null,
      seat: 0,         // which of the spots of its hold it is on...
      turn: null,      // ...and the way that one faces (holds.js)
      onFloor,
      offMat: false,   // feet only: you took it off the mat with a tap, so it does not go back by itself (letFootHang)
      tension: 0,      // instantaneous 0..1
      drain: 0,        // how fast it tires for another reason: held in the air, or legs with no hand on (per second)
      fatigue: 0,      // accumulated 0..1 (recovers in green!)
      pullStrain: 0,   // pull-off snap warning 0..1
      chalk: 1,        // hands only, 1..0; wears off as they work, and only then do they sweat
      sweat: 0,        // hands only, 0..1; stays until chalked
      slipFlash: 0,    // brief visual flash timer
      vx: 0,
      vy: 0,
      poise: null,     // {x, y} from the shoulder/hip: a limb let go in the air keeps this shape
    };
  }

  const STAND_BACK = 0.13; // how much lower (m) someone standing back from the wall is drawn
  const YOU = { shirt: '#0ea5e9', hair: '#1e293b' };
  const PARTNER = { shirt: '#a855f7', hair: '#facc15' };
  const MATE = { shirt: '#14b8a6', hair: '#1c1917' }; // the partner of the other climber
  const GUEST = { shirt: '#f97316', hair: '#7c2d12' };
  // `loose` is the end of a rope that was let go, while it falls: { x, y, vy, rest }
  const freshRope = () => ({ tied: false, secure: false, carry: null, length: null, clip: -1, lowering: false, loose: null });

  // One go: from the mat, up, and back to the mat. The score you see, the clock and the recording are all this
  const freshGo = () => ({
    started: false,     // effort and time count from the moment you leave the floor
    lean: null,         // the tilt you asked for with the wheel (rad), or null: the body leans by itself
    elapsedTime: 0,
    effort: 0,
    slipCount: 0,
    snapCount: 0,
    maxHeight: 0,
    launch: null,       // the marked hold a boulder was started from
    top: null,          // { time, effort } when a hand first reached a finish
    finish: null,       // the finish a recording of this go proves
    done: null,         // { time, effort } once topped and clipped in
    boulderTop: false,  // the finish of the boulder that was topped
    sent: false,        // back on the mat with the route done: over, until the score is put away
    leftover: false,    // gear from before was up at the start, so it proves nothing
    warned: false,      // your partner has told you so
    fell: false,        // from so high that it kills, or would with deadly falls on: it proves nothing
    maps: new Set(),    // the maps whose holds you used: the next one is within reach
  });
  const gearOnWall = () => state.placed.length + state.clipped.length > 0;
  function startGo() {
    Object.assign(state, freshGo(), { leftover: gearOnWall() });
  }
  // Back on the mat: if the route is done, its recording can be saved. Touching the finish without the belay is not enough. Returns whether it can, as ChalkClimbs.end
  function endGo() {
    if (coach || test) return { canSave: false, why: '' };
    const { started, finish, done, top, leftover, maps } = state;
    if (state.fell) { // the same as if it had killed you
      window.ChalkClimbs.end(null);
      return { canSave: false, why: finish ? 'Not recorded: you fell on the way down.' : '' };
    }
    const strayed = finish && [...maps].some((i) => i !== window.ChalkMaps.indexAt(finish.x));
    return window.ChalkClimbs.end(started && finish && done ? { ...top, hold: finish, leftover, strayed } : null);
  }

  // What a touch starts from, and leaves behind
  const freshTouch = () => ({
    pointerId: null,
    since: state?.time ?? 0,
    strayed: 0,        // how far the finger has been from where it went down (px)
    mode: 'idle',      // 'idle' | 'arming' | 'aiming' | 'body' | 'lean'
    tapped: null,      // in a playback, a tap: 0..1 how long ago it was
    wheelAt: null,     // the direction of the finger from the middle of the wheel, while it turns it (rad)
    limbKey: null,
    hoveredHold: null,
    onHold: false,     // the finger is right on it, close enough to be pulled in
    nearHold: null,    // a hold the finger is close to, but not close enough to take
    onBrush: null,     // where on the stick of a brush the dragged hand would take it: { x, y, s, b }
    atWaist: null,     // 'chalk' or 'clip' while the dragged hand is there
    clipLock: false,   // just clipped on or off: the hand has to leave the waist first
    cordT: 0,          // how long the hand has been on a belay clip
    unhookT: 0,        // 0..1 progress of taking the belay off your harness
    waistUsed: false,  // the hand has done something at the waist: lifting it there grabs nothing
    drawT: 0,          // how long the hand has been on a quickdraw holster
    drawLock: false,   // just took or hung up a quickdraw: the hand has to leave first
    hoveredBolt: -1,
    clipT: 0,          // 0..1 progress of clipping the rope into a quickdraw
    cleanT: 0,         // 0..1 progress of taking a quickdraw off its bolt
    dial: null,        // turning the tilt of the light board: { x, y } it goes round on the screen, { tilt, angle }
    chalkT: 0,         // 0..1 how long the hand has been in the chalk bag: at 1, lifting it there grabs nothing
  });

  function resetGame(spawnX = level.spawn.x) {
    stopLooking();
    window.ChalkAudio?.stopLowering();
    window.ChalkAudio?.setHeartRate(0);
    state = freshState(spawnX);
    placeSwing();

    state.camX = cameraTargetX();
    updateIK();
    showBanner('');
    endOverlayEl.classList.add('hidden');
    endOverlayEl.classList.remove('died');
    updateHUD();
  }

  // A climber standing on the mat at spawnX, with nothing on them
  function freshState(spawnX) {
    return {
      mode: 'playing', // 'playing' | 'lowering' | 'down' (lowered by the belay) | 'fallen'
      ...freshGo(),
      cord: null,         // { key, index }: the hand carrying a belay cord
      hooked: null,       // which belay is clipped to the waist
      reels: reeledIn(spawnX),  // cords that are not where they wait, by belay: { x, y, up }
      swing: { lean: 0, spin: 0, tail: 0, tailSpin: 0, bend: Infinity }, // the climbing rope (swingStep)
      brushes: freshBrushes(), // for the holds; none if they are hidden
      litter: [],         // quickdraws dropped, on their way to the mat or lying on it
      deadly: false,      // the fall under way is from too high
      pain: 0,            // 0..1: how much it will hurt your legs
      hurt: 0,            // 1..0 crouch after landing a fall
      rope: freshRope(), // rope climbing: carry is the hand with the rope
      draws: { LH: false, RH: false }, // quickdraws in hand
      boltLock: { LH: -1, RH: -1 }, // the bolt each hand just used: it has to move away before using it again
      placed: [],         // bolts that have a quickdraw
      clipped: [],        // quickdraws the rope runs through
      knot: null,         // drawing the figure 8: { points, pointerId }
      belayer: { x: spawnX + 0.9, arriving: true }, // they walk in from off screen

      // Climber core (relaxed upright athletic stance on mat with zero strain)
      pelvisX: spawnX,
      pelvisY: 0.72,
      desiredPelvisX: spawnX,
      desiredPelvisY: 0.72,
      pelvisVelY: 0,
      chase: null,             // after something let go, where the hips are led on their way to the finger: { x, y, speed }
      step: { x: 0, y: 0 },    // how far they moved in the last frame (m)
      tilt: 0,
      armStrain: 0,            // the share of its strength the worst arm needs; over 1 it gives way...
      overT: 0,                // ...once it has been bent like that for so long (s)
      effortRate: 0,
      effortLevel: { LH: 0, RH: 0, LF: 0, RF: 0 }, // last effort level sounded, per limb
      effortSince: 99,    // seconds since the last effort sound
      say: null,          // what your partner is saying: { text, life, urgent }
      nagIn: 0,           // seconds until they warn you again about your knot
      isOnFloor: true,

      // Camera (world Y at bottom of top viewport)
      camBottom: -0.26,
      camX: 0,

      // Four limbs: start standing on floor mat, hands relaxed down at sides
      limbs: {
        LH: createLimbState('LH', spawnX - 0.34, 0.70, false),
        RH: createLimbState('RH', spawnX + 0.34, 0.70, false),
        LF: createLimbState('LF', spawnX - 0.14, 0, true),
        RF: createLimbState('RF', spawnX + 0.14, 0, true),
      },

      // Active pointer input state
      input: {
        ...freshTouch(),
        px: 0,
        py: 0,
        startPx: 0,
        startPy: 0,
        startPelvisX: 0,
        startPelvisY: 0,
        aimTargetX: 0,
        aimTargetY: 0,
        fingerX: 0,        // where the finger points on the wall, before the hand snaps to anything
        fingerY: 0,
        originPx: 0,
        originPy: 0,
        originHoldId: null,
        aimMoved: false,
      },

      // Visual juice
      particles: [],
      floaters: [],
      time: 0,
      ik: {},
    };
  }

  // Runs something for the other climber of the gym as it runs for you: on their body, and with their climb as the one being
  // played. So they move, tire, chalk up and sound by the very same code (RULES.md M14)
  function asGuest(run) {
    const yours = { state, level, show };
    guest.edges = viewEdges();
    guest.you = state;
    ({ state, show } = guest);
    if (level.rope !== guest.rope) level = { ...level, rope: guest.rope };
    hosting = true;
    try {
      return run();
    } finally {
      Object.assign(guest, { state, show });
      ({ state, level, show } = yours);
      hosting = false;
    }
  }
  const sounds = () => (hosting ? window.ChalkAudio?.far : window.ChalkAudio);
  // Whether the other climber has this belay, so you cannot take it
  const taken = (b, i) => !hosting && Boolean(guest?.belays.has(b)) && state.hooked !== i && state.cord?.index !== i;

  // Test mode: hang the climber with the hips at (x, y), grabbing whatever is in comfortable reach
  function placeClimber(x, y) {
    const px = clamp(x, bounds.left + CONFIG.maxWallMargin, bounds.right - CONFIG.maxWallMargin);
    const py = clamp(y, CONFIG.minPelvisY, bounds.top);
    test.x = px;
    test.y = py;
    resetGame(px);
    if (py < 1.0) return; // low enough to just stand on the mat

    state.pelvisY = state.desiredPelvisY = py;
    state.isOnFloor = false;
    state.started = true;
    state.camBottom = Math.max(-0.26, py - (view.wallHeightPx / view.scale) * 0.3);

    const { anchors } = getBodyAnchors(px, py, 0);
    // Where each limb would like to be, relative to its shoulder or hip
    const wish = { LH: [-0.08, 0.45], RH: [0.08, 0.45], LF: [-0.1, -0.65], RF: [0.1, -0.65] };
    for (const k of LIMB_KEYS) {
      const limb = state.limbs[k];
      const meta = LIMB_META[k];
      const a = anchors[k];
      const wx = a.x + wish[k][0];
      const wy = a.y + wish[k][1];
      let best = null;
      for (const hold of HOLDS) {
        const spot = spotFor(k, hold, { x: wx, y: wy });
        if (!spot || !inPlay(k, hold) || occupantOf(hold.id, k)) continue;
        const reach = dist(a.x, a.y, spot.x, spot.y);
        if (reach > meta.fullReach || reach < minLimbDist(meta.isArm) || (!meta.isArm && spot.y > py + CONFIG.footMaxAboveHip)) continue;
        const d = dist(wx, wy, spot.x, spot.y);
        if (!best || d < best.d) best = { hold, d };
      }
      limb.onFloor = false;
      limb.holdId = null;
      limb.x = wx;
      limb.y = meta.isArm ? a.y - 0.45 : a.y - 0.7;
      if (best) take(k, best.hold, { x: wx, y: wy });
    }
    updateIK();
  }

  // After editing around the climber: each hand or foot takes the block now closest to it,
  // so a block you nudged pulls the limb along, and one you moved away or removed lets go.
  function regrip() {
    const { anchors } = getBodyAnchors(state.pelvisX, state.pelvisY, state.tilt);
    const held = LIMB_KEYS.filter((k) => state.limbs[k].holdId !== null);
    for (const k of held) state.limbs[k].holdId = null; // ids shift when blocks are removed
    for (const k of held) {
      const limb = state.limbs[k];
      const meta = LIMB_META[k];
      const hold = findNearestHold(limb.x, limb.y, CONFIG.holdSnapRadius, k);
      const spot = hold && spotFor(k, hold, limb);
      limb.pullStrain = 0;
      if (hold && !occupantOf(hold.id, k) && dist(anchors[k].x, anchors[k].y, spot.x, spot.y) <= meta.fullReach * CONFIG.grabStretch) take(k, hold);
    }
    state.cord = null;
    if (state.hooked !== null && (level.rope || !level.belays[state.hooked])) state.hooked = null; // its belay is gone
    state.placed = level.rope ? state.placed.filter((i) => i < level.bolts.length) : [];
    state.clipped = state.clipped.filter((i) => state.placed.includes(i) || (level.rope && level.anchors[i - ANCHOR]));
    unlockRope();
    state.knot = null;
    if (!level.rope) {
      state.rope = freshRope();
      state.draws = { LH: false, RH: false };
    }
    // A fall that happened just before editing is forgotten
    if (state.mode !== 'playing') placeClimber(test.x, test.y);
    else updateIK();
  }

  // Back on the mat after a fall or the belay: your hands are as chalked and as sweaty as they were
  function standAt(x) {
    const { LH, RH } = state.limbs;
    resetGame(x);
    for (const { key, chalk, sweat } of [LH, RH]) Object.assign(state.limbs[key], { chalk, sweat });
  }

  function restart() {
    if (show) return;
    if (test) placeClimber(test.x, test.y);
    else if (state.mode === 'fallen') {
      // Back on the mat right below the fall; after a broken knot your quickdraws are still up
      const left = state.knotGone ? state.placed : [];
      standAt(state.fallX);
      state.placed = left;
      state.leftover = gearOnWall();
    }
    else if (state.mode === 'down') standAt(state.pelvisX); // stay where the belay put you
    else resetGame(window.ChalkMaps.startNear(state.pelvisX)); // the start of the map you are on
  }

  function spawnChalk(x, y, count = 10, color = 'rgba(250,252,255,0.88)') {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 0.25 + Math.random() * 0.85;
      state.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd + 0.25,
        r: 0.015 + Math.random() * 0.025,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
        color,
      });
    }
  }

  function spawnFloater(x, y, text, color = '#ef4444', life = 0.95) {
    state.floaters.push({ x, y, text: T(text), color, life, maxLife: life });
  }

  function triggerHaptic(ms = 12) {
    if (hosting) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(ms);
      } catch (_) {
        // ignore unsupported errors
      }
    }
  }

  function getHoldById(id) {
    if (!id) return null;
    return HOLDS.find((h) => h.id === id) || null;
  }

  // The spots of a hold this limb can use (holds.js): one, two along a big one, and on both lips of a two-way edge.
  // Hands have none on a foot chip. The place in the list is the `seat`
  const spotsFor = (key, hold) => hold.spots[LIMB_META[key].isArm ? 'hand' : 'foot'];
  const others = (key, hold) => LIMB_KEYS.filter((k) => k !== key && state.limbs[k].holdId === hold.id);
  // Who is in the way there. A small hold has room for one limb, whichever spot that is on
  const limbOn = (hold, seat, key) => others(key, hold).find((k) => !shared(hold) || state.limbs[k].seat === seat);

  // The spot a limb at `from` gets: the closest. In between two on a big hold, rather a free one, and then the limb's own side
  function spotFor(key, hold, from) {
    let best = null;
    spotsFor(key, hold).forEach((spot, seat) => {
      const d = dist(from.x, from.y, spot.x, spot.y) + (!shared(hold) ? 0
        : (limbOn(hold, seat, key) ? 0.04 : 0) + ((spot.x - hold.x) * LIMB_META[key].side < 0 ? 0.02 : 0));
      if (!best || d < best.d) best = { ...spot, seat, d };
    });
    return best;
  }

  // On the light board only the lit holds are in, and some of those only for feet. Once you have topped it, all of them help
  // you down (RULES.md LB3, LB5)
  const inPlay = (key, hold) => !hold.light || Boolean(getHoldById(state.boulderTop)?.light) ||
    (hold.light !== 'off' && !(hold.light === 'foot' && LIMB_META[key].isArm));

  // The hold with the closest spot this limb can use
  function findNearestHold(x, y, radius, key, except = null) {
    let best = null;
    let bestD = radius;
    for (const h of HOLDS) {
      if (h.id === except || !inPlay(key, h)) continue;
      for (const spot of spotsFor(key, h)) {
        const d = dist(x, y, spot.x, spot.y);
        if (d > bestD) continue;
        best = h;
        bestD = d;
      }
    }
    return best;
  }

  const sit = (key, hold, seat) => {
    const { x, y, turn } = spotsFor(key, hold)[seat];
    Object.assign(state.limbs[key], { x, y, turn, seat, holdId: hold.id });
  };
  // Puts a limb on the spot closest to `from`. Whoever is there moves over to a free one, on the same lip if it can
  function take(key, hold, from = state.limbs[key]) {
    const limb = state.limbs[key];
    const { seat } = spotFor(key, hold, from);
    const there = limbOn(hold, seat, key);
    if (there) {
      const free = [seat ^ 1, seat ^ 2, seat ^ 3].find((n) => n < spotsFor(key, hold).length && !limbOn(hold, n, key));
      if (free !== undefined) sit(there, hold, free);
    }
    sit(key, hold, seat);
    limb.onFloor = false;
    limb.offMat = false;
    limb.pullStrain = 0;
    limb.poise = null;
    if (state.cord?.key === key) state.cord = null;
    if (state.rope.carry === key) state.rope.carry = null;
  }

  // Where a free limb hangs when nothing holds it up
  function hangSpot(key, anchor) {
    const meta = LIMB_META[key];
    return {
      x: anchor.x + meta.side * (meta.isArm ? 0.15 : 0.06),
      y: Math.max(0.02, anchor.y - (meta.isArm ? 0.50 : 0.68)),
    };
  }

  // How much work holding a limb in the air is: little close to where it would hang, 1 far from there
  function poiseStrain(key) {
    const hang = hangSpot(key, state.body.anchors[key]);
    const far = dist(state.limbs[key].x, state.limbs[key].y, hang.x, hang.y) / (LIMB_META[key].fullReach * 1.8);
    return lerp(CONFIG.poiseMinStrain, 1, clamp(far, 0, 1));
  }

  // Whether the leg still reaches the mat below this foot from the given hip
  function floorInReach(key, anchor, slack = 1) {
    return dist(anchor.x, anchor.y, state.limbs[key].x, 0) <= LIMB_META[key].fullReach * slack;
  }

  // The physics needs to know what each limb is on
  // The dials, where the angle matters: which way each limb pulls, eased so the line glides, and fading in
  function syncDials(who, evaluation, loaded, dt) {
    who.dials = who.dials || {};
    for (const k of LIMB_KEYS) {
      const limb = who.limbs[k];
      const hold = loaded && limb.holdId !== null ? getHoldById(limb.holdId) : null;
      let dial = who.dials[k];
      const angles = hold && anglesOf(k, limb.grip);
      if (angles) {
        // Which way the hold works: an edge its own way, and a round one straight down
        const dir = limb.grip.kind === 'edge' ? limb.grip.dir || 0 : 0;
        if (dial?.hold !== hold || dial.dir !== dir) dial = who.dials[k] = { hold, dir, angles, way: null, show: 0 };
        const pull = (evaluation.forces[k] || [0, 0]).map((v) => -v);
        const size = Math.hypot(...pull);
        // Hardly pulling has no direction worth showing: keep the last one
        if (size > 0.04) dial.way = dial.way ? dial.way.map((v, i) => lerp(v, pull[i] / size, Math.min(1, dt * 6))) : pull.map((v) => v / size);
        dial.show = Math.min(1, dial.show + dt * 4);
      } else if (dial) who.dials[k] = null;
    }
  }

  function syncGrips(who = state) {
    for (const k of LIMB_KEYS) {
      const limb = who.limbs[k];
      const hold = getHoldById(limb.holdId);
      limb.grip = hold && gripAt(hold, limb.turn);
    }
  }

  // Every new place a hand or foot takes gets a mark: white from a chalked hand, black from a shoe
  function leaveMark(k, limb, hold, seat) {
    const place = hold ? `${hold.id}/${seat}` : null;
    if (place === limb.marked) return;
    limb.marked = place;
    if (!hold || hold.swings) return;
    hold.marks ||= [];
    const key = markKey(hold);
    marksOn.delete(key); // to the end: used last
    marksOn.set(key, hold.marks);
    marksNew = true;
    const { isArm } = LIMB_META[k];
    addMark(hold.marks, isArm, hold, seat, isArm ? limb.chalk : 1);
  }
  function leaveMarks(who = state) {
    for (const k of LIMB_KEYS) leaveMark(k, who.limbs[k], getHoldById(who.limbs[k].holdId), who.limbs[k].seat);
  }

  // ---------------------------------------------------------------------------
  // Layout & Coordinate Conversion
  // ---------------------------------------------------------------------------
  function resize() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    view.width = rect.width;
    view.height = rect.height;
    view.dpr = dpr;

    view.wallHeightPx = Math.round(rect.height * CONFIG.topSplitRatio);
    view.padTop = view.wallHeightPx;
    view.padHeight = rect.height - view.wallHeightPx;
    view.centerX = rect.width * 0.5;
    view.centerY = view.padTop + view.padHeight * 0.5;
    view.centerRadius = clamp(Math.min(rect.width, view.padHeight) * 0.165, 38, 56);
    view.wheelRadius = view.centerRadius + 23;
    view.joystickRadius = Math.min(rect.width * 0.36, view.padHeight * 0.36);

    // Top viewport displays ~2.5x character height vertically
    const worldVisibleH = CONFIG.charHeight * CONFIG.viewportHeights;
    baseScale = view.wallHeightPx / (worldVisibleH * 1.1); // zoomed out a little: what is said goes under your feet
    view.scale = editing ? baseScale * zoom : baseScale;
    if (state && !editing) state.camX = cameraTargetX(); // the editor keeps its view
  }

  function worldToScreenX(wx) {
    return (wx - state.camX) * view.scale;
  }

  function worldToScreenY(wy) {
    return view.wallHeightPx - (wy - state.camBottom) * view.scale;
  }

  // Horizontal camera: the climber stays in the middle, also at the edges of the board (the wall is drawn on past them)
  function cameraTargetX() {
    return (state.lookX ?? state.pelvisX) - view.width / view.scale / 2; // lookX: a playback starting or ending
  }

  // On the mat, holding the body control far to one side walks along the wall
  function walkOnMat(dt) {
    const inp = state.input;
    if (!state.isOnFloor || inp.mode !== 'body') return;
    const dx = inp.px - inp.startPx;
    const over = Math.abs(dx) - CONFIG.walkDragPx;
    if (over <= 0) return;
    const step = Math.sign(dx) * Math.min(CONFIG.walkBoost, over / 40) * CONFIG.walkSpeed * dt;
    inp.startPelvisX = clamp(
      inp.startPelvisX + step,
      bounds.left + CONFIG.maxWallMargin - Math.sign(dx) * CONFIG.walkDragPx * CONFIG.bodySensitivity,
      bounds.right - CONFIG.maxWallMargin - Math.sign(dx) * CONFIG.walkDragPx * CONFIG.bodySensitivity
    );
    state.desiredPelvisX = inp.startPelvisX + Math.sign(dx) * CONFIG.walkDragPx * CONFIG.bodySensitivity;
  }

  // Feet on the mat take alternating steps to stay under the hips
  function stepFeet(dt, who = state) {
    const { LF, RF } = who.limbs;
    for (const foot of [LF, RF]) {
      if (foot.step && !(who.isOnFloor && foot.onFloor)) {
        if (foot.onFloor) foot.y = 0;
        foot.step = null;
      }
    }
    if (!who.isOnFloor) return;

    // However fast you walk, a foot never trails far behind
    for (const foot of [LF, RF]) {
      const rest = who.pelvisX + LIMB_META[foot.key].side * 0.14;
      foot.x = clamp(foot.x, rest - 0.4, rest + 0.4);
    }

    const moving = LF.step ? LF : RF.step ? RF : null;
    if (moving) {
      const s = moving.step;
      s.t = Math.min(1, s.t + dt / s.duration);
      moving.x = lerp(s.from, s.to, s.t);
      moving.y = Math.sin(s.t * Math.PI) * 0.07;
      if (s.t >= 1) {
        moving.y = 0;
        moving.step = null;
      }
      return;
    }

    const gap = (foot) => who.pelvisX + LIMB_META[foot.key].side * 0.14 - foot.x;
    const foot = Math.abs(gap(LF)) > Math.abs(gap(RF)) ? LF : RF;
    const g = gap(foot);
    // Overshoot a little in the walking direction so the stride keeps up
    if (Math.abs(g) > 0.16) {
      const duration = clamp(0.035 / Math.abs(g), 0.045, 0.11); // quicker steps when left behind
      foot.step = { from: foot.x, to: foot.x + g + Math.sign(g) * 0.14, t: 0, duration };
    }
  }

  // ---------------------------------------------------------------------------
  // 3. Physics, Per-Limb Tension, Recovery, Pull-Off Snap & Effort
  // ---------------------------------------------------------------------------
  function ageEffects(dt) {
    if (state.say && (state.say.life -= dt) <= 0) state.say = null;
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy -= 1.4 * dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }
    for (let i = state.floaters.length - 1; i >= 0; i--) {
      const f = state.floaters[i];
      f.life -= dt;
      f.y += 0.48 * dt * (0.95 / f.maxLife);
      if (f.life <= 0) state.floaters.splice(i, 1);
    }
    dropStep(dt);
  }

  // Your voice: 1 light (orange), 2 medium (red), 3 hard (close to slipping).
  // Seconds since the last sound, whichever it was, before each may play
  const EFFORT_GAP = { 1: 8, 2: 5, 3: 1.5 };
  const EFFORT_MARGIN = 0.1; // how far back under orange or red a limb must ease before it counts again

  function effortOf(k, stress, hard) {
    if (hard) return 3;
    const was = state.effortLevel[k];
    if (stress > CONFIG.fullMin - (was >= 2 ? EFFORT_MARGIN : 0)) return 2;
    return stress > CONFIG.steadyMax - (was >= 1 ? EFFORT_MARGIN : 0) ? 1 : 0;
  }

  // It sounds when a limb's level rises, the hardest first. Medium and hard wait for their gap and
  // play if the limb is still at it; light is skipped. One light or medium sound speaks for every
  // limb, but each limb that gets to hard has its own.
  function voiceEffort(efforts) {
    const voiced = state.effortLevel;
    let top = null;
    for (const k of Object.keys(efforts)) {
      if (efforts[k] < voiced[k]) voiced[k] = efforts[k]; // eased off: can rise and sound again
      if (efforts[k] > voiced[k] && (!top || efforts[k] > efforts[top])) top = k;
    }
    if (!top) return;
    const plays = state.effortSince >= EFFORT_GAP[efforts[top]];
    if (plays) {
      sounds()?.playEffort(efforts[top]);
      state.effortSince = 0;
    }
    for (const k of Object.keys(efforts)) {
      if (efforts[k] === 1 || (plays && (k === top || efforts[k] === 2))) voiced[k] = efforts[k];
    }
  }

  const handsOn = () => ['LH', 'RH'].filter((k) => state.limbs[k].holdId !== null).length;
  // No hand on, no foot on the mat, and no feet on holds to stand on
  const comingOff = () => !handsOn() && !state.limbs.LF.onFloor && !state.limbs.RF.onFloor && !standing();

  // The share of the way to their target the hips go in a frame
  const hipEase = (dt) => Math.min(1, dt * 18);

  // Dragging the body, a limb came off: the hips go on from where they are to the finger at the pace they had.
  // Returns whether the body is being dragged
  function keepPace(dt) {
    if (state.input.mode !== 'body') return false;
    const { x, y } = state.step;
    state.chase = {
      x: state.pelvisX + x / hipEase(dt),
      y: state.pelvisY + y / hipEase(dt),
      speed: Math.max(CONFIG.catchUpSpeed, state.chase?.speed || 0, Math.hypot(x, y) / dt),
    };
    return true;
  }
  // Until they are there
  function leadHips(dt) {
    const { chase, desiredPelvisX: x, desiredPelvisY: y } = state;
    if (!chase) return;
    const gap = dist(chase.x, chase.y, x, y);
    const go = chase.speed * dt;
    if (state.input.mode !== 'body' || gap <= go) state.chase = null;
    else Object.assign(chase, { x: lerp(chase.x, x, go / gap), y: lerp(chase.y, y, go / gap) });
  }

  // The climbing rope in the gym (RULES.md MK9). With you on it, you and the rope turn round its top as one, so nothing in
  // between is pulled about. Below your lowest hand or foot its `tail` trails behind
  const swingTop = () => ({ x: window.ChalkBoards.ropeX(ropeAt), y: window.ChalkBoards.ROPE.up });
  function swingAt(down) {
    const { lean, tail, bend } = state.swing;
    const top = swingTop();
    const straight = Math.min(down, bend);
    const rest = down - straight;
    return { x: top.x + Math.sin(lean) * straight + Math.sin(tail) * rest, y: top.y - Math.cos(lean) * straight - Math.cos(tail) * rest };
  }
  // Its grips go where it is now, and whoever is on them
  function placeSwing() {
    if (ropeAt === null) return;
    for (const hold of HOLDS) {
      if (!hold.swings) continue;
      const at = swingAt(hold.down);
      Object.assign(hold, at);
      for (const list of Object.values(hold.spots)) Object.assign(list[0], at);
      for (const k of LIMB_KEYS) if (state.limbs[k].holdId === hold.id) Object.assign(state.limbs[k], at);
    }
  }
  function swingStep(dt) {
    if (ropeAt === null || !dt) return;
    const swing = state.swing;
    const top = swingTop();
    const limbs = LIMB_KEYS.map((k) => state.limbs[k]);
    const on = state.mode === 'playing' ? limbs.map((l) => getHoldById(l.holdId)).filter((h) => h?.swings) : [];
    const riding = on.length > 0 && limbs.every((l) => !l.onFloor && (l.holdId === null || getHoldById(l.holdId).swings)) && !ropeLocked();
    const { length } = window.ChalkBoards.ROPE;
    swing.bend = on.length ? Math.max(...on.map((h) => h.down)) : Infinity;

    const was = swing.lean;
    const spun = swing.spin;
    // The longer, the slower: to your hips with you on it
    const long = riding ? Math.max(0.9, dist(top.x, top.y, state.pelvisX, state.pelvisY)) : length * 0.67;
    if (on.length && !riding) { // you stand on something else: it follows your body
      const to = clamp(Math.atan2(state.pelvisX - top.x, top.y - state.pelvisY), -CONFIG.swingMost, CONFIG.swingMost);
      swing.spin += ((to - swing.lean) * 40 - swing.spin * 11) * dt;
    } else {
      let push = 0;
      if (riding && state.input.mode === 'body') { // how far to the side of the rope you want to be
        const aside = (state.desiredPelvisX - top.x) * Math.cos(was) + (state.desiredPelvisY - top.y) * Math.sin(was);
        push = clamp(aside / 0.4, -1, 1) * CONFIG.swingPush;
      }
      swing.spin += (push - 9.2 * Math.sin(was)) / long * dt;
      swing.spin *= Math.exp(-(riding ? CONFIG.swingCalm : CONFIG.swingCalmEmpty) * dt);
    }
    swing.lean += swing.spin * dt;
    if (Math.abs(swing.lean) > CONFIG.swingMost) {
      swing.lean = clamp(swing.lean, -CONFIG.swingMost, CONFIG.swingMost);
      swing.spin = 0;
    }
    if (on.length) { // the loose end: a small pendulum, dragged along by the part above it
      swing.tailSpin += (-9.2 * Math.sin(swing.tail) - swing.bend * 0.7 * (swing.spin - spun) / dt) * dt;
      swing.tailSpin *= Math.exp(-1.6 * dt);
      swing.tail = clamp(swing.tail + swing.tailSpin * dt, -0.7, 0.7);
    } else {
      swing.tail = lerp(swing.tail, swing.lean, Math.min(1, dt * 4));
      swing.tailSpin = swing.spin;
    }
    placeSwing();
    if (riding) state.flyX = swing.spin * long * Math.cos(swing.lean); // kept for when you let go
    else if (limbs.some((l) => l.onFloor || l.holdId !== null)) state.flyX = 0;
    if (!riding) return;

    // Everything that is not on a hold turns with it: your body, where you want it, and a hand on its way
    const [cos, sin] = [Math.cos(swing.lean - was), Math.sin(swing.lean - was)];
    const turn = (of, x, y) => {
      const [dx, dy] = [of[x] - top.x, of[y] - top.y];
      of[x] = top.x + dx * cos - dy * sin;
      of[y] = top.y + dx * sin + dy * cos;
    };
    const inp = state.input;
    const wish = { x: state.desiredPelvisX, y: state.desiredPelvisY };
    turn(state, 'pelvisX', 'pelvisY');
    turn(state, 'desiredPelvisX', 'desiredPelvisY');
    inp.startPelvisX += state.desiredPelvisX - wish.x; // the finger goes on from there
    inp.startPelvisY += state.desiredPelvisY - wish.y;
    if (state.chase) turn(state.chase, 'x', 'y');
    for (const limb of limbs) if (limb.holdId === null) turn(limb, 'x', 'y');
    if (inp.mode === 'aiming') {
      turn(inp, 'aimStartX', 'aimStartY');
      turn(inp, 'aimTargetX', 'aimTargetY');
      if (Number.isFinite(inp.fingerX)) turn(inp, 'fingerX', 'fingerY');
    }
  }

  // How close a limb on a hold is to being pulled off, 0..1, with this much (m) between the hold and its shoulder or hip.
  // The last hand, or the last foot, holds out longer: letting it go has to be meant
  function stretchOf(k, d, isLast) {
    const { fullReach, isArm } = LIMB_META[k];
    const lastRatio = isArm ? CONFIG.lastHandStretchRatio : CONFIG.lastFootStretchRatio;
    const softLimit = fullReach * CONFIG.softStretchRatio;
    const snapLimit = fullReach * (isLast ? lastRatio : CONFIG.snapStretchRatio);
    return { softLimit, strain: clamp((d - softLimit) / (snapLimit - softLimit), 0, 1) };
  }

  // How far (m) you sink in this frame because an arm needs more than all its strength (RULES.md E19). It holds for a moment
  // first, and gets that moment back while it is long or has less to do
  function giveWay(dt) {
    const over = state.armStrain - 1;
    const hands = ['LH', 'RH'].filter((k) => state.limbs[k].holdId !== null);
    const heavy = over > 0 && hands.length > 0 && !state.isOnFloor && !ropeLocked() && !sandbox();
    const { anchors } = getBodyAnchors(state.pelvisX, state.pelvisY, state.tilt);
    const room = heavy ? Math.min(...hands.map((k) => LIMB_META[k].fullReach * 0.98 -
      dist(anchors[k].x, anchors[k].y, state.limbs[k].x, state.limbs[k].y))) : 0; // until the first arm is long
    state.overT = clamp(state.overT + (room > 0.05 ? dt : -dt), 0, 1);
    const gives = clamp((state.overT - CONFIG.giveDelay) / 0.1, 0, 1); // not with a jerk
    return gives * Math.min(CONFIG.giveSpeed * over, room * 8) * dt * (room > 0 ? 1 : 0);
  }

  // What the limb cards say, a few times a second
  function syncAdvice(evaluation, loaded, dt) {
    if (hosting) return; // nobody reads it
    state.adviceT = (state.adviceT || 0) - dt;
    if (state.adviceT > 0) return;
    state.adviceT = 0.25;
    state.advice = loaded ? advise(state.pelvisX, state.pelvisY, state.tilt, state.limbs, state.advice) : {};
    state.recovers = LIMB_KEYS.filter((k) => evaluation.tire[k] < 0);
  }

  // With no hand on, the legs hold everything
  const onLegsOnly = () => !sandbox() && !handsOn() && !state.limbs.LF.onFloor && !state.limbs.RF.onFloor;

  // A limb tires or recovers. Returns whether it is a foot that is giving out
  function tireLimb(k, dt, evaluation, onWall, legsOnly, legDrain) {
    const limb = state.limbs[k];
    limb.drain = 0;
    // How far a foot on a hold is above where it can work: the hips have dropped below it
    const over = !LIMB_META[k].isArm && limb.holdId !== null ? limb.y - state.pelvisY - CONFIG.footMaxAboveHip : 0;
    const giving = !sandbox() && !LIMB_META[k].isArm && limb.holdId !== null && (legsOnly || over > 0.01);
    if (giving) {
      const high = over > 0.01 ? CONFIG.highFootTireRate + CONFIG.highFootTireGain * over : 0;
      limb.drain = Math.max(high, legDrain);
      limb.fatigue = Math.min(1, limb.fatigue + limb.drain * dt);
    } else if (limb.poise) {
      // Held in the air: a little effort, but it neither tires nor rests
    } else if ((limb.holdId === null && !limb.onFloor) || (state.isOnFloor && limb.onFloor)) {
      limb.fatigue = Math.max(0, limb.fatigue - (limb.sore ? CONFIG.soreRecoveryRate
        : CONFIG.freeRecoveryRate * (onWall ? CONFIG.wallRecovery : 1)) * dt);
      if (limb.fatigue === 0) limb.sore = false;
    } else {
      const rate = evaluation.tire[k];
      limb.fatigue = clamp(limb.fatigue + rate * (rate > 0 ? 1 + limb.sweat * CONFIG.sweatPenalty : 1) * dt, 0, 1);
    }
    return giving;
  }
  // Hard is when the fatigue is close to a slip
  const voiceOf = (k, { tension, fatigue }) => effortOf(k, Math.max(tension, fatigue * 0.92), fatigue >= 0.85);

  function updatePhysicsAndEnergy(dt) {
    state.time += dt;
    state.effortSince += dt;

    ageEffects(dt); // particles & floating labels, regardless of mode
    nagAboutKnot(dt);
    matchRope();
    cordStep(dt);
    swingStep(dt);
    for (const b of state.brushes) if (!brushHands(b).length) brushStep(b, dt); // held, it follows the hands once they have moved
    if (!level.rope && !coach) walkAway(dt);

    // A finished route is sent when you are back on the mat, however you got down
    if (state.done && state.mode === 'playing' && state.isOnFloor && endOverlayEl.classList.contains('hidden') && !state.sent) {
      if (!level.rope && !state.boulderTop) state.mode = 'down'; // as if the auto belay had put you here
      routeSent();
    }

    // Fall animation when both hands and feet are lost high up
    if (state.mode === 'fallen') {
      state.pelvisVelY -= 9.2 * dt;
      state.pelvisY += state.pelvisVelY * dt;
      // Off the climbing rope you fly on the way it was going
      state.pelvisX = clamp(state.pelvisX + (state.flyX || 0) * dt, bounds.left + CONFIG.maxWallMargin, bounds.right - CONFIG.maxWallMargin);
      // From a survivable height, you just land on the mat
      if (!state.deadly && state.pelvisY <= 0.42) return hitFloor();
      if (state.pelvisY <= 0.40) {
        state.pelvisY = 0.40;
        state.pelvisVelY = -state.pelvisVelY * 0.18;
        if (Math.abs(state.pelvisVelY) < 0.25) state.pelvisVelY = 0;
      }
      // Limbs tumble gently relative to falling pelvis
      for (const k of LIMB_KEYS) {
        const limb = state.limbs[k];
        const meta = LIMB_META[k];
        const restX = state.pelvisX + meta.side * (meta.isArm ? 0.34 : 0.19);
        const restY = Math.max(0.02, state.pelvisY + (meta.isArm ? 0.15 : -0.36));
        limb.x = lerp(limb.x, restX, Math.min(1, dt * 8));
        limb.y = lerp(limb.y, restY, Math.min(1, dt * 8));
        limb.pullStrain = 0;
      }
      updateIK(dt);
      updateCamera(dt);
      return;
    }


    // Compute anchored stats
    const anchoredKeys = LIMB_KEYS.filter(
      (k) => state.limbs[k].holdId !== null || state.limbs[k].onFloor
    );
    const anchoredFeet = anchoredKeys.filter((k) => !LIMB_META[k].isArm);
    const anchoredHands = anchoredKeys.filter((k) => LIMB_META[k].isArm);
    const bothFeetOnFloor = state.limbs.LF.onFloor && state.limbs.RF.onFloor;
    const anyOnHold = LIMB_KEYS.some((k) => state.limbs[k].holdId !== null);
    state.isOnFloor = bothFeetOnFloor && !anyOnHold;
    // Back on the mat without having finished: the next go starts from nothing. A finished one waits for its
    // score to be put away. From marked holds the hands have to be off too
    if (state.started && !state.done && !state.sent && (state.launch ? state.isOnFloor : bothFeetOnFloor)) {
      endGo();
      if (state.top) showBanner('');
      startGo();
    }
    // It starts when neither foot is on the floor. From marked holds, once your hands are on them as well
    if (!state.launch) launchBoulder();
    if (!state.started && !state.limbs.LF.onFloor && !state.limbs.RF.onFloor) {
      state.started = true;
      if (state.top && !state.done && !state.launch) { // touched from the mat: it does not count
        Object.assign(state, { top: null, finish: null });
        showBanner('');
      }
    }
    if (!state.started && !gearOnWall()) state.leftover = false; // taken down in time
    if (anyOnHold) warnLeftover();
    if (state.started && !state.done) {
      for (const k of LIMB_KEYS) {
        const hold = getHoldById(state.limbs[k].holdId);
        if (hold) state.maps.add(window.ChalkMaps.indexAt(hold.x));
      }
    }
    if (state.started && !state.done && state.mode === 'playing') state.elapsedTime += dt;

    if (state.mode === 'lowering' || state.mode === 'down') {
      if (state.mode === 'lowering') lowerStep(dt);
      updateIK(dt);
      updateCamera(dt);
      return;
    }

    walkOnMat(dt);

    // Gentle body movement & gravity sag
    leadHips(dt);
    let { x: targetX, y: targetY } = state.chase || { x: state.desiredPelvisX, y: state.desiredPelvisY };

    if (state.input.mode !== 'body' && state.mode === 'playing') {
      // You stay where you put yourself, and drift more the harder or more tired your limbs are
      if (!bothFeetOnFloor && !sandbox()) {
        const worst = Math.max(0, ...anchoredKeys.map((k) => Math.max(state.limbs[k].tension, state.limbs[k].fatigue)));
        const drift = lerp(CONFIG.driftFresh, CONFIG.driftSpent, Math.min(1, worst) ** 2);
        const supportFactor =
          anchoredFeet.length >= 2 ? 0.25 :
          anchoredFeet.length === 1 ? 0.60 :
          anchoredHands.length >= 2 ? 1.15 : 1.75;
        targetY -= CONFIG.gravitySagRate * supportFactor * drift * DRIFT_STEP;

        // Slight swing toward horizontal center of remaining supports
        if (anchoredKeys.length > 0) {
          let sumX = 0;
          for (const k of anchoredKeys) sumX += state.limbs[k].x;
          const avgX = sumX / anchoredKeys.length;
          targetX = lerp(targetX, avgX, DRIFT_STEP * 0.45 * drift);
        }
      }
    }

    // Check soft reach envelope & progressive pull-off strain on anchored limbs
    const prelimBody = getBodyAnchors(targetX, targetY, state.tilt);
    let pullBackX = 0;
    let pullBackY = 0;
    let feetStillOn = LIMB_KEYS.filter(
      (k) => !LIMB_META[k].isArm && (state.limbs[k].holdId !== null || state.limbs[k].onFloor)
    ).length;
    // Live count so we NEVER pull-release both hands (one hand stays anchored; both feet may release)
    let handsStillHolding = handsOn();
    let snapped = false;

    for (const k of LIMB_KEYS) {
      const limb = state.limbs[k];
      const isArm = LIMB_META[k].isArm;
      limb.slipFlash = Math.max(0, limb.slipFlash - dt * 2.2);

      const isAnchored = limb.holdId !== null || limb.onFloor;
      // Feet on the mat step along while walking, so they never strain
      if (!isAnchored || (state.isOnFloor && limb.onFloor)) {
        limb.pullStrain = 0;
        continue;
      }

      const anchor = prelimBody.anchors[k];
      const d = dist(anchor.x, anchor.y, limb.x, limb.y);

      // Gently push the body away when chest/hips crowd a hand or foot past its fold limit
      const foldLimit = minLimbDist(isArm);
      if (d < foldLimit) {
        const nx = d > 1e-4 ? (limb.x - anchor.x) / d : 0;
        const ny = d > 1e-4 ? (limb.y - anchor.y) / d : (isArm ? 1 : -1);
        pullBackX -= nx * (foldLimit - d);
        pullBackY -= ny * (foldLimit - d);
      }

      const isLast = (isArm ? handsStillHolding : feetStillOn) <= 1;
      const { softLimit, strain } = stretchOf(k, d, isLast);

      if (d > softLimit) {
        limb.pullStrain = strain;

        // Gentle spring resistance ONLY after full 100% extension when over-pulling
        const nx = (limb.x - anchor.x) / (d || 1);
        const ny = (limb.y - anchor.y) / (d || 1);
        const over = d - softLimit;
        const resist = isLast ? 1 : 0.45;
        pullBackX += nx * over * resist;
        pullBackY += ny * over * resist;

        // Snap free when pulled past threshold
        if (strain >= 1.0 && state.mode === 'playing') {
          const wasFloor = limb.onFloor;
          limb.holdId = null;
          limb.onFloor = false;
          limb.pullStrain = 0;
          limb.slipFlash = 1;
          if (isArm) handsStillHolding -= 1;
          else feetStillOn -= 1;
          state.snapCount += 1;
          snapped = true;
          spawnChalk(limb.x, limb.y, 12, 'rgba(255,210,190,0.9)');
          if (!wasFloor) {
            spawnFloater(limb.x, limb.y + 0.12, 'SNAP!', '#f97316');
          }
          triggerHaptic(22);
        }
      } else {
        limb.pullStrain = Math.max(0, limb.pullStrain - dt * 6);
      }
    }

    // What held you back is gone: go on from here at the same pace, instead of springing to the finger
    if (snapped && keepPace(dt)) {
      ({ x: targetX, y: targetY } = state.chase);
      pullBackX = pullBackY = 0;
    }

    // Apply clamped pelvis update
    targetX = clamp(
      targetX + pullBackX,
      bounds.left + CONFIG.maxWallMargin,
      bounds.right - CONFIG.maxWallMargin
    );
    targetY = clamp(targetY + pullBackY, CONFIG.minPelvisY, bounds.top);

    // Just landed: crouched for a moment
    if (state.hurt > 0) {
      state.hurt = Math.max(0, state.hurt - dt * 1.1);
      if (state.input.mode !== 'body') targetY = 0.72 - 0.3 * state.hurt;
    }

    // Without a hold to pull on, the hips can't rise off the mat
    if (state.isOnFloor) targetY = Math.min(targetY, 0.80);

    // Too heavy for your arms: you sink, also with the finger on the body, which goes on from there
    const sink = giveWay(dt);
    if (sink && state.input.mode === 'body') {
      state.desiredPelvisY -= sink;
      state.input.startPelvisY -= sink;
      if (state.chase) state.chase.y -= sink;
      targetY -= sink;
    } else targetY -= sink / hipEase(dt);

    if (ropeLocked()) ({ x: targetX, y: targetY } = ropeHold(dt, targetX, targetY));

    const from = { x: state.pelvisX, y: state.pelvisY };
    state.pelvisX = lerp(state.pelvisX, targetX, hipEase(dt));
    state.pelvisY = lerp(state.pelvisY, targetY, hipEase(dt));
    // No faster than that pace, whatever pushes: crowded hands shove the chest away too
    const fast = state.chase ? dist(from.x, from.y, state.pelvisX, state.pelvisY) / (state.chase.speed * dt) : 0;
    if (fast > 1) {
      state.pelvisX = from.x + (state.pelvisX - from.x) / fast;
      state.pelvisY = from.y + (state.pelvisY - from.y) / fast;
    }
    state.step = { x: state.pelvisX - from.x, y: state.pelvisY - from.y };
    if (state.input.mode !== 'body') {
      state.desiredPelvisX = state.pelvisX;
      state.desiredPelvisY = state.pelvisY;
    }

    state.tilt = lerp(state.tilt, leanNow(), Math.min(1, dt * 7));

    ropeAfter();
    if (state.mode !== 'playing') return;

    if (!handsOn()) feetDown(prelimBody.anchors);
    // Lose both hands while off the floor mat -> instant fall
    if (comingOff() && loseGrip()) return;

    // Free limbs: dragged, held where they were let go (carried with the body), or dangling
    const body = getBodyAnchors(state.pelvisX, state.pelvisY, state.tilt);
    for (const k of LIMB_KEYS) {
      const limb = state.limbs[k];
      if (limb.holdId !== null || limb.onFloor) continue;
      if (state.input.mode === 'aiming' && state.input.limbKey === k) {
        limb.x = lerp(limb.x, state.input.aimTargetX, Math.min(1, dt * 24));
        limb.y = lerp(limb.y, state.input.aimTargetY, Math.min(1, dt * 24));
      } else {
        const meta = LIMB_META[k];
        const anchor = body.anchors[k];
        const pose = limb.poise;
        const hang = hangSpot(k, anchor);
        const toX = pose
          ? clamp(anchor.x + pose.x, bounds.left + 0.08, bounds.right - 0.08)
          : hang.x;
        const toY = pose
          ? Math.max(0, anchor.y + pose.y)
          : limb.offMat ? Math.max(0.06, hang.y) : hang.y; // clear of the mat, also in a recording
        const rate = Math.min(1, dt * (pose ? 24 : 6));
        limb.x = lerp(limb.x, toX, rate);
        limb.y = lerp(limb.y, toY, rate);
        // A foot just pulled off is still at mat height: only plant it if the leg reaches the floor from where you drag
        if (!meta.isArm && !limb.offMat && limb.y <= 0.05 && state.pelvisY < 0.88 && floorInReach(k, prelimBody.anchors[k])) {
          limb.y = 0;
          limb.onFloor = true;
          limb.poise = null;
        }
      }
    }

    stepFeet(dt);
    if (level.rope) ropeStep(dt);
    else belayStep(dt);
    chalkUp(dt);
    for (const b of state.brushes) if (brushHands(b).length) brushStep(b, dt);

    // Compute IK pose
    updateIK(dt);

    // Update highest point reached (only counts grabbed wall holds)
    for (const k of LIMB_KEYS) {
      const limb = state.limbs[k];
      if (limb.holdId !== null && limb.y > state.maxHeight) {
        state.maxHeight = limb.y;
      }
    }

    // -------------------------------------------------------------------------
    // Per-Limb Tension, Recovery, Slip & Effort (strain.js)
    // -------------------------------------------------------------------------
    const activeHands = handsOn();
    const onWall = !state.isOnFloor && (activeHands > 0 || state.pelvisY > 0.90);

    syncGrips();
    leaveMarks();
    const evaluation = evaluatePose(
      state.pelvisX,
      state.pelvisY,
      state.tilt,
      state.limbs,
      onWall
    );
    state.armStrain = Math.max(evaluation.strain.LH, evaluation.strain.RH);
    syncDials(state, evaluation, onWall && !ropeTaut(), dt);
    syncAdvice(evaluation, onWall && !ropeTaut(), dt);

    // With no hand on, the legs hold everything, and give out fast unless they are well placed
    const legsOnly = onLegsOnly();
    const legDrain = legsOnly ? noHandDrain() : 0;
    let poiseDrain = 0;
    const efforts = {}; // how hard each limb is working, for the voice
    for (const k of LIMB_KEYS) {
      const limb = state.limbs[k];
      const isAnchored = limb.holdId !== null || limb.onFloor;
      const targetTension = evaluation.tensions[k];
      limb.drain = 0;

      // Smooth visual transition
      limb.tension = lerp(limb.tension, targetTension, Math.min(1, dt * 10));

      if (ropeTaut()) {
        limb.tension = lerp(limb.tension, 0, Math.min(1, dt * 10));
        if (!limb.poise) limb.fatigue = Math.max(0, limb.fatigue - CONFIG.holdRecoveryRate * dt);
        continue;
      }

      // Fatigue update: restores completely in green / unloaded positions!
      const giving = tireLimb(k, dt, evaluation, onWall, legsOnly, legDrain);
      if (limb.poise && !giving) poiseDrain += poiseStrain(k) * CONFIG.poiseEffortDrain;
      updateSweat(limb, dt, onWall);

      // Recoverable SLIP if limb is abused at red until fatigue maxes out
      if ((onWall || giving) && !sandbox() && limb.holdId !== null && limb.fatigue >= 1.0) {
        limb.holdId = null;
        limb.onFloor = false;
        limb.fatigue = CONFIG.slipFatigueReset;
        limb.tension = 0.25;
        limb.slipFlash = 1.0;
        state.slipCount += 1;
        keepPace(dt);
        spawnChalk(limb.x, limb.y, 14, 'rgba(254, 140, 140, 0.95)');
        spawnFloater(limb.x, limb.y + 0.14, 'SLIP!', '#ef4444');
        triggerHaptic(35);
      }

      if (!sandbox() && isAnchored) efforts[k] = voiceOf(k, limb);
    }
    voiceEffort(efforts);

    // Also catch losing the last hand due to a fatigue slip on this same frame
    if (comingOff() && loseGrip()) return;

    if (onWall && state.started && !state.done && !ropeTaut()) {
      const rate = evaluation.coreDrain + poiseDrain;
      state.effortRate = rate;
      state.effort += rate * dt;
    } else {
      state.effortRate = 0;
    }

    updateCamera(dt);
  }

  // With deadly falls off in the settings, no fall kills. The choice is remembered
  const DEADLY_KEPT = 'chalk.deadly';
  const deadlyToggle = document.getElementById('deadlyToggle');
  try { deadlyToggle.checked = window.localStorage.getItem(DEADLY_KEPT) !== 'off'; } catch (_) { /* on, as at first */ }
  function keepDeadly() {
    try { window.localStorage.setItem(DEADLY_KEPT, deadlyToggle.checked ? 'on' : 'off'); } catch (_) { /* not remembered, but still applied */ }
  }
  deadlyToggle.addEventListener('change', keepDeadly);

  // Falling. Only one you did not choose can kill. Otherwise your legs hurt, more the further you drop (RULES.md D1, D2)
  const STANDING = 0.72; // height of the hips when you stand on the mat (m)
  function triggerFall(reason, jumped = false) {
    const [safe, worst] = jumped ? CONFIG.hurtJump : CONFIG.hurtSlip;
    state.pain = clamp((state.pelvisY - STANDING - safe) / (worst - safe), 0, 1);
    state.fell = !coach && !jumped && Math.max(...LIMB_KEYS.map((k) => state.limbs[k].y)) > CONFIG.deadlySlip;
    state.deadly = state.fell && deadlyToggle.checked;
    state.mode = 'fallen';
    window.ChalkAudio?.stopLowering();
    state.cord = null;
    state.rope.carry = null;
    for (const k of ['LH', 'RH']) if (state.draws[k]) dropDraw(k);
    state.knot = null;
    showBanner('');
    state.fallX = state.pelvisX;
    state.pelvisVelY = 0;
    letGoAll();
    state.input.mode = 'idle';
    state.input.pointerId = null;
    triggerHaptic(60);
    if (!state.deadly) return;

    endBadgeEl.textContent = T('FALL');
    endBadgeEl.classList.add('fall');
    endOverlayEl.classList.add('died');
    endTitleEl.textContent = T('YOU DIED');
    askToSave(false);
    endStatsEl.textContent =
      `${T(reason)}\n${T`Height: ${Math.max(0, state.maxHeight).toFixed(1)}m`}\n` +
      `${T`Effort used: ${Math.round(state.effort)}`}\n` +
      T`Time: ${state.elapsedTime.toFixed(1)}s · Slips: ${state.slipCount}`;
    endOverlayEl.classList.remove('hidden');
  }

  function hitFloor() {
    const { pain } = state;
    state.mode = 'playing';
    state.hurt = 1;
    state.pelvisY = state.desiredPelvisY = 0.42;
    state.pelvisVelY = 0;
    state.isOnFloor = true;
    state.desiredPelvisX = state.pelvisX;
    plantFeet();
    for (const k of ['LF', 'RF']) {
      const leg = state.limbs[k];
      if (pain) Object.assign(leg, { fatigue: Math.max(leg.fatigue, 0.95 * pain), sore: true });
      spawnChalk(state.limbs[k].x, 0.04, 14, 'rgba(226,232,240,0.85)');
    }
    if (!pain) return;
    spawnFloater(state.pelvisX, 1.25, 'OUCH!', '#ef4444');
    triggerHaptic(90);
  }

  // ---------------------------------------------------------------------------
  // Finish and auto belay (RULES.md F1-F5)
  // ---------------------------------------------------------------------------
  // The first line stays. What to do next, on the second, folds away after a while once you are done, so that the way down
  // is clear (styles.css)
  let bannerText = '';
  function showBanner(text) {
    if (hosting) return; // that is for you
    bannerText = text;
    const [title, next = ''] = text.split('\n');
    const hint = document.createElement('small');
    hint.textContent = next;
    topBannerEl.replaceChildren(title, hint);
    topBannerEl.classList.toggle('done', Boolean(state.done));
    topBannerEl.classList.toggle('hidden', !text);
  }

  const timeAndEffort = (at) => T`${at.time.toFixed(1)}s · effort ${Math.round(at.effort)}`;
  const snapshot = () => ({ time: state.elapsedTime, effort: state.effort });

  // A finish with no anchor or auto belay over it is the top of a boulder
  const isBoulder = (finish) => window.ChalkLevel.isBoulder(level, finish);
  // On rope the anchor over it is the end instead, and the finish is a hold like any other. Only once the rope
  // is already through the anchor is there nothing left to clip, and touching it counts
  const isEnd = (finish) => !level.rope || isBoulder(finish) || state.clipped.some((i) => i >= ANCHOR);

  // Unroped, on the wall, and low enough that letting go only means landing
  const canJump = () => state.hooked === null && !state.cord && !(level.rope && state.rope.tied) &&
    !state.isOnFloor && !state.limbs.LF.onFloor && !state.limbs.RF.onFloor &&
    LIMB_KEYS.some((k) => state.limbs[k].holdId !== null) &&
    Math.max(...LIMB_KEYS.map((k) => state.limbs[k].y)) <= CONFIG.jumpHeight;

  // Why a hand on this finish does not end the climb, or ''
  function notYet(hold) {
    if (state.hooked !== null && !window.ChalkLevel.beside(hold, level.belays[state.hooked])) {
      return isBoulder(hold) ? 'NO BELAY ON A BOULDER!' : 'NOT THIS BELAY!';
    }
    if (!isBoulder(hold)) return '';
    if (!shared(hold)) return 'NO ROOM FOR BOTH HANDS'; // the editor asks for a Big one
    if (hold.light) { // with two end lights, both of them have to be held
      const held = ['LH', 'RH'].map((k) => getHoldById(state.limbs[k].holdId));
      const ends = HOLDS.filter((h) => h.light === 'finish');
      return held.every((h) => h?.light === 'finish') && ends.every((h) => held.includes(h)) ? '' : 'BOTH HANDS!';
    }
    return state.limbs.LH.holdId === hold.id && state.limbs.RH.holdId === hold.id ? '' : 'BOTH HANDS!';
  }

  // The marked hold you start from, if both hands are where the marks say: as many on each as it asks for
  function startHeld() {
    const under = ['LH', 'RH'].map((k) => getHoldById(state.limbs[k].holdId)).filter((h) => h?.start);
    if (under.length < 2 || under.some((h) => under.filter((o) => o === h).length !== h.start)) return null;
    return window.ChalkMaps.together(under[0].x, under[1].x) ? under[0] : null;
  }

  const START_LINES = ['Here we go!', 'Let’s do this!', 'OK, pulling on!', 'Come on!', 'I’ve got this!', 'Time to send it!', 'Right, focus.', 'This is the one!'];
  let lastStart = '';
  function launchBoulder() {
    if (state.mode !== 'playing' || state.done || state.hooked !== null || state.rope.tied) return;
    if (state.limbs.LF.onFloor || state.limbs.RF.onFloor) return;
    const hold = startHeld();
    if (!hold) return;
    Object.assign(state, { launch: hold, top: null, finish: null, effort: 0, elapsedTime: 0, slipCount: 0, snapCount: 0 });
    showBanner('');
    cheerStart();
    triggerHaptic(30);
  }
  function cheerStart() {
    const lines = START_LINES.filter((text) => text !== lastStart);
    lastStart = lines[Math.floor(Math.random() * lines.length)];
    spawnFloater(state.pelvisX, state.pelvisY + 0.85, lastStart, '#facc15', 2.6);
  }

  // This boulder was not started from marked holds of its map
  const skippedStart = (finish) => !(state.launch && window.ChalkMaps.together(state.launch.x, finish.x));

  // A hand on a finish block: the time is shown, but the route is only done once you are clipped in
  function reachTop(hold) {
    if (state.top || !isEnd(hold)) return;
    const wrong = notYet(hold);
    if (wrong) return spawnFloater(hold.x, hold.y + 0.18, wrong, '#f43f5e');
    if (hold.light) hold = HOLDS.find((h) => h.light === 'finish'); // two end lights are one finish
    state.top = snapshot();
    if (!isBoulder(hold) || !skippedStart(hold)) state.finish = hold;
    spawnFloater(hold.x, hold.y + 0.18, 'FINISH!', '#f43f5e');
    triggerHaptic(30);
    if (state.hooked !== null) completeRoute();
    else if (isBoulder(hold) && skippedStart(hold)) {
      const marked = HOLDS.some((h) => h.start && window.ChalkMaps.together(h.x, hold.x));
      const next = marked ? (hold.light ? 'Start with both hands on the green holds' : 'Start with both hands on the taped holds')
        : hold.light ? 'It has no start: light one green' : 'It has no start: mark one with ✎';
      showBanner(`${T('TOP, but it does not count')}\n${T(next)}`);
    } else if (isBoulder(hold)) {
      // No rope gear: topping it counts, once you are back on the mat (RULES.md BL1-BL3)
      state.boulderTop = hold.id;
      state.done = state.top;
      showBanner(`${T`TOPPED: ${timeAndEffort(state.top)}`}\n${T(hold.light ? 'Climb down until JUMP! shows. Any hold works now' : 'Climb down until JUMP! shows')}`);
      triggerHaptic(45);
    }
    else if (level.rope) finishRope(); // a top rope
    else {
      showBanner(`${T`TOP in ${timeAndEffort(state.top)}`}\n${T(level.belays.length ? 'Not clipped in: clip in at the bottom and climb it again' : 'No auto belay here: add one with ✎')}`);
    }
  }

  // Finish touched and clipped in: the score stops here, the climber stays on the wall
  function completeRoute() {
    state.done = snapshot();
    showBanner(`${T`ROUTE DONE: ${timeAndEffort(state.done)}`}\n${T('JUMP! and the belay brings you down')}`);
    triggerHaptic(45);
  }

  // Where the free end of a cord waits: near the mat, under its device. Let go of, it is pulled up to the device
  const cordRest = (b) => ({ x: b.x, y: Math.min(CONFIG.belayClipY, b.y - 0.3) });
  function cordTop(b) {
    return { x: b.x, y: b.y - 0.16 };
  }
  // Where the clip of cord i is now, when nobody has it
  const cordEnd = (i) => state.reels[i] || cordRest(level.belays[i]);

  // With the rope out, a cord is up and out of the way. On the maps you are not on that goes by what you asked for, so
  // walking past a boulder moves none (RULES.md F2b). `x` is where you are
  const cordAway = (b, x = state.pelvisX) => (hosting ? !guest.belays.has(b) : window.ChalkMaps.together(b.x, x) ? level.rope : ropeWanted(b.x));
  function reeledIn(x) {
    return Object.fromEntries(level.belays.flatMap((b, i) => (cordAway(b, x) ? [[i, { ...cordTop(b), up: false }]] : [])));
  }

  // Cords on their way up, or back down to where they wait
  function cordStep(dt) {
    level.belays.forEach((b, i) => {
      if (hosting && !guest.belays.has(b)) return; // theirs are the only ones they move
      if (state.hooked === i || state.cord?.index === i) {
        delete state.reels[i];
        return;
      }
      const away = cordAway(b);
      if (!state.reels[i] && away) state.reels[i] = { ...cordRest(b), up: false };
      const reel = state.reels[i];
      if (!reel) return;
      // Walk away from its map and it is ready again for when you come back
      if (reel.up && !show && !window.ChalkMaps.together(b.x, state.pelvisX)) reel.up = false;
      const up = away || reel.up;
      const to = up ? cordTop(b) : cordRest(b);
      const step = (up ? CONFIG.cordUpSpeed : CONFIG.cordDownSpeed) * dt;
      reel.x = lerp(reel.x, to.x, Math.min(1, dt * 8));
      reel.y += clamp(to.y - reel.y, -step, step);
      if (!up && Math.abs(to.y - reel.y) < 0.005 && Math.abs(to.x - reel.x) < 0.01) delete state.reels[i];
    });
  }

  // The cords of this map that were let go and are up at their device
  const cordsUp = () => (level.rope ? [] : Object.keys(state.reels).filter((i) =>
    state.reels[i].up && level.belays[i] && window.ChalkMaps.together(level.belays[i].x, state.pelvisX)));

  // Whether (x, y) is on the clip at the end of a cord; returns which belay, or -1
  function cordAt(x, y) {
    return level.belays.findIndex((b, i) => !taken(b, i) && dist(x, y, cordEnd(i).x, cordEnd(i).y) <= CONFIG.cordReach);
  }

  // Whether the hand carrying a cord is over the place the cord waits
  function cordHome(limb) {
    if (state.cord === null) return false;
    const rest = cordRest(level.belays[state.cord.index]);
    return dist(limb.x, limb.y, rest.x, rest.y) <= CONFIG.cordReach;
  }

  // ---------------------------------------------------------------------------
  // The brushes to clean the holds with, on a stick (RULES.md MK4-MK7). (x, y) is the lower end of one, `lean` how far it is
  // from straight up (radians, to the right), and `grips` how far along it each hand is (m). `stored`: in its place, `home`
  // ---------------------------------------------------------------------------
  const MAT_TOP = 0.04;  // where the stick lies
  function freshBrushes() {
    return !level.brushes ? [] : CONFIG.brushes.map(({ length, before, up, single, color }) => {
      const home = { x: level.brushes.x - before, y: up };
      return { length, single, color, home, ...home, vy: 0, lean: 0, spin: 0, grips: {}, lead: null, over: [], stored: true };
    });
  }
  // Whether a hand here is at the place of the brush, so that letting go hangs it up
  const brushHome = ({ home, length }, { x, y }) => dist(x, y, home.x, clamp(y, home.y, home.y + length)) <= CONFIG.brushHomeReach;
  const brushPoint = (b, s) => ({ x: b.x + Math.sin(b.lean) * s, y: b.y + Math.cos(b.lean) * s });
  const brushHands = (b) => ['LH', 'RH'].filter((k) => b.grips[k] !== undefined);
  const brushIn = (key) => state.brushes.find((b) => b.grips[key] !== undefined);
  const hasBrush = (key) => brushIn(key) !== undefined;
  const onStick = (b, s) => clamp(s, 0.08, Math.max(0.08, b.length - 0.25)); // never on the brush itself
  const brushLying = (b) => !b.stored && !brushHands(b).length;

  // Where a hand at (x, y) would take the closest stick, or null. The one in the other hand goes a little before the rest
  function brushAt(x, y) {
    let best = null;
    for (const b of state.brushes) {
      const on = stickAt(b, x, y);
      const far = on && dist(x, y, on.x, on.y) - (brushHands(b).length ? 0.1 : 0);
      if (on && (!best || far < best.far)) best = { ...on, far };
    }
    return best;
  }
  function stickAt(b, x, y) {
    if (b.single && brushHands(b).length) return null;
    let s = onStick(b, (x - b.x) * Math.sin(b.lean) + (y - b.y) * Math.cos(b.lean));
    for (const k of brushHands(b)) { // beside the other hand, not on it
      const other = b.grips[k];
      if (Math.abs(s - other) >= 0.12) continue;
      s = other + (s < other ? -0.12 : 0.12);
      if (s !== onStick(b, s)) s = 2 * other - s;
    }
    const at = brushPoint(b, s);
    return dist(x, y, at.x, at.y) <= (brushLying(b) ? CONFIG.brushLowReach : CONFIG.brushReach) ? { ...at, s, b } : null;
  }

  function takeBrush(key, { b, s }) {
    b.grips[key] = s;
    b.lead ??= key;
    Object.assign(b, { vy: 0, spin: 0, stored: false });
    spawnFloater(state.limbs[key].x, state.limbs[key].y + 0.14, 'GOT IT', '#5eead4');
    triggerHaptic(18);
  }

  function dropBrush(key) {
    const b = brushIn(key);
    delete b.grips[key];
    [b.lead = null] = brushHands(b);
  }

  function brushStep(b, dt) {
    const hands = brushHands(b);
    const before = brushPoint(b, b.length);
    const inp = state.input;
    if (hands.length) {
      // The hand you move takes the stick along. The other one guides it: it slides through there
      if (inp.mode === 'aiming' && hands.includes(inp.limbKey)) b.lead = inp.limbKey;
      const lead = state.limbs[b.lead];
      const guide = state.limbs[hands.find((k) => k !== b.lead)];
      if (b.single) b.lean = lerp(b.lean, 0, Math.min(1, dt * 12)); // turned in the hand, always brush up
      if (guide) {
        const [dx, dy] = [guide.x - lead.x, guide.y - lead.y];
        const apart = Math.hypot(dx, dy);
        if (apart > 0.1) { // closer together they give it no direction
          // Turns the short way to lie along both hands, whichever of them is the upper one
          const turn = Math.atan2(dx, dy) - b.lean;
          b.lean += (turn - Math.PI * Math.round(turn / Math.PI)) * Math.min(1, dt * 30);
        }
        const up = dx * Math.sin(b.lean) + dy * Math.cos(b.lean) >= 0 ? 1 : -1;
        const s = b.grips[b.lead];
        const slide = onStick(b, s + up * apart) - (s + up * apart); // at the end of the stick it takes the hand along
        b.grips[b.lead] = onStick(b, s + slide);
        b.grips[guide.key] = onStick(b, b.grips[b.lead] + up * apart);
      }
      const put = () => {
        b.x = lead.x - Math.sin(b.lean) * b.grips[b.lead];
        b.y = lead.y - Math.cos(b.lean) * b.grips[b.lead];
      };
      put();
      // Against the mat it slides up through the hands
      const way = Math.cos(b.lean);
      const under = -Math.min(b.y, b.y + way * b.length);
      if (under > 0 && Math.abs(way) > 0.2) {
        for (const k of hands) b.grips[k] = onStick(b, b.grips[k] - under / way);
        put();
      }
    } else {
      b.lean -= 2 * Math.PI * Math.round(b.lean / (2 * Math.PI));
      if (b.stored) {
        const ease = Math.min(1, dt * 12);
        b.x = lerp(b.x, b.home.x, ease);
        b.y = lerp(b.y, b.home.y, ease);
        b.lean = lerp(b.lean, 0, ease);
      } else {
        // Nobody has it: it falls over and lies on the mat
        const [left, right] = [b.x - bounds.left, bounds.right - b.x];
        const fits = (b.lean < 0 ? left : right) > b.length; // at an end of the wall, it falls where there is most room
        const flat = ((fits ? b.lean < 0 : left > right) ? -1 : 1) * Math.PI / 2;
        const way = Math.sign(flat - b.lean);
        b.spin += way * 7 * dt;
        b.lean += b.spin * dt;
        if ((flat - b.lean) * way <= 0) Object.assign(b, { lean: flat, spin: 0 });
        b.vy -= 9.2 * dt;
        b.y += b.vy * dt;
        const low = MAT_TOP - Math.min(0, Math.cos(b.lean) * b.length);
        if (b.y <= low) Object.assign(b, { y: low, vy: 0 });
      }
    }

    // Each time the brush comes over a hold it takes the newest mark off it
    const tip = brushPoint(b, b.length);
    const [mx, my] = [tip.x - before.x, tip.y - before.y];
    const over = [];
    for (const h of HOLDS) {
      const t = clamp(((h.x - before.x) * mx + (h.y - before.y) * my) / (mx * mx + my * my || 1), 0, 1);
      const was = b.over.includes(h.id);
      // It has to leave by a little more than it came in, so a hand that trembles at the edge is one pass
      if (was ? dist(h.x, h.y, tip.x, tip.y) <= h.r + CONFIG.brushSize + 0.03
        : dist(h.x, h.y, before.x + mx * t, before.y + my * t) <= h.r + CONFIG.brushSize) over.push(h.id);
      if (was || !hands.length || !over.includes(h.id) || !h.marks?.length) continue;
      const mark = h.marks.pop();
      marksNew = true;
      spawnChalk(h.x + mark.x, h.y + mark.y, 9, mark.isHand ? undefined : 'rgba(41, 37, 36, 0.7)');
      triggerHaptic(8);
      if (!h.marks.length) spawnFloater(h.x, h.y + 0.14, 'CLEAN!', '#5eead4');
    }
    b.over = over;
  }

  // Its place on the wall: two clips (one for the small brush), always there, so you know where it goes. Green when letting go now would hang it up
  function drawBrushPlace(b) {
    const u = view.scale;
    const x = worldToScreenX(b.home.x);
    if (x < -60 || x > view.width + 60) return;
    const hands = brushHands(b);
    const ready = hands.length === 1 && brushHome(b, state.limbs[hands[0]]);
    const grow = ready ? 1.4 + Math.sin(state.time * 6) * 0.1 : 1;
    ctx.save();
    ctx.fillStyle = ready ? signals().good : '#94a3b8';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    for (const up of b.single ? [0.12] : [0.5, b.length - 0.6]) {
      const [w, h] = [0.12 * u * grow, 0.045 * u * grow];
      ctx.beginPath();
      ctx.roundRect(x - w / 2, worldToScreenY(b.home.y + up) - h / 2, w, h, 0.015 * u);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBrush(b) {
    const inp = state.input;
    const foot = brushPoint(b, 0);
    const neck = brushPoint(b, b.length - 0.08);
    const [x, y] = [worldToScreenX(foot.x), worldToScreenY(foot.y)];
    const [nx, ny] = [worldToScreenX(neck.x), worldToScreenY(neck.y)];
    if (Math.max(x, nx) < -40 || Math.min(x, nx) > view.width + 40) return;
    const u = view.scale;
    const line = (color, width) => {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(nx, ny);
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    };
    ctx.save();
    ctx.lineCap = 'round';
    // It lights up for a hand that could take it
    if (!(b.single && brushHands(b).length) && inp.mode === 'aiming' && inp.aimMoved && LIMB_META[inp.limbKey].isArm && !handFull(inp.limbKey)) {
      line(inp.onBrush?.b === b ? '#5eead4' : 'rgba(94, 234, 212, 0.45)', 0.035 * u + 10);
    }
    line('#0f172a', 0.035 * u + 3);
    line('#e0a458', 0.035 * u);
    // The brush, across the end of the stick
    ctx.translate(nx, ny);
    ctx.rotate(b.lean);
    if (b.single) ctx.scale(0.75, 1);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = -3; i <= 3; i++) { // bristles
      ctx.moveTo(i * 0.026 * u, 0);
      ctx.lineTo(i * 0.03 * u, -0.08 * u);
    }
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(-0.1 * u, -0.035 * u, 0.2 * u, 0.06 * u, 0.02 * u);
    ctx.fillStyle = b.color;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // The pose is broken: what the hand holds is let go. A cord is pulled up, the rest falls
  function dropHeld(key) {
    const limb = state.limbs[key];
    const brush = brushIn(key);
    if (brush) {
      dropBrush(key);
      // The last hand hangs it up if it lets go at its place. Anywhere else it falls
      const back = !brushHands(brush).length && brushHome(brush, limb);
      if (back) brush.stored = true;
      spawnFloater(limb.x, limb.y + 0.14, back ? 'BRUSH BACK' : 'LET GO', back ? signals().good : '#f97316');
    }
    if (state.cord?.key === key) {
      // Over its place it just stays there. So it does in a lesson
      const back = cordHome(limb) || coach;
      state.reels[state.cord.index] = { x: limb.x, y: limb.y, up: !back };
      state.cord = null;
      spawnFloater(limb.x, limb.y + 0.14, back ? 'CORD BACK' : 'LET GO', back ? signals().good : '#f97316');
    }
    if (state.rope.carry === key) {
      state.rope.carry = null;
      state.rope.loose = { x: limb.x, y: limb.y, vy: 0, rest: state.rope.tied ? 0 : 0.8 };
    }
    if (state.draws[key]) {
      dropDraw(key);
      spawnFloater(limb.x, limb.y + 0.14, 'DROPPED', '#e2e8f0');
    }
  }

  function dropDraw(key) {
    const limb = state.limbs[key];
    state.draws[key] = false;
    state.litter.push({
      x: limb.x, y: limb.y - 0.08, vx: (Math.random() - 0.5) * 0.7, vy: 0,
      angle: 0, spin: (Math.random() < 0.5 ? -1 : 1) * (3 + Math.random() * 5), rest: null,
    });
  }

  // Dropped things fall, bounce on the mat, and are gone after lying there a while
  function dropStep(dt) {
    const MAT = 0.045; // half as thick as a quickdraw lying flat
    for (const d of state.litter) {
      if (d.rest !== null) {
        d.rest -= dt;
        d.angle = lerp(d.angle, d.flat, Math.min(1, dt * 14));
        continue;
      }
      d.vy -= 9.2 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.angle += d.spin * dt;
      if (d.y > MAT) continue;
      d.y = MAT;
      if (d.vy < -1.2) Object.assign(d, { vy: -d.vy * 0.28, vx: d.vx * 0.6, spin: d.spin * 0.5 });
      else Object.assign(d, { rest: CONFIG.litterTime, flat: (Math.round(d.angle / Math.PI - 0.5) + 0.5) * Math.PI });
    }
    state.litter = state.litter.filter((d) => d.rest === null || d.rest > 0);

    const end = state.rope.loose;
    if (!end) return;
    end.vy -= 9.2 * dt;
    end.y += end.vy * dt;
    const floor = state.rope.tied ? harness().y : 0.03; // tied in, it only falls back to your waist
    if (end.y > floor) return;
    Object.assign(end, { y: floor, vy: 0, rest: end.rest - dt });
    if (end.rest <= 0) state.rope.loose = null; // your partner picks it up again
  }

  // A free hand takes the cord by passing over its clip, and hooks on by passing it to the waist.
  // Until then the hand is full: it keeps the cord until it is put back where it waits.
  // Standing on the mat, a hand brought to the waist takes the clip off again.
  function belayStep(dt) {
    if (state.mode !== 'playing') return;
    const inp = state.input;
    const aiming = inp.mode === 'aiming' && inp.aimMoved && LIMB_META[inp.limbKey].isArm && !hasBrush(inp.limbKey) ? inp.limbKey : null;

    const spot = harness();
    const fromWaist = (limb) => dist(limb.x, limb.y, spot.x, spot.y);
    // Clipping on or off needs the hand to leave the waist before it can do the other
    if (inp.clipLock && aiming && fromWaist(state.limbs[aiming]) > CONFIG.chalkSnapRadius + 0.05) inp.clipLock = false;

    if (state.cord) {
      if (inp.clipLock || fromWaist(state.limbs[state.cord.key]) > CONFIG.chalkSnapRadius) return;
      state.hooked = state.cord.index;
      state.cord = null;
      inp.clipLock = true;
      spawnFloater(spot.x, spot.y + 0.16, 'CLIPPED IN!', signals().good);
      triggerHaptic(30);
      window.ChalkAudio?.playClip();
      if (state.top && !state.done) {
        // Too late for the finish you touched without it: touch it again. The clock has run since the mat
        Object.assign(state, { top: null, finish: null });
        showBanner('');
      }
      return;
    }

    if (!aiming) {
      inp.unhookT = 0;
      return;
    }
    const limb = state.limbs[aiming];
    if (state.hooked !== null) {
      // The hand has to stay there a while: passing by your waist must not take the belay off
      const onIt = state.isOnFloor && inp.atWaist === 'clip' && !inp.clipLock && fromWaist(limb) <= CONFIG.chalkSnapRadius;
      inp.unhookT = onIt ? inp.unhookT + dt / CONFIG.unhookTime : 0;
      if (inp.unhookT < 1) return;
      inp.unhookT = 0;
      inp.waistUsed = true;
      state.cord = { key: aiming, index: state.hooked };
      state.hooked = null;
      inp.clipLock = true;
      showBanner('');
      spawnFloater(spot.x, spot.y + 0.16, 'UNCLIPPED', '#0ea5e9');
      triggerHaptic(30);
      return;
    }
    const index = cordAt(limb.x, limb.y);
    inp.cordT = index < 0 ? 0 : inp.cordT + dt;
    if (inp.cordT < CONFIG.cordDwell) return;
    state.cord = { key: aiming, index };
    spawnFloater(limb.x, limb.y + 0.14, 'GOT THE CORD', '#0ea5e9');
    triggerHaptic(18);
  }

  // Feet on holds keep you up a moment with no hand on. Not on the auto belay, which lowers you at once
  const standing = () => state.hooked === null && !sandbox() &&
    [state.limbs.LF, state.limbs.RF].some((foot) => foot.holdId !== null);

  // Fatigue per second for legs holding you alone (RULES.md E12)
  function noHandDrain() {
    const feet = ['LF', 'RF'].filter((k) => state.limbs[k].holdId !== null);
    if (!feet.length || !state.ik) return 0;
    const xs = feet.map((k) => state.limbs[k].x);
    const out = Math.max(0, Math.min(...xs) - 0.08 - state.pelvisX, state.pelvisX - Math.max(...xs) - 0.08);
    const balanced = 1 - clamp(out / 0.2, 0, 1);
    const straight = Math.max(...feet.map((k) => clamp((state.ik[k].jointAngleDeg - 100) / 55, 0, 1)));
    const strain = Math.max(...feet.map((k) => state.limbs[k].tension));
    const calm = clamp((CONFIG.halfTension - strain) / (CONFIG.halfTension - CONFIG.restThreshold), 0, 1);
    // You stand on the straighter leg. Strained or bent it is worse, but only off balance is it at its worst
    const good = balanced * (straight + calm) / 2 * (feet.length === 2 ? 1 : 0.6);
    return lerp(CONFIG.noHandDrainFast, CONFIG.noHandDrainSlow, good);
  }

  // No hand on and no foot on the mat: the belay catches you, or you fall
  function loseGrip() {
    if (level.rope && state.rope.tied) {
      if (sandbox()) return false;
      if (!ropeLocked()) return catchFall();
      return false; // held tight, the rope stands in for your hands
    }
    if (state.hooked === null) {
      if (sandbox()) return false;
      triggerFall('Lost Both Hands!');
      return true;
    }
    state.mode = 'lowering';
    window.ChalkAudio?.playLowering();
    letGoAll();
    state.input.mode = 'idle';
    state.input.pointerId = null;
    state.effortRate = 0;
    return true;
  }

  // Slowly down under the belay until the feet are back on the mat
  function lowerStep(dt) {
    const belay = level.belays[state.hooked];
    const floorY = 0.72;
    state.pelvisY = Math.max(floorY, state.pelvisY - CONFIG.lowerSpeed * dt);
    state.pelvisX = lerp(state.pelvisX,
      clamp(belay.x, bounds.left + CONFIG.maxWallMargin, bounds.right - CONFIG.maxWallMargin), Math.min(1, dt * 1.2));
    state.tilt = lerp(state.tilt, 0, Math.min(1, dt * 4));
    const { anchors } = getBodyAnchors(state.pelvisX, state.pelvisY, state.tilt);
    for (const k of LIMB_KEYS) {
      const limb = state.limbs[k];
      const hang = hangSpot(k, anchors[k]);
      limb.x = lerp(limb.x, hang.x, Math.min(1, dt * 6));
      limb.y = lerp(limb.y, hang.y, Math.min(1, dt * 6));
      limb.tension = lerp(limb.tension, 0, Math.min(1, dt * 4));
      limb.pullStrain = 0;
    }
    if (state.pelvisY <= floorY) land();
  }

  function land() {
    // Not finished: stay clipped in and carry on from the mat
    window.ChalkAudio?.stopLowering();
    state.mode = state.done ? 'down' : 'playing';
    plantFeet();
    if (state.done) routeSent();
  }

  // ---------------------------------------------------------------------------
  // Rope climbing (RULES.md RP1-RP15).
  // ---------------------------------------------------------------------------
  // Where each hand's quickdraws hang
  function holster(key) {
    const side = LIMB_META[key].side * CONFIG.holsterOffset;
    return {
      x: state.pelvisX + Math.cos(state.tilt) * side,
      y: state.pelvisY + 0.02 + Math.sin(state.tilt) * side,
    };
  }

  // The rope end, in your belayer's outstretched hand
  function ropeEnd() {
    const side = state.belayer.x >= state.pelvisX ? 1 : -1;
    return { x: state.belayer.x - side * 0.45, y: 1.25 };
  }

  // Your belayer holds the rope end out until you take it
  const offeringRope = () => !state.rope.tied && !state.rope.carry && !state.rope.loose && !state.knot;

  // The closest bolt without a quickdraw that (x, y) is on, or -1
  function boltAt(x, y) {
    let found = -1;
    let best = CONFIG.boltSnapRadius;
    level.bolts.forEach((b, i) => {
      const d = dist(x, y, b.x, b.y);
      if (d <= best && !state.placed.includes(i)) { found = i; best = d; }
    });
    return found;
  }

  function placeDraw(key, index) {
    state.draws[key] = false;
    state.placed.push(index);
    const b = level.bolts[index];
    state.limbs[key].poise = null;
    spawnFloater(b.x, b.y + 0.14, 'QUICKDRAW ON', signals().good);
    window.ChalkAudio?.playClip();
    triggerHaptic(20);
  }

  // Holding the rope out, your belayer stands right by you. Once the rope is clipped through a quickdraw they
  // stay close to the first one instead of following you along the wall: the rope runs from them up through
  // that draw, so wandering after you looks odd, on a long traverse most of all. Until the first clip they
  // stand anywhere with room between you and the edge of the screen, on your right unless the wall ends
  // there. They stay put while you climb nearby, take a moment to notice that you have moved on, and now
  // and then shift for no reason. Too far to see, they turn up just off screen and walk in.
  const OUT_OF_VIEW = 0.65; // how far past the edge of the view somebody is all out of it, with the rope and their hands (m)
  // The edges of what shows, now and where the camera is going
  function viewEdges() {
    if (hosting) return guest.edges; // what you see, not them
    const to = cameraTargetX();
    return [Math.min(state.camX, to), Math.max(state.camX, to) + view.width / view.scale];
  }
  const inView = (x) => x > viewEdges()[0] - OUT_OF_VIEW + 0.01 && x < viewEdges()[1] + OUT_OF_VIEW - 0.01;

  // Whoever stands on the mat covers the wall up to their head, so while you are that low they leave you this much room
  const ELBOW_ROOM = 1.3; // to each side of your hips (m)
  const LOW = 2.6;        // hips below this: your feet can still be behind them (m)
  const STEP_OVER = 1.2;  // how far the others go when you tap them (m)

  const matEnds = () => [bounds.left + 0.4, bounds.right - 0.53];
  const onMat = (x) => clamp(x, ...matEnds());

  function walkBelayer(dt) {
    const bel = state.belayer;
    const visibleW = view.width / baseScale; // as you climb: zooming out does not send them further away
    const offering = offeringRope();
    // The first quickdraw clipped, or you until there is one
    const low = !offering && state.pelvisY < LOW;
    const drawX = state.clipped.length ? clipPoint(state.clipped[0]).x : state.pelvisX;
    const anchorX = low && Math.abs(drawX - state.pelvisX) < 2 ? state.pelvisX : drawX;
    const far = offering ? 1.2 : Math.max(1.1, visibleW / 2 - 0.35);
    const near = offering ? 0.84 : low ? Math.min(ELBOW_ROOM, far) : 0.75;
    // Clear of the ends of the wall, with the heap of rope on their right
    const [first, last] = matEnds();
    const pick = () => {
      const room = (side) => (side > 0 ? last - anchorX : anchorX - first);
      // On your right, or the side you sent them to. Having crossed over, they only come back once there is plenty of room again
      const best = bel.prefer || 1;
      const enough = bel.prefer ? 0.75 : near + (bel.side === -best ? 0.5 : 0);
      bel.side = room(best) >= enough || room(best) >= room(-best) ? best : -best;
      const most = Math.max(near, Math.min(far, room(bel.side)));
      return onMat(anchorX + bel.side * (offering ? Math.min(1.02, most) : lerp(near, most, Math.random())));
    };
    if (!bel.here) bel.arriving = true; // they had left: they come back in from off screen
    bel.here = true;
    // Just off screen. Never where you could see it happen: then they walk
    const off = (side) => anchorX + side * (visibleW * 0.5 + OUT_OF_VIEW);
    if (bel.arriving || (Math.abs(bel.x - anchorX) > visibleW + OUT_OF_VIEW && ![bel.x, off(1), off(-1)].some(inView))) {
      bel.spot = pick();
      const [left, right] = viewEdges();
      bel.x = bel.side > 0 ? Math.max(off(1), right + OUT_OF_VIEW) : Math.min(off(-1), left - OUT_OF_VIEW); // in a small room that is round the corner
      bel.speed = 0;
      bel.arriving = false;
    }
    bel.spot ??= bel.x;
    if (bel.sent) { // you tapped them: over to the other side of you
      bel.sent = false;
      bel.prefer = bel.x > anchorX ? -1 : 1;
      bel.side = bel.prefer;
      bel.spot = pick();
      bel.notice = bel.restless = null;
    }
    const away = (bel.spot - anchorX) * (bel.side || 1);
    if (away < near - 0.01 || away > far + 0.01) {
      // Nearly under you or out of sight, they notice sooner
      const now = Math.abs(bel.x - anchorX);
      const urgent = low || now < 0.5 || now > visibleW / 2 - 0.1;
      bel.notice = (bel.notice ?? (offering ? 0.25 : 0.4 + Math.random() * 0.8)) - dt * (urgent ? 3 : 1);
      if (bel.notice <= 0) {
        bel.spot = pick();
        bel.notice = null;
      }
    } else {
      bel.notice = null;
      bel.restless = (bel.restless ?? 5 + Math.random() * 8) - dt;
      if (bel.restless <= 0) {
        if (!offering) bel.spot = pick();
        bel.restless = null;
      }
    }
    // An easy walk, quicker with far to go, that starts and stops gently
    const gap = bel.spot - bel.x;
    const top = Math.abs(gap) > 1 ? CONFIG.belayerSpeed : CONFIG.belayerStroll;
    bel.speed = lerp(bel.speed || 0, clamp(gap * 4, -top, top), Math.min(1, dt * 6));
    const step = bel.speed * dt;
    bel.x += Math.abs(gap) < 0.005 || step / gap > 1 ? gap : step;
  }

  // The other climber's partner does as their climb says, and this much to the side of it to keep out of your way: when they
  // stand too close to you, or you tapped them. Walking on, they go back to it
  function stepOver(dt, was) {
    const x = guest.state.belayer.x; // without it
    if (Math.abs(x - was) > 0.3 * dt) guest.push = 0;
    const to = Math.abs(x - was) > 0.3 * dt ? 0 : clearOfYou(x + guest.push, guest.aside) - x;
    guest.aside += clamp(to - guest.aside, -CONFIG.belayerStroll * dt, CONFIG.belayerStroll * dt);
  }
  // The closest place to x on the mat that leaves you room, unless you are only walking by. lean: to which side, if they are right behind you
  function clearOfYou(x, lean = 0) {
    const you = hosting ? guest.you : state;
    const gap = x - you.pelvisX;
    if (trip || you.pelvisY >= LOW || Math.abs(gap) >= ELBOW_ROOM) return x;
    const side = Math.sign(gap || lean) || 1;
    const [here, across] = [side, -side].map((s) => onMat(you.pelvisX + s * ELBOW_ROOM));
    const room = (to) => Math.abs(to - you.pelvisX);
    return room(here) >= 0.75 || room(here) >= room(across) ? here : across; // on a narrow wall, what there is
  }
  // A step further from you, or past you where the wall ends
  function awayFromYou(x) {
    const side = x < state.pelvisX ? -1 : 1;
    const to = onMat(x + side * STEP_OVER);
    return Math.abs(to - x) > 0.4 ? to : onMat(state.pelvisX - side * ELBOW_ROOM);
  }

  // Tap somebody who stands on the mat and they get out of the way (RULES.md RP1, M14). True if there was anybody
  function sendAway(x, y) {
    const on = (who) => who && who.isOnFloor && (who.back || 0) > 0.5 && Math.abs(x - who.pelvisX) < 0.35 && y < 1.7;
    const bel = state.belayer;
    let who = null;
    if (guest && on(guest.state.belayer.figure)) {
      who = guest.state.belayer.figure;
      guest.push = awayFromYou(who.pelvisX) - guest.state.belayer.x + guest.aside;
    } else if (bel.here && level.rope && !bel.demo && on(bel.figure)) {
      who = bel.figure;
      bel.sent = true;
    } else if (guest?.resting && on(guest.state)) {
      who = guest.state;
      guest.spot = awayFromYou(who.pelvisX);
    }
    if (!who) return false;
    spawnFloater(who.pelvisX, 1.75, 'OK!', '#c4b5fd');
    triggerHaptic(10);
    return true;
  }

  // The rope in a hand goes into a quickdraw or anchor held near it long enough, whether you
  // bring the hand there or move your body under a posed arm
  function clipStep(dt) {
    const inp = state.input;
    const key = state.rope.tied ? state.rope.carry : null;
    const limb = key && state.limbs[key];
    const on = limb ? clippable().find((i) => dist(limb.x, limb.y, clipPoint(i).x, clipPoint(i).y) <= CONFIG.clipReach) : undefined;
    inp.clipT = on === undefined ? 0 : inp.clipT + dt / CONFIG.clipTime;
    if (inp.clipT < 1) return;
    const c = clipPoint(on);
    state.clipped.push(on);
    if (on >= ANCHOR) finishRope();
    else state.boltLock[key] = on; // resting on it must not take it straight back off
    state.rope.carry = null;
    inp.clipT = 0;
    spawnFloater(c.x, c.y + 0.16, 'CLIPPED!', signals().good);
    window.ChalkAudio?.playClip();
    triggerHaptic(30);
  }

  // On the mat with nothing tied, held or clipped, so your partner can come or go
  const canAskRope = () => !show && !trip && !editing && !test && !coach && state.mode === 'playing' && state.isOnFloor &&
    !state.knot && !state.rope.tied && !state.rope.carry && state.hooked === null && !state.cord;

  // The rope is out only if you asked for it, and the map you stand on has bolts and an anchor: on a boulder your partner leaves
  const ropeWanted = (x) => window.ChalkMaps.rope && window.ChalkMaps.canRope(x);
  function matchRope() {
    if (!canAskRope()) return;
    const rope = ropeWanted(state.pelvisX);
    if (rope === level.rope) return;
    level = { ...level, rope };
    regrip(); // puts the gear of the other way away
  }

  function askRope() {
    if (!canAskRope()) return;
    spawnFloater(state.pelvisX, state.pelvisY + 0.85, askRopeBtn.textContent, '#facc15');
    if (state.belayer.here) spawnFloater(state.belayer.x, 1.75, 'OK!', '#c4b5fd');
    triggerHaptic(20);
    showBanner('');
    window.ChalkMaps.setRope(!level.rope);
  }

  // Where somebody on the mat leaves the view or comes in: on that side, unless a wall is in the way and the other is open
  function wayOut(side, left, right) {
    const open = { '-1': left > bounds.left, 1: right < bounds.right };
    return (open[side] || !open[-side] ? side : -side) > 0 ? right : left;
  }

  // Rope put away: your partner walks off the screen
  function walkAway(dt) {
    const bel = state.belayer;
    if (!bel.here) return;
    const far = (view.width / view.scale) * 0.5 + OUT_OF_VIEW;
    const out = wayOut(bel.x >= state.pelvisX ? 1 : -1, state.pelvisX - far, state.pelvisX + far);
    bel.x += clamp(out - bel.x, -CONFIG.belayerSpeed * dt, CONFIG.belayerSpeed * dt);
    if (!inView(bel.x)) bel.here = false;
  }

  function ropeStep(dt) {
    if (state.mode !== 'playing') return;
    const inp = state.input;
    walkBelayer(dt);
    hangDraws();
    clipStep(dt);
    const key = inp.mode === 'aiming' && inp.aimMoved && LIMB_META[inp.limbKey].isArm ? inp.limbKey : null;
    if (!key || hasBrush(key)) return;
    const limb = state.limbs[key];
    const home = holster(key);

    // Holding a hand on the holster takes a quickdraw, or hangs it back up
    if (inp.drawLock && dist(limb.x, limb.y, home.x, home.y) > CONFIG.holsterRadius + 0.05) inp.drawLock = false;
    if (inp.atWaist === 'draw') {
      inp.aimTargetX = home.x; // the holster moves with the hips
      inp.aimTargetY = home.y;
      if (!inp.drawLock && dist(limb.x, limb.y, home.x, home.y) <= CONFIG.holsterRadius) {
        inp.drawT += dt / (state.draws[key] ? CONFIG.drawReturnTime : CONFIG.drawTakeTime);
        if (inp.drawT >= 1) {
          state.draws[key] = !state.draws[key];
          inp.drawT = 0;
          inp.drawLock = true;
          inp.waistUsed = true;
          spawnFloater(home.x, home.y + 0.16, state.draws[key] ? 'QUICKDRAW' : 'PUT BACK', '#e2e8f0');
          window.ChalkAudio?.playClip();
          triggerHaptic(18);
        }
      }
      return;
    }
    // Untying: only on the mat, with a hand held at the waist
    if (inp.atWaist === 'untie') {
      const spot = harness();
      if (dist(limb.x, limb.y, spot.x, spot.y) > CONFIG.chalkSnapRadius) return;
      inp.drawT += dt / CONFIG.drawTakeTime;
      if (inp.drawT >= 1) {
        state.rope = freshRope();
        state.clipped = []; // the rope is pulled out of the quickdraws
        inp.drawT = 0;
        inp.clipLock = true;
        inp.waistUsed = true;
        inp.atWaist = null;
        inp.hoveredHold = null; // lifting now must not grab the hold behind
        state.say = null;
        spawnFloater(spot.x, spot.y + 0.16, 'UNTIED', '#0ea5e9');
        triggerHaptic(30);
      }
      return;
    }
    inp.drawT = 0;
    if (inp.clipLock && dist(limb.x, limb.y, harness().x, harness().y) > CONFIG.chalkSnapRadius + 0.05) inp.clipLock = false;

    // The rope: pass a free hand over its end and bring it to your waist to tie in.
    // Once tied, take it at the waist and hold it on a quickdraw to clip.
    if (state.rope.carry === key) {
      if (!state.rope.tied) {
        if (inp.atWaist === 'tie' && dist(limb.x, limb.y, harness().x, harness().y) <= CONFIG.chalkSnapRadius) openKnot();
        return;
      }
      return; // tied: clipStep takes it from here
    }
    cleanStep(dt, key);
    if (state.rope.carry || state.draws[key]) return;
    let onRope;
    if (state.rope.tied) onRope = inp.atWaist === 'rope';
    else {
      const end = ropeEnd();
      onRope = offeringRope() && dist(limb.x, limb.y, end.x, end.y) <= CONFIG.ropeReach;
    }
    inp.cordT = onRope ? inp.cordT + dt : 0;
    // The belayer is holding the rope tight: there is none to pull up until you shout SLACK!
    if (state.rope.tied && ropeLocked()) {
      if (onRope && inp.cordT === dt) spawnFloater(limb.x, limb.y + 0.14, 'NO SLACK', '#f97316');
      return;
    }
    if (inp.cordT >= CONFIG.cordDwell) {
      state.rope.carry = key;
      state.rope.loose = null;
      inp.cordT = 0;
      inp.atWaist = null;
      spawnFloater(limb.x, limb.y + 0.14, state.rope.tied ? 'ROPE' : 'GOT THE ROPE', '#38bdf8');
      triggerHaptic(18);
    }
  }

  // ---------------------------------------------------------------------------
  // The rope holding you (RULES.md RP8-RP13). `rope.length` is null while the belayer feeds
  // slack; otherwise that much rope is locked between the quickdraw `rope.clip` and your harness.
  // ---------------------------------------------------------------------------
  const ANCHOR = 1000; // clip ids from here up are anchors, below are bolts
  const clipPoint = (i) => (i >= ANCHOR
    ? { x: level.anchors[i - ANCHOR].x, y: level.anchors[i - ANCHOR].y - 0.15 }
    : { x: level.bolts[i].x, y: level.bolts[i].y - CONFIG.drawLength });
  // Quickdraws and anchors near enough that the rope could go in
  const clippable = () => [...state.placed, ...level.anchors.map((_, j) => ANCHOR + j)].filter((i) => !state.clipped.includes(i) &&
    dist(state.pelvisX, state.pelvisY, clipPoint(i).x, clipPoint(i).y) <= 1.3);
  const supported = () => LIMB_KEYS.some((k) => state.limbs[k].holdId !== null || state.limbs[k].onFloor);
  // The last quickdraw clipped, in clip order: state.clipped is kept in the order the clips happened
  const lastClip = () => (state.clipped.length ? state.clipped[state.clipped.length - 1] : -1);
  const ropeLocked = () => state.rope.length !== null;

  // Sitting on the rope: it takes your weight, so everything rests
  function ropeTaut() {
    if (!ropeLocked()) return false;
    const c = clipPoint(state.rope.clip);
    const h = harness();
    return dist(c.x, c.y, h.x, h.y) >= state.rope.length - 0.06;
  }

  function unlockRope() {
    Object.assign(state.rope, { length: null, lowering: false });
    state.pelvisVelY = 0;
  }

  // Both feet on the mat under the hips
  function plantFeet() {
    for (const k of ['LF', 'RF']) {
      Object.assign(state.limbs[k], { x: state.pelvisX + LIMB_META[k].side * 0.14, y: 0, onFloor: true, offMat: false });
    }
  }

  function letGoAll() {
    for (const k of ['LH', 'RH'].filter(hasBrush)) dropBrush(k);
    for (const k of LIMB_KEYS) {
      Object.assign(state.limbs[k], { holdId: null, onFloor: false, offMat: false, pullStrain: 0, poise: null });
    }
  }

  // The knot gave way: the rope runs out of everything and is back in your belayer's hand.
  // The quickdraws stay on the wall.
  function dropRope() {
    state.rope = freshRope();
    state.clipped = [];
    state.say = null;
    state.knotGone = true;
  }

  // A tied climber comes off: the last clipped quickdraw catches you, if the knot and the height allow
  function catchFall() {
    const clip = lastClip();
    if (clip < 0 || !state.rope.secure) {
      const reason = clip < 0 ? 'No quickdraw clipped!' : 'Your knot came undone!';
      if (!state.rope.secure) dropRope();
      triggerFall(reason);
      return true;
    }
    const c = clipPoint(clip);
    const h = harness();
    // The rope out is all there is between the quickdraw and you, sideways too; you always drop a bit
    const length = dist(c.x, c.y, h.x, h.y) + CONFIG.catchSlack;
    // It only fails you if you reach the mat before it holds
    if (c.y - length - CONFIG.harnessRise < STANDING) {
      triggerFall('You hit the floor: your last clip was too low!');
      return true;
    }
    letGoAll();
    Object.assign(state.rope, { clip, length, lowering: false, carry: null });
    state.pelvisVelY = 0;
    state.effortRate = 0;
    spawnFloater(state.pelvisX, state.pelvisY + 0.7, 'CAUGHT!', '#38bdf8');
    triggerHaptic(45);
    return true;
  }

  // Where the hips may be with the rope locked
  function ropeHold(dt, tx, ty) {
    const rope = state.rope;
    const c = clipPoint(rope.clip);
    const rise = CONFIG.harnessRise;
    if (rope.lowering) rope.length += CONFIG.lowerSpeed * dt;
    let low = c.y - rope.length - rise;
    if (rope.lowering || !supported()) {
      // Nothing to push or pull on: your weight stays at the end of the rope, and you can only swing
      const side = rope.length * Math.sin(CONFIG.swingAngle);
      const dragged = state.input.mode === 'body' && !rope.lowering;
      const aim = dragged ? clamp(tx, c.x - side, c.x + side) : c.x;
      tx = lerp(state.pelvisX, aim, DRIFT_STEP * (dragged ? 5 : 3));
      const out = clamp(tx - c.x, -rope.length, rope.length);
      low = c.y - Math.sqrt(rope.length * rope.length - out * out) - rise;
      state.pelvisVelY -= 9.2 * dt;
      ty = state.pelvisY + state.pelvisVelY * DRIFT_STEP;
      if (ty <= low || rope.lowering) {
        ty = low;
        state.pelvisVelY = state.pelvisVelY < -1 && !rope.lowering ? -state.pelvisVelY * 0.18 : 0;
      }
    }
    const dx = tx - c.x;
    const dy = ty + rise - c.y;
    const d = Math.hypot(dx, dy);
    if (d > rope.length) {
      tx = c.x + (dx / d) * rope.length;
      ty = c.y + (dy / d) * rope.length - rise;
    }
    return { x: tx, y: ty };
  }

  // After the body has moved: see whether the rope still has a job
  function ropeAfter() {
    const rope = state.rope;
    if (!ropeLocked()) return;
    if (rope.lowering && state.pelvisY <= 0.74) {
      unlockRope();
      plantFeet();
      spawnFloater(state.pelvisX, 1.3, 'DOWN', signals().good);
      if (state.done) routeSent();
      return;
    }
    if (rope.lowering) return;
    // Held: the belayer takes in whatever you gain and gives none back, until you shout SLACK!
    if (supported()) {
      const c = clipPoint(rope.clip);
      rope.length = Math.min(rope.length, dist(c.x, c.y, state.pelvisX, state.pelvisY + CONFIG.harnessRise) + 0.02);
    } else if (!rope.secure) {
      // A bad knot gives way as soon as it takes your weight
      dropRope();
      triggerFall('Your knot came undone!');
    }
  }

  // A quickdraw goes on the moment a hand brings it to a free bolt, dragged there or carried by the body
  function hangDraws() {
    for (const key of ['LH', 'RH']) {
      const limb = state.limbs[key];
      const last = state.boltLock[key];
      if (last >= 0 && (!level.bolts[last] || dist(limb.x, limb.y, drawMiddle(last).x, drawMiddle(last).y) > 0.25)) {
        state.boltLock[key] = -1;
      }
      const bolt = state.draws[key] ? boltAt(limb.x, limb.y) : -1;
      if (bolt < 0 || bolt === state.boltLock[key]) continue;
      placeDraw(key, bolt);
      state.boltLock[key] = bolt;
      state.input.hoveredBolt = -1;
    }
  }

  // The middle of a quickdraw hanging on bolt i
  const drawMiddle = (i) => ({ x: level.bolts[i].x, y: level.bolts[i].y - CONFIG.drawLength / 2 });

  // The quickdraw a dragged free hand could take: under the hand, or under the hold it is about to grab
  function drawUnder(key) {
    const inp = state.input;
    const limb = state.limbs[key];
    if (state.draws[key] || state.rope.carry === key || inp.atWaist) return undefined;
    const near = (p, i) => dist(p.x, p.y, drawMiddle(i).x, drawMiddle(i).y) <= CONFIG.boltSnapRadius;
    // Anywhere along it counts for the finger, even when the hand has snapped to a hold beside it
    const onDraw = (i) => {
      const b = level.bolts[i];
      return dist(inp.fingerX, inp.fingerY, b.x, clamp(inp.fingerY, b.y - CONFIG.drawLength, b.y)) <= CONFIG.boltSnapRadius;
    };
    return state.placed.find((i) => i !== state.boltLock[key] && !(ropeLocked() && state.rope.clip === i) &&
      (near(limb, i) || (inp.hoveredHold && inp.onHold && (near(inp.hoveredHold, i) || onDraw(i)))));
  }

  // A free hand resting on a quickdraw takes it off the bolt, and the rope comes out of it
  function cleanStep(dt, key) {
    const inp = state.input;
    const limb = state.limbs[key];
    // With a hold behind it, lifting the finger grabs the hold and keeping it still takes the quickdraw
    const on = drawUnder(key);
    const before = Math.floor(inp.cleanT * 3);
    inp.cleanT = on === undefined ? 0 : inp.cleanT + dt / CONFIG.cleanTime;
    if (inp.cleanT < 1 && Math.floor(inp.cleanT * 3) > before) triggerHaptic(12);
    if (inp.cleanT < 1) return;
    state.placed = state.placed.filter((i) => i !== on);
    state.clipped = state.clipped.filter((i) => i !== on);
    state.draws[key] = true;
    inp.cleanT = 0;
    state.boltLock[key] = on;
    inp.hoveredBolt = -1;
    spawnFloater(limb.x, limb.y + 0.14, 'GOT THE QUICKDRAW', '#e2e8f0');
    triggerHaptic(25);
  }

  // The rope is through the anchor: the route is done, you only have to get down
  function finishRope() {
    if (state.done) return;
    state.done = snapshot();
    state.top = state.top || state.done;
    const anchor = state.clipped.filter((i) => i >= ANCHOR).pop();
    state.finish = window.ChalkLevel.endAt(level, level.anchors[anchor - ANCHOR]);
    showBanner(`${T`ROUTE DONE: ${timeAndEffort(state.done)}`}\n${T('TAKE!, then LOWER ME!')}`);
    triggerHaptic(45);
  }

  // What the button over the pad would shout now; '' hides it
  function shoutLabel() {
    if (editing || state.knot || state.mode !== 'playing') return '';
    if (canJump()) return 'JUMP!';
    // Topped and on the auto belay: let go without having to drag both hands off
    if (state.hooked !== null && state.done && !state.isOnFloor) return 'JUMP!';
    if (!level.rope) {
      return state.isOnFloor && !coach && state.hooked === null && !state.cord && cordsUp().length ? 'GET THE CLIP!' : '';
    }
    // Back on the mat with gear still up: your partner can take it down
    const gearUp = state.isOnFloor && gearOnWall();
    if (!state.rope.tied) return gearUp ? 'CLEAN IT!' : '';
    if (state.rope.lowering) return 'STOP!';
    if (ropeLocked() && !supported()) return 'LOWER ME!';
    if (ropeLocked()) return 'SLACK!';
    if (state.isOnFloor) return gearUp ? 'CLEAN IT!' : '';
    return 'TAKE!';
  }

  // Everything of yours on the wall comes down. You stay tied in, with what you have in your hands
  function stripWall() {
    state.placed = [];
    state.clipped = [];
    state.boltLock = { LH: -1, RH: -1 };
  }

  function shout(call) {
    if (!call) return;
    if (call === 'JUMP!') {
      if (state.hooked !== null) return loseGrip(); // the auto belay takes you down
      triggerFall('Jumped', true);
      return;
    }
    spawnFloater(state.pelvisX, state.pelvisY + 0.85, call, '#facc15');
    triggerHaptic(20);
    if (call === 'GET THE CLIP!') {
      for (const i of cordsUp()) state.reels[i].up = false;
      return;
    }
    spawnFloater(state.belayer.x, 1.75, 'OK!', '#c4b5fd');
    const rope = state.rope;
    if (call === 'CLEAN IT!') stripWall();
    else if (call === 'STOP!') {
      rope.lowering = false;
    } else if (call === 'LOWER ME!') {
      letGoAll();
      rope.lowering = true;
    } else if (call === 'SLACK!') unlockRope();
    else {
      const clip = lastClip();
      const h = harness();
      if (clip >= 0 && clipPoint(clip).y > h.y) {
        const c = clipPoint(clip);
        Object.assign(rope, { clip, length: dist(c.x, c.y, h.x, h.y) + 0.02, carry: null });
        state.pelvisVelY = 0;
      } else if (!sandbox()) {
        // Nothing above your waist: the belayer cannot hold you, and you come off
        letGoAll();
        catchFall();
      }
    }
  }

  // The hand is at the harness with the rope: the pad turns into a place to draw the knot
  function openKnot() {
    const inp = state.input;
    const limb = state.limbs[inp.limbKey];
    limb.poise = null;
    Object.assign(inp, freshTouch());
    state.knot = { points: [], pointerId: null };
    triggerHaptic(20);
  }

  // What your partner says about a knot that is not right
  const KNOT_DOUBTS = [
    'Looks like that 8 is not well done. You should try again.',
    'Are you sure the knot is correctly done?',
    'Hmm… that does not look like a figure 8 to me.',
    'Can I check your knot? Something looks off.',
    'No rush. Have another go at that 8.',
  ];
  const KNOT_PRAISE = [
    'Nice figure 8. You are good to go.',
    'Knot checked. Looks perfect!',
    'That is a clean 8. I have got you.',
    'Good knot. Climb when you are ready.',
    'All good on your knot. Have fun up there!',
  ];
  const KNOT_ALARMS = [
    'You are going to die if you fall with that knot!',
    'STOP! Your knot is wrong, it will not hold!',
    'Come down! I cannot catch you on that knot!',
    'Do NOT fall. That is not an 8!',
  ];
  function partnerSays(lines, urgent) {
    const others = lines.map((text) => T(text)).filter((text) => text !== state.say?.text);
    state.say = { text: others[Math.floor(Math.random() * others.length)], life: 4.5, urgent };
  }

  // Gear from before is still up and you reach for a hold: better told now than at the top
  function warnLeftover() {
    if (!state.leftover || state.warned || !level.rope || coach || test || state.say) return;
    state.warned = true;
    partnerSays(['There is gear still up, so this go will not be recorded. Step back and tap CLEAN IT! if you want it to count.'], false);
  }

  // Off the ground on a bad knot, they keep at it
  function nagAboutKnot(dt) {
    if (!level.rope || !state.rope.tied || state.rope.secure || state.isOnFloor || state.mode !== 'playing') {
      state.nagIn = 0;
      return;
    }
    state.nagIn -= dt;
    if (state.nagIn > 0) return;
    partnerSays(KNOT_ALARMS, true);
    triggerHaptic(30);
    state.nagIn = 7;
  }

  // Height taken at the bottom of the wall by an announcement (ROUTE DONE and the like)
  const bannerRoom = () => (topBannerEl.classList.contains('hidden') ? 0 : topBannerEl.offsetHeight + 8);

  // A wide, flat speech bubble along the bottom of the wall, on your partner's side, clear of the climbing
  // Words between asterisks, like *green*, are painted in that colour of a limb
  const PAINT = { green: 0, blue: 0, yellow: 0.3, orange: 0.5, red: 1 };
  const shadeOf = (word) => PAINT[Object.keys(PAINT).find((name) => T(name) === word)] ?? 0;
  const plain = (text) => text.replaceAll('*', '');
  function drawSay() {
    const say = state.say;
    if (!say) return;
    ctx.save();
    ctx.font = `${say.urgent ? 900 : 700} 12px system-ui, sans-serif`;
    // The shout button sits in the bottom right corner: stay out of its way
    const taken = Math.max(0, ...[shoutBtn, howBtn].filter((b) => b.offsetWidth).map((b) => b.offsetWidth + 10));
    const widest = Math.min(270, view.width - 36 - taken);
    const lines = [''];
    for (const word of say.text.split(' ')) {
      const next = `${lines[lines.length - 1]} ${word}`.trim();
      if (ctx.measureText(plain(next)).width > widest && lines[lines.length - 1]) lines.push(word);
      else lines[lines.length - 1] = next;
    }
    const w = Math.max(...lines.map((t) => ctx.measureText(plain(t)).width)) + 20;
    const h = lines.length * 15 + 12;
    const at = worldToScreenX(state.belayer.x);
    const x = at < view.width / 2 ? 8 : Math.max(8, view.width - w - 8 - taken);
    // Above any button it would be behind
    const wall = canvas.getBoundingClientRect();
    const lift = Math.max(bannerRoom(), ...[shoutBtn, howBtn, askRopeBtn, boardBtn].filter((b) => b.offsetWidth).map((b) => {
      const { left, right, top } = b.getBoundingClientRect();
      return left - wall.left < x + w + 4 && right - wall.left > x - 4 ? wall.top + view.wallHeightPx - top + 4 : 0;
    }));
    say.h = h + lift - bannerRoom(); // the camera keeps your feet above all of it
    const y = view.wallHeightPx - h - 6 - lift;
    const tail = clamp(at, x + 12, x + w - 12);
    ctx.globalAlpha = Math.min(1, say.life * 2);
    ctx.fillStyle = say.urgent ? '#fecaca' : '#f8fafc';
    ctx.strokeStyle = say.urgent ? '#b91c1c' : '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 12);
    ctx.stroke();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(tail - 6, y); // pointing up at who is talking
    ctx.lineTo(tail, y - 9);
    ctx.lineTo(tail + 6, y);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    lines.forEach((t, i) => {
      const middle = y + 13.5 + i * 15;
      const left = x + w / 2 - ctx.measureText(plain(t)).width / 2;
      for (const found of t.matchAll(/\*(\w+)\*/g)) {
        ctx.fillStyle = stressToColor(colour(shadeOf(found[1])));
        ctx.beginPath();
        ctx.roundRect(left + ctx.measureText(plain(t.slice(0, found.index))).width - 3, middle - 7.5, ctx.measureText(found[1]).width + 6, 14, 5);
        ctx.fill();
      }
      ctx.fillStyle = '#0f172a';
      ctx.fillText(plain(t), x + w / 2, middle);
    });
    ctx.restore();
  }

  function tieIn(secure) {
    state.knot = null;
    if (secure) partnerSays(KNOT_PRAISE, false); // same bubble either way: you have to read it
    state.rope = { ...freshRope(), tied: true, secure };
    state.knotGone = false;
    const spot = harness();
    // A bad knot looks just like a good one from here on
    spawnFloater(spot.x, spot.y + 0.16, 'TIED IN', signals().good);
    triggerHaptic(30);
  }

  function knotDown(e, pt) {
    const knot = state.knot;
    if (knot.pointerId !== null) return;
    if (pt.y < view.padTop) { // tapping the wall gives up: the rope goes back to the belayer
      state.knot = null;
      state.rope.carry = null;
      return;
    }
    canvas.setPointerCapture?.(e.pointerId);
    knot.pointerId = e.pointerId;
    knot.points = [pt];
  }

  function knotUp() {
    const knot = state.knot;
    knot.pointerId = null;
    if (window.ChalkKnot.isFigure8(knot.points)) return tieIn(true);
    // A stray tap is not an attempt
    if (knot.points.length < 8) knot.points = [];
    else {
      // It looks tied either way: only your partner's doubts give it away
      tieIn(false);
      partnerSays(KNOT_DOUBTS, false);
    }
  }

  function drawKnotPad() {
    const { padTop, centerX } = view;
    const knot = state.knot;
    ctx.save();
    drawBoard();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.font = `900 18px ${ROUNDED}`;
    ctx.strokeStyle = PAD.ink;
    ctx.lineWidth = 5;
    ctx.strokeText(T('TIE IN: DRAW A FIGURE 8'), centerX, padTop + 26);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(T('TIE IN: DRAW A FIGURE 8'), centerX, padTop + 26);
    ctx.font = `600 11px ${ROUNDED}`;
    ctx.fillStyle = PAD.light;
    ctx.fillText(T('One stroke, upright and large · tap the wall to cancel'), centerX, padTop + 46);
    if (knot.points.length > 1) {
      ctx.lineCap = 'round';
      ctx.beginPath();
      knot.points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      outlined('#38bdf8', 6);
    }
    ctx.restore();
  }

  function circle(x, y, r, fill, stroke = '#0f172a', width = 2) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  // A quickdraw hanging from (x, y) in world metres: two carabiners and the sling between them
  function drawDraw(x, y) {
    const sx = worldToScreenX(x);
    const sy = worldToScreenY(y);
    const u = view.scale * 0.01;
    ctx.save();
    ctx.strokeStyle = '#7c3aed';
    ctx.lineWidth = 3.5 * u;
    ctx.beginPath();
    ctx.moveTo(sx, sy + 3 * u);
    ctx.lineTo(sx, sy + 13 * u);
    ctx.stroke();
    for (const dy of [0, 16]) {
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(sx, sy + dy * u, 3 * u, 4.5 * u, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  }

  // Bolts, anchors and the quickdraws hung on them
  function drawFixtures() {
    ctx.save();
    const u = view.scale * 0.01;
    for (const b of level.bolts) {
      const x = worldToScreenX(b.x);
      const y = worldToScreenY(b.y);
      if (offWall(x, y, 6 * u + 3)) continue;
      circle(x, y, 6 * u, '#94a3b8', '#0f172a', 2);
      circle(x, y, 2.2 * u, '#475569', '#0f172a', 1);
    }
    for (const a of level.anchors) {
      const x = worldToScreenX(a.x);
      const y = worldToScreenY(a.y);
      if (offWall(x, y)) continue;
      circle(x - 9 * u, y, 5 * u, '#94a3b8');
      circle(x + 9 * u, y, 5 * u, '#94a3b8');
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x - 9 * u, y);
      ctx.lineTo(x, y + 12 * u);
      ctx.lineTo(x + 9 * u, y);
      ctx.stroke();
      circle(x, y + 15 * u, 5 * u, null, '#facc15', 3);
      ctx.fillStyle = '#0f172a';
      ctx.font = '800 9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      if (editing || level.rope) ctx.fillText(T(editing ? 'ANCHOR' : 'FINISH'), x, y - 9 * u); // on rope this is the end
    }
    const inp = state.input;
    const coming = !editing && inp.cleanT > 0 ? drawUnder(inp.limbKey) : undefined;
    if (!editing) {
      for (const i of state.placed) {
        const shake = i === coming ? Math.sin(state.time * 45) * 0.025 * (0.4 + inp.cleanT) : 0;
        drawDraw(level.bolts[i].x + shake, level.bolts[i].y);
      }
    }
    ctx.restore();
  }

  // The rope from your belayer to you, drawn before the climber: it ties on at the front
  function drawRope() {
    const figure = state.belayer.figure;
    const x = state.belayer.x;
    const at = (wx, wy) => [worldToScreenX(wx), worldToScreenY(wy)];
    const u = view.scale;
    const heap = x + 0.36; // on their right, below the hand that brakes
    const ground = -STAND_BACK * figure.back;
    const handAt = (k) => [figure.limbs[k].x, figure.limbs[k].y + ground];
    const waist = [x, figure.pelvisY + CONFIG.harnessRise + ground];
    const rope = state.rope;
    ctx.save();
    ctx.lineCap = ctx.lineJoin = 'round';
    // It lies in a heap beside their feet
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.ellipse(...at(heap, ground + 0.03 + i * 0.025), 0.15 * u, 0.035 * u, 0, 0, Math.PI * 2);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    // Always up through their right hand and then the belay at their waist, whichever side you are on. From there
    // through the clipped quickdraws to your hand and harness. Each point comes with how far the rope sags before it:
    // slack does, but rope that runs through a quickdraw or holds you is straight
    const offering = offeringRope();
    const points = [[heap, ground + 0.08, 0], [...handAt('RH'), 0.3]];
    if (!offering || x >= state.pelvisX) points.push([...waist, 0.08]);
    if (offering) {
      if (x >= state.pelvisX) points.push([...handAt('LH'), 0.12]);
      points.push([ropeEnd().x, ropeEnd().y, 0]);
    } else {
      const slack = state.clipped.length ? 0 : 0.3;
      const from = points.length;
      for (const i of state.clipped) { // in clip order, not by height: the rope runs through them as clipped
        const c = clipPoint(i);
        points.push([c.x, c.y, 0]);
      }
      if (rope.carry) points.push([state.limbs[rope.carry].x, state.limbs[rope.carry].y, 0]);
      else if (rope.loose) points.push([rope.loose.x, rope.loose.y, 0]);
      if (rope.tied || state.knot) points.push([harness().x, harness().y, 0]);
      points[from][2] = slack;
    }
    ctx.beginPath();
    ctx.moveTo(...at(points[0][0], points[0][1]));
    for (let i = 1; i < points.length; i++) {
      const [ax, ay] = points[i - 1];
      const [bx, by, slack] = points[i];
      const sag = ropeLocked() ? 0 : slack;
      ctx.quadraticCurveTo(...at((ax + bx) / 2, sag ? Math.max(ground, Math.min(ay, by) - sag) : (ay + by) / 2), ...at(bx, by));
    }
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    if (!rope.tied) circle(...at(...points[points.length - 1].slice(0, 2)), 0.05 * u, '#38bdf8');
    ctx.restore();
  }

  // Whoever stands on the mat has the same body as the climber, seen from behind like them, and is
  // drawn a little lower: `back` is 1 there, a step away from the wall, and 0 right at it
  const stepBack = (back, to, dt) => back + clamp(to - back, -dt * 2, dt * 2);

  function copyFigure(who, back) {
    const { pelvisX, pelvisY, tilt } = who;
    const figure = { pelvisX, pelvisY, tilt, back, isOnFloor: true, ik: structuredClone(who.ik), limbs: structuredClone(who.limbs) };
    for (const limb of Object.values(figure.limbs)) Object.assign(limb, { holdId: null, poise: null, fatigue: 0, pullStrain: 0, slipFlash: 0 });
    return figure;
  }

  // Subtle torso tilt based on hand/foot asymmetry
  const tiltOf = ({ limbs, pelvisX }) => clamp(
    (limbs.RH.y - limbs.LH.y) * 0.14 + ((limbs.LF.x + limbs.RF.x) * 0.5 - pelvisX) * 0.22, -0.26, 0.26);

  // Where your body tends to lean. What you ask for with the wheel is a preference (RULES.md C11): it gives up part of it as
  // your limbs work harder, and never takes a limb on the wall past what it reaches
  function leanNow() {
    const natural = tiltOf(state);
    if (state.lean === null) return natural;
    const on = LIMB_KEYS.filter((k) => state.limbs[k].holdId !== null || (state.limbs[k].onFloor && !state.isOnFloor));
    const worst = sandbox() ? 0 : Math.max(0, ...on.map((k) => Math.max(state.limbs[k].tension, state.limbs[k].fatigue)));
    const want = leanTowards(natural, state.lean, worst);
    // How far the worst limb is from a length that suits it (m)
    const misfit = (tilt) => {
      const { anchors } = getBodyAnchors(state.pelvisX, state.pelvisY, tilt);
      return Math.max(0, ...on.map((k) => {
        const d = dist(anchors[k].x, anchors[k].y, state.limbs[k].x, state.limbs[k].y);
        return Math.max(d - stretchOf(k, d, false).softLimit, minLimbDist(LIMB_META[k].isArm) - d);
      }));
    };
    const allowed = misfit(natural) + 0.002;
    if (misfit(want) <= allowed) return want;
    let [good, bad] = [natural, want];
    for (let i = 0; i < 7; i++) {
      const half = (good + bad) / 2;
      if (misfit(half) <= allowed) good = half;
      else bad = half;
    }
    return good;
  }

  // In a lesson your partner climbs next to you to show a step (tutorial.js): from pose to pose, round and round, always
  // moving like a climber: one hand or foot at a time, and the hips only as far as the limbs that hold on reach.
  // A pose is { hips: [x, y], LH, RH, LF, RF, hold, once }: each limb is on { x, y } of a hold, with the `turn` of the lip to
  // use if it has two, or hangs free; `lean` is the tilt, if not the one the body has by itself; `hold` is how long to stay (s), and a `once` pose is not shown again
  function demoTick(dt) {
    const { demo, figure } = state.belayer;
    const pose = demo.poses[demo.at];
    figure.back = stepBack(figure.back, 0, dt);
    figure.isOnFloor = figure.limbs.LF.onFloor && figure.limbs.RF.onFloor;

    // One limb at a time: first the free ones that go on a hold, then those that change holds, then those that let go
    const wants = (k) => (pose[k] ? HOLDS.find((h) => dist(h.x, h.y, pose[k].x, pose[k].y) < 0.01) : null);
    const there = (k) => {
      const limb = figure.limbs[k];
      const hold = wants(k);
      return hold ? limb.holdId === hold.id && (pose[k].turn === undefined || limb.turn === pose[k].turn) : limb.holdId === null && !limb.onFloor;
    };
    if (!demo.moving || there(demo.moving)) {
      demo.moving = LIMB_KEYS.find((k) => wants(k) && !there(k) && figure.limbs[k].holdId === null) || LIMB_KEYS.find((k) => wants(k) && !there(k)) || LIMB_KEYS.find((k) => !there(k)) || null;
      if (demo.moving) Object.assign(figure.limbs[demo.moving], { holdId: null, onFloor: false });
    }

    // The hips glide there, slowing down as they arrive
    const reaches = (x, y, k) => {
      const at = getBodyAnchors(x, y, figure.tilt).anchors[k];
      return dist(at.x, at.y, figure.limbs[k].x, figure.limbs[k].y) / LIMB_META[k].fullReach;
    };
    const [dx, dy] = [pose.hips[0] - figure.pelvisX, pose.hips[1] - figure.pelvisY];
    const far = Math.hypot(dx, dy);
    const step = far > 0.001 ? Math.min(1, Math.min(CONFIG.demoSpeed, far * 4 + 0.03) * dt / far) : 0;
    const [x, y] = [figure.pelvisX + dx * step, figure.pelvisY + dy * step];
    const holding = LIMB_KEYS.filter((k) => figure.limbs[k].holdId !== null || figure.limbs[k].onFloor);
    if (holding.every((k) => reaches(x, y, k) <= Math.max(1.01, reaches(figure.pelvisX, figure.pelvisY, k)))) {
      figure.pelvisX = x;
      figure.pelvisY = y;
    }
    figure.tilt = lerp(figure.tilt, pose.lean ?? tiltOf(figure), Math.min(1, dt * 4));

    const { anchors } = getBodyAnchors(figure.pelvisX, figure.pelvisY, figure.tilt);
    for (const k of LIMB_KEYS) {
      const limb = figure.limbs[k];
      if (limb.holdId !== null || limb.onFloor) continue;
      const hold = k === demo.moving ? wants(k) : null;
      let to = hangSpot(k, anchors[k]);
      if (hold) {
        const taken = LIMB_KEYS.filter((o) => o !== k && figure.limbs[o].holdId === hold.id).map((o) => figure.limbs[o].seat);
        const spots = spotsFor(k, hold).map((spot, seat) => ({ ...spot, seat }))
          .filter((spot) => !taken.includes(spot.seat) && (pose[k].turn === undefined || spot.turn === pose[k].turn));
        to = spots.sort((a, b) => dist(a.x, a.y, anchors[k].x, anchors[k].y) - dist(b.x, b.y, anchors[k].x, anchors[k].y))[0];
      }
      const gap = dist(limb.x, limb.y, to.x, to.y);
      const go = gap > 0.001 ? Math.min(1, Math.min(CONFIG.demoSpeed * 2.5, gap * 7 + 0.08) * dt / gap) : 1;
      limb.x += (to.x - limb.x) * go;
      limb.y += (to.y - limb.y) * go;
      // Never longer than the limb is
      const out = dist(limb.x, limb.y, anchors[k].x, anchors[k].y) / LIMB_META[k].fullReach;
      if (out > 1) {
        limb.x = anchors[k].x + (limb.x - anchors[k].x) / out;
        limb.y = anchors[k].y + (limb.y - anchors[k].y) / out;
      }
      if (hold && dist(limb.x, limb.y, to.x, to.y) < 0.012) Object.assign(limb, { x: to.x, y: to.y, turn: to.turn, seat: to.seat, holdId: hold.id });
    }

    // The same rules as you: the colours, the arcs and the lines are real
    syncGrips(figure);
    leaveMarks(figure);
    const evaluation = evaluatePose(figure.pelvisX, figure.pelvisY, figure.tilt, figure.limbs, true);
    for (const k of LIMB_KEYS) figure.limbs[k].tension = lerp(figure.limbs[k].tension, evaluation.tensions[k], Math.min(1, dt * 10));
    syncDials(figure, evaluation, !figure.isOnFloor, dt);
    updateIK(dt, figure);

    demo.stayed = !demo.moving && far < 0.02 ? demo.stayed + dt : 0;
    if (demo.stayed < pose.hold) return;
    demo.stayed = 0;
    if (pose.once) demo.poses.splice(demo.at, 1);
    else demo.at += 1;
    demo.at %= demo.poses.length;
  }

  // ...and at the end they jump down, land with bent knees, and from there stand on the mat like any partner
  function dropTick(dt) {
    const bel = state.belayer;
    const { demo, figure } = bel;
    demo.fall += 9.2 * dt;
    figure.pelvisY = Math.max(0.55, figure.pelvisY - demo.fall * dt);
    figure.tilt = lerp(figure.tilt, 0, Math.min(1, dt * 6));
    const { anchors } = getBodyAnchors(figure.pelvisX, figure.pelvisY, figure.tilt);
    for (const k of LIMB_KEYS) {
      const limb = figure.limbs[k];
      const to = hangSpot(k, anchors[k]);
      Object.assign(limb, { holdId: null, onFloor: false, turn: null, tension: lerp(limb.tension, 0, Math.min(1, dt * 10)) });
      limb.x = lerp(limb.x, to.x, Math.min(1, dt * 5));
      limb.y = Math.max(0, lerp(limb.y, to.y, Math.min(1, dt * 5)) - demo.fall * dt * 0.6);
    }
    figure.dials = null;
    updateIK(dt, figure);
    if (figure.pelvisY > 0.55) return;
    figure.isOnFloor = true;
    bel.x = figure.pelvisX;
    bel.demo = null;
  }

  // Moves the body of whoever stands on the mat along with `belayer.x`
  function standTick(dt) {
    const bel = state.belayer;
    const figure = bel.figure ||= {
      pelvisX: bel.x, pelvisY: 0.72, tilt: 0, back: 1, isOnFloor: true, ik: {},
      limbs: {
        LH: createLimbState('LH', bel.x - 0.34, 0.7),
        RH: createLimbState('RH', bel.x + 0.34, 0.7),
        LF: createLimbState('LF', bel.x - 0.14, 0, true),
        RF: createLimbState('RF', bel.x + 0.14, 0, true),
      },
    };
    if (bel.demo) return bel.demo.poses ? demoTick(dt) : dropTick(dt);
    const own = bel.home && show ? show.state : null; // you, going back to how you stood before a playback
    const soon = Math.min(1, dt * 6);
    const move = bel.x - figure.pelvisX;
    figure.pelvisX = bel.x;
    figure.pelvisY = lerp(figure.pelvisY, own ? own.pelvisY : 0.72, soon);
    figure.tilt = lerp(figure.tilt, own ? own.tilt : 0, soon);
    figure.back = stepBack(figure.back, own ? 0 : 1, dt);
    const { anchors } = getBodyAnchors(figure.pelvisX, figure.pelvisY, figure.tilt);
    // The hand on your side holds the rope out. Once you have it they belay: left hand by the waist, right one
    // hanging relaxed, with the rope through it
    const offers = level.rope && offeringRope() ? (bel.x >= state.pelvisX ? 'LH' : 'RH') : null;
    for (const k of LIMB_KEYS) {
      const limb = figure.limbs[k];
      limb.tension = lerp(limb.tension, own ? own.limbs[k].tension : 0, soon);
      if (LIMB_META[k].isArm) {
        let spot = hangSpot(k, anchors[k]);
        if (own) spot = { x: own.limbs[k].x - own.pelvisX + bel.x, y: own.limbs[k].y };
        else if (k === offers) spot = { x: ropeEnd().x, y: ropeEnd().y + STAND_BACK * figure.back };
        else if (level.rope && !offers && k === 'LH') spot = { x: bel.x - 0.13, y: figure.pelvisY + CONFIG.harnessRise };
        limb.x = lerp(limb.x + move, spot.x, soon);
        limb.y = lerp(limb.y, spot.y, soon);
      } else {
        limb.onFloor = true;
        if (!limb.step) {
          limb.y = lerp(limb.y, 0, soon);
          if (own?.limbs[k].onFloor && Math.abs(move) < 0.001) limb.x = lerp(limb.x, own.limbs[k].x, soon);
        }
      }
    }
    stepFeet(dt, figure);
    updateIK(dt, figure);
  }

  // Around a playback everybody walks: the further to go, the quicker, so that nobody waits long
  function walkStep(from, to, dt, speed = Math.max(CONFIG.belayerSpeed, Math.abs(to - from) / 1.2)) {
    return clamp(to - from, -speed * dt, speed * dt);
  }

  // You, watching, walk to x. True once there
  function walkYou(x, dt, speed) {
    const bel = state.belayer;
    bel.x += walkStep(bel.x, x, dt, speed);
    return Math.abs(x - bel.x) < 0.001;
  }

  // The climber of a playback walks along the mat to x, up to the wall or back from it. True once there
  function stroll(x, dt, back, speed) {
    state.back = stepBack(state.back, back, dt);
    const move = walkStep(state.pelvisX, x, dt, speed);
    state.pelvisX = state.desiredPelvisX = state.pelvisX + move;
    state.isOnFloor = true;
    const { anchors } = getBodyAnchors(state.pelvisX, state.pelvisY, state.tilt);
    for (const k of LIMB_KEYS) {
      const limb = state.limbs[k];
      limb.tension = limb.fatigue = 0;
      if (LIMB_META[k].isArm) {
        const hang = hangSpot(k, anchors[k]);
        limb.x = lerp(limb.x + move, hang.x, Math.min(1, dt * 6));
        limb.y = lerp(limb.y, hang.y, Math.min(1, dt * 6));
      } else {
        limb.onFloor = true;
        if (!limb.step) limb.y = 0;
      }
    }
    stepFeet(dt);
    return Math.abs(x - state.pelvisX) < 0.001 && state.back === back;
  }

  // Going to another place of the gym, alone or with your partner: along the mat at a normal pace. A long way is cut, as in a
  // film: you walk off, the view goes dark with the name of the place on it, and you walk the last steps. From up on the
  // wall it goes dark at once (RULES.md M13)
  const TRIP_LONG = 3;   // what would take longer is cut (s)
  const LAST_STEPS = 2;  // what you still walk after it (m)
  const CUT = { out: 1, dark: 1.35, light: 1.95, end: 2.3 }; // starts to go dark, is dark, starts to clear, is clear (s)
  // partner: where they go, or null if they stay out of it. hasty: you have hardly set off when it goes dark, and asked
  // again on the way, you jog. What is too far even for that goes dark at once, and you are there
  function setOff(x, { name, rope, partner = null, hasty = false }) {
    const dark = tripDark(); // already on the way somewhere else
    const { pelvisX, camX, camBottom, belayer } = state;
    const aloft = !state.isOnFloor || state.mode !== 'playing';
    const way = Math.abs(x - pelvisX);
    const jog = hasty && trip !== null;
    const pace = CONFIG.belayerSpeed * (jog ? 2 : 1);
    if (!aloft && !dark) {
      level = { ...level, rope };
      resetGame(pelvisX); // with nothing on you
      Object.assign(state, { camX, camBottom, back: 0 });
      if (belayer.here) state.belayer = belayer;
    }
    const cut = aloft || dark > 0 || way / pace > TRIP_LONG;
    // Your partner may have to catch up with you
    const hurry = partner === null || cut ? pace : Math.max(pace, Math.abs(partner - belayer.x) / Math.max(2.5, way / pace));
    const time = dark ? CUT.out + dark * (CUT.dark - CUT.out) - 0.001 : aloft || jog ? CUT.out : hasty ? CUT.out - 0.4 : 0;
    trip = { x, name, rope, partner, jog, cut, time, pace, hurry };
  }
  function tripStep(dt) {
    const was = trip.time;
    trip.time += dt;
    if (trip.cut && was < CUT.dark && trip.time >= CUT.dark) {
      const way = trip.x - state.pelvisX;
      const back = trip.jog ? 0 : Math.sign(way) * Math.min(LAST_STEPS, Math.abs(way));
      const { camBottom, isOnFloor } = state;
      level = { ...level, rope: trip.rope };
      resetGame(trip.x - back);
      Object.assign(state, { back: 0, camX: cameraTargetX() });
      if (isOnFloor) state.camBottom = camBottom;
      if (trip.partner !== null) state.belayer = { x: trip.partner - back, here: true };
    }
    const hidden = trip.cut && trip.time >= CUT.dark && trip.time < CUT.light; // nobody sees you walk
    const up = !state.isOnFloor || state.mode !== 'playing'; // still on the wall while it goes dark
    const there = !hidden && !up && stroll(trip.x, dt, 0, trip.pace);
    const both = trip.partner === null || (!hidden && !up && walkYou(trip.partner, dt, trip.hurry));
    showTick(dt);
    if (there && both && (!trip.cut || trip.time >= CUT.end)) trip = null;
  }

  // How dark the view is, 0..1
  function tripDark() {
    if (!trip?.cut) return 0;
    const { time } = trip;
    return Math.min(clamp((time - CUT.out) / (CUT.dark - CUT.out), 0, 1), clamp((CUT.end - time) / (CUT.end - CUT.light), 0, 1));
  }
  function drawCut() {
    const dark = tripDark();
    if (!dark) return;
    ctx.save();
    ctx.globalAlpha = dark;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, view.width, view.wallHeightPx);
    ctx.fillStyle = '#f8fafc';
    ctx.font = `900 24px ${ROUNDED}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(trip.name, view.width / 2, view.wallHeightPx / 2, view.width - 32);
    ctx.restore();
  }

  // What every moment of a playback ends with
  function showTick(dt) {
    state.time += dt;
    ageEffects(dt);
    cordStep(dt);
    updateIK(dt);
    if (!hosting) updateCamera(dt);
  }

  // Keeps the watcher beside the line the climber is taking, and on screen. True once there
  function stepAside(dt, ahead) {
    const width = view.width / view.scale;
    const left = Math.max(cameraTargetX() + 0.25, bounds.left + CONFIG.maxWallMargin);
    const right = Math.min(cameraTargetX() + width - 0.25, bounds.right - CONFIG.maxWallMargin);
    const spot = (side) => (side > 0 ? Math.max(ahead.hi + 0.4, state.pelvisX + 1.1) : Math.min(ahead.lo - 0.4, state.pelvisX - 1.1));
    const fits = (side) => spot(side) >= left && spot(side) <= right;
    if (!fits(state.side) && fits(-state.side)) state.side = -state.side;
    return walkYou(clamp(spot(state.side), left, right), dt);
  }

  // Quickdraws on your waist and in your hands, over the climber
  function drawQuickdraws() {
    for (const key of ['LH', 'RH']) {
      const spot = holster(key);
      drawDraw(spot.x, spot.y);
      const limb = state.limbs[key];
      if (state.draws[key]) drawDraw(limb.x, limb.y);
    }
  }

  function drawLitter() {
    for (const d of state.litter) {
      const x = worldToScreenX(d.x);
      const y = worldToScreenY(d.y);
      ctx.save();
      ctx.globalAlpha = d.rest === null ? 1 : clamp(d.rest * 2, 0, 1);
      ctx.translate(x, y);
      ctx.rotate(d.angle);
      ctx.translate(-x, -y);
      drawDraw(d.x, d.y + 0.08); // turning around its middle
      ctx.restore();
    }
  }

  // After a rope route you are still tied in and the quickdraws stay up: only the score starts over
  function newAttempt() {
    startGo();
    endOverlayEl.classList.add('hidden');
  }

  // The end of a climb asks what to do with it. With nothing to save, there is only a button to go on
  function askToSave(canSave) {
    endChoiceEl.classList.toggle('hidden', !canSave);
    playAgainBtn.classList.toggle('hidden', canSave);
  }
  // The score is put away: you stay where you are, with the rope still on
  function moveOn() {
    if (state.mode === 'playing') newAttempt();
    else restart();
  }

  function routeSent() {
    state.sent = true;
    showBanner('');
    endBadgeEl.textContent = T('TOP!');
    endBadgeEl.classList.remove('fall');
    endTitleEl.textContent = T('Route Sent!');
    const { canSave, why } = endGo();
    const clipped = state.boulderTop || level.rope ? '' : `${T`Clipped in: ${timeAndEffort(state.done)}`}\n`;
    endStatsEl.textContent =
      `${T`Top: ${timeAndEffort(state.top)}`}\n${clipped}${T`Slips: ${state.slipCount} · Snaps: ${state.snapCount}`}${why && `\n\n${T(why)}`}`;
    askToSave(canSave);
    endOverlayEl.classList.remove('hidden');
  }

  // Where a cord waits: a small steel plate bolted to the wall, with an eye the clip closes on.
  // Always there, so you can see where the cord goes back while you carry or wear it.
  function drawCordEye(b) {
    const home = cordRest(b);
    const u = view.scale;
    const x = worldToScreenX(home.x);
    const y = worldToScreenY(home.y);
    if (offWall(x, y)) return;
    ctx.beginPath();
    ctx.roundRect(x - 0.035 * u, y + 0.055 * u, 0.07 * u, 0.09 * u, 0.02 * u);
    ctx.fillStyle = '#94a3b8';
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.stroke();
    circle(x, y + 0.112 * u, 0.014 * u, '#334155', '#0f172a', 1); // the bolt
    circle(x, y + 0.03 * u, 0.036 * u, null, '#0f172a', 0.022 * u + 3);
    circle(x, y + 0.03 * u, 0.036 * u, null, '#cbd5e1', 0.022 * u);
  }

  // The devices and their cords. A cord in use runs to the hand or the waist. It ties on at the front,
  // and we see the climber from behind, so it is all drawn before the body.
  function drawBelays() {
    ctx.save();
    ctx.lineCap = 'round';
    const boxed = (b) => !editing && cordAway(b); // then a belay is only its box, once the cord is in
    const theirs = (b, i) => (hosting ? !guest.belays.has(b) : !editing && taken(b, i)); // drawn with whoever has it
    level.belays.forEach((b, i) => { if (!boxed(b) && !theirs(b, i)) drawCordEye(b); }); // behind every cord
    level.belays.forEach((b, i) => {
      if (theirs(b, i)) return;
      let end = editing ? cordRest(b) : cordEnd(i);
      if (!editing && state.hooked === i) end = harness();
      else if (!editing && state.cord?.index === i) end = state.limbs[state.cord.key];
      const x = worldToScreenX(b.x);
      const y = worldToScreenY(b.y);
      if (boxed(b) && (!state.reels[i] || state.reels[i].y >= cordTop(b).y - 0.01)) return drawBelayBox(x, y);
      const ex = worldToScreenX(end.x);
      const ey = worldToScreenY(end.y);
      if (Math.max(x, ex) < -60 || Math.min(x, ex) > view.width + 60) return;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // The clip at the end
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(ex, ey, 0.07 * view.scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      drawBelayBox(x, y);
    });
    ctx.restore();
  }

  // In the editor: a ring round each thing picked, and the box being drawn
  function drawGroup() {
    ctx.save();
    for (const { list, index } of group) {
      const item = level[list][index];
      if (!item) continue;
      const r = (list === 'holds' ? radiusOf(item) * 1.35 + 0.03 : 0.16) * view.scale;
      circle(worldToScreenX(item.x), worldToScreenY(item.y), r, null, '#0f172a', 5);
      circle(worldToScreenX(item.x), worldToScreenY(item.y), r, null, '#5eead4', 2.5);
    }
    if (pivot && group.length) {
      const x = worldToScreenX(pivot.x);
      const y = worldToScreenY(pivot.y);
      const lines = () => {
        ctx.beginPath();
        ctx.moveTo(x - 13, y);
        ctx.lineTo(x + 13, y);
        ctx.moveTo(x, y - 13);
        ctx.lineTo(x, y + PIVOT_ARM);
        ctx.stroke();
      };
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 6;
      lines();
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2.5;
      lines();
      circle(x, y + PIVOT_ARM, 12, '#facc15', '#0f172a', 2.5);
    }
    if (box) {
      const x = worldToScreenX(Math.min(box.x0, box.x1));
      const y = worldToScreenY(Math.max(box.y0, box.y1));
      const w = Math.abs(box.x1 - box.x0) * view.scale;
      const h = Math.abs(box.y1 - box.y0) * view.scale;
      ctx.fillStyle = 'rgba(94, 234, 212, 0.25)';
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([8, 5]);
      ctx.strokeRect(x, y, w, h);
    }
    ctx.restore();
  }

  function drawBelayBox(x, y) {
    if (offWall(x, y)) return;
    const r = 0.11 * view.scale;
    ctx.fillStyle = '#dc2626';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(x - r, y - r, r * 2, r * 1.7, r * 0.5);
    ctx.fill();
    ctx.stroke();
    ctx.font = '800 9px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0f172a';
    ctx.fillText(T('AUTO BELAY'), x, y - r - 4);
  }

  function updateIK(dt = 0, who = state) {
    const body = getBodyAnchors(who.pelvisX, who.pelvisY, who.tilt);
    who.body = body;
    for (const k of LIMB_KEYS) {
      const meta = LIMB_META[k];
      const anchor = body.anchors[k];
      const limb = who.limbs[k];
      who.ik[k] = solveTwoBoneIK(
        anchor.x,
        anchor.y,
        limb.x,
        limb.y,
        meta.L1,
        meta.L2,
        meta.side,
        meta.isArm,
        { prev: who.ik[k], dt, anchored: limb.holdId !== null || limb.onFloor }
      );
    }
  }

  function updateCamera(dt) {
    if (look?.active) {
      if (state.mode === 'playing' && !state.knot) return; // it stays where you left it
      lookHome();
    }
    if (view.scale !== baseScale) { // back from a zoom
      const next = lerp(view.scale, baseScale, Math.min(1, dt * 8));
      scaleTo(Math.abs(next / baseScale - 1) < 0.01 ? baseScale : next, view.width / 2, view.wallHeightPx / 2);
    }
    const visibleH = view.wallHeightPx / view.scale;
    // Place climber's pelvis in the lower ~32% of the top viewport
    let desiredBottom = state.pelvisY - visibleH * 0.30;
    const minBottom = -0.26;
    // Near the top, look further up, so the banner doesn't cover the last holds and the anchor
    const highest = bounds.top - 0.8;
    const clear = highest + 170 / view.scale - visibleH; // leaves the banner's height above it
    if (highest - state.pelvisY < 2.2) {
      desiredBottom = Math.max(desiredBottom, Math.min(clear, state.pelvisY - 0.9)); // your feet stay in view
    }
    const maxBottom = Math.max(minBottom, bounds.top + 0.3 - visibleH, clear);
    let clampedTarget = clamp(desiredBottom, minBottom, maxBottom);
    const targetX = cameraTargetX();
    // Keep your feet above anything written along the bottom (a lesson always has something)
    const spoken = state.say ? (state.say.h || 40) + 16 : 0;
    const covered = Math.max(spoken + bannerRoom(), coach ? 90 : 0);
    // In a lesson side by side, your partner's feet too
    const beside = coach && state.lookX != null ? state.belayer.figure : null;
    const feet = Math.min(...[state, beside].flatMap((who) => (who ? [who.limbs.LF.y, who.limbs.RF.y] : [])));
    const lowest = feet < 0.3 ? feet - STAND_BACK : feet; // whoever stands behind you too
    if (covered) clampedTarget = Math.min(clampedTarget, lowest - (covered + 8) / view.scale);
    state.camBottom = lerp(state.camBottom, clampedTarget, Math.min(1, dt * 5.2));
    const pan = (targetX - state.camX) * Math.min(1, dt * 8);
    state.camX += show ? clamp(pan, -5 * dt, 5 * dt) : pan; // to and from a playback, it glides
  }

  // ---------------------------------------------------------------------------
  // 4. Pointer Input & '+' Control Pad State Machine
  // ---------------------------------------------------------------------------
  function getCanvasPoint(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  }

  function hitTestPad(px, py) {
    if (py < view.padTop) return { type: 'wall' };
    const dx = px - view.centerX;
    const dy = py - view.centerY;
    if (Math.hypot(dx, dy) <= view.centerRadius) {
      return { type: 'center' };
    }
    if (Math.hypot(dx, dy) <= view.wheelRadius) return { type: 'wheel' };
    if (dx < 0 && dy < 0) return { type: 'limb', key: 'LH' };
    if (dx >= 0 && dy < 0) return { type: 'limb', key: 'RH' };
    if (dx < 0 && dy >= 0) return { type: 'limb', key: 'LF' };
    return { type: 'limb', key: 'RF' };
  }

  // Looking around: a finger on the wall drags the view, and two zoom it. It stays there until you touch the controls
  // or tap the wall, and then goes back to following you. The climb goes on meanwhile
  const LOOK_ZOOM = [0.35, 1.6];
  function lookDown(e, pt) {
    look ||= { fingers: new Map(), active: false };
    if (!look.fingers.size) look.strayed = 0;
    look.fingers.set(e.pointerId, pt);
    if (look.fingers.size > 1) look.strayed = Infinity; // never a tap
  }
  function lookMove(e, pt) {
    const { fingers } = look;
    const was = fingers.get(e.pointerId);
    const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1];
    look.strayed += dist(pt.x, pt.y, was.x, was.y);
    if (look.strayed < CONFIG.tapSlack) return void fingers.set(e.pointerId, pt);
    look.active = true;
    fingers.set(e.pointerId, pt);
    if (!other) return panView(pt.x - was.x, pt.y - was.y);
    const [x, y] = [(pt.x + other.x) / 2, (pt.y + other.y) / 2];
    panView((pt.x - was.x) / 2, (pt.y - was.y) / 2);
    lookZoom(dist(pt.x, pt.y, other.x, other.y) / Math.max(20, dist(was.x, was.y, other.x, other.y)), x, y);
  }
  function lookUp(e) {
    const pt = look.fingers.get(e.pointerId);
    look.fingers.delete(e.pointerId);
    if (look.fingers.size) return;
    const tapped = e.type === 'pointerup' && look.strayed < CONFIG.tapSlack;
    if (tapped && !test && sendAway(state.camX + pt.x / view.scale, state.camBottom + (view.wallHeightPx - pt.y) / view.scale)) {
      if (!look.active) lookHome();
      return;
    }
    if (tapped && !test && tapBoard(state.camX + pt.x / view.scale, state.camBottom + (view.wallHeightPx - pt.y) / view.scale)) {
      if (!look.active) lookHome(); // the view stays where you work on the lights
      return;
    }
    if (tapped && test) placeClimber(state.camX + pt.x / view.scale, state.camBottom + (view.wallHeightPx - pt.y) / view.scale);
    if (tapped || !look?.active) lookHome();
  }
  function lookZoom(factor, x, y) {
    scaleTo(clamp(view.scale * factor, baseScale * LOOK_ZOOM[0], baseScale * LOOK_ZOOM[1]), x, y);
    panView(0, 0); // keeps it on the wall
  }
  // Back to the climber: updateCamera takes it there
  function lookHome() { look = null; }
  // At once
  function stopLooking() {
    look = null;
    if (!editing) view.scale = baseScale;
  }

  function onPointerDown(e) {
    if (editing || show || trip) return; // the editor has its own gestures, and a playback none
    if (state.mode !== 'playing') return;
    if (state.input.pointerId !== null) return; // single active touch drag for v1
    if (state.knot) return knotDown(e, getCanvasPoint(e));

    const pt = getCanvasPoint(e);
    const hit = hitTestPad(pt.x, pt.y);
    if (hit.type === 'wall') {
      canvas.setPointerCapture?.(e.pointerId);
      return lookDown(e, pt);
    }

    const looked = Boolean(look?.active);
    lookHome();
    canvas.setPointerCapture?.(e.pointerId);

    const inp = state.input;
    Object.assign(inp, freshTouch(), { pointerId: e.pointerId, px: pt.x, py: pt.y, startPx: pt.x, startPy: pt.y });
    if (looked) inp.strayed = Infinity; // that touch was to come back, not a tap to let go

    if (hit.type === 'center') {
      // Body control engages directly without releasing any limb
      inp.mode = 'body';
      inp.limbKey = null;
      inp.startPelvisX = state.pelvisX;
      inp.startPelvisY = state.pelvisY;
      state.desiredPelvisX = state.pelvisX;
      state.desiredPelvisY = state.pelvisY;
      state.chase = null;
      triggerHaptic(8);
    } else if (hit.type === 'wheel') {
      inp.mode = 'lean'; // it turns once the finger has moved more than a tap does
    } else if (hit.type === 'limb') {
      // It stays on its hold until the finger has moved more than a tap does (RULES.md C1)
      inp.mode = 'arming';
      inp.limbKey = hit.key;
    }
  }

  // How far a body drag of (dx, dy) pixels moves your hips, in metres. A short drag is fine work;
  // past `dragFine` each pixel counts for more, so a pull to any side fits on the screen.
  function bodyDrag(dx, dy) {
    const r = Math.hypot(dx, dy);
    const far = r + Math.max(0, r - CONFIG.dragFine) * (CONFIG.dragBoost - 1);
    const k = r ? (far / r) * CONFIG.bodySensitivity : 0;
    return { x: dx * k, y: dy * k };
  }

  // And the other way round: the pixels that move them (x, y) metres
  function bodyPixels(x, y) {
    const far = Math.hypot(x, y) / CONFIG.bodySensitivity;
    const r = far <= CONFIG.dragFine ? far : CONFIG.dragFine + (far - CONFIG.dragFine) / CONFIG.dragBoost;
    const k = far ? r / far / CONFIG.bodySensitivity : 0;
    return { x: x * k, y: y * k };
  }

  // What the finger is doing, for a recording: the control it is on, where it is on the pad, in thousandths, and the lean
  // you ask for, in hundredths of a radian
  const CONTROLS = ['idle', 'body', 'lean', ...LIMB_KEYS];
  const NO_LEAN = 999;
  function touchNow() {
    const inp = state.input;
    const control = CONTROLS.indexOf(inp.mode === 'arming' || inp.mode === 'aiming' ? inp.limbKey : inp.mode);
    const lean = state.lean === null ? NO_LEAN : Math.round(state.lean * 100);
    if (control <= 0) return [0, 0, 0, lean];
    return [control, Math.round(inp.px / view.width * 1000), Math.round((inp.py - view.padTop) / view.padHeight * 1000), lean];
  }

  function onPointerMove(e) {
    const inp = state.input;
    if (look?.fingers.has(e.pointerId)) return lookMove(e, getCanvasPoint(e));
    if (state.knot?.pointerId === e.pointerId) return state.knot.points.push(getCanvasPoint(e));
    if (inp.pointerId !== e.pointerId || state.mode !== 'playing') return;

    const pt = getCanvasPoint(e);
    inp.px = pt.x;
    inp.py = pt.y;

    inp.strayed = Math.max(inp.strayed, Math.hypot(pt.x - inp.startPx, pt.y - inp.startPy));

    if (inp.mode === 'arming') {
      // More than a tap: the joystick starts right here, wherever on its card that is
      if (Math.hypot(pt.x - inp.startPx, pt.y - inp.startPy) >= CONFIG.tapSlack) {
        const limb = state.limbs[inp.limbKey];
        inp.mode = 'aiming';
        inp.originPx = pt.x;
        inp.originPy = pt.y;
        inp.originHoldId = limb.holdId;
        inp.aimMoved = false;
        // Anchor aiming to the limb's current world position so there is zero jump
        inp.aimStartX = limb.x;
        inp.aimStartY = limb.y;
        inp.aimTargetX = limb.x;
        inp.aimTargetY = limb.y;
        triggerHaptic(14);
      }
    } else if (inp.mode === 'aiming') {
      if (!inp.aimMoved) {
        if (Math.hypot(pt.x - inp.originPx, pt.y - inp.originPy) < 1) return;
        releaseAimedLimb();
      }
      updateAimTarget(pt.x, pt.y);
    } else if (inp.mode === 'lean') {
      turnWheel(pt.x - view.centerX, pt.y - view.centerY);
    } else if (inp.mode === 'body') {
      const move = bodyDrag(pt.x - inp.startPx, pt.y - inp.startPy);
      state.desiredPelvisX = inp.startPelvisX + move.x;
      state.desiredPelvisY = inp.startPelvisY - move.y;
    }
  }

  // The finger goes round the wheel, from wherever it took it, and the lean you ask for turns with it. (x, y) from its middle
  function turnWheel(x, y) {
    const inp = state.input;
    if (inp.strayed < CONFIG.tapSlack || Math.hypot(x, y) < 12) return; // so close to the middle it has no direction
    const angle = Math.atan2(y, x);
    if (inp.wheelAt === null) {
      state.lean ??= state.tilt; // from the lean you have
      triggerHaptic(8);
    } else {
      const turned = Math.atan2(Math.sin(angle - inp.wheelAt), Math.cos(angle - inp.wheelAt));
      state.lean = clamp(state.lean - turned, -CONFIG.leanMost, CONFIG.leanMost);
    }
    inp.wheelAt = angle;
  }

  // Moving a hand while the other one holds you without legs costs a burst of effort
  function chargeArmOnlyMove(key) {
    const other = state.limbs[key === 'LH' ? 'RH' : 'LH'];
    if (!LIMB_META[key].isArm || state.limbs[key].holdId === null || other.holdId === null) return;
    if (!state.started || state.done) return; // the score has stopped
    const { footSupport } = evaluatePose(state.pelvisX, state.pelvisY, state.tilt, state.limbs, true);
    const cost = CONFIG.campusMoveCost * (1 - clamp(footSupport / CONFIG.footSupportForRest, 0, 1));
    if (cost < 1) return;
    state.effort += cost;
    spawnFloater(other.x, other.y + 0.14, T`+${Math.round(cost)} EFFORT`, '#ef4444');
  }

  // The chalk bag hangs low at the back of the waist; the belay clips on just above it
  function waistSpot(up) {
    return { x: state.pelvisX - Math.sin(state.tilt) * up, y: state.pelvisY + Math.cos(state.tilt) * up };
  }
  const chalkBag = () => waistSpot(-CONFIG.chalkDrop);
  const harness = () => waistSpot(CONFIG.harnessRise);

  // Whether this hand is carrying something, and so cannot grab a hold
  const handFull = (key) => state.cord?.key === key || state.rope.carry === key || Boolean(state.draws[key]) || hasBrush(key);

  // What a dragged hand can do around the waist
  function waistTargets(key) {
    if (!LIMB_META[key].isArm || hasBrush(key)) return [];
    const near = (kind, spot, r = CONFIG.chalkSnapRadius) => ({ kind, r, ...spot });
    const chalk = near('chalk', chalkBag());
    if (!level.rope) {
      // Clip the belay cord on or off, or chalk up
      if (state.cord?.key === key) return [near('clip', harness())];
      return state.hooked !== null && state.isOnFloor ? [near('clip', harness()), chalk] : [chalk];
    }
    if (state.rope.carry === key) return state.rope.tied ? [] : [near('tie', harness())];
    const draw = near('draw', holster(key), CONFIG.holsterRadius);
    if (state.draws[key]) return [draw];
    if (state.rope.tied && clippable().length && !state.rope.carry) return [draw, near('rope', harness()), chalk];
    return state.rope.tied && state.isOnFloor ? [draw, near('untie', harness()), chalk] : [draw, chalk];
  }

  // The one (x, y) is on, the closest if two overlap
  function waistAt(key, x, y) {
    let best = null;
    for (const t of waistTargets(key)) {
      const d = dist(x, y, t.x, t.y);
      if (d <= t.r && (!best || d < best.d)) best = { ...t, d };
    }
    return best;
  }

  // A hand gets chalk for as long as it is in the bag (RULES.md H3)
  function chalkUp(dt) {
    const inp = state.input;
    if (inp.mode !== 'aiming' || inp.atWaist !== 'chalk' || state.cord?.key === inp.limbKey) return;
    const bag = chalkBag();
    inp.aimTargetX = bag.x; // the bag moves with the hips
    inp.aimTargetY = bag.y;
    const limb = state.limbs[inp.limbKey];
    if (dist(limb.x, limb.y, bag.x, bag.y) > BAG_REACH) return;
    inp.chalkT = Math.min(1, inp.chalkT + dt / CONFIG.chalkTime);
    if (inp.chalkT >= 1) inp.waistUsed = true;
    if (!chalkHand(limb, dt)) return;
    chalkPuff(bag);
    triggerHaptic(20);
  }

  const BAG_REACH = 0.1; // a hand this close to the bag is in it (m)

  // Chalking up is wearing off backwards: first the sweat dries, then the chalk covers the hand.
  // From soaked to fully chalked takes chalkTime. True at the moment it is full
  function chalkHand(limb, seconds) {
    if (limb.chalk >= 1) return false;
    const gain = 2 * seconds / CONFIG.chalkTime;
    const dried = Math.min(limb.sweat, gain);
    limb.sweat -= dried;
    limb.chalk = Math.min(1, limb.chalk + gain - dried);
    return limb.chalk >= 1;
  }

  // 0 soaked, 0.5 dry without chalk, 1 fully chalked
  const chalked = (limb) => (1 - limb.sweat + limb.chalk) / 2;

  function chalkPuff(bag) {
    spawnChalk(bag.x, bag.y, 26);
    spawnFloater(bag.x, bag.y + 0.16, 'CHALK!', '#f8fafc');
  }

  function dryHand(limb) {
    limb.chalk = 1;
    limb.sweat = 0;
  }

  // Holding on wears off the chalk first, and then the hand sweats: half of the time from chalked to soaked each
  function wearHand(limb, seconds) {
    const work = Math.min(1, limb.tension / CONFIG.halfTension);
    const wear = 2 * CONFIG.sweatRate * work ** 1.5 * seconds;
    limb.sweat = Math.min(1, limb.sweat + Math.max(0, wear - limb.chalk));
    limb.chalk = Math.max(0, limb.chalk - wear);
  }

  // Hands wear whenever they hold on, the harder the faster; only chalk dries them
  function updateSweat(limb, dt, onWall) {
    if (!onWall || !LIMB_META[limb.key].isArm || limb.holdId === null) return;
    const before = limb.sweat;
    wearHand(limb, dt);
    if (before < 0.45 && limb.sweat >= 0.45) {
      spawnFloater(limb.x, limb.y + 0.14, 'SWEATY! CHALK UP', '#38bdf8');
    }
  }

  function comeOff(key) {
    const limb = state.limbs[key];
    chargeArmOnlyMove(key);
    // A new move: an empty hand may take back the quickdraw it last used, however close it has stayed
    if (LIMB_META[key].isArm && !state.draws[key]) state.boltLock[key] = -1;
    if (limb.holdId || limb.onFloor) {
      spawnChalk(limb.x, limb.y, 7);
    }
    limb.holdId = null;
    limb.onFloor = false;
    limb.offMat = false;
    limb.pullStrain = 0;
    limb.poise = null;
  }

  // A tap on a foot that is on the mat: it hangs, to pull up on your hands. It stays off until you drag it or have no hand on
  function letFootHang(key) {
    comeOff(key);
    state.limbs[key].offMat = true;
  }
  // With no hand on, those feet look for the mat again
  function feetDown(anchors) {
    for (const k of ['LF', 'RF']) {
      const limb = state.limbs[k];
      if (!limb.offMat) continue;
      limb.offMat = false;
      if (floorInReach(k, anchors[k], 1.08)) Object.assign(limb, { onFloor: true, y: 0 });
    }
  }

  // The first joystick movement is what actually takes the limb off its hold
  function releaseAimedLimb() {
    const inp = state.input;
    comeOff(inp.limbKey);
    inp.aimMoved = true;
    inp.hadRope = state.rope.carry === inp.limbKey; // carried from an earlier touch
  }

  // A hold takes one limb, a big one as many as it has spots. Returns the limb that has to leave to make room, if any
  function occupantOf(holdId, key, from = state.limbs[key]) {
    const hold = getHoldById(holdId);
    if (!hold || others(key, hold).length < (shared(hold) ? spotsFor(key, hold).length : 1)) return null;
    return state.limbs[limbOn(hold, spotFor(key, hold, from).seat, key) || others(key, hold)[0]];
  }

  // Feet never knock off the only hand on the wall
  function takesLastHand(key, holdId, from) {
    if (LIMB_META[key].isArm) return false;
    const other = occupantOf(holdId, key, from);
    return other !== null && LIMB_META[other.key].isArm &&
      state.limbs[other.key === 'LH' ? 'RH' : 'LH'].holdId === null;
  }

  // Puts a limb on a hold; if it was full, the limb that was there lets go
  function grabHold(key, hold, from) {
    const replaced = occupantOf(hold.id, key, from);
    if (replaced) {
      replaced.holdId = null;
      replaced.pullStrain = 0;
      spawnFloater(hold.x, hold.y + 0.14, 'SWAP', '#0ea5e9');
    }
    take(key, hold, from);
    spawnChalk(state.limbs[key].x, state.limbs[key].y, 11);
    triggerHaptic(16);
    if (hold.type === 'finish' && LIMB_META[key].isArm && state.mode === 'playing') reachTop(hold);
  }

  // The hold a free limb would take if the body control were let go now. A limb you left in the air
  // was meant to grab, so it takes even a full hold; a dangling foot only plants on a free one.
  function grabTarget(key) {
    const limb = state.limbs[key];
    const meta = LIMB_META[key];
    if (limb.holdId !== null || limb.onFloor || (meta.isArm && !limb.poise) || handFull(key)) return null;
    const anchor = state.body.anchors[key];
    const hold = findNearestHold(limb.x, limb.y, CONFIG.holdSnapRadius, key);
    if (!hold || (!limb.poise && occupantOf(hold.id, key)) || takesLastHand(key, hold.id)) return null;
    const spot = spotFor(key, hold, limb);
    if (!meta.isArm && spot.y > anchor.y + CONFIG.footMaxAboveHip) return null;
    return dist(anchor.x, anchor.y, spot.x, spot.y) <= meta.fullReach * (limb.poise ? CONFIG.grabStretch : 1) ? hold : null;
  }

  // The hold a limb you left in the air is getting close to while the body moves, but could not take yet:
  // still too far, or just out of reach. `near` goes from 0 when it first shows to almost 1 right on it
  function approaching(key) {
    const limb = state.limbs[key];
    if (!limb.poise || limb.holdId !== null || handFull(key) || grabTarget(key)) return null;
    const hold = findNearestHold(limb.x, limb.y, CONFIG.holdSightRadius, key);
    if (!hold || takesLastHand(key, hold.id)) return null;
    const spot = spotFor(key, hold, limb);
    return { hold, spot, near: clamp(1 - dist(limb.x, limb.y, spot.x, spot.y) / CONFIG.holdSightRadius, 0, 0.99) };
  }

  // Letting go of the body control grabs what the free limbs are on (or plants a foot on the mat)
  function grabOnBodyRelease() {
    const grabbed = new Set(); // two limbs on one hold must not knock each other off
    // Poised limbs first: they outrank a foot that is only dangling
    for (const k of [...LIMB_KEYS].sort((a, b) => !!state.limbs[b].poise - !!state.limbs[a].poise)) {
      const limb = state.limbs[k];
      const isArm = LIMB_META[k].isArm;
      const hold = grabTarget(k);
      if (hold && !grabbed.has(occupantOf(hold.id, k)?.key)) {
        grabHold(k, hold);
        grabbed.add(k);
      } else if (!isArm && limb.holdId === null && !limb.onFloor && !limb.offMat && limb.y <= CONFIG.floorSnapHeight &&
        floorInReach(k, state.body.anchors[k])) {
        limb.onFloor = true;
        limb.y = 0;
        limb.poise = null;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // The light board (lightboard.js, RULES.md LB1-LB11). Its lights and its tilt only change while you stand on the mat
  // ---------------------------------------------------------------------------
  const canSet = () => Boolean(level.lightboard) && !editing && !show && !coach && !test && state.mode === 'playing' && !state.sent &&
    state.limbs.LF.onFloor && state.limbs.RF.onFloor;
  const ofBoard = (list) => list.filter((h) => h.light);

  // Puts the lights and the tilt as they are now on the holds
  function relight() {
    const plain = ofBoard(level.holds);
    Board.dress(plain);
    ofBoard(HOLDS).forEach((h, i) => {
      const { light, lean, type, start } = plain[i];
      Object.assign(h, { light, lean, type, start, spots: { hand: spotsOf(plain[i], 'hand'), foot: spotsOf(plain[i], 'foot') } });
    });
    for (const k of ['LH', 'RH']) if (getHoldById(state.limbs[k].holdId)?.light) comeOff(k);
  }

  // A tap on the wall at (x, y): a button beside the board, or the closest hold. Says whether it was one
  function tapBoard(x, y) {
    if (!canSet()) return false;
    const holds = ofBoard(level.holds);
    const button = Board.buttonAt(level.lightboard.x, x, y);
    if (button === 'menu') window.ChalkLightMenu.open();
    else if (button) Board[button]();
    else {
      let best = -1;
      let far = 0.16;
      holds.forEach((h, i) => {
        const d = dist(x, y, h.x, h.y);
        if (d < far) [best, far] = [i, d];
      });
      if (best < 0) return false;
      const light = Board.tap(holds, best);
      spawnFloater(holds[best].x, holds[best].y + 0.16, Board.WORDS[light], Board.LIGHTS[light] || '#e2e8f0');
    }
    relight();
    triggerHaptic(12);
    return true;
  }

  // A free hand brought to the dial takes it, and the finger going round turns it, until it is lifted
  const DIAL_ROUND = 45; // px: how big a circle the finger makes
  function turnDial(key, px, py) {
    const inp = state.input;
    if (!LIMB_META[key].isArm || handFull(key) || !canSet()) return false;
    const at = Board.dialAt(level.lightboard.x);
    if (!inp.dial) {
      const [x, y] = [inp.fingerX - at.x, inp.fingerY - at.y];
      const anchor = state.body.anchors[key];
      if (Math.hypot(x, y) > Board.SIDE.radius * 0.8 || dist(anchor.x, anchor.y, at.x, at.y) > LIMB_META[key].fullReach) return false;
      const angle = Math.atan2(x, y); // to the right from straight up, where the hand came from
      inp.dial = { x: px - Math.sin(angle) * DIAL_ROUND, y: py + Math.cos(angle) * DIAL_ROUND, angle, tilt: Board.tilt };
      triggerHaptic(16);
    }
    const dial = inp.dial;
    const [x, y] = [px - dial.x, dial.y - py];
    if (Math.hypot(x, y) > DIAL_ROUND * 0.25) { // too close to the middle it has no direction
      const angle = Math.atan2(x, y);
      const turned = Math.atan2(Math.sin(angle - dial.angle), Math.cos(angle - dial.angle)) * 180 / Math.PI; // the short way
      const { most, step, sweep } = Board.TILT;
      dial.angle = angle;
      dial.tilt = clamp(dial.tilt + turned * most / sweep, 0, most);
      const tilt = Math.round(dial.tilt / step) * step;
      if (tilt !== Board.tilt) {
        Board.setTilt(tilt);
        relight();
        triggerHaptic(8);
      }
    }
    const rim = Board.SIDE.radius * 0.75;
    Object.assign(inp, {
      hoveredHold: null, nearHold: null, onHold: false, onBrush: null, atWaist: null, waistUsed: false, hoveredBolt: -1, chalkT: 0, drawT: 0,
      aimTargetX: at.x + Math.sin(dial.angle) * rim, aimTargetY: at.y + Math.cos(dial.angle) * rim,
    });
    return true;
  }

  function updateAimTarget(px, py) {
    const inp = state.input;
    const key = inp.limbKey;
    const meta = LIMB_META[key];
    const anchor = state.body.anchors[key];

    const dx = px - inp.originPx;
    const dy = -(py - inp.originPy); // flip screen Y -> world Y
    const dragDist = Math.hypot(dx, dy);
    const norm = clamp(dragDist / view.joystickRadius, 0, 1);
    const nx = dragDist > 1e-4 ? dx / dragDist : 0;
    const ny = dragDist > 1e-4 ? dy / dragDist : 0;

    // Move relative to where the limb was when the joystick started.
    // 2.2x reach spans the full diameter (2x) from any opposite starting hold.
    const travelRange = meta.fullReach * 2.2;
    let tx = inp.aimStartX + nx * norm * travelRange;
    let ty = inp.aimStartY + ny * norm * travelRange;

    // Clamp smoothly within the limb's full reach circle around its shoulder/hip
    const adx = tx - anchor.x;
    const ady = ty - anchor.y;
    const ad = Math.hypot(adx, ady);
    if (ad > meta.fullReach) {
      tx = anchor.x + (adx / ad) * meta.fullReach;
      ty = anchor.y + (ady / ad) * meta.fullReach;
    }

    // Feet can't be lifted much past the hips
    const maxY = meta.isArm ? Infinity : anchor.y + CONFIG.footMaxAboveHip;
    ty = Math.min(ty, maxY);

    tx = clamp(tx, bounds.left + 0.08, bounds.right - 0.08);
    ty = clamp(ty, 0, bounds.top);

    inp.fingerX = tx;
    inp.fingerY = ty;
    if (turnDial(key, px, py)) return;
    // A hold shows from afar. Lifting the finger grabs the closest one, from as far as letting go of the body does, for a
    // thumb rolls as it lifts. Only from close by does it pull the limb in. A foot closer to the mat goes there instead
    const sighted = findNearestHold(tx, ty, CONFIG.holdSnapRadius, key) ||
      findNearestHold(tx, ty, CONFIG.holdSightRadius, key, inp.originHoldId);
    const at = sighted && spotFor(key, sighted, { x: tx, y: ty });
    const away = sighted ? dist(tx, ty, at.x, at.y) : Infinity;
    const hold = away <= CONFIG.holdSnapRadius && (meta.isArm || away <= Math.max(ty, CONFIG.holdGrabRadius)) ? sighted : null;
    inp.nearHold = null;
    inp.onHold = away <= CONFIG.holdGrabRadius;
    const grabbable = hold && at.y <= maxY && dist(anchor.x, anchor.y, at.x, at.y) <= meta.fullReach * CONFIG.grabStretch &&
      !takesLastHand(key, hold.id, { x: tx, y: ty }) && !handFull(key);
    // Around the waist a hand can clip, tie, take a quickdraw or chalk up. With a hold there too,
    // lifting the finger grabs the hold and keeping it still does the other thing
    // And it can take the brush stick. While the other hand holds that up, it goes before any hold
    const stick = meta.isArm && !handFull(key) ? brushAt(tx, ty) : null;
    const lying = stick && brushLying(stick.b);
    const reached = stick && dist(anchor.x, anchor.y, stick.x, stick.y) <= meta.fullReach * CONFIG.grabStretch + (lying ? CONFIG.brushStoop : 0) ? stick : null;
    const held = reached && brushHands(stick.b).length > 0;
    const atBelt = waistAt(key, tx, ty);
    // Crouched over it, the chalk bag is in the way: then the stick goes first. Else, whichever is closer
    const waist = reached && atBelt && (lying || dist(tx, ty, stick.x, stick.y) < atBelt.d) ? null : atBelt;
    inp.atWaist = waist ? waist.kind : null;
    if (!inp.atWaist) inp.waistUsed = false;
    if (inp.atWaist !== 'chalk') inp.chalkT = 0;
    if (inp.atWaist !== 'draw' && inp.atWaist !== 'untie') inp.drawT = 0;
    const found = state.draws[key] && !inp.atWaist ? boltAt(tx, ty) : -1;
    const bolt = found === state.boltLock[key] ? -1 : found;
    inp.hoveredBolt = bolt >= 0 && dist(anchor.x, anchor.y, level.bolts[bolt].x, level.bolts[bolt].y) <= meta.fullReach * CONFIG.grabStretch ? bolt : -1;
    // A rope end pulls a free hand in, and a rope in hand is pulled into a waiting quickdraw
    let spot = null;
    if (level.rope && meta.isArm && !inp.atWaist) {
      if (offeringRope() && !handFull(key)) spot = ropeEnd();
      else if (state.rope.tied && state.rope.carry === key) {
        spot = clippable().map(clipPoint).find((c) => dist(tx, ty, c.x, c.y) <= CONFIG.clipReach) || null;
      }
    }
    const onRope = spot !== null && dist(tx, ty, spot.x, spot.y) <= (state.rope.tied ? CONFIG.clipReach : CONFIG.ropeReach);

    inp.onBrush = !inp.atWaist && (held || (!onRope && !(grabbable && inp.onHold))) ? reached : null;

    if (inp.onBrush) {
      inp.hoveredHold = null;
      // One on the mat can be a bit too far down: the arm goes as far as it can, and the stick comes up to the hand
      const far = Math.max(1, dist(anchor.x, anchor.y, reached.x, reached.y) / meta.fullReach);
      inp.aimTargetX = anchor.x + (reached.x - anchor.x) / far;
      inp.aimTargetY = anchor.y + (reached.y - anchor.y) / far;
    } else if (inp.atWaist) {
      inp.hoveredHold = grabbable ? hold : null;
      inp.aimTargetX = waist.x;
      inp.aimTargetY = waist.y;
    } else if (onRope) {
      inp.hoveredHold = null;
      inp.aimTargetX = spot.x;
      inp.aimTargetY = spot.y;
    } else if (inp.hoveredBolt >= 0) {
      inp.hoveredHold = null;
      inp.aimTargetX = level.bolts[inp.hoveredBolt].x;
      inp.aimTargetY = level.bolts[inp.hoveredBolt].y;
    // Ensure hold is actually within reach of the limb
    } else if (grabbable) {
      inp.hoveredHold = hold;
      // The hold you just left can be re-grabbed, but must not pull the limb back while you move
      const magnet = inp.onHold && hold.id !== inp.originHoldId;
      const spot = magnet ? at : { x: tx, y: ty };
      inp.aimTargetX = spot.x;
      inp.aimTargetY = spot.y;
    } else {
      inp.hoveredHold = null;
      if (sighted && !handFull(key)) inp.nearHold = sighted;
      inp.aimTargetX = tx;
      inp.aimTargetY = ty;
    }
  }

  function onPointerUp(e) {
    const inp = state.input;
    if (look?.fingers.has(e.pointerId)) return lookUp(e);
    if (state.knot?.pointerId === e.pointerId) return knotUp();
    if (inp.pointerId !== e.pointerId) return;

    // A tap on a limb's card lets go: of its hold, or of its pose and what it carries. Then it hangs. Pressing
    // for longer, or starting to drag, is a change of mind and does nothing
    const quick = inp.strayed < CONFIG.tapSlack && state.time - inp.since < CONFIG.tapTime && e.type === 'pointerup' && state.mode === 'playing';
    // A tap on the wheel: the body leans by itself again
    if (quick && inp.mode === 'lean' && state.lean !== null) {
      state.lean = null;
      triggerHaptic(10);
    }
    if (quick && inp.mode === 'arming') {
      const limb = state.limbs[inp.limbKey];
      if (limb.poise || hasBrush(inp.limbKey)) {
        limb.poise = null;
        dropHeld(inp.limbKey);
        triggerHaptic(10);
      } else if (limb.holdId !== null) {
        comeOff(inp.limbKey);
        triggerHaptic(10);
      } else if (limb.onFloor && handsOn()) {
        letFootHang(inp.limbKey);
        triggerHaptic(10);
      }
    }

    if (inp.mode === 'body') {
      grabOnBodyRelease();
    }

    if (inp.mode === 'aiming' && inp.limbKey && inp.aimMoved) {
      const limb = state.limbs[inp.limbKey];
      const meta = LIMB_META[inp.limbKey];

      if (state.rope.carry === inp.limbKey) {
        // The hand keeps the rope and its pose. Let go at your waist, or back at your belayer
        // before tying in, and the rope leaves the hand
        const end = ropeEnd();
        const waist = harness();
        const given = state.rope.tied
          ? dist(limb.x, limb.y, waist.x, waist.y) <= CONFIG.chalkSnapRadius
          : inp.hadRope && dist(limb.x, limb.y, end.x, end.y) <= CONFIG.ropeReach;
        limb.holdId = null;
        limb.onFloor = false;
        const anchor = state.body.anchors[inp.limbKey];
        limb.poise = given ? null : { x: inp.aimTargetX - anchor.x, y: inp.aimTargetY - anchor.y };
        if (given) {
          state.rope.carry = null;
          if (!state.rope.tied) spawnFloater(limb.x, limb.y + 0.14, 'ROPE BACK', '#38bdf8');
        }
      } else if (inp.hoveredHold && !handFull(inp.limbKey) && !(inp.waistUsed && inp.atWaist)) {
        grabHold(inp.limbKey, inp.hoveredHold, { x: inp.fingerX, y: inp.fingerY });
      } else if (!meta.isArm && limb.y <= CONFIG.floorSnapHeight && floorInReach(inp.limbKey, state.body.anchors[inp.limbKey], 1.08)) {
        limb.holdId = null;
        limb.onFloor = true;
        limb.y = 0;
        limb.poise = null;
        spawnChalk(limb.x, 0.02, 6, 'rgba(200,225,255,0.65)');
      } else {
        // Released in the air: the limb keeps its shape. A hand leaving the chalk bag just hangs.
        limb.holdId = null;
        limb.onFloor = false;
        const anchor = state.body.anchors[inp.limbKey];
        if (inp.onBrush) takeBrush(inp.limbKey, inp.onBrush);
        // Used the waist over a hold: stay there, posed, ready to move onto it
        limb.poise = inp.dial || (inp.atWaist && !(inp.waistUsed && inp.hoveredHold)) ? null : { x: inp.aimTargetX - anchor.x, y: inp.aimTargetY - anchor.y };
      }
    }

    // Letting go of the cord over the place it waits puts it back
    if (inp.mode === 'aiming' && state.cord?.key === inp.limbKey && cordHome(state.limbs[inp.limbKey])) {
      const limb = state.limbs[inp.limbKey];
      state.cord = null;
      spawnFloater(limb.x, limb.y + 0.14, 'CORD BACK', signals().good);
      triggerHaptic(16);
    }

    // A posed hand goes on clipping the rope with the finger off
    Object.assign(inp, freshTouch(), { clipT: inp.clipT });
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('wheel', (e) => {
    const pt = getCanvasPoint(e);
    if (editing || show || trip || state.knot || state.mode !== 'playing' || state.input.pointerId !== null || hitTestPad(pt.x, pt.y).type !== 'wall') return;
    e.preventDefault();
    look ||= { fingers: new Map() };
    look.active = true;
    lookZoom(Math.exp(-e.deltaY * 0.0015), pt.x, pt.y);
  }, { passive: false });
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);

  // One tap, one button. The yellow ones come, go and change under the finger, so a button only takes a tap that
  // began on it, and right after a yellow one no button takes another (RULES.md C8)
  const pressed = new Set(); // buttons the fingers went down on
  let yellowAt = -Infinity;
  window.addEventListener('pointerdown', (e) => {
    if (e.isPrimary) pressed.clear();
    const button = e.target.closest?.('button');
    if (!button) return;
    if (e.timeStamp - yellowAt < CONFIG.doubleTap * 1000) {
      e.stopImmediatePropagation();
      return;
    }
    pressed.add(button);
    if (button.classList.contains('shout')) yellowAt = e.timeStamp;
  }, true);
  window.addEventListener('click', (e) => {
    const button = e.target.closest?.('button');
    if (!button || !e.detail || pressed.has(button)) return; // no detail: from the keyboard
    e.stopImmediatePropagation();
    e.preventDefault();
  }, true);

  // A shout counts the moment you press
  const onShout = (button, call) => {
    button.addEventListener('pointerdown', () => shout(call()));
    button.addEventListener('click', (e) => { if (!e.detail) shout(call()); });
  };
  onShout(shoutBtn, shoutLabel);
  onShout(lowerBtn, () => 'LOWER ME!');
  askRopeBtn.addEventListener('click', askRope);
  boardBtn.addEventListener('click', () => window.ChalkLightMenu.open());
  playAgainBtn.addEventListener('click', moveOn);
  document.getElementById('justGameBtn').addEventListener('click', () => {
    deadlyToggle.checked = false;
    keepDeadly();
    moveOn();
  });
  for (const [id, save] of [['saveYesBtn', true], ['saveNoBtn', false]]) {
    document.getElementById(id).addEventListener('click', () => {
      window.ChalkClimbs.settle(save);
      moveOn();
    });
  }

  // Position guide: the climb is paused while it is open
  const guideOverlayEl = document.getElementById('guideOverlay');
  const guideIsOpen = () => !guideOverlayEl.classList.contains('hidden') ||
    ['mapsOverlay', 'howOverlay', 'botOverlay', 'shareOverlay', 'boardOverlay'].some((id) => !document.getElementById(id).classList.contains('hidden')); // these lists pause too
  document.getElementById('guideBtn').addEventListener('click', () => {
    window.ChalkGuide.renderGuide(document.getElementById('guideGrid'));
    guideOverlayEl.classList.remove('hidden');
  });
  document.getElementById('guideCloseBtn').addEventListener('click', () => {
    guideOverlayEl.classList.add('hidden');
  });

  // ---------------------------------------------------------------------------
  // 5. Indoor Climbing Gym Renderer
  // ---------------------------------------------------------------------------
  function render() {
    ctx.save();
    ctx.clearRect(0, 0, view.width, view.height);

    // Clip top climbing wall region
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, view.width, view.wallHeightPx);
    ctx.clip();

    drawGymWall();
    drawImages();
    drawLabels(level.labels);
    if (!editing) drawSides();
    if (boardsAt !== null) window.ChalkBoards.draw(ctx, boardsAt, worldToScreenX, worldToScreenY, view.scale);
    if (level.lightboard) Board.draw(ctx, {
      x: level.lightboard.x, holds: ofBoard(HOLDS), toX: worldToScreenX, toY: worldToScreenY, scale: view.scale, base: baseScale, dpr: view.dpr, width: view.width,
      hand: Boolean(state.input.dial), time: state.time,
    });
    if (level.lightboard && Board.name) { // the route on the board, on the mat below it as for any other
      drawLabels([{ x: level.lightboard.x, y: -0.14, text: `${T(Board.name)} · ${Board.tilt}°`, color: Board.LIGHTS.hand }]);
    }
    drawHolds();
    if (ropeAt !== null) window.ChalkBoards.drawRope(ctx, ropeAt, swingAt, worldToScreenX, worldToScreenY, view.scale);
    // Bolts and belays are always on the wall. The ones in use go in front
    const roped = !editing && level.rope;
    if (!roped) drawFixtures();
    drawBelays();
    if (roped) {
      drawFixtures();
      if (state.belayer.here) drawRope();
    }
    if (!editing) state.brushes.forEach(drawBrushPlace);
    if (!editing) state.brushes.forEach(drawBrush);
    if (!editing) drawReachAndAimOverlay();
    if (editing) {
      drawSpawn();
      const item = picked && level[picked.list][picked.index];
      if (item) {
        const x = worldToScreenX(item.x);
        const y = worldToScreenY(item.y);
        ctx.save();
        circle(x, y, 0.16 * view.scale, null, '#0f172a', 5);
        circle(x, y, 0.16 * view.scale, null, '#5eead4', 2.5);
        ctx.restore();
      }
      drawGroup();
    }
    // Whoever stands further back from the wall is in front. In a playback your partner climbs and you watch
    const figure = !editing && state.belayer.here ? state.belayer.figure : null;
    const behind = figure && figure.back < (state.back || 0);
    if (!editing) { // whoever comes round the corner is hidden until they are in
      ctx.beginPath();
      ctx.rect(worldToScreenX(bounds.left), 0, (bounds.right - bounds.left) * view.scale, view.wallHeightPx);
      ctx.save();
      ctx.clip();
    }
    const passing = !editing && guest && guest.state.back > (state.back || 0); // in front of you
    const nearer = (state.back || 0) < 1; // their partner stands a step back from the wall
    if (!editing && guest && !passing) drawGuest();
    if (!editing && guest && !nearer) drawMate();
    if (!editing) eachDial(drawDialArc);
    if (behind) drawClimber(figure, show ? YOU : PARTNER);
    ctx.globalAlpha = editing ? 0.6 : 1;
    if (!editing || (test && state.mode === 'playing')) drawClimber(state, show ? PARTNER : YOU);
    ctx.globalAlpha = 1;
    if (figure && !behind) drawClimber(figure, show ? YOU : PARTNER);
    if (passing) drawGuest();
    if (!editing && guest && nearer) drawMate();
    if (!editing) ctx.restore();
    if (!editing) eachDial((...on) => on[4].way && drawDialLine(...on));
    if (!editing) drawGrabHelp();
    if (!editing) drawPullStrainArcs();
    if (!editing && level.rope) drawQuickdraws();
    if (!editing) drawLitter();
    if (!editing) drawGearMarks();
    if (!editing) drawSweatAndChalk();
    drawParticlesAndFloaters();
    if (!editing) drawSay();
    coach?.drawWall(ctx);
    drawCut();

    ctx.restore();

    // Bottom '+' touch control pad
    if (state.knot && !editing) drawKnotPad();
    else drawControlPad();
    coach?.drawPad(ctx);

    ctx.restore();
  }

  // The other climber, with all that shows on you but the help for your finger
  function drawGuest() {
    const { camX, camBottom } = state;
    asGuest(() => {
      Object.assign(state, { camX, camBottom });
      ctx.save();
      drawBelays();
      ctx.globalAlpha = guest.ropeShow;
      if (guest.ropeShow) {
        for (const i of state.placed) drawDraw(level.bolts[i].x, level.bolts[i].y);
        if (state.belayer.figure) drawRope();
      }
      ctx.globalAlpha = 1;
      if (!offWall(worldToScreenX(state.pelvisX), worldToScreenY(state.pelvisY), 1.5 * view.scale)) {
        eachDial(drawDialArc);
        drawClimber(state, GUEST);
        eachDial((...on) => on[4].way && drawDialLine(...on));
        drawPullStrainArcs();
        ctx.globalAlpha = guest.ropeShow;
        if (guest.ropeShow) drawQuickdraws();
        ctx.globalAlpha = 1;
        drawSweatAndChalk();
        drawParticlesAndFloaters();
      }
      drawLitter();
      ctx.restore();
    });
  }
  function drawMate() {
    const { figure } = guest.state.belayer;
    if (figure && !offWall(worldToScreenX(figure.pelvisX), worldToScreenY(figure.pelvisY), view.scale)) drawClimber(figure, MATE);
  }

  // Whether what is at (x, y) on the screen is out of the wall view, with `room` pixels for how big it is
  const offWall = (x, y, room = 60) => x < -room || x > view.width + room || y < -room || y > view.wallHeightPx + room;

  // The wall you picked in the settings, and the mat (walls.js)
  function drawGymWall() {
    const at = { width: view.width, height: view.wallHeightPx, x: worldToScreenX(0), y: worldToScreenY(0), scale: view.scale, base: baseScale, dpr: view.dpr };
    window.ChalkWalls.drawWall(ctx, at);
    window.ChalkWalls.drawMat(ctx, at);
  }

  // Both ends of the board, and the gym past them (walls.js)
  function drawSides() {
    const [left, right] = [worldToScreenX(bounds.left), worldToScreenX(bounds.right)];
    const at = { width: view.width, height: view.wallHeightPx, y: worldToScreenY(0), scale: view.scale };
    window.ChalkWalls.drawSide(ctx, { ...at, x: left, side: -1 });
    window.ChalkWalls.drawSide(ctx, { ...at, x: right, side: 1 });
  }

  // Pictures that belong to the layout, painted on the wall behind the holds
  const pictures = new Map();
  function drawImages() {
    for (const image of level.images || []) {
      let img = pictures.get(image.src);
      if (!img) {
        img = new Image();
        img.src = image.src;
        pictures.set(image.src, img);
      }
      if (!img.complete || !img.naturalWidth) continue;
      const w = image.w * view.scale;
      const h = w * img.naturalHeight / img.naturalWidth;
      ctx.drawImage(img, worldToScreenX(image.x) - w / 2, worldToScreenY(image.y) - h / 2, w, h);
    }
  }

  // Text cards anywhere on the wall or mat, placed in the level editor
  function drawLabels(labels) {
    ctx.save();
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const label of labels) {
      const x = worldToScreenX(label.x);
      const y = worldToScreenY(label.y);
      if (offWall(x, y, label.text.length * 6 + 20)) continue;
      const text = label.text.toUpperCase();
      const w = ctx.measureText(text).width + 20;
      const fill = paletteFor(label.color).fill;
      ctx.fillStyle = fill;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x - w / 2, y - 10, w, 20, 10);
      ctx.fill();
      ctx.stroke();
      const rgb = /^#/.test(fill) ? [1, 3, 5].map((i) => parseInt(fill.slice(i, i + 2), 16)) : [0, 0, 0];
      ctx.fillStyle = rgb[0] * 0.3 + rgb[1] * 0.6 + rgb[2] * 0.1 > 140 ? '#0f172a' : '#f8fafc';
      ctx.fillText(text, x, y + 0.5);
    }
    ctx.restore();
  }


  // What marks a hold turns with it
  const turnOf = (hold) => -(hold.dir || 0) * Math.PI / 180;
  // A strip of tape from the rock outwards, towards (x, y) on the screen. It begins under the hold, drawn after it, so
  // they always touch. Returns its far end
  function tapeStrip(hold, x, y, long) {
    const edge = edgeTowards(hold, x, -y);
    const at = (d) => [x, y].map((v) => v / Math.hypot(x, y) * d * view.scale);
    const end = at(edge + long);
    ctx.beginPath();
    ctx.moveTo(...at(edge * 0.6));
    ctx.lineTo(...end);
    ctx.stroke();
    return end;
  }

  // Two strips and the word over a finish. The word is never upside down
  function drawFinishTag(sx, sy, hold) {
    const turn = turnOf(hold);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(turn);
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 4;
    const tops = [-1, 1].map((side) => tapeStrip(hold, side * 1.7, -1.5, 0.13)[1]);
    ctx.translate(0, Math.min(...tops, -edgeTowards(hold, 0, 1) * view.scale) - 8); // over all of it
    if (Math.cos(turn) < -0.001) ctx.rotate(Math.PI);
    ctx.fillStyle = '#be123c';
    ctx.font = '800 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = '#fff3da'; // to read it on any wall
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.strokeText(T('FINISH'), 0, 0);
    ctx.fillText(T('FINISH'), 0, 0);
    ctx.restore();
  }

  // Start tape, as in a gym: one strip for each hand the hold takes, pointing at it. Green once a hand is there
  function drawTape(sx, sy, hold) {
    const held = ['LH', 'RH'].filter((k) => state.limbs[k].holdId === hold.id).length;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(turnOf(hold));
    ctx.lineCap = 'butt';
    for (let hand = 0; hand < hold.start; hand++) {
      const strip = (color, width, pad) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = width * view.scale;
        tapeStrip(hold, hand ? 1 : -1, 1, 0.15 + pad); // from below, on the left and then on the right
      };
      strip('#0f172a', 0.064, 0.009);
      strip(hand < held ? signals().good : paletteFor(hold.color).fill, 0.046, 0);
    }
    ctx.restore();
  }

  // The limbs on their way to a hold: the one being dragged, or those left in the air while the body moves.
  // { key, hold, spot, near }: `near` goes from 0 when it first shows to 1, where letting go grabs it
  function comingToHolds() {
    const inp = state.input;
    if (inp.mode === 'aiming') {
      const hold = inp.hoveredHold || inp.nearHold;
      if (!hold) return [];
      const spot = spotFor(inp.limbKey, hold, { x: inp.fingerX, y: inp.fingerY });
      const { holdSnapRadius: grab, holdSightRadius: sight } = CONFIG;
      const near = clamp((sight - dist(inp.fingerX, inp.fingerY, spot.x, spot.y)) / (sight - grab), 0, 0.99);
      return [{ key: inp.limbKey, hold, spot, near: inp.hoveredHold ? 1 : near }];
    }
    if (inp.mode !== 'body') return [];
    return LIMB_KEYS.flatMap((key) => {
      const hold = grabTarget(key);
      if (hold) return [{ key, hold, spot: spotFor(key, hold, state.limbs[key]), near: 1 }];
      const coming = approaching(key);
      return coming ? [{ key, ...coming }] : [];
    });
  }

  // A ring on the very spot: dashed while the limb comes closer, and green when letting go would grab it. If the hold
  // has more spots, they show too
  function drawGrabHelp() {
    const ring = (spot, r, color, width) => {
      ctx.beginPath();
      ctx.arc(worldToScreenX(spot.x), worldToScreenY(spot.y), r * view.scale, 0, Math.PI * 2);
      ctx.lineWidth = width + 3;
      ctx.strokeStyle = '#0f172a';
      ctx.stroke();
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      ctx.stroke();
    };
    ctx.save();
    for (const { key, hold, spot, near } of comingToHolds()) {
      const grabs = near === 1;
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.6;
      spotsFor(key, hold).forEach((other, seat) => { if (seat !== spot.seat) ring(other, 0.03, '#f8fafc', 2); });
      ctx.globalAlpha = lerp(0.35, 1, near);
      if (!grabs) ctx.setLineDash([6, 6]);
      ring(spot, grabs ? 0.085 + Math.sin(state.time * 12) * 0.005 : lerp(0.3, 0.1, near), grabs ? signals().good : signals().near, grabs ? 4 : 2.5);
    }
    ctx.restore();
  }

  function drawHolds() {
    for (const h of HOLDS) {
      const sx = worldToScreenX(h.x);
      const sy = worldToScreenY(h.y);
      const rPx = h.r * view.scale;
      if (sy < -rPx * 3 || sy > view.wallHeightPx + rPx * 3) continue;
      const aside = rPx * 3 + (editing ? 0.5 * view.scale : 0); // room for a hold's handles
      if (sx < -aside || sx > view.width + aside) continue;

      if (h.board) { // its wood is drawn already (boards.js), so only what climbing left on it
        if (!h.marks?.length) continue;
        ctx.save();
        ctx.translate(sx, sy);
        window.ChalkHolds.drawMarks(ctx, view.scale, h.marks);
        ctx.restore();
        continue;
      }
      const isHeld = LIMB_KEYS.some((k) => state.limbs[k].holdId === h.id || (!editing && guest?.state.limbs[k].holdId === h.id));

      const drawn = level.lightboard && h.light === 'off'; // in the picture of the board
      if (drawn && !isHeld) continue;

      // TOP tape V marker behind hold
      if (!h.light && h.type === 'finish' && (editing || !level.rope || isBoulder(h))) {
        drawFinishTag(sx, sy, h);
      }

      if (h.start && !h.light) drawTape(sx, sy, h);

      ctx.save();
      // While editing they change all the time, and show no marks
      if (editing) drawHold(ctx, sx, sy, rPx, h);
      else if (!drawn) stampHold(ctx, view.dpr, sx, sy, rPx, h, h.marks);

      // A selected hold has a handle to turn it; that of an edge shows which way it loads
      if (editing && selected >= 0 && h.id === `b${selected}`) {
        for (const p of window.ChalkHolds.handles(h, Math.max(0.45, 40 / view.scale))) {
          const hx = worldToScreenX(p.x);
          const hy = worldToScreenY(p.y);
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(lerp(sx, hx, 0.65), lerp(sy, hy, 0.65)); // leaves the hold itself visible
          ctx.lineTo(hx, hy);
          ctx.stroke();
          ctx.fillStyle = '#5eead4';
          ctx.beginPath();
          ctx.arc(hx, hy, 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }

      if (editing && selected >= 0 && h.id === `b${selected}`) {
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 3;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(sx, sy, rPx * 1.7, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      if (isHeld) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sx, sy, rPx * 1.22, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  function drawReachAndAimOverlay() {
    if (state.input.mode !== 'aiming' || !state.input.limbKey) return;
    const key = state.input.limbKey;
    const meta = LIMB_META[key];
    const anchor = state.body.anchors[key];
    const ax = worldToScreenX(anchor.x);
    const ay = worldToScreenY(anchor.y);
    const reachPx = meta.maxReach * view.scale;

    ctx.save();
    // Subtle reach circle
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    if (meta.isArm) {
      ctx.arc(ax, ay, reachPx, 0, Math.PI * 2);
    } else {
      // Cut the top off the circle: feet stop just above hip height
      const cut = Math.asin(CONFIG.footMaxAboveHip / meta.maxReach);
      ctx.arc(ax, ay, reachPx, -cut, Math.PI + cut);
      ctx.closePath();
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Faint starting-point marker & guide line from where the limb began moving
    const ox = worldToScreenX(state.input.aimStartX);
    const oy = worldToScreenY(state.input.aimStartY);
    const tx = worldToScreenX(state.input.aimTargetX);
    const ty = worldToScreenY(state.input.aimTargetY);

    ctx.strokeStyle = 'rgba(15, 23, 42, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
    ctx.beginPath();
    ctx.arc(ox, oy, 4, 0, Math.PI * 2);
    ctx.fill();

    // Aim target reticle; over a hold the ring on it says it all
    if (!state.input.hoveredHold) {
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(tx, ty, 8, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function getLimbShake(limb) {
    // Shaking shows how little is left in a limb: barely at a third spent, hard just before it slips.
    // Also when it is about to be pulled off
    const slipShake = clamp((limb.fatigue - 0.3) / 0.7, 0, 1) ** 1.5;
    const pullShake = limb.pullStrain > 0.2 ? limb.pullStrain : 0;
    const amp = Math.max(slipShake * 3.8, pullShake * 3.5);
    if (amp <= 0.05) return { x: 0, y: 0 };
    return {
      x: Math.sin(state.time * 52 + (limb.key.charCodeAt(1) * 7)) * amp,
      y: Math.cos(state.time * 47 + (limb.key.charCodeAt(0) * 5)) * amp,
    };
  }

  function drawClimber(who, look) {
    const body = who.body;
    if (!body) return;
    ctx.save();
    ctx.translate(0, (who.back || 0) * STAND_BACK * view.scale);

    const pelvisSX = worldToScreenX(body.pelvisX);
    const pelvisSY = worldToScreenY(body.pelvisY);
    const headSX = worldToScreenX(body.headX);
    const headSY = worldToScreenY(body.headY);

    // Draw legs behind torso, torso, then arms
    for (const k of ['LF', 'RF']) {
      drawSingleLimb(k, who);
    }

    // Torso (back-view athletic tank)
    ctx.save();
    ctx.translate(pelvisSX, pelvisSY);
    ctx.rotate(-who.tilt);
    const torsoH = CONFIG.torsoHeight * view.scale;
    const shW = CONFIG.shoulderHalfWidth * view.scale;
    const hipW = CONFIG.hipHalfWidth * view.scale;

    // Subtle soft torso shadow
    ctx.fillStyle = 'rgba(30, 22, 14, 0.16)';
    ctx.beginPath();
    ctx.moveTo(-hipW + 3, 2);
    ctx.lineTo(hipW + 3, 2);
    ctx.lineTo(shW + 5, -torsoH + 2);
    ctx.lineTo(-shW + 1, -torsoH + 2);
    ctx.closePath();
    ctx.fill();

    // Athletic shirt & climbing shorts (back view)
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-hipW * 1.05, torsoH * 0.08);
    ctx.lineTo(hipW * 1.05, torsoH * 0.08);
    ctx.lineTo(shW * 1.08, -torsoH);
    ctx.lineTo(-shW * 1.08, -torsoH);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle shoulder / shirt color band
    ctx.fillStyle = look.shirt;
    ctx.beginPath();
    ctx.moveTo(-hipW * 0.96, -torsoH * 0.14);
    ctx.lineTo(hipW * 0.96, -torsoH * 0.14);
    ctx.lineTo(shW * 1.04, -torsoH * 0.98);
    ctx.lineTo(-shW * 1.04, -torsoH * 0.98);
    ctx.closePath();
    ctx.fill();

    // Short pants waist band
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(-hipW * 1.08, -torsoH * 0.15, hipW * 2.16, torsoH * 0.28, 6);
    ctx.fill();
    ctx.stroke();

    // Chalk bag at lower back (signature climbing detail!)
    ctx.fillStyle = '#f1f5f9';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    const bagY = CONFIG.chalkDrop * view.scale;
    ctx.roundRect(-hipW * 0.42, bagY - torsoH * 0.12, hipW * 0.84, torsoH * 0.24, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(-hipW * 0.42, bagY - torsoH * 0.06, hipW * 0.84, 3);
    ctx.restore();

    // Arms on top
    for (const k of ['LH', 'RH']) {
      drawSingleLimb(k, who);
    }

    // Head (back view with dark hair cap)
    const headR = CONFIG.headRadius * view.scale;
    ctx.save();
    ctx.fillStyle = '#f1c29b';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(headSX, headSY, headR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Back of hair
    ctx.fillStyle = look.hair;
    ctx.beginPath();
    ctx.arc(headSX, headSY - headR * 0.1, headR * 0.94, Math.PI * 0.95, Math.PI * 2.05);
    ctx.fill();
    ctx.restore();
    ctx.restore();
  }

  // Green recovers, yellow holds steady, orange tires and red tires as fast as it can. How much is left shows in the shaking
  const limbColor = (limb, alpha) => stressToColor(limb.poise ? CONFIG.steadyMax : !limb.drain ? limb.tension : limb.drain < TIRE_MOST ? 0.6 : 1, alpha);

  function drawSingleLimb(k, who) {
    const ik = who.ik[k];
    const limb = who.limbs[k];
    const meta = LIMB_META[k];
    const shake = getLimbShake(limb);

    const color = limb.slipFlash > 0.25 ? '#ffffff' : limbColor(limb);

    const rx = worldToScreenX(ik.rootX) + shake.x * 0.35;
    const ry = worldToScreenY(ik.rootY) + shake.y * 0.35;
    const jx = worldToScreenX(ik.jointX) + shake.x * 0.85;
    const jy = worldToScreenY(ik.jointY) + shake.y * 0.85;
    const ex = worldToScreenX(ik.endX) + shake.x;
    const ey = worldToScreenY(ik.endY) + shake.y;

    const wUpper = (meta.isArm ? 0.082 : 0.108) * view.scale;
    const wLower = (meta.isArm ? 0.068 : 0.088) * view.scale;

    // Draw clean continuous limb outline first, then colored fill inside
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = wUpper + 4.4;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(jx, jy);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    ctx.strokeStyle = color;
    ctx.lineWidth = wUpper;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(jx, jy);
    ctx.stroke();

    ctx.lineWidth = wLower;
    ctx.beginPath();
    ctx.moveTo(jx, jy);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.restore();

    // Hand or climbing shoe
    const tipR = (meta.isArm ? 0.056 : 0.066) * view.scale;
    // White with chalk, back to skin as it wears off
    const tint = (skin, white) => Math.round(lerp(skin, white, limb.chalk));
    // It turns with what it is on, or is about to be pulled onto. In the air the fingers point away from the arm
    const inp = state.input;
    const aimed = who === state && inp.mode === 'aiming' && inp.limbKey === k && inp.hoveredHold && !inp.atWaist
      ? spotFor(k, inp.hoveredHold, { x: inp.fingerX, y: inp.fingerY }).turn : null;
    const on = limb.holdId !== null ? limb.turn : aimed;
    const turn = on ?? (meta.isArm ? Math.atan2(ik.jointX - ik.endX, ik.endY - ik.jointY) * 180 / Math.PI : 0);
    const past = limb.tip ?? turn;
    limb.tip = past + (((turn - past) % 360 + 540) % 360 - 180) * 0.35; // the short way round, over a few frames
    drawTip(ctx, ex, ey, view.scale, { isHand: meta.isArm, turn: limb.tip, skin: `rgb(${tint(241, 255)}, ${tint(194, 255)}, ${tint(155, 255)})` });

    // Colored ring on hand/foot when fatigue is near slip (>0.72)
    if (limb.fatigue > 0.72 && limb.holdId !== null) {
      const pulse = 0.65 + 0.35 * Math.sin(state.time * 18);
      ctx.strokeStyle = `rgba(239, 68, 68, ${pulse})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(ex, ey, tipR * 1.65, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Where the angle matters, on an edge and for a foot on a sloper, how well the limb loads the hold it is on
  // (drawDialArc). The arc goes behind the climber, and the line in front
  function eachDial(draw) {
    if (state.mode !== 'playing') return;
    ctx.save();
    for (const who of [state.belayer.demo && state.belayer.figure, state]) {
      if (!who?.dials || who.isOnFloor) continue;
      for (const k of LIMB_KEYS) {
        const dial = who.dials[k];
        if (!dial) continue;
        ctx.globalAlpha = dial.show;
        draw(ctx, worldToScreenX(who.limbs[k].x), worldToScreenY(who.limbs[k].y), view.scale, dial);
      }
    }
    ctx.restore();
  }

  function drawPullStrainArcs() {
    for (const k of LIMB_KEYS) {
      const limb = state.limbs[k];
      if (limb.pullStrain <= 0.04) continue;
      const sx = worldToScreenX(limb.x);
      const sy = worldToScreenY(limb.y);
      const r = 0.19 * view.scale;

      ctx.save();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = stressToColor(clamp(0.35 + limb.pullStrain * 0.65, 0, 1));
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(sx, sy, r, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * limb.pullStrain);
      ctx.stroke();
      ctx.restore();
    }
  }

  // A quickdraw on its way off the bolt: big enough to be seen round the finger that is on it
  function drawRemoval(at, progress) {
    const x = worldToScreenX(at.x);
    const y = worldToScreenY(at.y);
    const r = 0.24 * view.scale;
    ctx.save();
    ctx.lineCap = 'round';
    for (const [color, width, turn] of [['#0f172a', 11, 1], ['rgba(255, 255, 255, 0.35)', 7, 1], ['#fb923c', 7, progress]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * turn);
      ctx.stroke();
    }
    const top = y - r - 30;
    ctx.fillStyle = '#fb923c';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(x - 82, top, 164, 22, 11);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.font = '900 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(T`REMOVING QUICKDRAW ${Math.floor(progress * 100)}%`, x, top + 11.5);
    ctx.restore();
  }

  // A small outlined word on the wall
  function drawTag(words, x, y, color) {
    const text = T(words);
    ctx.save();
    ctx.font = '800 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#0f172a';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  // Where the rope or a cord goes next
  function drawGearMarks() {
    // The rope waiting to be taken, marked over the climber so nothing hides it
    if (level.rope && offeringRope() && !show && state.mode === 'playing') {
      const end = ropeEnd();
      const x = worldToScreenX(end.x);
      const y = worldToScreenY(end.y);
      ctx.save();
      circle(x, y, 0.05 * view.scale, '#38bdf8');
      ctx.setLineDash([5, 4]);
      circle(x, y, CONFIG.ropeReach * view.scale * (1 + Math.sin(state.time * 5) * 0.08), null, '#0284c7', 2.5);
      ctx.setLineDash([]);
      ctx.restore();
      drawTag('TAKE THE ROPE', x, y - CONFIG.ropeReach * view.scale - 8, '#7dd3fc');
    }
    // Rope in hand: show where it goes next
    if (state.rope.carry && !state.knot && state.mode === 'playing') {
      const spot = harness();
      const x = worldToScreenX(spot.x);
      const y = worldToScreenY(spot.y);
      ctx.save();
      circle(x, y, CONFIG.chalkSnapRadius * view.scale * (1 + Math.sin(state.time * 5) * 0.08), null, '#38bdf8', 3);
      ctx.restore();
      drawTag('BRING ROPE HERE', x, y + 34, '#7dd3fc');
    }
    // Carrying a cord: mark where it goes back, over the climber so the body cannot hide it
    if (state.cord) {
      const home = cordRest(level.belays[state.cord.index]);
      const x = worldToScreenX(home.x);
      const y = worldToScreenY(home.y);
      const over = cordHome(state.limbs[state.cord.key]);
      ctx.save();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 5;
      ctx.setLineDash(over ? [] : [6, 5]);
      ctx.beginPath();
      ctx.arc(x, y, CONFIG.cordReach * view.scale * (over ? 1.15 : 1 + Math.sin(state.time * 5) * 0.08), 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = over ? signals().good : '#facc15';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();
      drawTag('PUT BACK HERE', x, y + CONFIG.cordReach * view.scale + 14, over ? signals().pale : '#fde047');
    }
  }

  function drawSweatAndChalk() {
    ctx.save();
    for (const k of ['LH', 'RH']) {
      const limb = state.limbs[k];
      if (limb.sweat < 0.15) continue;
      const drops = limb.sweat > 0.75 ? 3 : limb.sweat > 0.45 ? 2 : 1;
      const r = 0.026 * view.scale;
      for (let i = 0; i < drops; i++) {
        const x = worldToScreenX(limb.x) + (i - (drops - 1) / 2) * r * 2.8;
        const y = worldToScreenY(limb.y) - 0.13 * view.scale + Math.sin(state.time * 5 + i * 2) * 2;
        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x, y - r * 2);
        ctx.quadraticCurveTo(x + r * 1.4, y + r * 0.2, x, y + r);
        ctx.quadraticCurveTo(x - r * 1.4, y + r * 0.2, x, y - r * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    if (hosting) return ctx.restore(); // the rest is help for your finger
    const inp = state.input;
    const ring = (at, radius, color, solid, progress) => {
      const x = worldToScreenX(at.x);
      const y = worldToScreenY(at.y);
      const r = radius * view.scale;
      ctx.strokeStyle = solid ? 'rgba(15, 23, 42, 0.6)' : color;
      ctx.lineWidth = 2.5;
      ctx.setLineDash(solid ? [] : [4, 4]);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
      if (solid) {
        ctx.strokeStyle = color;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
        ctx.stroke();
      }
    };
    // Clipping: a ring fills around the quickdraw or anchor while the rope goes in
    if (state.rope.carry && inp.clipT > 0) {
      const limb = state.limbs[state.rope.carry];
      const on = clippable().map(clipPoint).find((c) => dist(limb.x, limb.y, c.x, c.y) <= CONFIG.clipReach);
      if (on) ring(on, 0.14, signals().good, true, Math.min(1, inp.clipT));
    }
    if (inp.mode === 'aiming') {
      const colors = { clip: '#facc15', rope: '#38bdf8', tie: '#38bdf8', untie: '#38bdf8', draw: '#c4b5fd', chalk: '#f8fafc' };
      for (const t of waistTargets(inp.limbKey)) {
        const on = inp.atWaist === t.kind;
        const progress = t.kind === 'chalk' ? chalked(state.limbs[inp.limbKey]) : t.kind === 'draw' || t.kind === 'untie' ? inp.drawT
          : t.kind === 'clip' && state.hooked !== null ? inp.unhookT : 1;
        ring(t, t.kind === 'draw' ? 0.08 : 0.09, colors[t.kind], on, progress);
      }
      if (inp.cleanT > 0) {
        const on = drawUnder(inp.limbKey);
        if (on !== undefined) drawRemoval(drawMiddle(on), Math.min(1, inp.cleanT));
      }
      // Free bolts light up for a hand with a quickdraw
      if (state.draws[inp.limbKey]) {
        level.bolts.forEach((b, i) => {
          if (!state.placed.includes(i)) ring(b, 0.1, '#a78bfa', inp.hoveredBolt === i, 1);
        });
      }
    }
    ctx.restore();
  }

  function drawParticlesAndFloaters() {
    for (const p of state.particles) {
      const alpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(worldToScreenX(p.x), worldToScreenY(p.y), p.r * view.scale, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.textAlign = 'center';
    for (const f of state.floaters) {
      const alpha = clamp(f.life / 0.95, 0, 1); // the long ones stay solid until their last second
      ctx.globalAlpha = alpha;
      ctx.font = '900 13px system-ui, sans-serif';
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.lineWidth = 3;
      const sx = worldToScreenX(f.x);
      const sy = worldToScreenY(f.y);
      ctx.strokeText(f.text, sx, sy);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, sx, sy);
    }
    ctx.globalAlpha = 1;
  }

  // ---------------------------------------------------------------------------
  // Bottom '+' Control Pad
  // ---------------------------------------------------------------------------
  // The same look as the menus (cartoon.css): paper keys on a wooden board, and teal for what you are using
  const PAD = { ink: '#0f172a', paper: '#ecd9b4', light: '#fff3da', sky: '#8fcdf0', yellow: '#facc15' };
  const ROUNDED = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Varela Round", system-ui, sans-serif';

  // The board under the wall, with its rows of bolt holes
  function drawBoard() {
    const { width, height, padTop } = view;
    const wood = ctx.createLinearGradient(0, padTop, 0, height);
    wood.addColorStop(0, '#75573a');
    wood.addColorStop(1, '#5c432c');
    ctx.fillStyle = wood;
    ctx.fillRect(0, padTop, width, height - padTop);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
    ctx.beginPath();
    for (let y = padTop + 17; y < height; y += 34) {
      for (let x = 17; x < width; x += 34) {
        ctx.moveTo(x + 2.3, y);
        ctx.arc(x, y, 2.3, 0, Math.PI * 2);
      }
    }
    ctx.fill();
    ctx.fillStyle = PAD.ink;
    ctx.fillRect(0, padTop, width, 3);
  }

  // Strokes the current path in a colour, with ink on both sides of it
  function outlined(color, width) {
    ctx.strokeStyle = PAD.ink;
    ctx.lineWidth = width + 4;
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  // Your climber in miniature, drawn as on the wall, with one limb picked out in its effort colour
  const limbPictures = new Map();
  function drawLimbIcon(ctx, key, size, color) {
    ctx.save();
    ctx.scale(size, size);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const shape = (fill, path) => {
      ctx.fillStyle = fill;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      path();
      ctx.fill();
      ctx.stroke();
    };
    const limb = (k) => {
      const side = k[0] === 'L' ? -1 : 1;
      const arm = k[1] === 'H';
      const mine = k === key;
      const points = arm ? [[7, -8], [17, -9], [16, -21]] : [[4, 6], [14, 11], [11, 24]];
      const width = arm ? 4.6 : 6;
      for (const [style, w] of [['#0f172a', width + 3], [mine ? color : '#64748b', width]]) {
        ctx.strokeStyle = style;
        ctx.lineWidth = w;
        ctx.beginPath();
        points.forEach(([px, py], i) => ctx[i ? 'lineTo' : 'moveTo'](px * side, py));
        ctx.stroke();
      }
      const [ex, ey] = points[2];
      const r = mine ? 5.2 : 3.8;
      if (arm) shape(mine ? '#f8fafc' : '#94a3b8', () => ctx.arc(ex * side, ey, r, 0, Math.PI * 2));
      else shape(mine ? '#1e293b' : '#475569', () => ctx.ellipse(ex * side, ey + 1, r * 1.2, r * 0.8, 0, 0, Math.PI * 2));
    };
    limb('LF');
    limb('RF');
    shape('#334155', () => {
      ctx.moveTo(-6, 8);
      ctx.lineTo(6, 8);
      ctx.lineTo(9, -11);
      ctx.lineTo(-9, -11);
      ctx.closePath();
    });
    shape('#0ea5e9', () => ctx.roundRect(-6.5, -9, 13, 11, 2));
    limb('LH');
    limb('RH');
    shape('#f1c29b', () => ctx.arc(0, -17, 6.5, 0, Math.PI * 2));
    shape('#1e293b', () => ctx.arc(0, -17.6, 6, Math.PI * 0.95, Math.PI * 2.05));
    ctx.restore();
  }

  // Why a limb on a hold is not fresh and green, and what to do about it
  function adviceFor(key) {
    const limb = state.limbs[key];
    if (!limb.holdId || state.mode !== 'playing') return null;
    if (limb.pullStrain > 0.25) {
      const [dx, dy] = [limb.x - state.pelvisX, limb.y - state.pelvisY];
      const way = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? '→ HIPS RIGHT' : '← HIPS LEFT') : dy > 0 ? '↑ HIPS UP' : '↓ HIPS DOWN';
      return { why: 'OVERSTRETCHED', fix: way };
    }
    if (ropeTaut()) return null;
    const isArm = LIMB_META[key].isArm;
    if (!isArm && limb.y - state.pelvisY > CONFIG.footMaxAboveHip + 0.01) return { why: 'FOOT TOO HIGH', fix: '↑ HIPS UP' };
    const noHands = ['LH', 'RH'].every((k) => state.limbs[k].holdId === null);
    if (!isArm && noHands && !state.limbs.LF.onFloor && !state.limbs.RF.onFloor) return { why: 'NO HANDS ON', fix: 'GRAB A HOLD' };
    if (limb.sweat > 0.45) return { why: 'SWEATY', fix: 'CHALK UP' };
    if (state.advice?.[key]) return state.advice[key];
    // Not working hard, but still shaking from earlier work
    if (limb.fatigue > 0.35) return { why: 'TIRED', fix: state.recovers?.includes(key) ? 'RECOVERING…' : 'SHAKE IT OUT' };
    return null;
  }

  // The wheel round the body button: how far you lean, and whether you asked for it (RULES.md C11)
  function drawWheel() {
    const { centerX, centerY, centerRadius, wheelRadius } = view;
    const active = state.input.mode === 'lean';
    const rim = (centerRadius + wheelRadius) / 2;
    const up = -Math.PI / 2;
    const at = up - (state.lean ?? state.tilt);
    const spot = (angle, r) => [centerX + Math.cos(angle) * r, centerY + Math.sin(angle) * r];
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    circle(centerX, centerY + 4, wheelRadius, PAD.ink, PAD.ink, 3);
    if (active) ctx.translate(0, 3);
    circle(centerX, centerY, wheelRadius, active ? signals().active : PAD.paper, PAD.ink, 3);

    // It turns both ways: an arrow down each side, and the one you asked for in yellow
    for (const side of [-1, 1]) {
      const end = up + side * 1.95;
      const path = () => {
        ctx.beginPath();
        ctx.arc(centerX, centerY, rim, up + side, end, side < 0);
        ctx.moveTo(...spot(end - side * 0.16, rim - 6));
        ctx.lineTo(...spot(end, rim));
        ctx.lineTo(...spot(end - side * 0.16, rim + 6));
      };
      path();
      if (state.lean !== null && state.lean * side < 0) outlined(PAD.yellow, 3.5);
      else {
        ctx.strokeStyle = PAD.ink;
        ctx.lineWidth = 3.5;
        ctx.stroke();
      }
    }

    // Its name along the bottom
    ctx.font = `800 11px ${ROUNDED}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PAD.ink;
    const letters = [...T('LEAN')].map((letter) => ({ letter, w: (ctx.measureText(letter).width + 1.5) / rim }));
    let angle = Math.PI / 2 + letters.reduce((sum, { w }) => sum + w, 0) / 2;
    for (const { letter, w } of letters) {
      ctx.save();
      ctx.translate(...spot(angle - w / 2, rim));
      ctx.rotate(angle - w / 2 - Math.PI / 2);
      ctx.fillText(letter, 0, 0);
      ctx.restore();
      angle -= w;
    }

    circle(...spot(at, rim), 9, state.lean === null ? PAD.light : PAD.yellow, PAD.ink, 2.5);
    ctx.restore();
  }

  function drawControlPad() {
    ctx.save();
    const { width, padTop, padHeight, centerX, centerY, centerRadius } = view;
    const inp = state.input;
    drawBoard();

    // One card per limb: its picture, name, what it is doing and how fresh it is
    // The gaps between the cards make the '+'
    const size = clamp(padHeight / 340, 0.72, 1.1);
    const quads = [
      { key: 'LH', x: 0,       y: padTop,                 w: width / 2, h: padHeight / 2, lx: width * 0.25, ly: padTop + padHeight * 0.22 },
      { key: 'RH', x: width/2, y: padTop,                 w: width / 2, h: padHeight / 2, lx: width * 0.75, ly: padTop + padHeight * 0.22 },
      { key: 'LF', x: 0,       y: padTop + padHeight / 2, w: width / 2, h: padHeight / 2, lx: width * 0.25, ly: padTop + padHeight * 0.76 },
      { key: 'RF', x: width/2, y: padTop + padHeight / 2, w: width / 2, h: padHeight / 2, lx: width * 0.75, ly: padTop + padHeight * 0.76 },
    ];

    for (const q of quads) {
      const limb = state.limbs[q.key];
      const isActive = (inp.mode === 'arming' || inp.mode === 'aiming') && inp.limbKey === q.key;
      const color = limbColor(limb);

      // A paper key, tinted by the effort. The one in use is teal and pressed down
      const [kx, ky, kw, kh] = [q.x + 5, q.y + 6, q.w - 10, q.h - 14];
      const key = () => {
        ctx.beginPath();
        ctx.roundRect(kx, ky, kw, kh, 14);
      };
      ctx.save();
      ctx.translate(0, 4);
      key();
      ctx.fillStyle = PAD.ink;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = PAD.ink;
      ctx.stroke();
      ctx.restore();
      ctx.save();
      if (isActive) ctx.translate(0, 3);
      key();
      ctx.fillStyle = isActive ? signals().active : PAD.paper;
      ctx.fill();
      if (!isActive && (limb.holdId || limb.onFloor)) {
        ctx.fillStyle = limbColor(limb, 0.3);
        ctx.fill();
      }
      ctx.stroke();

      const tint = isActive ? '#ffffff' : color;
      stamp(ctx, view.dpr, limbPictures, q.key, `${tint} ${size} ${view.dpr}`, q.lx, q.ly - 22 * size, 34 * size, (own) => drawLimbIcon(own, q.key, size, tint));

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = PAD.ink;
      ctx.font = `800 12px ${ROUNDED}`;
      ctx.fillText(T(`${q.key[0] === 'L' ? 'LEFT' : 'RIGHT'} ${q.key[1] === 'H' ? 'HAND' : 'FOOT'}`), q.lx, q.ly + 15 * size);

      // Status caption
      const advice = isActive ? null : adviceFor(q.key);
      let status = 'FREE';
      if (isActive && inp.mode === 'arming') status = 'DRAG';
      else if (isActive && inp.mode === 'aiming') {
        status = state.cord?.key === q.key ? (cordHome(state.limbs[q.key]) ? 'PUT BACK' : 'HAS CORD')
          : state.rope.carry === q.key ? (inp.clipT > 0 ? 'CLIPPING…' : 'HAS ROPE')
          : hasBrush(q.key) ? 'BRUSHING'
          : inp.onBrush ? 'TAKE BRUSH'
          : inp.cleanT > 0 ? 'TAKING…'
          : inp.atWaist === 'draw' ? (state.draws[q.key] ? 'HAS DRAW' : 'TAKING…')
          : inp.atWaist === 'untie' ? 'UNTYING…'
          : inp.hoveredBolt >= 0 ? 'HANG IT!'
          : state.draws[q.key] ? 'HAS DRAW'
          : inp.atWaist === 'clip' ? (inp.clipLock ? 'HOOKED' : inp.unhookT > 0 ? 'UNCLIPPING…' : 'UNCLIP')
          : inp.atWaist ? (inp.atWaist === 'chalk' && limb.chalk >= 1 ? 'DRY!' : 'CHALKING…') : inp.hoveredHold ? 'RELEASE!' : 'AIMING';
      } else if (advice) status = advice.why;
      else if (limb.pullStrain > 0.25) status = 'STRAIN!';
      else if (limb.sweat > 0.45) status = 'SWEATY';
      else if (limb.onFloor) status = limb.sore ? 'SORE' : 'FLOOR';
      else if (limb.holdId) status = 'HELD';
      else if (state.cord?.key === q.key) status = 'HAS CORD';
      else if (state.draws[q.key]) status = 'HAS DRAW';
      else if (state.rope.carry === q.key) status = 'HAS ROPE';
      else if (limb.poise) status = 'POISED';

      ctx.font = `700 10px ${ROUNDED}`;
      ctx.fillStyle = status === 'STRAIN!' ? '#7f1d1d' : isActive || advice ? PAD.ink : '#433a2c';
      const captionY = q.ly + 29 * size;
      // A limb holding a pose says so: tap the card to let it hang
      if (limb.poise && !isActive) {
        ctx.save();
        ctx.fillStyle = '#c4b5fd';
        ctx.strokeStyle = PAD.ink;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(q.lx - 46, captionY - 8, 92, 16, 8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = PAD.ink;
        ctx.fillText(T(handFull(q.key) ? 'LET GO ✕' : 'STOP POSE ✕'), q.lx, captionY);
        ctx.restore();
      } else {
        ctx.fillText(T(status), q.lx, captionY);
      }

      // Slim per-limb stamina bar
      const barW = Math.min(72, q.w * 0.48);
      const barH = 5;
      const bx = q.lx - barW / 2;
      const by = q.ly + 39 * size;
      ctx.fillStyle = PAD.light;
      ctx.beginPath();
      ctx.roundRect(bx, by, barW, barH, 3);
      outlined(PAD.light, 0.5);
      ctx.fill();

      const fresh = clamp(1 - limb.fatigue, 0, 1);
      ctx.fillStyle = '#475569'; // its length is the stamina left; colours are for strain
      ctx.beginPath();
      ctx.roundRect(bx, by, barW * fresh, barH, 3);
      ctx.fill();

      if (advice) {
        ctx.font = `800 11px ${ROUNDED}`;
        ctx.fillStyle = '#7c2d12';
        // Between the edge of the card and the wheel
        const textY = by + barH + 9;
        const side = q.key[0] === 'L' ? 1 : -1;
        const wheel = Math.sqrt(Math.max(0, (view.wheelRadius + 7) ** 2 - (textY - centerY) ** 2));
        const room = width / 2 - wheel - 12;
        const half = Math.min(room, ctx.measureText(T(advice.fix)).width) / 2;
        const inner = centerX - side * (wheel + half);
        ctx.fillText(T(advice.fix), side > 0 ? Math.min(q.lx, inner) : Math.max(q.lx, inner), textY, room);
      }
      ctx.restore();
    }

    if (inp.mode === 'arming' && !show) {
      circle(inp.px, inp.py, 20, 'rgba(255, 243, 218, 0.6)', PAD.ink, 2.5); // the finger
    }

    // Joystick range ring while aiming a released limb
    if (inp.mode === 'aiming') {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, padTop, width, padHeight); // it does not go over the wall
      ctx.clip();
      ctx.lineCap = 'round';
      ctx.setLineDash([5, 9]);
      ctx.beginPath();
      ctx.arc(inp.originPx, inp.originPy, view.joystickRadius, 0, Math.PI * 2);
      outlined(PAD.light, 2);
      ctx.restore();
    }

    drawWheel();

    // Center Body control circle
    const isBodyActive = inp.mode === 'body';
    ctx.save();
    const bodyR = centerRadius;
    circle(centerX, centerY + 4, bodyR, PAD.ink, PAD.ink, 3);
    if (isBodyActive) ctx.translate(0, 3);
    circle(centerX, centerY, bodyR, isBodyActive ? signals().active : PAD.sky, PAD.ink, 3);

    // Inner body puck (moves slightly with drag when active)
    let puckX = centerX;
    let puckY = centerY;
    if (isBodyActive) {
      const dx = inp.px - inp.startPx;
      const dy = inp.py - inp.startPy;
      const d = Math.hypot(dx, dy);
      const maxOffset = centerRadius * 0.56;
      const scale = d > maxOffset ? maxOffset / d : 1;
      puckX += dx * scale;
      puckY += dy * scale;
    }

    circle(puckX, puckY, 10, PAD.light, PAD.ink, 2.5);

    ctx.textAlign = 'center';
    ctx.font = `800 9px ${ROUNDED}`;
    ctx.fillStyle = PAD.ink;
    ctx.fillText(T(inp.wheelAt === null ? 'BODY' : state.lean < 0 ? 'LEAN RIGHT' : 'LEAN LEFT'), centerX, centerY + centerRadius * 0.54);
    ctx.restore();

    // From where the joystick started to your finger while aiming, over everything else: blue when there is a hold to grab
    if (inp.mode === 'aiming') {
      const ready = inp.hoveredHold ? '#38bdf8' : PAD.light;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(inp.originPx, inp.originPy);
      ctx.lineTo(inp.px, inp.py);
      outlined(ready, 3);
      circle(inp.px, inp.py, 17, ready, PAD.ink, 2.5);
    }
    if (show && inp.mode !== 'idle') drawFinger();
    ctx.restore();
  }

  // In a playback, the finger of the climber, the same on every control, and a ring that spreads where it only tapped
  function drawFinger() {
    const { mode, tapped, startPx, startPy } = state.input;
    let { px, py } = state.input;
    if (mode === 'lean') { // on the wheel, however big it is here
      const rim = (view.centerRadius + view.wheelRadius) / 2;
      const angle = Math.atan2(py - view.centerY, px - view.centerX);
      [px, py] = [view.centerX + Math.cos(angle) * rim, view.centerY + Math.sin(angle) * rim];
    }
    ctx.save();
    if (mode === 'body') {
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(startPx, startPy);
      ctx.lineTo(px, py);
      outlined(PAD.light, 3);
    }
    if (tapped !== null) {
      ctx.globalAlpha = 1 - tapped;
      ctx.beginPath();
      ctx.arc(px, py, 18 + 24 * tapped, 0, Math.PI * 2);
      outlined(PAD.yellow, 4);
      ctx.globalAlpha = 1;
    }
    circle(px, py, 18, 'rgba(255, 255, 255, 0.6)', PAD.ink, 2.5);
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // 6. Main Loop & HUD Sync
  // ---------------------------------------------------------------------------
  // Whether the map you stand on has an end: a finish hold or an anchor (ChalkLevel.ends)
  const hasEnd = () => [HOLDS.filter((h) => h.type === 'finish'), level.anchors].flat()
    .some((p) => window.ChalkMaps.together(p.x, state.pelvisX));

  function updateHUD() {
    const call = shoutLabel();
    shoutBtn.classList.toggle('hidden', !call);
    // Held tight but still on the wall, you can also ask to come down
    lowerBtn.classList.toggle('hidden', !(ropeLocked() && call === 'SLACK!'));
    if (call && shoutBtn.textContent !== T(call)) shoutBtn.textContent = T(call);
    // The name of the map and the arrows go as soon as you touch the wall, or while the knot needs the screen
    mapNavEl.classList.toggle('climbing', !state.isOnFloor || Boolean(state.knot));
    // Your partner can only show you while you stand on the mat, below something that can be finished
    howBtn.classList.toggle('hidden', Boolean(show || trip || editing || test || coach || state.knot) || state.mode !== 'playing' || !state.isOnFloor || !hasEnd());
    howBtn.classList.toggle('up', Boolean(call)); // above the shout, when there is one
    boardBtn.classList.toggle('hidden', !canSet() || Math.abs(state.pelvisX - level.lightboard.x) > Board.ROOM.left);
    askRopeBtn.classList.toggle('hidden', !canAskRope() || !window.ChalkMaps.canRope(state.pelvisX));
    const ask = T(level.rope ? 'No rope, thanks' : 'Rope, please!');
    if (askRopeBtn.textContent !== ask) askRopeBtn.textContent = ask;
    effortValueEl.textContent = Math.round(state.effort);
    effortMeterEl.classList.toggle('straining', state.effortRate > 2.2);

    const h = Math.max(0, state.maxHeight);
    heightPillEl.textContent = `${h.toFixed(1)}m`;
  }

  // Heartbeat: silent while limbs are fresh, then quickens as the most
  // tired holding limb nears a slip (fatigue 0.72 is the game's own
  // slip-warning threshold; a limb slips at 1.0). 0.72 -> 70 bpm,
  // 1.0 -> 130 bpm, linear in between.
  function updateHeartbeat() {
    if (state.mode !== 'playing' || editing || guideIsOpen() || state.hushed) {
      window.ChalkAudio?.setHeartRate(0);
      return;
    }
    let worst = 0;
    for (const k of LIMB_KEYS) {
      const limb = state.limbs[k];
      if (limb.holdId !== null || limb.onFloor) worst = Math.max(worst, limb.fatigue);
    }
    const bpm = worst <= 0.72 ? 0 : Math.round(70 + ((Math.min(1, worst) - 0.72) / 0.28) * 60);
    window.ChalkAudio?.setHeartRate(bpm);
  }

  // Watching a climb, the sounds come from what changes, by the same rules as when you do it
  function showSounds(before, lowering) {
    const audio = sounds();
    const drew = state.draws.LH !== before.draws.LH || state.draws.RH !== before.draws.RH;
    if ((state.hooked !== null && before.hooked === null) || state.clipped.length > before.clipped ||
        state.placed.length > before.placed || (drew && state.placed.length === before.placed)) audio?.playClip();
    if (lowering) audio?.playLowering();
    else audio?.stopLowering();
    const efforts = {};
    for (const k of LIMB_KEYS) {
      const limb = state.limbs[k];
      if (limb.holdId !== null || limb.onFloor) efforts[k] = voiceOf(k, limb);
    }
    voiceEffort(efforts);
  }

  // Where a recorded limb is, if it is on a hold: { hold, seat, spot }, the seat being the number of the spot. Recordings are
  // rounded, so it stays on `was`, where it was the moment before, unless it is clearly somewhere else
  function placeAt(key, x, y, was, holds) {
    let best = null;
    for (const hold of holds) {
      if (Math.abs(hold.x - x) > 0.5 || Math.abs(hold.y - y) > 0.5) continue;
      spotsFor(key, hold).forEach((spot, seat) => {
        const d = dist(spot.x, spot.y, x, y);
        if (d < 0.03 && (!best || d < best.d)) best = { hold, seat, spot, d };
      });
    }
    const still = was ? dist(was.spot.x, was.spot.y, x, y) : Infinity;
    return still < 0.045 && !(best && best.d < still - 0.02) ? was : best;
  }

  // A recording only has where the climber was. This finds out the rest, once, before it plays: for every frame and limb the
  // hold it is `on`, the frame it `left` the last one and the frame it `lands` on the next; the frames where the climb
  // starts and tops; and, if `scored`, the effort so far, which adds up to the effort it was saved with. That takes long enough
  // to notice, and nobody sees the score of the other climber
  function readTape({ frames, gear, touch, fps, finish, effort, time }, scored = true) {
    const tape = { fps, time, total: effort, frames, on: {}, left: {}, lands: {}, start: Infinity, top: Infinity, launch: false, effort: [] };
    const spotOf = (i, j) => [frames[i][3 + j * 2] / 100, frames[i][4 + j * 2] / 100];
    const grounded = (i, k) => !LIMB_META[k].isArm && spotOf(i, LIMB_KEYS.indexOf(k))[1] <= 0.02;
    LIMB_KEYS.forEach((k, j) => {
      const on = [];
      const xs = frames.map((f) => f[3 + j * 2] / 100);
      const [from, to] = [Math.min(...xs) - 0.5, Math.max(...xs) + 0.5];
      const holds = HOLDS.filter((h) => h.x >= from && h.x <= to); // not the whole gym, for each of hundreds of frames
      for (let i = 0; i < frames.length; i++) {
        const same = i && frames[i][3 + j * 2] === frames[i - 1][3 + j * 2] && frames[i][4 + j * 2] === frames[i - 1][4 + j * 2];
        on.push(same ? on[i - 1] : placeAt(k, ...spotOf(i, j), on[i - 1], holds));
      }
      // Only there for an instant: it was passing over it
      for (let i = 0, end; i < on.length; i = end) {
        for (end = i + 1; end < on.length && on[end]?.hold === on[i]?.hold;) end++;
        if (on[i] && end < on.length && end - i < fps * 0.15) on.fill(null, i, end);
      }
      const left = [];
      const lands = [];
      for (let i = 0; i < on.length; i++) left.push(on[i] || grounded(i, k) || !i ? i : left[i - 1]);
      for (let i = on.length - 1; i >= 0; i--) lands[i] = on[i] ? i : grounded(i, k) ? null : lands[i + 1] ?? null;
      Object.assign(tape.on, { [k]: on });
      Object.assign(tape.left, { [k]: left });
      Object.assign(tape.lands, { [k]: lands });
    });

    tape.guessed = !touch;
    tape.touch = readTouch(touch || guessTouch(tape, gear, grounded), fps);

    const handsAt = (i) => [tape.on.LH[i]?.hold, tape.on.RH[i]?.hold];
    const end = HOLDS.find((h) => h.type === 'finish' && dist(h.x, h.y, ...finish) < 0.03);
    const ends = end?.light ? HOLDS.filter((h) => h.light === 'finish') : [end];
    const boulder = end && isBoulder(end);
    const anchored = gear.find(([, g]) => g.clipped.some((p) => p[2]))?.[0] ?? Infinity;
    const tied = gear.some(([, g]) => g.tied);
    const topped = (i) => {
      if (tied) return i >= anchored; // also where the route ends at an anchor, with no hold
      if (!end) return false; // where the bot got stuck
      if (boulder) return ends.every((h) => handsAt(i).includes(h)) && handsAt(i).every((h) => ends.includes(h));
      return handsAt(i).includes(end);
    };
    for (let i = 0; i < frames.length && tape.top === Infinity; i++) {
      if (grounded(i, 'LF') || grounded(i, 'RF')) continue;
      if (!tape.launch && handsAt(i).every((h) => h?.start)) Object.assign(tape, { start: i, launch: true });
      else if (tape.start === Infinity) tape.start = i;
      if (topped(i)) tape.top = i;
    }
    if (!scored) return tape;

    // The score runs from the start to the top
    const last = Math.min(tape.top, frames.length - 1);
    const stride = Math.max(1, Math.ceil(frames.length / 600)); // long ones in bigger steps, so that they start at once
    let sum = 0;
    let rate = 0;
    for (let i = 0; i < frames.length; i++) {
      if (i >= tape.start && i < last) {
        if ((i - tape.start) % stride === 0) {
          const limbs = Object.fromEntries(LIMB_KEYS.map((k, j) => {
            const at = tape.on[k][i];
            const [x, y] = at ? [at.spot.x, at.spot.y] : spotOf(i, j);
            return [k, { x, y, holdId: at ? at.hold.id : null, onFloor: !at && grounded(i, k), grip: at && gripAt(at.hold, at.spot.turn) }];
          }));
          rate = evaluatePose(frames[i][0] / 100, frames[i][1] / 100, frames[i][2] / 100, limbs, true).coreDrain;
        }
        sum += rate / fps;
      }
      tape.effort.push(sum);
    }
    if (Number.isFinite(effort) && sum > 0) tape.effort = tape.effort.map((v) => v * effort / sum);
    return tape;
  }

  const TAP_SHOWN = 0.3; // a shorter touch stays on screen for this long (s), or nobody would see it

  // The touches of a recording: { control, x, y (px), lean } for a frame, or a moment `part` of the way to the next one.
  // `from` is the frame where that touch began, `drag` the one where it became more than a tap
  function readTouch([controls, xs, ys, leans], fps) {
    const touches = [];
    const n = controls.length;
    const spot = (i) => [xs[i] / 1000 * view.width, view.padTop + ys[i] / 1000 * view.padHeight];
    for (let i = 0, end; i < n; i = end) {
      for (end = i + 1; end < n && controls[end] === controls[i];) end++;
      if (!controls[i]) continue;
      const last = end - 1;
      let drag = i;
      while (drag < end && dist(...spot(drag), ...spot(i)) < CONFIG.tapSlack) drag++;
      if (drag === end) drag = Infinity;
      while (end < n && !controls[end] && end < i + TAP_SHOWN * fps) end++;
      const touch = { control: CONTROLS[controls[i]], from: i, last, drag };
      for (let f = i; f < end; f++) touches[f] = touch;
    }
    const mix = (list, i, part, last = n - 1) => lerp(list[Math.min(i, last)], list[Math.min(i + 1, last)], part);
    return {
      at(i, part) {
        const touch = touches[i];
        if (!touch) return null;
        const [x, y] = [mix(xs, i, part, touch.last), mix(ys, i, part, touch.last)];
        const [startX, startY] = spot(touch.from);
        return { ...touch, x: x / 1000 * view.width, y: view.padTop + y / 1000 * view.padHeight, startX, startY };
      },
      lean: (i, part) => (Math.max(leans[i], leans[Math.min(i + 1, n - 1)]) >= NO_LEAN / 2
        ? (leans[i] >= NO_LEAN / 2 ? null : leans[i] / 100) : mix(leans, i, part) / 100),
    };
  }

  // For a recording from before they kept the finger, what it may have done: hips that move were dragged, and a body that
  // leans otherwise than it would by itself was asked to. A limb was dragged if it moves by itself, and not with the hips
  function guessTouch({ frames, fps, on, lands }, gear, grounded) {
    const n = frames.length;
    const hips = (i) => frames[clamp(i, 0, n - 1)].slice(0, 2).map((v) => v / 100);
    const span = Math.round(fps * 0.15);
    const low = new Array(n).fill(false);
    gear.forEach(([from, g], j) => { if (g.low) low.fill(true, from, gear[j + 1]?.[0] ?? n); });
    const held = (i) => !low[i] && LIMB_KEYS.some((k) => (LIMB_META[k].isArm ? on[k][i] : grounded(i, k)));
    const spot = (i, j) => frames[clamp(i, 0, n - 1)].slice(3 + j * 2, 5 + j * 2).map((v) => v / 100);
    const dragged = (i) => {
      const [[x1, y1], [x2, y2]] = [hips(i - span), hips(i + span)];
      const moved = dist(x1, y1, x2, y2);
      const soonest = LIMB_KEYS.map((k, j) => ({ k, j, soon: lands[k][i] === null ? Infinity : lands[k][i] - i }))
        .filter(({ k, j, soon }) => {
          if (on[k][i] || grounded(i, k) || low[i] || soon > fps * 2.5) return false;
          const [[ax, ay], [bx, by]] = [spot(i - span, j), spot(i + span, j)];
          return dist(ax - x1, ay - y1, bx - x2, by - y2) > Math.max(0.03, moved * 0.5);
        }).sort((a, b) => a.soon - b.soon)[0];
      return soonest && soonest.k;
    };

    const asked = frames.map((f, i) => {
      const limbs = Object.fromEntries(LIMB_KEYS.map((k, j) => [k, { x: f[3 + j * 2] / 100, y: f[4 + j * 2] / 100 }]));
      return held(i) && Math.abs(f[2] / 100 - tiltOf({ limbs, pelvisX: f[0] / 100 })) > 0.12;
    });
    for (let i = 0, end; i < n; i = end) { // only for a moment: the body was still on its way
      for (end = i + 1; end < n && asked[end] === asked[i];) end++;
      if (asked[i] && end - i < fps * 0.6) asked.fill(false, i, end);
    }

    const touch = [[], [], [], []];
    let from = null; // where the hips were when the drag began
    let turned = -Infinity;
    for (let i = 0; i < n; i++) {
      if (asked[i] && !asked[i - 1]) turned = i;
      const tilt = frames[i][2] / 100;
      const limb = dragged(i);
      const moves = held(i) && !limb && i < n - span && dist(...hips(i - span), ...hips(i + span)) > 0.13 * (2 * span / fps);
      const turning = !limb && i - turned < fps * 0.4;
      let [control, x, y] = [0, touch[1][i - 1] ?? 0, touch[2][i - 1] ?? 0];
      if (turning || !moves) from = null;
      if (turning) {
        const rim = (view.centerRadius + view.wheelRadius) / 2;
        [control, x, y] = [CONTROLS.indexOf('lean'), -Math.sin(tilt) * rim, -Math.cos(tilt) * rim];
      } else if (moves) {
        from ||= hips(i);
        const [hipX, hipY] = hips(i);
        const drag = bodyPixels(hipX - from[0], from[1] - hipY);
        [control, x, y] = [CONTROLS.indexOf('body'), drag.x, drag.y];
      }
      if (limb) control = CONTROLS.indexOf(limb);
      else if (control) [x, y] = [500 + x / view.width * 1000, 500 + y / view.padHeight * 1000];
      [control, x, y, asked[i] ? frames[i][2] : NO_LEAN].forEach((v, j) => touch[j].push(v));
    }
    return touch;
  }

  // Nobody is touching the controls, and no limb is on anything
  function clearTape() {
    state.lean = null;
    Object.assign(state.input, freshTouch());
    for (const k of LIMB_KEYS) Object.assign(state.limbs[k], { holdId: null, turn: null, poise: null, pullStrain: 0, drain: 0 });
    state.dials = null;
    state.effortRate = 0;
  }

  // Puts the limbs on their holds as at frame i
  function tapeGrips(i, seconds) {
    const { on } = show.tape;
    for (const k of LIMB_KEYS) {
      const limb = state.limbs[k];
      const at = on[k][i];
      const id = at ? at.hold.id : null;
      if (seconds > 0 && id !== limb.holdId) {
        if (limb.holdId !== null) spawnChalk(limb.x, limb.y, 7);
        if (at) spawnChalk(at.spot.x, at.spot.y, 11);
      }
      limb.holdId = id;
      limb.turn = null;
      if (at) Object.assign(limb, { ...at.spot, seat: at.seat, onFloor: false });
    }
  }

  // The controls, as the finger had them at frame i, `part` of the way to the next. If it is only a guess, the finger on a
  // limb's card goes as the limb does
  function tapeTouch(i, seconds, part) {
    const { fps, frames, left, lands, guessed } = show.tape;
    const touch = show.tape.touch.at(i, part);
    const inp = state.input;
    const free = LIMB_KEYS.filter((k) => state.limbs[k].holdId === null && !state.limbs[k].onFloor);
    const soon = (k) => (lands[k][i] === null ? Infinity : lands[k][i] - i);
    const key = LIMB_KEYS.find((k) => k === touch?.control);
    const clipT = inp.clipT;
    Object.assign(inp, freshTouch());
    state.lean = show.tape.touch.lean(i, part);
    const { anchors } = getBodyAnchors(state.pelvisX, state.pelvisY, state.tilt);
    for (const k of LIMB_KEYS) {
      const limb = state.limbs[k];
      const hang = hangSpot(k, anchors[k]);
      limb.poise = free.includes(k) && k !== key && !state.isOnFloor && dist(limb.x, limb.y, hang.x, hang.y) > 0.12
        ? { x: limb.x - anchors[k].x, y: limb.y - anchors[k].y } : null;
    }
    if (touch) {
      const { control, startX, startY, x, y, drag, from } = touch;
      Object.assign(inp, { mode: key ? 'arming' : control, limbKey: key || null, startPx: startX, startPy: startY, px: x, py: y });
      if (control === 'lean' && i >= drag) inp.wheelAt = Math.atan2(y - view.centerY, x - view.centerX);
      if (drag === Infinity && !guessed && control !== 'body') inp.tapped = clamp((i + part - from) / fps / TAP_SHOWN, 0, 1);
    }
    // Until it is off its hold, the finger is only on its card
    if (!key || !free.includes(key) || (!guessed && i < touch.drag)) return;
    const { x, y } = state.limbs[key];
    const from = frames[left[key][i]];
    const j = LIMB_KEYS.indexOf(key);
    const [fromX, fromY] = [from[3 + j * 2] / 100, from[4 + j * 2] / 100];
    const next = handFull(key) || soon(key) === Infinity ? null : show.tape.on[key][lands[key][i]];
    const away = next ? dist(x, y, next.spot.x, next.spot.y) : Infinity;
    const drag = view.joystickRadius / (LIMB_META[key].fullReach * 2.2);
    const far = Math.max(1, dist(x, y, fromX, fromY) * drag / view.joystickRadius);
    const [cardX, cardY] = [view.width * (key[0] === 'L' ? 0.25 : 0.75), view.padTop + view.padHeight * (key[1] === 'H' ? 0.25 : 0.75)];
    Object.assign(inp, {
      mode: 'aiming', limbKey: key, aimMoved: true,
      aimStartX: fromX, aimStartY: fromY, aimTargetX: x, aimTargetY: y, fingerX: x, fingerY: y,
      hoveredHold: away <= CONFIG.holdSnapRadius ? next.hold : null,
      nearHold: away > CONFIG.holdSnapRadius && away <= CONFIG.holdSightRadius ? next.hold : null,
      atWaist: waistAt(key, x, y)?.kind ?? null,
      ...(guessed ? { originPx: cardX, originPy: cardY, px: cardX + (x - fromX) * drag / far, py: cardY - (y - fromY) * drag / far }
        : { originPx: inp.startPx, originPy: inp.startPy }),
    });
    const clipping = state.rope.tied && state.rope.carry === key &&
      clippable().map(clipPoint).some((c) => dist(x, y, c.x, c.y) <= CONFIG.clipReach);
    inp.clipT = clipping ? Math.min(1, clipT + seconds / CONFIG.clipTime) : 0;
  }

  // How hard it is, by the same rules as when you climb. `felt`: the tension of each limb in the recording
  function tapeEffort(i, seconds, felt) {
    const { tape } = show;
    const hands = handsOn();
    const onWall = !state.isOnFloor && (hands > 0 || state.pelvisY > 0.90);
    syncGrips();
    leaveMarks();
    const evaluation = evaluatePose(state.pelvisX, state.pelvisY, state.tilt, state.limbs, onWall);
    // Far more at ease than these holds allow: they were hanging on the rope
    const taut = state.rope.tied && Math.max(...felt) < 0.16 && Math.max(...Object.values(evaluation.tensions)) > Math.max(...felt) + 0.2;
    const loaded = onWall && !taut;
    syncDials(state, evaluation, loaded, seconds);
    syncAdvice(evaluation, loaded, seconds);

    const { anchors } = getBodyAnchors(state.pelvisX, state.pelvisY, state.tilt);
    const feet = ['LF', 'RF'].filter((k) => state.limbs[k].holdId !== null || state.limbs[k].onFloor).length;
    const legsOnly = onLegsOnly() && !taut;
    const legDrain = legsOnly ? noHandDrain() : 0;
    for (const k of LIMB_KEYS) {
      const limb = state.limbs[k];
      const d = dist(anchors[k].x, anchors[k].y, limb.x, limb.y);
      limb.pullStrain = limb.holdId === null ? 0 : stretchOf(k, d, (LIMB_META[k].isArm ? hands : feet) <= 1).strain;
      limb.tension = lerp(limb.tension, taut ? 0 : evaluation.tensions[k], Math.min(1, seconds * 10));
      if (taut) {
        limb.drain = 0;
        limb.fatigue = Math.max(0, limb.fatigue - CONFIG.holdRecoveryRate * seconds);
      } else tireLimb(k, seconds, evaluation, onWall, legsOnly, legDrain);
      limb.fatigue = Math.min(0.95, limb.fatigue); // the rests are not in the recording, so nothing slips here
      if (limb.holdId !== null) state.maxHeight = Math.max(state.maxHeight, limb.y);
    }

    state.effort = tape.effort[i] ?? 0;
    state.effortRate = loaded && i >= tape.start && i < tape.top ? evaluation.coreDrain : 0;
    if (tape.launch && !state.started && i >= tape.start) cheerStart();
    state.started = i >= tape.start;
    if (state.top || i < tape.top) return;
    state.top = state.done = { time: tape.time, effort: tape.total };
    const hand = state.limbs[state.limbs.LH.y > state.limbs.RH.y ? 'LH' : 'RH'];
    spawnFloater(hand.x, hand.y + 0.18, 'FINISH!', '#f43f5e');
    showBanner(T`TOPPED: ${Number.isFinite(tape.total) ? timeAndEffort(state.top) : `${tape.time.toFixed(1)}s`}`);
  }

  // Sweat and chalk are not recorded: they follow from where the hands were and how hard they worked
  function showSweat(seconds, audible) {
    const bag = chalkBag();
    for (const k of ['LH', 'RH']) {
      const limb = state.limbs[k];
      if (limb.holdId !== null) wearHand(limb, seconds);
      else if (state.cord?.key !== k && state.rope.carry !== k && dist(limb.x, limb.y, bag.x, bag.y) <= BAG_REACH &&
        chalkHand(limb, seconds) && audible) chalkPuff(bag);
    }
  }

  // Where the other climber is from the middle of what you see, in screens: to the side, and in all
  function guestAway({ pelvisX, pelvisY } = guest.state) {
    const wide = view.width / view.scale;
    const aside = pelvisX - state.camX - wide / 2;
    return [aside / wide, Math.hypot(aside, pelvisY - state.camBottom - view.wallHeightPx / view.scale / 2) / wide];
  }

  // For gymbot.js: the body of the other climber, and how they walk to a climb and away from it. The rest is the playback's
  const guestBody = {
    get here() { return guest !== null; },
    get far() { return guestAway()[1]; },
    farFrom: (x) => guestAway({ pelvisX: x, pelvisY: 0.72 })[1],
    run: (f) => asGuest(f),
    // They come in at x, or from off screen if you would see them appear. `across`: through your view, on their way to x
    enter(x, across) {
      const [left, right] = viewEdges();
      const at = across ? (x > (left + right) / 2 ? left - OUT_OF_VIEW : right + OUT_OF_VIEW) : inView(x) ? wayOut(x > state.pelvisX ? 1 : -1, left - OUT_OF_VIEW, right + OUT_OF_VIEW) : x;
      const out = at > (left + right) / 2 ? 1 : -1; // their partner a little further out
      guest = { state: null, show: { tape: null }, belays: new Set(), rope: false, ropeShow: 0, aside: 0, push: 0, spot: null };
      asGuest(() => {
        state = Object.assign(freshState(at), { back: 1, belayer: { x: at + out, here: true } });
        updateIK();
      });
    },
    leave() {
      if (!guest) return;
      guestBody.release();
      guest = null;
    },
    // Their next climb (unroll in climbs.js), with its belays, which from now on they have. false if you have one
    take(climb) {
      const at = climb.gear.flatMap(([, g]) => [g.hooked, g.cord?.slice(1), ...(g.up || [])]).filter(Boolean);
      const belays = level.belays.filter((b) => at.some(([x, y]) => dist(b.x, b.y, x, y) < 0.05));
      if (belays.some((b) => [state.hooked, state.cord?.index].includes(level.belays.indexOf(b)))) return false;
      guest.belays = new Set(belays);
      guest.resting = false;
      guest.spot = null;
      guest.state.reels = {};
      for (const b of belays) { // the cords come from where they are
        const i = level.belays.indexOf(b);
        if (state.reels[i]) guest.state.reels[i] = { ...state.reels[i], up: false };
      }
      asGuest(() => {
        startGo();
        dryHand(state.limbs.LH);
        dryHand(state.limbs.RH);
        show = { tape: readTape(climb, false), rope: climb.rope };
        const bel = state.belayer;
        state.side = bel.x < state.pelvisX ? -1 : 1;
        Object.assign(bel, { side: state.side, walks: false, spot: null, notice: null, speed: 0 });
      });
      return true;
    },
    // Done with the belays. Their cords go on from where they are
    release() {
      window.ChalkAudio?.far?.stopLowering();
      if (!guest) return;
      guest.rope = false;
      for (const b of guest.belays) {
        const i = level.belays.indexOf(b);
        for (const { reels } of show ? [state, show.state] : [state]) {
          delete reels[i];
          if (guest.state.reels[i]) reels[i] = { ...guest.state.reels[i], up: false };
        }
      }
      guest.belays.clear();
    },
    // Along the mat, a step back from the wall until they are there, side by side with their partner, who then takes their
    // place. They wait for the cord to come down or the rope to be out. Inside run()
    walkIn(dt, first, ahead) {
      const coming = Math.abs(first[0] - state.pelvisX) > 0.6;
      const there = stroll(first[0], dt, coming ? 1 : 0, CONFIG.belayerSpeed);
      const beside = clamp(state.pelvisX + state.side, bounds.left + 0.4, bounds.right - 0.53);
      const ready = coming ? walkYou(beside, dt, CONFIG.belayerSpeed * 1.2) : show.rope ? walkYou(first[11], dt, CONFIG.belayerSpeed) : stepAside(dt, ahead);
      if (there && ready) guest.rope = show.rope;
      showTick(dt);
      return there && ready && !Object.keys(state.reels).length && (!show.rope || guest.ropeShow === 1);
    },
    walkOut(dt) {
      if (state.hooked !== null) state.reels[state.hooked] = { ...harness(), up: false };
      for (const reel of Object.values(state.reels)) reel.up = false; // ready for the next one
      Object.assign(state, { hooked: null, cord: null });
      sounds()?.stopLowering();
      guest.rope = false; // they put it away, with the quickdraws
      const back = stroll(state.pelvisX, dt, 1);
      showTick(dt);
      if (!back || Object.keys(state.reels).length || guest.ropeShow) return false;
      Object.assign(state, { rope: freshRope(), placed: [], clipped: [], draws: { LH: false, RH: false } });
      return true;
    },
    // Both past the same side of what you see
    get outOfSight() {
      const [left, right] = viewEdges();
      const xs = [guest.state.pelvisX, guest.state.belayer.x + guest.aside];
      return Math.max(...xs) <= left - OUT_OF_VIEW + 0.02 || Math.min(...xs) >= right + OUT_OF_VIEW - 0.02;
    },
    // The two of them walk out of your view, by the side they are closest to
    walkOff(dt) {
      const [left, right] = viewEdges();
      guest.exit ??= guest.state.pelvisX > (left + right) / 2 ? 1 : -1;
      const out = wayOut(guest.exit, left - OUT_OF_VIEW, right + OUT_OF_VIEW);
      asGuest(() => {
        stroll(out, dt, 1, CONFIG.belayerSpeed);
        walkYou(out + (out < left ? -0.3 : 0.3), dt, CONFIG.belayerSpeed * 1.2);
        showTick(dt);
      });
    },
    stand(dt) {
      guest.exit = null;
      guest.resting = true;
      asGuest(() => {
        guest.spot = clearOfYou(guest.spot ?? state.pelvisX);
        stroll(guest.spot, dt, 1, CONFIG.belayerStroll);
        showTick(dt);
      });
    },
  };

  function frame(ts) {
    requestAnimationFrame(frame); // first, so an error in one frame does not stop the game
    if (!lastTime) lastTime = ts;
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastTime) / 1000));
    lastTime = ts;

    if (show) window.ChalkClimbs.play(guideIsOpen() ? 0 : dt);
    else if (!editing && !guideIsOpen()) {
      if (trip) tripStep(dt);
      else updatePhysicsAndEnergy(dt);
      if (coach) coach.tick(dt);
      else window.ChalkClimbs.record(dt);
    }
    if (!editing) standTick(guideIsOpen() ? 0 : dt);
    if (!guideIsOpen()) {
      const mate = guest?.state.belayer;
      if (mate) mate.x -= guest.aside;
      const was = mate?.x;
      window.ChalkGymBot?.tick(dt);
      if (guest) {
        if (guest.state.belayer === mate) stepOver(dt, was);
        guest.state.belayer.x += guest.aside;
      }
    }
    if (guest && !guideIsOpen()) {
      guest.ropeShow = clamp(guest.ropeShow + (guest.rope ? 2 : -2) * dt, 0, 1);
      asGuest(() => standTick(dt));
    }
    if (guest) window.ChalkAudio?.putFar(...guestAway());
    marksSaved += dt;
    if (marksSaved > 10) {
      marksSaved = 0;
      saveMarks();
    }
    if (!window.ChalkHeadless) render(); // the bot plays without a screen
    updateHUD();
    updateHeartbeat();
  }

  // Where the climber starts, shown while editing
  function drawSpawn() {
    const x = worldToScreenX(level.spawn.x);
    const y = worldToScreenY(0);
    ctx.save();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - 34);
    ctx.lineTo(x + 40, y - 27);
    ctx.lineTo(x, y - 20);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Changes the scale while the wall point under (px, py) stays put
  function scaleTo(scale, px, py) {
    const wx = state.camX + px / view.scale;
    const wy = state.camBottom + (view.wallHeightPx - py) / view.scale;
    view.scale = scale;
    state.camX = wx - px / view.scale;
    state.camBottom = wy - (view.wallHeightPx - py) / view.scale;
  }
  // The editor keeps its own zoom
  function zoomTo(next, px, py) {
    zoom = clamp(next, 0.3, 2.5);
    scaleTo(baseScale * zoom, px, py);
  }
  // Moves the view by so many pixels, never off the wall. Down to 1.2 m below the mat line, so the
  // route labels on the mat (at about -0.14 m) can be read: the mat is painted to the bottom of the
  // screen, so there is no void below it, and the climber standing on the mat stays in view
  function panView(dxPx, dyPx) {
    const w = view.width / view.scale;
    state.camX = clamp(state.camX - dxPx / view.scale, bounds.left - w, bounds.right);
    state.camBottom = clamp(state.camBottom + dyPx / view.scale, -1.2, bounds.top);
  }

  // What a lesson may see and do
  const lessonAccess = {
    view,
    get state() { return state; },
    // The finger travel (px) that moves the hips by (x, y) metres on the screen's axes
    bodyPixels,
    // A lesson on the wall of the gym. You start with nothing on you, and both walk to your places
    join(teacher, x, partner, rope, name) {
      window.ChalkClimbs.stop();
      window.ChalkClimbs.end(null); // nothing from before the lesson goes on after it
      test = null;
      endOverlayEl.classList.add('hidden');
      const far = view.width / view.scale / 2 + OUT_OF_VIEW;
      if (!state.belayer.here) state.belayer = { x: wayOut(1, state.pelvisX - far, state.pelvisX + far), here: true };
      setOff(x, { name, rope, partner });
      coach = teacher;
    },
    get walking() { return trip !== null; },
    get watching() { return show !== null; },
    // You stay where you are, and the game goes on as always
    leave(text) {
      coach = null;
      if (state.isOnFloor) trip = null; // else it still has to bring you down
      state.say = text ? { text, life: 4, urgent: false } : null;
      state.lookX = null;
      if (state.belayer.demo) state.belayer.demo = { fall: 0 }; // they were showing something up there
      if (state.isOnFloor) startGo(); // the score of the lesson is not one to save
      showBanner('');
      endOverlayEl.classList.add('hidden');
    },
    belayAt: (x, y) => level.belays.findIndex((b) => dist(b.x, b.y, x, y) < 0.01),
    boltAt: (x, y) => level.bolts.findIndex((b) => dist(b.x, b.y, x, y) < 0.01),
    anchorAt: (x, y) => level.anchors.findIndex((a) => dist(a.x, a.y, x, y) < 0.01),
    // Your partner shows these poses, from the one they are in. What is left of a climb up is finished first
    demo(poses) {
      const bel = state.belayer;
      const left = bel.demo ? bel.demo.poses.slice(bel.demo.at).filter((pose) => pose.once) : [];
      bel.demo = { poses: [...left, ...poses], at: 0, stayed: 0, moving: bel.demo?.moving || null };
    },
    // They let go and wait on the mat
    demoEnd() { state.belayer.demo = { fall: 0 }; },
    // Keeps both of you in view
    lookBetween() { state.lookX = (state.pelvisX + state.belayer.x) / 2; },
    snapshot: () => structuredClone(state),
    restore(saved) {
      const partner = state.belayer; // they stay where they have walked to
      state = structuredClone(saved);
      state.belayer = partner;
    },
    toScreen: (x, y) => ({ x: worldToScreenX(x), y: worldToScreenY(y) }),
    holdAt: (x, y) => HOLDS.find((h) => dist(h.x, h.y, x, y) < 0.01)?.id,
    harness: () => harness(),
    chalkBag: () => chalkBag(),
    cordEnd: (i) => cordEnd(i),
    ropeEnd: () => ropeEnd(),
    holster: (key) => holster(key),
    bolt: (i) => level.bolts[i],
    draw: (i) => drawMiddle(i),
    clipSpot: (i) => clipPoint(i),
    anchorSpot: (i) => clipPoint(ANCHOR + i),
    travel: (key) => LIMB_META[key].fullReach * 2.2, // metres the finger's full swing covers
  };

  window.ChalkGame = {
    // For the menu of the light board: shows the lights it put on
    relight,
    practice: lessonAccess,
    guest: guestBody,
    get level() { return level; },
    canvas,
    paletteFor,
    get scale() { return view.scale; },
    zoomBy(factor, px = view.width / 2, py = view.wallHeightPx / 2) { zoomTo(zoom * factor, px, py); },
    setLevel(next) {
      guestBody.leave(); // the wall they are on is going
      level = next;
      applyLevel();
      placeSwing();
    },
    select(index) { selected = index; },
    get x() { return state.pelvisX; },
    // Where you are going, or are
    get bound() { return trip ? trip.x : state.pelvisX; },
    // Quick travel: you walk to x, and your partner with you if they hold your rope
    walkTo(x, name) {
      window.ChalkClimbs.stop();
      window.ChalkClimbs.end(null);
      test = null;
      endOverlayEl.classList.add('hidden');
      showBanner('');
      const rope = ropeWanted(x);
      const { belayer, pelvisX } = state;
      const side = belayer.x < pelvisX ? -1 : 1;
      setOff(x, { name, rope, partner: rope && belayer.here ? clamp(x + side, bounds.left + 0.4, bounds.right - 0.53) : null, hasty: true });
    },
    // Stand on the mat at x, there and then: when the wall itself changes, and for the bot
    travel(x) {
      window.ChalkClimbs.stop();
      trip = null;
      test = null;
      endOverlayEl.classList.add('hidden');
      showBanner('');
      level = { ...level, rope: ropeWanted(x) };
      resetGame(x);
    },
    selectFixture(fixture) { picked = fixture; },
    selectGroup(list) { group = list; },
    setBox(b) { box = b; },
    setPivot(p) { pivot = p; },
    pivotArm: PIVOT_ARM,
    // Where the editor is looking, to come back to it
    get look() { return { x: state.camX, y: state.camBottom, zoom }; },
    lookAt(to) {
      if (![to.x, to.y, to.zoom].every(Number.isFinite)) return;
      zoomTo(to.zoom, 0, 0);
      state.camX = to.x;
      state.camBottom = to.y;
      panView(0, 0); // keeps it on the wall
    },
    // What part of the wall is on screen
    get seen() {
      return { left: state.camX, right: state.camX + view.width / view.scale, bottom: state.camBottom, top: state.camBottom + view.wallHeightPx / view.scale };
    },
    // What a recording keeps of this instant; null when it would prove nothing
    sample() {
      if (editing || test || state.fell) return null;
      const spot = (p) => [p.x, p.y];
      const clip = (i) => (i >= ANCHOR ? [...spot(level.anchors[i - ANCHOR]), 1] : [...spot(level.bolts[i]), 0]);
      return {
        started: state.started,
        sent: state.sent,
        leftover: state.leftover,
        // Standing on the mat with nothing in hand, on you or on the wall
        idle: state.isOnFloor && state.hooked === null && !state.cord && !state.rope.tied && !state.rope.carry &&
          !state.draws.LH && !state.draws.RH && !gearOnWall(),
        rope: level.rope,
        touch: touchNow(),
        frame: [
          state.pelvisX, state.pelvisY, state.tilt,
          ...LIMB_KEYS.flatMap((k) => spot(state.limbs[k])),
          state.belayer.x,
          ...LIMB_KEYS.map((k) => state.limbs[k].tension),
        ].map((v) => Math.round(v * 100)),
        gear: {
          hooked: level.belays[state.hooked] ? spot(level.belays[state.hooked]) : null,
          cord: state.cord && level.belays[state.cord.index]
            ? [state.cord.key, ...spot(level.belays[state.cord.index])] : null,
          tied: state.rope.tied,
          carry: state.rope.carry,
          placed: state.placed.map((i) => spot(level.bolts[i])),
          clipped: state.clipped.map(clip),
          draws: [state.draws.LH, state.draws.RH],
          low: state.mode === 'lowering',
          ...(cordsUp().length ? { up: cordsUp().map((i) => spot(level.belays[i])) } : {}),
        },
      };
    },
    // Playback: your partner takes the wall while you watch, and all is put back afterwards.
    // `climb` has its frames on this wall, in centimetres, its gear, and where its finish is. They come in from off screen, or from where they stand
    watch(rope, climb) {
      const first = climb.frames[0].map((v) => v / 100);
      stopLooking();
      if (test) placeClimber(state.pelvisX, 0); // from wherever you were dropped, down to the mat
      const you = state;
      stripWall(); // so you come back to a clean wall
      unlockRope(); // it may have been held tight by a quickdraw
      show = { state, level, banner: bannerText, over: !endOverlayEl.classList.contains('hidden') };
      level = { ...show.level, rope };
      const x = first[0];
      const width = view.width / view.scale;
      // You watch from the side you are on, and they come from the other
      const side = (rope ? first[11] < x : you.pelvisX < x - 0.05) ? -1 : 1;
      const outside = wayOut(-side, Math.min(you.camX, x - width / 2) - OUT_OF_VIEW, Math.max(you.camX, x - width / 2) + width + OUT_OF_VIEW);
      resetGame(you.belayer.here ? you.belayer.x : outside);
      if (you.belayer.here && you.belayer.figure) Object.assign(state, copyFigure(you.belayer.figure));
      dryHand(state.limbs.LH); // not as the last playback left them
      dryHand(state.limbs.RH);
      Object.assign(state, {
        back: 1, hushed: true, side, lookX: x, camX: you.camX, camBottom: you.camBottom,
        belayer: { x: you.pelvisX, here: true, figure: copyFigure(you, 0) }, // the same body steps back from the wall
      });
      show.tape = readTape(climb);
    },
    // Your partner walks to the start of the climb and you out of the way. True once both are there
    walkIn(dt, first, ahead) {
      const there = stroll(first[0], dt, 0);
      const clear = level.rope ? walkYou(first[11], dt) : stepAside(dt, ahead);
      showTick(dt);
      if (!there || !clear) return false;
      state.lookX = null; // from here on the camera follows the climb
      return true;
    },
    // Your partner walks off, or back to their place by the rope, and you to where you were. True once done
    walkOut(dt) {
      const { state: you, level: yours } = show;
      Object.assign(state, {
        hushed: true, lookX: you.pelvisX, hooked: null, cord: null, rope: freshRope(),
        placed: [], clipped: [], draws: { LH: false, RH: false },
      });
      const stays = (yours.rope || coach) && you.belayer.here; // in a lesson they wait by you
      const far = view.width / view.scale / 2 + OUT_OF_VIEW;
      const outside = wayOut(state.pelvisX >= you.pelvisX ? 1 : -1, you.pelvisX - far, you.pelvisX + far);
      const gone = stroll(stays ? you.belayer.x : outside, dt, 1);
      state.belayer.home = true;
      const home = walkYou(you.pelvisX, dt) && state.belayer.figure.back === 0;
      showTick(dt);
      if (!gone || !home || Math.abs(state.camX - cameraTargetX()) > 0.02) return false;
      Object.assign(you, { camX: state.camX, camBottom: state.camBottom });
      if (stays) you.belayer.figure = copyFigure(state, 1);
      else you.belayer.here = false;
      return true;
    },
    // The climber of a playback as a frame, in metres...
    posture: () => [
      state.pelvisX, state.pelvisY, state.tilt,
      ...LIMB_KEYS.flatMap((k) => [state.limbs[k].x, state.limbs[k].y]),
      state.belayer.x,
      ...LIMB_KEYS.map((k) => state.limbs[k].tension || 0),
    ],
    // ...and the same one standing on the mat right below
    standing() {
      const x = state.pelvisX;
      const rest = { LH: [-0.34, 0.7], RH: [0.34, 0.7], LF: [-0.14, 0], RF: [0.14, 0] };
      return [x, 0.72, 0, ...LIMB_KEYS.flatMap((k) => [x + rest[k][0], rest[k][1]]), state.belayer.x, 0, 0, 0, 0];
    },
    unwatch() {
      if (!show) return;
      const back = show;
      show = null;
      window.ChalkAudio?.stopLowering();
      state = back.state;
      if (state.mode === 'lowering') window.ChalkAudio?.playLowering();
      level = back.level;
      showBanner(back.banner);
      endOverlayEl.classList.toggle('hidden', !back.over);
      endOverlayEl.classList.toggle('died', back.over && state.mode === 'fallen' && state.deadly);
    },
    // One moment of a recorded climb, in wall metres. `i`: its frame, and `part` of the way to the next, or null on the way to the climb or from it
    pose(frame, gear, dt, audible, ahead, seconds, i, part = 0) {
      const [px, py, tilt] = frame;
      const before = { hooked: state.hooked, cord: state.cord, placed: state.placed.length, clipped: state.clipped.length, draws: { ...state.draws } };
      Object.assign(state, { pelvisX: px, pelvisY: py, desiredPelvisX: px, desiredPelvisY: py, tilt });
      LIMB_KEYS.forEach((k, j) => {
        const limb = state.limbs[k];
        limb.x = frame[3 + j * 2];
        limb.y = frame[4 + j * 2];
        if (i === null) limb.tension = frame[12 + j];
        limb.onFloor = !LIMB_META[k].isArm && limb.y <= 0.02;
        limb.step = null; // the walk in is over
      });
      if (i === null) clearTape();
      else tapeGrips(i, seconds);
      state.isOnFloor = state.limbs.LF.onFloor && state.limbs.RF.onFloor && LIMB_KEYS.every((k) => state.limbs[k].holdId === null);
      if (!level.rope && ahead) stepAside(dt, ahead);
      if (gear) {
        // The gear was saved by where it is, so find it again on this wall
        const find = (items, p) => items.findIndex((b) => Math.hypot(b.x - p[0], b.y - p[1]) < 0.05);
        const belay = gear.hooked ? find(level.belays, gear.hooked) : -1;
        const cord = gear.cord && LIMB_KEYS.includes(gear.cord[0]) ? find(level.belays, gear.cord.slice(1)) : -1;
        state.hooked = belay < 0 ? null : belay;
        state.cord = cord < 0 ? null : { key: gear.cord[0], index: cord };
        state.rope.tied = Boolean(gear.tied);
        state.rope.carry = LIMB_KEYS.includes(gear.carry) ? gear.carry : null;
        state.placed = gear.placed.map((p) => find(level.bolts, p)).filter((i) => i >= 0);
        state.clipped = gear.clipped
          .map((p) => ({ i: find(p[2] ? level.anchors : level.bolts, p), add: p[2] ? ANCHOR : 0 }))
          .filter((c) => c.i >= 0)
          .map((c) => c.i + c.add);
        state.draws = { LH: Boolean(gear.draws?.[0]), RH: Boolean(gear.draws?.[1]) };
        // What was let go: gone from the hand, but neither on a bolt nor back on the waist
        for (const k of ['LH', 'RH']) {
          const home = holster(k);
          if (audible && before.draws[k] && !state.draws[k] && state.placed.length <= before.placed &&
              dist(state.limbs[k].x, state.limbs[k].y, home.x, home.y) > CONFIG.holsterRadius + 0.1) dropDraw(k);
        }
        const up = gear.up.map((p) => find(level.belays, p));
        if (!level.rope) level.belays.forEach((b, i) => {
          if (state.reels[i]) state.reels[i].up = up.includes(i);
          else if (up.includes(i)) {
            const { x, y } = before.cord?.index === i ? state.limbs[before.cord.key] : cordRest(b);
            state.reels[i] = { x, y, up: true };
          }
        });
      }
      if (level.rope) {
        // Until the first clip you stand where the recording's belayer did. From then on you walk as in normal
        // play: in older recordings they followed the climber all along the wall
        const bel = state.belayer;
        bel.walks = Boolean(gear && (bel.walks || state.clipped.length));
        if (bel.walks) walkBelayer(seconds);
        else Object.assign(bel, { x: frame[11], side: frame[11] < px ? -1 : 1, spot: null, notice: null, speed: 0 });
      }
      state.hushed = !audible;
      state.effortSince += dt;
      if (i !== null) {
        tapeTouch(i, seconds, part);
        tapeEffort(i, seconds, frame.slice(12));
      }
      if (audible) showSounds(before, gear?.low);
      else sounds()?.stopLowering();
      showSweat(seconds, audible);
      showTick(dt);
    },
    // Test the wall. A climber left there while editing carries on; otherwise one is dropped mid-view.
    startTest() {
      editing = false;
      selected = -1;
      if (test) {
        view.scale = baseScale;
        regrip();
        return;
      }
      const x = state.camX + view.width / view.scale / 2;
      const y = state.camBottom + view.wallHeightPx / view.scale / 2;
      view.scale = baseScale;
      test = { x, y, real: false };
      placeClimber(x, y);
    },
    restart,
    setReal(on) { if (test) test.real = on; },
    get testing() { return test !== null; },
    setEditing(on) {
      window.ChalkAudio?.stopLowering();
      selected = -1;
      endOverlayEl.classList.add('hidden');
      stopLooking();
      trip = null;
      editing = on;
      state.knot = null;
      if (on) showBanner('');
      if (on) zoomTo(zoom, view.width / 2, view.wallHeightPx / 2);
      else view.scale = baseScale;
      // From a test, the climber stays on the wall as a reference while you edit
      if (on && test) {
        state.input.mode = 'idle';
        state.input.pointerId = null;
        state.input.limbKey = null;
        state.input.hoveredHold = null;
        return;
      }
      test = null;
      resetGame();
    },
    // Screen point (canvas px) to wall metres; null below the wall view
    toWorld(px, py) {
      if (py > view.wallHeightPx) return null;
      return { x: state.camX + px / view.scale, y: state.camBottom + (view.wallHeightPx - py) / view.scale };
    },
    pan: panView,
  };

  // Boot
  window.addEventListener('resize', resize);
  resetGame();
  resize();
  updateIK();
  requestAnimationFrame(frame);
})();
