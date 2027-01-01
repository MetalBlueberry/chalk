/* Chalk — interactive lessons. Your partner asks for one thing at a time and lights up what to use: on a map of the gym,
 * where you both walk to, or on a practice wall. The game itself is the same as anywhere: you tire, slip and fall. The lesson only watches
 * for the moment each step waits for. Nothing done here is saved or recorded.
 */
(function (global) {
  'use strict';

  const game = global.ChalkGame;
  const practice = game.practice;
  const $ = (id) => document.getElementById(id);
  const KEY = 'chalk.tutorial';

  const read = () => {
    try { return JSON.parse(localStorage.getItem(KEY)); } catch (_) { return null; }
  };
  const write = (value) => {
    try {
      if (value) localStorage.setItem(KEY, JSON.stringify(value));
      else localStorage.removeItem(KEY);
    } catch (_) { /* private browsing: it will be offered again */ }
  };

  // ---------------------------------------------------------------------------
  // Lesson 1: the basics, on the auto belay of First Steps
  // ---------------------------------------------------------------------------
  const NAME = { LH: 'LEFT HAND', RH: 'RIGHT HAND', LF: 'LEFT FOOT', RF: 'RIGHT FOOT' };
  const take = (limb) => `Drag ${NAME[limb]} to the middle button`;
  const on = (s, limb, at) => s.limbs[limb].holdId !== null && s.limbs[limb].holdId === practice.holdAt(at.x, at.y);
  const reaching = (s, limb) => s.input.mode === 'aiming' && s.input.limbKey === limb;

  // A step that puts one limb on one hold
  const place = (limb, at, first, then) => ({
    use: limb,
    say: (s) => (reaching(s, limb) ? then : `${first} ${take(limb)}.`),
    goal: () => at,
    done: (s) => on(s, limb, at),
  });

  // The holds of First Steps it uses. `shift` is how far along the wall the map is
  const basics = (shift) => {
    const at = (x, y) => ({ x: x + shift, y });
    const HOLD = {
      LH: at(1.1, 1.58), RH: at(1.78, 1.62), LF: at(1.16, 0.3), RF: at(1.76, 0.38),
      LH2: at(1.46, 1.78), RH2: at(1.98, 1.98), LF2: at(1.46, 0.66), RF2: at(1.88, 0.94),
      top: at(1.5, 3.6),
    };
    const cord = practice.belayAt(1.75 + shift, 4.15);
    const clipped = (s) => s.hooked === cord;
    // `safe`: you have to be clipped in. `wall`: it goes on from the step before, so on the mat you start the climb again
    const climb = (step) => ({ ...step, safe: clipped, wall: true });
    return [
      {
        use: 'RH',
        say: (s) => {
          if (clipped(s)) return 'Clipped in! Lift your finger.';
          if (s.cord) return 'Got it. Now bring it to your waist.';
          return reaching(s, 'RH') ? 'Slide your finger until your hand is on the yellow clip.'
            : `Safety first: we clip you to the belay. ${take('RH')}.`;
        },
        goal: (s) => (s.cord ? practice.harness() : practice.cordEnd(cord)),
        done: clipped,
      },
      { ...climb(place('LH', HOLD.LH, 'Now climb.', 'Slide to the ringed hold and lift your finger to grab it.')), wall: false },
      climb(place('RH', HOLD.RH, 'Other hand.', 'Onto the ringed hold, then lift.')),
      climb(place('LF', HOLD.LF, 'Feet matter most.', 'Step on the ringed hold.')),
      climb(place('RF', HOLD.RF, 'And the other foot.', 'Step on the ringed hold.')),
      climb({
        use: 'body',
        say: (s) => (s.input.mode === 'body' ? 'Push up… higher… then lift your finger.'
          : 'Your legs do the work. Drag the middle button up to stand up.'),
        goal: () => null,
        lift: 1.02, // where the hips should end up
        done: (s) => s.pelvisY >= 0.92,
      }),
      climb(place('LH', HOLD.LH2, 'Keep going up: a hand first.', 'Onto the ringed hold.')),
      climb(place('LF', HOLD.LF2, 'Now bring your feet up.', 'Step on the ringed hold.')),
      climb(place('RF', HOLD.RF2, 'Both of them.', 'Step on the ringed hold.')),
      climb({
        use: 'body',
        say: (s) => (s.input.mode === 'body' ? 'Higher… then lift your finger.' : 'And stand up again: drag the middle button up.'),
        goal: () => null,
        lift: 1.25,
        done: (s) => s.pelvisY >= 1.12,
      }),
      climb(place('RH', HOLD.RH2, 'Now you reach further.', 'Onto the ringed hold.')),
      climb({
        use: 'RH',
        enter: (s) => { Object.assign(s.limbs.RH, { chalk: 0, sweat: 0.6 }); },
        say: (s) => (reaching(s, 'RH') ? 'Slide down to the white bag and keep your finger still.'
          : `Sweaty hand! Chalk up before it slips. ${take('RH')}.`),
        goal: () => practice.chalkBag(),
        done: (s) => s.limbs.RH.sweat === 0,
      }),
      {
        use: '*',
        safe: clipped,
        top: true,
        say: (s) => (s.done ? 'You got it!' : 'Your turn: climb to the hold marked FINISH your own way. Feet first, then stand up, then reach.'),
        goal: () => HOLD.top,
        done: (s) => Boolean(s.done),
      },
      {
        use: 'JUMP!',
        say: (s) => (s.mode === 'lowering' ? 'The belay lets you down gently.'
          : 'You topped it! On a belay you just jump: tap the yellow JUMP! button.'),
        done: (s) => s.mode === 'playing' && s.limbs.LF.onFloor && s.limbs.RF.onFloor,
      },
      {
        use: 'RH',
        say: (s) => {
          if (s.cord) return 'Unclipped. Take the clip back to the yellow ring and lift.';
          if (s.hooked === null) return 'Put away. Lift your finger.';
          return reaching(s, 'RH') ? 'Hold your hand at your waist for a second.'
            : `Last bit: unclip. ${take('RH')}.`;
        },
        goal: (s) => (s.cord ? practice.cordEnd(cord) : practice.harness()),
        done: (s) => s.hooked === null && !s.cord,
      },
      { say: () => 'That is the basics. Well done! More help is under the ? button.', last: true },
    ];
  };

  // ---------------------------------------------------------------------------
  // Lesson 4: on the rope. The right hand does the gear, the left one holds on.
  // ---------------------------------------------------------------------------
  // A wall tall enough to climb on your own, rest, and be lowered in stages
  const ROPE_WALL = {
    version: 1,
    spawn: { x: 0 },
    rope: true,
    holds: [
      [-0.2, 0.32], [0.22, 0.42], [-0.22, 0.85], [0.22, 1.1], [-0.3, 1.45], [0.3, 1.55], [-0.2, 1.9], [0.3, 2.15],
      [-0.25, 2.45], [0.28, 2.75], [-0.2, 3.0],
    ].map(([x, y], i) => ({ x, y, color: 'yellow', shape: i % 3 }))
      .concat({ x: -0.15, y: 3.3, color: 'red', shape: 1, type: 'finish' }),
    belays: [],
    bolts: [{ x: 0.05, y: 1.68 }, { x: 0.05, y: 2.65 }],
    anchors: [{ x: 0.15, y: 3.55 }],
    labels: [{ x: 0.6, y: -0.14, text: 'Practice' }], // also leaves your partner room on the right
  };

  const TOP = 1000; // how the anchor is numbered among the things the rope is clipped into
  const locked = (s) => s.rope.length !== null;
  const onMat = (s) => s.limbs.LF.onFloor && s.limbs.RF.onFloor;
  const shout = (call, say, done) => ({ use: call, say: () => say, done });

  // Take a quickdraw back off bolt `i` and hang it on your harness, all in one move
  const collect = (i, first) => ({
    use: 'RH',
    say: (s) => {
      if (s.draws.RH) return 'Got it. Now down to your side and hold, to hang it on your harness.';
      if (!s.placed.includes(i)) return 'Stowed. Lift your finger.';
      return reaching(s, 'RH') ? 'Keep your finger still on the quickdraw until it comes off.' : `${first} ${take('RH')}.`;
    },
    goal: (s) => (s.draws.RH ? practice.holster('RH') : practice.draw(i)),
    done: (s) => !s.placed.includes(i) && !s.draws.RH,
  });

  const ROPE = [
    {
      use: 'RH',
      say: (s) => {
        if (s.rope.carry) return 'You have the rope. Bring it to your waist to tie in.';
        return reaching(s, 'RH') ? 'Slide your hand onto the rope end I am holding.'
          : `On the rope I belay you. First you tie in. ${take('RH')}.`;
      },
      goal: (s) => (s.rope.carry ? practice.harness() : practice.ropeEnd()),
      done: (s) => Boolean(s.knot) || s.rope.tied,
    },
    {
      say: () => 'Draw a figure 8 in one stroke, big and upright. Follow the dotted line.',
      failed: (s) => (s.rope.tied ? !s.rope.secure : !s.knot),
      done: (s) => s.rope.tied && s.rope.secure,
    },
    {
      use: 'RH',
      say: (s) => {
        if (s.clipped.length) return 'Clipped! Lift your finger.';
        if (s.rope.carry) return 'Up to the quickdraw, and keep the rope there until it clips.';
        if (s.placed.length) return 'Quickdraw on. Now down to your waist and hold, to take the rope.';
        if (s.draws.RH) return 'Slide up to the bolt in the ring.';
        return reaching(s, 'RH') ? 'Down to your side, and hold until you have a quickdraw.'
          : `Good knot! Now protect the wall: a quickdraw on the first bolt. ${take('RH')}.`;
      },
      goal: (s) => {
        if (s.rope.carry) return practice.clipSpot(0);
        if (s.placed.length) return practice.harness();
        return s.draws.RH ? practice.bolt(0) : practice.holster('RH');
      },
      done: (s) => s.clipped.includes(0),
    },
    {
      use: '*',
      say: (s) => {
        if (s.clipped.includes(1)) return 'Clipped!';
        if (s.placed.includes(1)) return 'Now take the rope at your waist and clip it into that quickdraw.';
        if (s.draws.LH || s.draws.RH) return 'Hang it on the bolt in the ring.';
        return 'Your turn: climb your own way. Move hands and feet, drag the middle button up, then hang a quickdraw on the next bolt.';
      },
      goal: (s) => (s.placed.includes(1) ? practice.clipSpot(1) : practice.bolt(1)),
      done: (s) => s.clipped.includes(1),
    },
    shout('TAKE!', 'Well protected. Need a rest? Tap TAKE! and I hold you tight.', locked),
    {
      // Try it: every limb is free while the rope has you
      use: ['SLACK!', 'LH', 'RH', 'LF', 'RF', 'body'],
      say: (s) => (s.limbs.LH.holdId === null && s.limbs.RH.holdId === null
        ? 'See? The rope has you. Shake out, then grab a hold again.'
        : 'The rope holds you: let go and move your arms around. When you are ready, tap SLACK!'),
      done: (s) => !locked(s),
    },
    {
      use: '*',
      say: (s) => (s.clipped.includes(TOP) ? 'Anchor clipped!'
        : 'Climb to the top and clip your rope into the anchor. TAKE! and SLACK! whenever you like.'),
      goal: () => practice.anchorSpot(0),
      done: (s) => s.clipped.includes(TOP),
    },
    shout('TAKE!', 'Route done! To come down, tap TAKE! first.', locked),
    {
      use: ['LOWER ME!', 'STOP!'],
      say: (s) => (s.rope.lowering ? 'Tap STOP! when you are next to the quickdraw in the ring.'
        : 'Time to come down and collect the gear. Tap LOWER ME!, then STOP! at the quickdraw.'),
      goal: () => practice.draw(1),
      failed: (s) => s.wasLowered && s.pelvisY < 1.6,
      done: (s) => s.wasLowered && !s.rope.lowering && s.pelvisY >= 1.6 && s.pelvisY <= 2.45,
    },
    collect(1, 'Collect this one.'),
    shout('LOWER ME!', 'Now all the way down: LOWER ME!', (s) => !locked(s) && onMat(s)),
    collect(0, 'The first one you can reach from the mat.'),
    {
      use: 'RH',
      say: (s) => {
        if (!s.rope.tied) return 'Untied. Lift your finger.';
        return reaching(s, 'RH') ? 'Hold your hand at your waist until the knot is undone.'
          : `Last thing: untie. ${take('RH')}.`;
      },
      goal: () => practice.harness(),
      done: (s) => !s.rope.tied,
    },
    { say: () => 'That is rope climbing. Well done! CLEAN IT! asks me to take down anything left on the wall.', last: true },
  ];

  // ---------------------------------------------------------------------------
  // Lesson 3: swapping, posing and moving the body, on a low boulder: no rope
  // ---------------------------------------------------------------------------
  const HANDS = [-2.4, -1.6, -0.8, 0].map((x) => ({ x, y: 1.44 }));
  const FEET = [-2.5, -1.5, -0.5, -0.05].map((x) => ({ x, y: 0.24 }));
  const MOVE_WALL = {
    version: 1,
    spawn: { x: -1.9 },
    holds: [
      ...HANDS.map((at, i) => ({ ...at, color: 'teal', shape: i % 3 })),
      ...FEET.map((at, i) => ({ ...at, color: 'yellow', shape: i % 3 })),
    ],
    belays: [],
    labels: [{ x: 0.6, y: -0.14, text: 'Practice' }],
  };

  // Nobody has to do the traverse exactly as told: getting as far as a step asks, or further, is enough
  const reached = (s, limb, at) => s.limbs[limb].holdId !== null && s.limbs[limb].x >= at.x - 0.15;
  const handAt = (s, at) => reached(s, 'LH', at) || reached(s, 'RH', at);
  const footAt = (s, at) => reached(s, 'LF', at) || reached(s, 'RF', at);

  // A hand or foot onto a hold; the other one there will do
  const hand = (limb, at, first) => ({ ...place(limb, at, first, 'Onto the ringed hold, then lift.'), done: (s) => handAt(s, at) });
  const foot = (limb, at, first) => ({ ...place(limb, at, first, 'Step on the ringed hold.'), done: (s) => footAt(s, at) });

  // Stretch a hand towards a hold too far to take, and leave it there. Holding it already is fine too
  const aim = (at, first) => ({
    use: 'RH',
    say: (s) => (reaching(s, 'RH') ? 'Stretch towards the ring and lift your finger. The arm stays aimed there.'
      : `${first} ${take('RH')}.`),
    goal: () => at,
    done: (s) => handAt(s, at) || (Boolean(s.limbs.RH.poise) && s.limbs.RH.poise.x > 0.45),
  });

  // Move your body until the aimed hand catches its hold
  const catchIt = (at, hips, say) => ({
    ...move(say, 0.9, at, (s) => handAt(s, at)),
    hips: { x: hips, y: 0.9 },
  });

  // Drag the body until `done`
  const move = (say, lift, goal, done) => ({
    use: 'body',
    say: (s) => (s.input.mode === 'body' ? 'Keep going… then lift your finger.' : say),
    goal: () => goal,
    lift,
    done,
  });

  // Shift the hips along the traverse
  const shift = (x, say) => ({
    ...move(say, 0.9, null, (s) => s.pelvisX >= x - 0.14),
    hips: { x, y: 0.9 },
  });
  const swap = (limb, other, at, say) => ({
    use: limb,
    say: (s) => (reaching(s, limb) ? 'Right onto the same hold, then lift.' : `${say} ${take(limb)}.`),
    goal: () => at,
    // Nothing to swap once the other one has gone on to the next hold
    done: (s) => reached(s, limb, at) || reached(s, other, { x: at.x + 0.45 }),
  });

  const MOVES = [
    // Posing first, standing on the mat
    {
      use: 'RH',
      say: (s) => (reaching(s, 'RH') ? 'Leave it in mid air, in the ring, and lift your finger.'
        : `First, posing: a hand stays where you leave it, even in mid air. ${take('RH')}.`),
      goal: () => ({ x: -1.25, y: 1.25 }),
      done: (s) => Boolean(s.limbs.RH.poise) || handAt(s, HANDS[0]),
    },
    {
      use: 'RH',
      tap: true,
      say: () => 'It stays posed. It does not tire, but it does not rest either. To let it hang and rest, tap its card: STOP POSE.',
      done: (s) => !s.limbs.RH.poise,
    },
    // Then onto the wall
    hand('LH', HANDS[0], 'You will use that on the wall. Climb on.'),
    hand('RH', HANDS[1], 'Other hand.'),
    foot('LF', FEET[0], 'Now your feet.'),
    foot('RF', FEET[1], 'And the other foot.'),
    move('Stand up a little: drag the middle button up.', 0.9, null, (s) => s.pelvisY >= 0.85),
    {
      use: 'LH',
      tap: true,
      say: () => 'Tired arm? A quick tap on its card lets go of the hold, and it hangs and rests. Try it with your left hand.',
      done: (s) => s.limbs.LH.holdId === null && !s.limbs.LH.poise,
    },
    {
      ...hand('LH', HANDS[0], 'Good. Careful: with nothing else holding you, a tap drops you. Now put it back.'),
      done: (s) => s.limbs.LH.holdId !== null, // the other hand is on already
    },
    {
      ...swap('LH', 'RH', HANDS[1], 'A traverse. Try reaching the next hold with your right hand: too far! So swap: left hand onto the right one.'),
      goal: (s) => (reaching(s, 'RH') ? HANDS[2] : HANDS[1]),
    },
    aim(HANDS[2], 'Now your right hand is free. Aim it at the next hold, even though you cannot reach:'),
    catchIt(HANDS[2], -1.5, 'Now drag the middle button to the right. Your foot lets go, and your aimed hand grabs when you lift your finger.'),
    {
      ...swap('LF', 'RF', FEET[1], 'Got it! Now your feet. Swap: left foot onto the right one.'),
      goal: () => FEET[1],
    },
    shift(-1.1, 'Get your hips over: drag the middle button to the right.'),
    foot('RF', FEET[2], 'Right foot onto the next hold.'),
    swap('LH', 'RH', HANDS[2], 'Again, on your own. Swap hands:'),
    aim(HANDS[3], 'Aim your right hand at the last hold.'),
    catchIt(HANDS[3], -0.76, 'And move your body until it catches.'),
    swap('LF', 'RF', FEET[2], 'Swap your feet.'),
    foot('RF', FEET[3], 'And bring your right foot in.'),
    {
      ...move('Traverse done! Straight arms save strength: drag the middle button down, between your hands, and hang low.', 0.66, null, (s) => {
        const shoulder = s.body.anchors.LH;
        return Math.hypot(s.limbs.LH.x - shoulder.x, s.limbs.LH.y - shoulder.y) >= 0.42;
      }),
      hips: { x: -0.4, y: 0.66 },
    },
    {
      ...move('Pulling your body away lets limbs go. Drag the middle button far up, until a foot comes off.', 1.45, null,
        (s) => s.limbs.LF.holdId === null || s.limbs.RF.holdId === null),
    },
    {
      ...move('Your last foot holds on harder, and so does your last hand. Pull further up to peel the foot.', 1.8, null,
        (s) => s.limbs.LF.holdId === null && s.limbs.RF.holdId === null),
    },
    { say: () => 'That is it: swap, pose, and let your body do the reaching. Posing works with a quickdraw or the rope in your hand too.', last: true },
  ];

  // ---------------------------------------------------------------------------
  // Lesson 2: good and bad positions, and what each kind of hold asks for. The wall has two sections with the same holds:
  // yours, and your partner's, who shows every step on it
  // ---------------------------------------------------------------------------
  const GRIP = {
    left: { x: -0.3, y: 1.94, color: 'yellow' },
    right: { x: 0.3, y: 1.94, color: 'yellow' },
    lowLeft: { x: -0.28, y: 1.42, color: 'yellow' },
    lowRight: { x: 0.28, y: 1.42, color: 'yellow' },
    lfoot: { x: -0.22, y: 0.35, color: 'yellow' },
    rfoot: { x: 0.22, y: 0.35, color: 'yellow' },
    sidepull: { x: 0.42, y: 1.68, color: 'teal', kind: 'edge', dir: 270 },
    twoway: { x: 0.56, y: 1.32, color: 'teal', kind: 'edge', dir: 90, both: true },
    sloper: { x: -0.6, y: 1.72, color: 'orange', sloper: true },
    chip: { x: 0, y: 0.68, color: 'white', kind: 'chip' },
    jughead: { x: 0, y: 2.18, color: 'green', big: true },
  };
  const NEXT_TO_YOU = 1.7;
  const beside = (at) => ({ ...at, x: Math.round((at.x + NEXT_TO_YOU) * 100) / 100 });

  // Above both sections, a bit of everything with room around it, to climb on at the end
  const ABOVE = [
    { color: 'yellow' }, { color: 'teal', kind: 'edge', dir: 0 }, { color: 'orange', sloper: true }, { color: 'green', big: true },
    { color: 'teal', kind: 'edge', dir: 90 }, { color: 'yellow' }, { color: 'white', kind: 'chip' }, { color: 'teal', kind: 'edge', dir: 270 },
  ];
  const above = [2.6, 3.02, 3.44].flatMap((y, row) => [0, 1, 2, 3, 4, 5].map((col) => ({
    x: Math.round((-0.7 + col * 0.6 + (row % 2) * 0.3) * 100) / 100, y, shape: (row + col) % 3, ...ABOVE[(row * 3 + col) % ABOVE.length],
  })));
  const taught = Object.values(GRIP).map((g, i) => ({ shape: i % 3, ...g }));
  const GYM_WALL = {
    version: 1,
    spawn: { x: 0 },
    holds: [...taught, ...taught.map(beside), ...above],
    belays: [],
    labels: [], // the sign would be behind what your partner says
  };

  // What your partner shows: a pose is where the hips are, seen from the middle of the section, and what each limb is on.
  // Both hands on the high jugs and both feet on, but for what `limbs` says; `null` hangs free
  const pose = (x, y, limbs = {}, hold = 1.6) => ({
    hips: [x + NEXT_TO_YOU, y],
    hold,
    ...Object.fromEntries(Object.entries({ LH: GRIP.left, RH: GRIP.right, LF: GRIP.lfoot, RF: GRIP.rfoot, ...limbs })
      .map(([k, at]) => [k, at && beside(at)])),
  });
  const lip = (turn) => ({ ...GRIP.twoway, turn }); // which side of the two-way edge: 270 is the right one
  const CLIMB_ON = [
    pose(0, 0.85, { LH: GRIP.lowLeft, RH: GRIP.lowRight }, 0.3),
    pose(0, 1.05, { LH: GRIP.lowLeft, RH: GRIP.lowRight }, 0.3),
  ].map((step) => ({ ...step, once: true }));

  // Every step starts from both hands on, so that Next at any moment never leaves your partner without a hand on the wall.
  // Nothing to get right and nobody moves you: watch it, try it for as long as you like, then Next
  const tryIt = (text, rings, demo) => ({ use: '*', manual: true, say: () => text, goal: () => rings, done: () => false, demo });

  const BALANCE = [
    tryIt('Climb on next to me, both hands on the ringed holds. JUMP! brings you down. Then press Next.',
      [GRIP.left, GRIP.right], [...CLIMB_ON, pose(0, 1.05)]),
    tryIt('*green* recovers, *yellow* holds, *orange* tires, *red* slips soon. See how my arm changes.', [], [
      pose(0, 1.05),
      pose(0, 0.95, { LH: null }),
      pose(0, 0.95, { LH: null, RF: null }),
      pose(0.3, 1.12, { LH: null, RF: null }),
    ]),
    tryIt('Hips over my feet, my arm rests. Hips to the side, it pays.', [], [
      pose(0, 1.05, {}, 0.3),
      pose(0, 1.05, { LH: null }),
      pose(0.3, 1.05, { LH: null }, 2),
    ]),
    tryIt('One foot off, and both arms work harder.', [], [
      pose(0, 1.05),
      pose(0, 1.0, { RF: null }, 2),
    ]),
    tryIt('This edge has its lip on the right. Lean left and the line goes green. Hang straight and it gets worse.', [GRIP.sidepull], [
      pose(-0.1, 1.05, { RH: GRIP.sidepull }, 0.3),
      pose(-0.2, 1.05, { LH: null, RH: GRIP.sidepull }, 2.2),
      pose(0.2, 1.0, { LH: null, RH: GRIP.sidepull }, 2.2),
    ]),
    tryIt('A lip on both sides: hold the right one and lean left, or the left one and lean right.', [GRIP.twoway], [
      pose(0, 1.0, { RH: lip(270) }, 0.3),
      pose(-0.1, 0.9, { LH: null, RH: lip(270) }, 2.2),
      pose(0, 1.0, { RH: lip(90) }, 0.3),
      pose(0.2, 1.05, { LH: null, RH: lip(90) }, 2.2),
    ]),
    tryIt('A jug, then a sloper: smooth, nothing to hook, twice as hard for a hand.', [GRIP.sloper], [
      pose(-0.05, 1.05, {}, 0.3),
      pose(-0.05, 1.05, { RH: null }, 2),
      pose(-0.05, 1.05, {}, 0.3),
      pose(-0.05, 1.05, { LH: GRIP.sloper }, 0.3),
      pose(-0.2, 1.05, { LH: GRIP.sloper, RH: null }, 2.2),
    ]),
    tryIt('The tiny white chip is only for feet.', [GRIP.chip], [
      pose(0, 1.05),
      pose(0, 1.1, { RF: GRIP.chip }, 2),
    ]),
    tryIt('A big hold has room for both hands.', [GRIP.jughead], [
      pose(0, 1.05),
      pose(0, 1.2, { LH: GRIP.jughead, RH: GRIP.jughead }, 2),
    ]),
    { use: '*', last: true, say: () => 'Your turn: climb around and try every hold. Finish when you like.', enter: () => practice.demoEnd() },
  ];

  const LESSONS = {
    basics: { steps: basics, map: 'first-steps', partner: 1.0, button: 'lessonBasicsBtn', title: '1 · Basics on a belay' },
    balance: { steps: BALANCE, wall: GYM_WALL, partner: NEXT_TO_YOU, button: 'lessonBalanceBtn', title: '2 · Balance and holds' },
    moves: { steps: MOVES, wall: MOVE_WALL, partner: -0.9, follow: true, button: 'lessonMovesBtn', title: '3 · Advanced moves' },
    rope: { steps: ROPE, wall: ROPE_WALL, partner: 1.0, button: 'lessonRopeBtn', title: '4 · Rope climbing' },
  };

  // The ? button calls for attention after a lesson, until you press it
  const nudge = () => $('guideBtn').classList.toggle('nudge', Boolean(read()?.nudge));

  // ---------------------------------------------------------------------------
  // Running a lesson
  // ---------------------------------------------------------------------------
  let run = null; // { steps, index, checkpoint, wrong, sorry, fell, from, at }. at: where its map is, if it is one of the gym

  function speak(text) {
    const s = practice.state;
    if (s.say?.text !== text) s.say = { text, life: Infinity, urgent: false };
  }

  function enter(index) {
    const s = practice.state;
    run.index = index;
    run.wrong = 0;
    run.fell = false;
    const step = run.steps[index];
    s.wasLowered = false;
    step.enter?.(s);
    if (step.demo) practice.demo(step.demo);
    $('coachRetryBtn').classList.toggle('hidden', Boolean(run.at || step.manual || step.last));
    run.checkpoint = practice.snapshot();
    $('coachExitBtn').textContent = step.last ? 'Finish ✓' : `Exit lesson · ${index + 1}/${run.steps.length - 1}`;
    $('coachExitBtn').classList.toggle('done', Boolean(step.last));
    $('coachNextBtn').classList.toggle('hidden', !step.manual);
    if (step.last) {
      write({ ...read(), [run.id]: true, nudge: true });
      nudge();
    }
  }

  // Back to where this step began, rested: a tired start would only make you slip again
  function again() {
    practice.restore(run.checkpoint);
    for (const limb of Object.values(practice.state.limbs)) limb.fatigue = 0;
    run.fell = false;
  }

  // In the gym nobody puts you back where a step began: you climb up again. Says whether another step has its turn
  const AWAY = 1; // m past the ends of the map: you have left
  function gymTick(s, step, free) {
    if (s.mode !== 'playing') return false;
    if (s.isOnFloor && (s.pelvisX < run.at.left - AWAY || s.pelvisX > run.at.right + AWAY)) {
      end('OK, let’s leave it here. The lessons are under the ? button.');
      return true;
    }
    if (!free || s.hurt > 0) return false;
    const top = run.steps.findIndex((t) => t.top);
    let to = -1;
    if (s.done && run.index < top) to = top; // up there before you were told
    else if (s.isOnFloor && !s.done && step.safe && !step.safe(s)) to = 0;
    else if (s.isOnFloor && step.wall) to = run.steps.findLastIndex((t, i) => i < run.index && !t.wall);
    if (to < 0) return false;
    enter(to);
    if (to > 0 && to !== top) Object.assign(run, { wrong: 2.5, sorry: 'Back on the mat? No problem. Up you go again.' });
    return true;
  }

  const coach = {
    tick(dt) {
      let s = practice.state;
      if (practice.walking) return speak('Hi! I’m your partner. Come with me!');
      // Lowered after topping: you are on the mat and can carry on
      if (s.mode === 'down') s.mode = 'playing';
      if (run.id === 'balance') practice.lookBetween();
      if (s.rope.lowering) s.wasLowered = true;
      if (run.follow) {
        // Your partner walks along with you
        s.belayer.x += (s.pelvisX + 1 - s.belayer.x) * Math.min(1, dt * 2);
      }
      const step = run.steps[run.index];
      const free = s.input.mode === 'idle';
      const playing = s.mode === 'playing'; // not on the way down
      if (run.at && gymTick(s, step, free)) return;
      // Came off in the middle of a step that needs you where you were. Where you climb your own way, you start again
      // from the mat
      if (!run.at && step.use !== '*' && !step.last && (s.mode === 'fallen' || (s.mode === 'lowering' && !s.done))) run.fell = true;
      if (run.fell) {
        if (free && playing && s.hurt <= 0) { // once you have landed and stood up
          again();
          s = practice.state;
          run.wrong = 2.5;
          run.sorry = 'You came off. Try again.';
        }
      } else if (!step.last && free && playing && step.done(s)) {
        global.navigator.vibrate?.(30);
        enter(run.index + 1);
      } else if (free && step.failed?.(s)) {
        // Something there is no going on from, like a wrong knot: back to where this step began
        again();
        s = practice.state;
        run.wrong = 2.5;
        run.sorry = 'Not quite. Try again.';
      }
      run.wrong = Math.max(0, run.wrong - dt);
      speak(run.wrong && free ? run.sorry : run.steps[run.index].say(s));
    },

    // Over the wall: a ring on the place to go to
    drawWall(ctx) {
      if (practice.walking) return;
      const s = practice.state;
      if (run.id === 'rope') drawInReach(ctx, s);
      const r = practice.view.scale * 0.13 * (1 + 0.12 * Math.sin(s.time * 6));
      ctx.save();
      const step = run.steps[run.index];
      for (const goal of [step.goal?.(s) || []].flat()) {
        // While trying holds out, a ring goes once you are on its hold, so that it can be seen
        const id = practice.holdAt(goal.x, goal.y);
        if (step.manual && Object.values(s.limbs).some((limb) => limb.holdId === id)) continue;
        const at = practice.toScreen(goal.x, goal.y);
        for (const [color, width] of [['#0f172a', 6], ['#2dd4bf', 3]]) {
          ctx.strokeStyle = color;
          ctx.lineWidth = width;
          ctx.beginPath();
          ctx.arc(at.x, at.y, r, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.restore();
    },

    // Over the control pad: light what to use, and show the finger moving
    drawPad(ctx) {
      if (practice.walking) return;
      const s = practice.state;
      const step = run.steps[run.index];
      const { view } = practice;
      const { width, padTop, padHeight, centerX, centerY, centerRadius } = view;
      const keys = ['LH', 'RH', 'LF', 'RF'];
      const i = keys.indexOf(step.use);
      const card = i < 0 ? null : { x: (i % 2) * width / 2, y: padTop + Math.floor(i / 2) * padHeight / 2 };
      const inp = s.input;
      ctx.save();
      if (s.knot) {
        // The figure 8 to follow, with a finger going round it
        const height = padHeight * 0.27;
        const point = (t) => [centerX + Math.sin(2 * t) * height * 0.5, padTop + padHeight * 0.63 - Math.sin(t) * height];
        if (!s.knot.points.length || s.knot.pointerId === null) {
          ctx.strokeStyle = 'rgba(45, 212, 191, 0.7)';
          ctx.lineWidth = 3;
          ctx.setLineDash([6, 6]);
          ctx.beginPath();
          for (let i = 0; i <= 60; i++) ctx[i ? 'lineTo' : 'moveTo'](...point((i / 60) * Math.PI * 2));
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(...point((s.time % 2.5) / 2.5 * Math.PI * 2), 15, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
        return;
      }
      // Teal between two lines of ink, so that it shows on the wood and on the paper
      const ring = (width) => {
        for (const [color, w] of [['#0f172a', width + 4], ['#2dd4bf', width]]) {
          ctx.strokeStyle = color;
          ctx.lineWidth = w;
          ctx.stroke();
        }
      };
      // A ring round what to use
      if (inp.mode === 'idle' && card) {
        ctx.beginPath();
        ctx.roundRect(card.x + 5, card.y + 5, width / 2 - 10, padHeight / 2 - 10, 14);
        ring(3 + Math.sin(s.time * 6));
      } else if (inp.mode === 'idle' && step.use === 'body') {
        ctx.beginPath();
        ctx.arc(centerX, centerY, centerRadius + 4, 0, Math.PI * 2);
        ring(4 + Math.sin(s.time * 6) * 1.5);
      }

      // The gesture: where the finger starts and where it should end
      let from = null;
      let to = null;
      if (card && (inp.mode === 'idle' || inp.mode === 'arming')) {
        from = { x: card.x + width / 4, y: card.y + padHeight / 4 };
        to = { x: centerX, y: centerY };
      } else if (inp.mode === 'aiming' && inp.limbKey === step.use) {
        const goal = step.use !== '*' && step.goal?.(s);
        if (goal) {
          const perMetre = view.joystickRadius / practice.travel(inp.limbKey);
          from = { x: inp.originPx, y: inp.originPy };
          to = {
            x: from.x + (goal.x - inp.aimStartX) * perMetre,
            y: from.y - (goal.y - inp.aimStartY) * perMetre,
          };
        }
      } else if (step.use === 'body' && (inp.mode === 'idle' || inp.mode === 'body')) {
        const start = inp.mode === 'body' ? { x: inp.startPx, y: inp.startPy, hips: inp.startPelvisY } : { x: centerX, y: centerY, hips: s.pelvisY };
        from = start;
        const aside = step.hips ? step.hips.x - (inp.mode === 'body' ? inp.startPelvisX : s.pelvisX) : 0;
        const travel = practice.bodyPixels(aside, start.hips - step.lift);
        to = { x: start.x + travel.x, y: start.y + travel.y };
      }
      if (from && !step.tap) {
        const t = Math.min(1, ((s.time % 1.6) / 1.1));
        const eased = t * t * (3 - 2 * t);
        ctx.lineCap = 'round';
        ctx.setLineDash([6, 9]);
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(to.x, to.y);
        ring(3);
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(to.x, to.y, 12, 0, Math.PI * 2);
        ring(3);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(from.x + (to.x - from.x) * eased, from.y + (to.y - from.y) * eased, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    },
  };

  // The next thing to protect lights up once it is comfortably in reach: a bolt wanting a
  // quickdraw, or a quickdraw or anchor wanting the rope
  function drawInReach(ctx, s) {
    if (!s.rope.tied || s.rope.length !== null) return; // not on the way down
    const open = (at, i) => ({ i, at });
    const next = [0, 1].map((i) => (s.clipped.includes(i) ? null : open(s.placed.includes(i) ? practice.clipSpot(i) : practice.bolt(i), i)))
      .find(Boolean) || (s.clipped.includes(TOP) ? null : open(practice.anchorSpot(0), TOP));
    if (!next) return;
    const easy = practice.travel('LH') / 2.2 * 0.9; // the arm a little short of straight
    if (!['LH', 'RH'].some((k) => Math.hypot(s.body.anchors[k].x - next.at.x, s.body.anchors[k].y - next.at.y) <= easy)) return;
    const at = practice.toScreen(next.at.x, next.at.y);
    const r = practice.view.scale * 0.17 * (1 + 0.1 * Math.sin(s.time * 7));
    ctx.save();
    ctx.fillStyle = 'rgba(74, 222, 128, 0.3)';
    ctx.beginPath();
    ctx.arc(at.x, at.y, r, 0, Math.PI * 2);
    ctx.fill();
    for (const [color, width] of [['#0f172a', 7], ['#4ade80', 4]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    }
    ctx.font = '900 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#0f172a';
    const label = next.i !== TOP && !s.placed.includes(next.i) ? 'IN REACH: HANG IT' : 'IN REACH: CLIP IT';
    ctx.strokeText(label, at.x, at.y - r - 8);
    ctx.fillStyle = '#4ade80';
    ctx.fillText(label, at.x, at.y - r - 8);
    ctx.restore();
  }

  function begin(id) {
    if (run || global.ChalkMaps.editing !== null) return; // the editor would save the lesson's wall over your map
    const lesson = LESSONS[id];
    const at = lesson.map ? global.ChalkMaps.place(lesson.map) : null;
    if (lesson.map && !at) return;
    write({ ...read(), offered: true }); // closing the page halfway is an answer too
    run = { id, steps: at ? lesson.steps(at.shift) : lesson.steps, follow: lesson.follow, index: 0, from: game.x, at };
    document.body.classList.add('tutorial');
    $('lessonOffer').classList.add('hidden');
    $('guideOverlay').classList.add('hidden');
    $('coachExitBtn').classList.remove('hidden');
    if (at) practice.join(coach, at.start, at.start + lesson.partner);
    else practice.begin(global.ChalkLevel.parse(JSON.stringify(lesson.wall)), coach, lesson.partner);
    enter(0);
  }

  // Lesson 1 skipped, or left halfway, counts as done: it is not offered again
  const skipBasics = () => write({ ...read(), basics: true });

  // You stay where you are, or after a practice wall go back to where you were. text: what your partner says to that
  function end(text = '') {
    const { id, from, at } = run;
    if (id === 'basics') skipBasics();
    run = null;
    document.body.classList.remove('tutorial');
    $('coachExitBtn').classList.add('hidden');
    $('coachRetryBtn').classList.add('hidden');
    $('coachNextBtn').classList.add('hidden');
    if (at) return practice.leave(text);
    practice.end();
    global.ChalkMaps.back(from);
  }

  // The lessons listed in the ? screen
  function list() {
    const editing = global.ChalkMaps.editing !== null;
    $('lessonsShut').classList.toggle('hidden', !editing);
    for (const [id, lesson] of Object.entries(LESSONS)) {
      $(lesson.button).textContent = `${read()?.[id] === true ? '✓ ' : ''}${lesson.title}`;
      $(lesson.button).disabled = editing;
    }
  }

  $('coachExitBtn').addEventListener('click', () => end());
  $('coachNextBtn').addEventListener('click', () => enter(run.index + 1));
  $('coachRetryBtn').addEventListener('click', again);
  for (const [id, lesson] of Object.entries(LESSONS)) $(lesson.button).addEventListener('click', () => begin(id));
  $('lessonResetBtn').addEventListener('click', () => {
    write(null);
    list();
    nudge();
  });
  $('guideBtn').addEventListener('click', () => {
    if (read()?.nudge) write({ ...read(), nudge: false });
    nudge();
    list();
  });
  nudge();
  $('lessonStartBtn').addEventListener('click', () => begin('basics'));
  $('lessonSkipBtn').addEventListener('click', () => {
    skipBasics();
    $('lessonOffer').classList.add('hidden');
  });

  // Offered on the first visit, once the maps are there. Not over a shared map you came to see.
  const shared = /[#?&]map=/.test(global.location.hash + global.location.search);
  global.ChalkMaps.ready?.then(() => {
    if (!read() && !shared && !run) $('lessonOffer').classList.remove('hidden');
  });
})(window);
