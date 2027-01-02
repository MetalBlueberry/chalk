/* Chalk — interactive lessons. Your partner asks for one thing at a time and lights up what to use: on a map of the gym,
 * which you both walk to. The game itself is the same as anywhere: you tire, slip and fall. The lesson only watches
 * for the moment each step waits for. Nothing done here is saved or recorded.
 */
(function (global) {
  'use strict';

  const { T } = global.ChalkLang;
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
  const take = (limb) => T`Drag the ${T(NAME[limb])} card`;
  const on = (s, limb, at) => s.limbs[limb].holdId !== null && s.limbs[limb].holdId === practice.holdAt(at.x, at.y);
  const reaching = (s, limb) => s.input.mode === 'aiming' && s.input.limbKey === limb;

  // A step that puts one limb on one hold
  const place = (limb, at, first, then) => ({
    use: limb,
    say: (s) => (reaching(s, limb) ? then : `${T(first)} ${take(limb)}.`),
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
            : T`Safety first: we clip you to the belay. Touch the ${T(NAME.RH)} card anywhere and drag: your hand follows your finger.`;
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
          : T`Sweaty hand! Chalk up before it slips. ${take('RH')}.`),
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
            : T`Last bit: unclip. ${take('RH')}.`;
        },
        goal: (s) => (s.cord ? practice.cordEnd(cord) : practice.harness()),
        done: (s) => s.hooked === null && !s.cord,
      },
      { say: () => 'That is the basics. Well done! More help is under the ? button.', last: true },
    ];
  };

  // ---------------------------------------------------------------------------
  // Lesson 7: on the rope of First Steps. The right hand does the gear, the left one holds on.
  // ---------------------------------------------------------------------------
  const ANCHOR = 1000; // how the anchors are numbered among the things the rope is clipped into
  const locked = (s) => s.rope.length !== null;
  const onMat = (s) => s.limbs.LF.onFloor && s.limbs.RF.onFloor;
  const BACK_UP = 'Climb back up to where you were first.';

  const rope = (shift) => {
    const at = (x, y) => ({ x: x + shift, y });
    const [first, second] = [practice.boltAt(1.65 + shift, 1.96), practice.boltAt(1.65 + shift, 2.86)];
    const anchor = practice.anchorAt(1.7 + shift, 3.9);
    const top = ANCHOR + anchor;
    const gear = [first, second, top]; // what the rope goes through, in order
    const tied = (s) => s.rope.tied && s.rope.secure;
    // Past the quickdraw in the ring on the way down: your partner can take it down too
    const LOW = 1.75;
    const shout = (call, say, done) => ({ use: call, say: () => say, done });
    const take_ = (say) => ({ use: 'TAKE!', safe: tied, say: (s) => (onMat(s) ? BACK_UP : say), done: locked });

    // Take a quickdraw back off bolt `i` and hang it on your harness, all in one move
    const collect = (i, text) => ({
      use: ['RH', 'LOWER ME!', 'CLEAN IT!'],
      say: (s) => {
        if (s.draws.RH) return 'Got it. Now down to your side and hold, to hang it on your harness.';
        if (!s.placed.includes(i)) return 'Stowed. Lift your finger.';
        if (reaching(s, 'RH')) return 'Keep your finger still on the quickdraw until it comes off.';
        if (i === second && onMat(s)) return 'You went past it. Tap CLEAN IT! and I take the gear down for you.';
        if (i === second && s.pelvisY < LOW) return 'Too low for this one. LOWER ME! down to the mat.';
        return `${T(text)} ${take('RH')}.`;
      },
      goal: (s) => (s.draws.RH ? practice.holster('RH') : practice.draw(i)),
      done: (s) => !s.placed.includes(i) && !s.draws.RH,
    });

    const steps = [
      {
        use: 'RH',
        say: (s) => {
          if (s.rope.carry) return 'You have the rope. Bring it to your waist to tie in.';
          return reaching(s, 'RH') ? 'Slide your hand onto the rope end I am holding.'
            : T`On the rope I belay you. First you tie in. ${take('RH')}.`;
        },
        goal: (s) => (s.rope.carry ? practice.harness() : practice.ropeEnd()),
        done: (s) => Boolean(s.knot) || s.rope.tied,
      },
      {
        say: () => 'Draw a figure 8 in one stroke, big and upright. Follow the dotted line.',
        failed: (s) => (s.rope.tied ? !s.rope.secure : !s.knot),
        done: tied,
      },
      { ...place('LH', at(1.1, 1.58), 'Good knot! Climb on: the first bolt is a bit high.', 'Onto the ringed hold, then lift.'), safe: tied },
      { ...place('LF', at(1.16, 0.3), 'Now your feet.', 'Step on the ringed hold.'), safe: tied, wall: true },
      { ...place('RF', at(1.76, 0.38), 'And the other foot.', 'Step on the ringed hold.'), safe: tied, wall: true },
      {
        use: 'body',
        safe: tied,
        wall: true,
        say: (s) => (s.input.mode === 'body' ? 'Higher… then lift your finger.' : 'Stand up: drag the middle button up.'),
        goal: () => null,
        lift: 1.02,
        done: (s) => s.pelvisY >= 0.92,
      },
      {
        use: 'RH',
        safe: tied,
        wall: true,
        say: (s) => {
          if (s.clipped.length) return 'Clipped! Lift your finger.';
          if (s.rope.carry) return 'Up to the quickdraw, and keep the rope there until it clips.';
          if (s.placed.includes(first)) return 'Quickdraw on. Now down to your waist and hold, to take the rope.';
          if (s.draws.RH) return 'Slide up to the bolt in the ring.';
          return reaching(s, 'RH') ? 'Down to your side, and hold until you have a quickdraw.'
            : T`Now protect the wall: a quickdraw on the first bolt. ${take('RH')}.`;
        },
        goal: (s) => {
          if (s.rope.carry) return practice.clipSpot(first);
          if (s.placed.includes(first)) return practice.harness();
          return s.draws.RH ? practice.bolt(first) : practice.holster('RH');
        },
        done: (s) => s.clipped.includes(first),
      },
      {
        use: '*',
        safe: tied,
        say: (s) => {
          if (s.clipped.includes(second)) return 'Clipped!';
          if (locked(s)) return 'I have you! Grab a hold again and tap SLACK!, or come down with LOWER ME!';
          if (s.placed.includes(second)) return 'Now take the rope at your waist and clip it into that quickdraw.';
          if (s.draws.LH || s.draws.RH) return 'Hang it on the bolt in the ring.';
          return 'Your turn: climb your own way. Move hands and feet, drag the middle button up, then hang a quickdraw on the next bolt.';
        },
        goal: (s) => (s.placed.includes(second) ? practice.clipSpot(second) : practice.bolt(second)),
        done: (s) => s.clipped.includes(second),
      },
      take_('Well protected. Need a rest? Tap TAKE! and I hold you tight.'),
      {
        // Try it: every limb is free while the rope has you
        use: ['SLACK!', 'LH', 'RH', 'LF', 'RF', 'body'],
        safe: tied,
        say: (s) => (s.limbs.LH.holdId === null && s.limbs.RH.holdId === null
          ? 'See? The rope has you. Shake out, then grab a hold again.'
          : 'The rope holds you: let go and move your arms around. When you are ready, tap SLACK!'),
        done: (s) => !locked(s),
      },
      {
        use: '*',
        safe: tied,
        top: true,
        say: (s) => (s.clipped.includes(top) ? 'Anchor clipped!'
          : 'Climb to the top and clip your rope into the anchor. TAKE! and SLACK! whenever you like.'),
        goal: () => practice.anchorSpot(anchor),
        done: (s) => s.clipped.includes(top),
      },
      { ...shout('TAKE!', 'Route done! To come down, tap TAKE! first.', (s) => locked(s) || onMat(s)) },
      {
        use: ['LOWER ME!', 'STOP!'],
        say: (s) => (s.rope.lowering ? 'Tap STOP! when you are next to the quickdraw in the ring.'
          : 'Time to come down and collect the gear. Tap LOWER ME!, then STOP! at the quickdraw.'),
        goal: () => practice.draw(second),
        done: (s) => onMat(s) || (s.wasLowered && !s.rope.lowering && s.pelvisY <= 2.66),
      },
      collect(second, 'Collect this one.'),
      shout('LOWER ME!', 'Now all the way down: LOWER ME!', (s) => !locked(s) && onMat(s)),
      collect(first, 'The first one you can reach from the mat, right below it.'),
      {
        use: 'RH',
        say: (s) => {
          if (!s.rope.tied) return 'Untied. Lift your finger.';
          return reaching(s, 'RH') ? 'Hold your hand at your waist until the knot is undone.'
            : T`Last thing: untie. ${take('RH')}.`;
        },
        goal: () => practice.harness(),
        done: (s) => !s.rope.tied,
      },
      { say: () => 'That is rope climbing. Well done! CLEAN IT! asks me to take down anything left on the wall.', last: true },
    ];
    return Object.assign(steps, { gear });
  };

  // ---------------------------------------------------------------------------
  // Lessons 3 to 6: on the boulders
  // ---------------------------------------------------------------------------
  // Every step but the first goes on from the one before: back on the mat, you start the boulder again
  // from (x), and a fall may leave you too far away to reach it
  const onWall = (x, steps) => steps.map((step, i) => {
    if (step.last) return step;
    if (i) return { wall: true, ...step };
    const away = (s) => s.isOnFloor && Math.abs(s.pelvisX - x) > 0.5;
    return {
      ...step,
      say: (s) => (away(s) ? 'Walk back to the start: drag the middle button.' : step.say(s)),
      goal: (s) => (away(s) ? null : step.goal(s)),
    };
  });
  const holds = (s, at, ...limbs) => limbs.some((k) => on(s, k, at));
  const climbOn = (limb, at, first) => place(limb, at, first, limb[1] === 'H' ? 'Onto the ringed hold, then lift.' : 'Step on the ringed hold.');

  // Drag the hips to (x, y)
  const hipsTo = (at, say, done) => ({
    use: 'body',
    say: (s) => (s.input.mode === 'body' ? 'Keep going… then lift your finger.' : say),
    goal: () => null,
    hips: at,
    lift: at.y,
    done,
  });
  // One hand or foot onto the hold the other one is on, which lets go
  const swap = (limb, at, first) => place(limb, at, first, 'Right onto the same hold, then lift.');

  // Leave a limb in the air where it will meet its hold once the hips are at `hips`
  const aim = (limb, hold, hips, first) => {
    const spot = (s) => ({ x: hold.x - hips.x + s.pelvisX, y: hold.y - hips.y + s.pelvisY });
    return {
      use: limb,
      say: (s) => (reaching(s, limb) ? 'Leave it in mid air, in the ring, and lift your finger. It stays posed there.' : `${T(first)} ${take(limb)}.`),
      goal: spot,
      done: (s) => on(s, limb, hold) || (Boolean(s.limbs[limb].poise) && Math.hypot(s.limbs[limb].x - spot(s).x, s.limbs[limb].y - spot(s).y) < 0.14),
    };
  };

  // Lesson 3: what makes a boulder count
  const boulder = (shift) => {
    const at = (x, y) => ({ x: x + shift, y });
    const [left, right, top] = [at(8.02, 1.68), at(8.52, 1.35), at(8.27, 3.05)];
    return [
      climbOn('LH', left, 'A boulder has no rope, so its rules are strict. The tape marks the start: a hand on each taped hold.'),
      { ...climbOn('RH', right, 'The other hand on the other tape.'), wall: true },
      { ...climbOn('LF', at(8.02, 0.35), 'Now your feet.'), wall: true },
      {
        ...climbOn('RF', at(8.52, 0.68), 'Your climb starts when both feet are off the mat with your hands on the tape.'),
        wall: true,
        done: (s) => Boolean(s.launch),
      },
      {
        use: '*',
        say: (s) => {
          if (s.boulderTop) return 'That counts!';
          if (s.top) return 'You did not start from the tape, so this top does not count. Jump down and start again.';
          if (!s.launch) return 'Start again: both hands on the tape, then both feet off the mat.';
          return holds(s, top, 'LH', 'RH') ? 'One hand is not enough: bring the other one to the same hold.'
            : 'You heard it: the clock runs. Climb up to FINISH. It only counts with BOTH hands on it.';
        },
        goal: (s) => (s.launch ? top : [left, right]),
        done: (s) => Boolean(s.boulderTop),
      },
      {
        use: 'JUMP!',
        say: () => 'Topped! It counts once you are back on the mat. Tap JUMP! On higher boulders, climb down until you see that button.',
        done: (s) => s.mode === 'playing' && onMat(s),
      },
      { say: () => 'Sent! Both hands on the tape, feet off, both hands on the finish, and back on the mat.', last: true },
    ];
  };

  // Lesson 4: the start of The Cave, where nothing goes on without a swap
  const swapping = (shift) => {
    const at = (x, y) => ({ x: x + shift, y });
    const [one, two, three, four] = [at(1, 0.96), at(1.72, 1.09), at(2.35, 1.83), at(2.79, 1.89)];
    const [low, far, next] = [at(1.41, 0.34), at(2.24, 0.5), at(3.17, 0.92)];
    const along = (x, y, say) => hipsTo(at(x, y), say, (s) => s.pelvisX >= x + shift - 0.1);
    return onWall(at(1.36, 0).x, [
      climbOn('LH', one, 'This one goes sideways. Start on the tape.'),
      climbOn('RH', two, 'The other hand on the other tape.'),
      climbOn('LF', low, 'Left foot on.'),
      along(1.7, 0.78, 'Hips to the right: drag the middle button.'),
      climbOn('RF', far, 'Right foot on the far one.'),
      swap('LH', two, 'The next hold is too far while your left hand stays back there. So swap: left hand onto the hold of the right one.'),
      hipsTo(at(1.85, 1.1), 'See? It took its place, and your right hand is free. Push up and to the right.', (s) => s.pelvisY >= 1),
      climbOn('RH', three, 'Now it reaches.'),
      hipsTo(at(2.25, 1.2), 'Read first, then be quick: hips under that hand, swap hands again, and right hand on to the next. Now the hips. A foot may come off: that is fine.', (s) => s.pelvisX >= 2.12 + shift),
      swap('LH', three, 'Swap hands again.'),
      climbOn('RH', four, 'And on with the right.'),
      swap('LF', far, 'Feet swap the same way: left foot onto the hold of the right one.'),
      climbOn('RF', next, 'And the right one goes on.'),
      { last: true, use: '*', say: () => 'That is swapping. Climb on to the top if you dare, or JUMP! down. Finish when you like.' },
    ]);
  };

  // Lesson 5: the swing of Pendulum
  const swinging = (shift) => {
    const at = (x, y) => ({ x: x + shift, y });
    const [chip, high, big] = [at(0.72, 1.06), at(0.78, 1.82), at(1.36, 2.22)];
    const landing = at(2.72, 1.68);
    const across = at(1.9, 1.85); // a bit further than the posed foot needs
    return onWall(at(0.44, 0).x, [
      climbOn('LH', at(0.25, 1.1), 'Here your feet have to let go. Start on the tape.'),
      climbOn('RH', at(0.62, 1.27), 'The other hand on the other tape.'),
      climbOn('LF', at(0.15, 0.35), 'Left foot on.'),
      climbOn('RF', at(0.7, 0.5), 'And the right one.'),
      hipsTo(at(0.33, 1.1), 'Stand up.', (s) => s.pelvisY >= 1),
      climbOn('RF', chip, 'Right foot up high.'),
      aim('LH', high, at(0.63, 1.3), 'The next hold is too far, so pose a hand for it.'),
      {
        ...hipsTo(at(0.65, 1.3), 'Now your body does the reaching: drag the middle button up and right. The posed hand grabs when you lift your finger.',
          (s) => on(s, 'LH', high)),
        goal: () => high,
      },
      climbOn('LF', at(0.7, 0.5), 'Left foot closer.'),
      {
        ...hipsTo(at(0.87, 1.78), 'Read first, then be quick: stand up, right hand to the big hold, right foot posed out to the right, and swing. Now stand up on your right foot.', (s) => s.pelvisY >= 1.55),
      },
      climbOn('RH', big, 'Right hand on the big hold.'),
      aim('RF', landing, at(1.84, 1.76), 'Quick! Pose your right foot out to the right.'),
      {
        ...hipsTo(across, 'Drag the middle button far to the right. Your feet fly, and the posed one lands when you lift your finger.',
          (s) => on(s, 'RF', landing)),
        goal: () => landing,
      },
      { last: true, use: '*', say: () => 'What a swing! Posed feet land by themselves. Left hand back on the big hold to go on to FINISH, or JUMP! down. Finish when you like.' },
    ]);
  };

  // Lesson 6: Leap starts and ends with a move where only a foot holds you
  const jumping = (shift) => {
    const at = (x, y) => ({ x: x + shift, y });
    const start = at(0.6, 2.2);
    const up = at(0.57, 1.32);
    const caught = (s) => holds(s, start, 'LH', 'RH');
    return onWall(at(0.6, 0).x, [
      climbOn('LF', at(0.45, 0.5), 'The taped hold is too high to reach. So you jump: one foot pushes you up, with no hands. First the foot.'),
      aim('LH', start, up, 'Pose a hand for the hold, before you go.'),
      aim('RH', start, up, 'The other one too, in the same place.'),
      {
        ...hipsTo({ ...up, y: 1.5 }, 'Now push! Drag the middle button up fast and keep it there. When your hands reach the hold, lift your finger.', caught),
        say: (s) => (s.input.mode === 'body' ? 'Keep it up there… and lift when the hold lights up!'
          : 'Now push! Drag the middle button up fast and keep it there. When your hands reach the hold, lift your finger.'),
        goal: () => start,
      },
      {
        use: '*',
        say: () => 'You caught it! Your foot never left the wall. Both hands on the tape and it counts as a start.',
        goal: () => start,
        done: (s) => Boolean(s.launch),
      },
      {
        last: true,
        use: '*',
        say: () => 'FINISH is another jump, as I did it: cross to the right, rest, right foot on the highest foothold, pose a hand up, tap the left foot off, and push. Finish when you like.',
      },
    ]);
  };

  // ---------------------------------------------------------------------------
  // Lesson 2: good and bad positions, and what each kind of hold asks for. The Playground has two sections with the same
  // holds (maps/playground.json): yours, and your partner's, who shows every step on it
  // ---------------------------------------------------------------------------
  const NEXT_TO_YOU = 2.1;
  const balance = (shift) => {
    const g = (x, y) => ({ x: x + shift, y });
    const GRIP = {
      left: g(-0.3, 1.94), right: g(0.3, 1.94), lowLeft: g(-0.28, 1.42), lowRight: g(0.28, 1.42), lfoot: g(-0.22, 0.35), rfoot: g(0.22, 0.35),
      sidepull: g(0.42, 1.68), twoway: g(0.56, 1.32), sloper: g(-0.6, 1.72), chip: g(0, 0.68), jughead: g(0, 2.18),
    };
    const beside = (at) => ({ ...at, x: at.x + NEXT_TO_YOU });

    // What your partner shows: a pose is where the hips are, seen from the middle of the section, and what each limb is on.
    // Both hands on the high jugs and both feet on, but for what `limbs` says; `null` hangs free
    const pose = (x, y, limbs = {}, hold = 1.6) => ({
      hips: [x + shift + NEXT_TO_YOU, y],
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

    return [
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
      tryIt('Straight arms save strength: hang low from them, and pull up only to move.', [], [
        pose(0, 1.15, {}, 2),
        pose(0, 0.93, {}, 2.2),
      ]),
      {
        ...tryIt('You can lean too. Touch the LEAN wheel round the middle button and go round it: to that side you reach further.', [], [
          pose(0, 1.18),
          { ...pose(0, 1.18, {}, 2), lean: -0.42 },
          pose(0, 1.18),
          { ...pose(0, 1.18, {}, 2), lean: 0.42 },
        ]),
        use: 'lean',
        turn: Math.PI / 4,
      },
      {
        ...tryIt('It stays as you move, until your body is under strain. Tap the wheel, and you lean by yourself again.', [], [
          { ...pose(0, 1.18), lean: -0.42 },
          { ...pose(-0.15, 1.18), lean: -0.42 },
          pose(0, 1.18),
        ]),
        use: 'lean',
      },
      tryIt('Tired arm? A quick tap on its card lets go, and it hangs and rests. Only with the other hand on, or you drop!', [], [
        pose(0, 1.05),
        pose(0, 0.95, { LH: null }, 2.5),
        pose(0, 1.05),
        pose(0, 0.95, { RH: null }, 2.5),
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
  };

  // x: where on the map you stand, if not at its start. partner: how far to your right they stand. follow: they walk along with you.
  const LESSONS = {
    basics: { steps: basics, map: 'first-steps', partner: 1, button: 'lessonBasicsBtn', title: '1 · Basics on a belay' },
    balance: { steps: balance, map: 'playground', partner: NEXT_TO_YOU, button: 'lessonBalanceBtn', title: '2 · Balance and holds' },
    boulder: { steps: boulder, map: 'pebbles', partner: 1, button: 'lessonBoulderBtn', title: '3 · Your first boulder' },
    swap: { steps: swapping, map: 'the-cave', x: 1.36, partner: -1, follow: true, button: 'lessonSwapBtn', title: '4 · Swapping hands and feet' },
    swing: { steps: swinging, map: 'pendulum', partner: -1, follow: true, button: 'lessonSwingBtn', title: '5 · Letting your feet go' },
    jump: { steps: jumping, map: 'leap', partner: -1, follow: true, button: 'lessonJumpBtn', title: '6 · Jumping' },
    rope: { steps: rope, map: 'first-steps', partner: 1, rope: true, button: 'lessonRopeBtn', title: '7 · Rope climbing' },
  };

  // The ? button calls for attention after a lesson, until you press it
  const nudge = () => $('guideBtn').classList.toggle('nudge', Boolean(read()?.nudge));

  // ---------------------------------------------------------------------------
  // Running a lesson
  // ---------------------------------------------------------------------------
  let run = null; // { id, lesson, steps, index, checkpoint, wrong, sorry, at }. at: where its map is on the wall

  function speak(words) {
    const text = T(words);
    const s = practice.state;
    if (s.say?.text !== text) s.say = { text, life: Infinity, urgent: false };
  }

  // Your partner climbs it while you watch from the mat: by themselves when you get there, and again when you ask
  function demoOf() {
    const climb = global.ChalkLessonDemos?.[run.id];
    return climb && global.ChalkClimbs.proves(climb, global.ChalkMaps.mapAt(global.ChalkGame.x)) ? climb : null;
  }
  function showMe() {
    const [climb] = global.ChalkClimbs.clean([demoOf()]);
    run.shown = true;
    if (climb) global.ChalkClimbs.watch(climb, { back: 'My turn' });
  }

  function enter(index) {
    const s = practice.state;
    run.index = index;
    run.wrong = 0;
    const step = run.steps[index];
    s.wasLowered = false;
    step.enter?.(s);
    if (step.demo) practice.demo(step.demo);
    run.checkpoint = practice.snapshot();
    $('coachExitBtn').textContent = step.last ? T('Finish ✓') : T`Exit lesson · ${index + 1}/${run.steps.length - 1}`;
    $('coachExitBtn').classList.toggle('done', Boolean(step.last));
    $('coachNextBtn').classList.toggle('hidden', !step.manual);
    if (step.last) {
      write({ ...read(), [run.id]: true, nudge: true });
      nudge();
    }
  }

  // Back to where this step began. Only for what happens standing on the mat, as the knot
  const again = () => practice.restore(run.checkpoint);

  // Nobody puts you back where a step began: you climb up again. Says whether another step has its turn
  const AWAY = 1;  // m past the ends of the map: your partner calls you back...
  const GONE = 5;  // ...and here you have left
  // How far past the map you have walked (m), to the left (-) or to the right
  const strayed = (s) => (s.mode !== 'playing' || !s.isOnFloor ? 0
    : Math.min(0, s.pelvisX - run.at.left) + Math.max(0, s.pelvisX - run.at.right));
  function findStep(s, step, free) {
    if (s.mode !== 'playing') return false;
    if (!free || s.hurt > 0) return false;
    const top = run.steps.findIndex((t) => t.top);
    let to = -1;
    if (s.done && run.index < top) to = top; // up there before you were told
    else if (s.isOnFloor && !s.done && step.safe && !step.safe(s)) {
      enter(0);
      return true;
    } else if (s.isOnFloor && step.wall) to = run.steps.findLastIndex((t, i) => i < run.index && !t.wall);
    if (to < 0) return false;
    enter(to);
    if (to !== top) Object.assign(run, { wrong: 2.5, sorry: 'Back on the mat? No problem. Up you go again.' });
    return true;
  }

  const coach = {
    tick(dt) {
      let s = practice.state;
      const demoed = global.ChalkLessonDemos?.[run.id];
      if (practice.walking) return speak(run.id === 'basics' ? 'Hi! I’m your partner. Come with me!' : demoed ? 'Come with me! I go first and you watch.' : 'Come with me!');
      if (run.index < 0) enter(0); // you are both there
      if (demoed && !run.shown) return showMe();
      // Lowered after topping: you are on the mat and can carry on
      if (s.mode === 'down') s.mode = 'playing';
      // Walking away: the lesson waits for you, until you are really gone
      const far = strayed(s);
      if (Math.abs(far) > GONE) return end('OK, let’s leave it here. The lessons are under the ? button.');
      if (Math.abs(far) > AWAY) {
        s.lookX = null;
        $('coachShowBtn').classList.add('hidden');
        return speak(far > 0 ? 'Where are you going? The lesson is back to the left. Keep walking and we leave it here.'
          : 'Where are you going? The lesson is back to the right. Keep walking and we leave it here.');
      }
      if (run.id === 'balance') practice.lookBetween();
      if (s.rope.lowering) s.wasLowered = true;
      if (run.lesson.follow) s.belayer.x += (s.pelvisX + run.lesson.partner - s.belayer.x) * Math.min(1, dt * 2);
      const step = run.steps[run.index];
      const free = s.input.mode === 'idle';
      const canShow = demoed && free && !step.last && s.mode === 'playing' && onMat(s) && !s.hurt && demoOf();
      $('coachShowBtn').classList.toggle('hidden', !canShow);
      if (findStep(s, step, free)) return;
      if (!step.last && free && s.mode === 'playing' && step.done(s)) {
        global.navigator.vibrate?.(30);
        enter(run.index + 1);
      } else if (free && step.failed?.(s)) {
        // Something there is no going on from: a wrong knot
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
      if (run.index < 0 || practice.watching) return;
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
        for (const [color, width] of [['#0f172a', 6], [global.ChalkPhysics.signals().active, 3]]) {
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
      if (run.index < 0 || practice.watching) return;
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
        for (const [color, w] of [['#0f172a', width + 4], [global.ChalkPhysics.signals().active, width]]) {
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

      // The wheel: a finger going round it to lean, or a tap on it once you do
      if (inp.mode === 'idle' && step.use === 'lean' && Boolean(step.turn) === (s.lean === null)) {
        const rim = (centerRadius + view.wheelRadius) / 2;
        const spot = (angle) => [centerX + Math.cos(angle) * rim, centerY + Math.sin(angle) * rim];
        ctx.beginPath();
        ctx.arc(centerX, centerY, view.wheelRadius + 4, 0, Math.PI * 2);
        ring(4 + Math.sin(s.time * 6) * 1.5);
        const t = Math.min(1, ((s.time % 1.6) / 1.1));
        ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(...spot(-Math.PI / 2 + (step.turn || 0) * t * t * (3 - 2 * t) - (step.turn ? 0 : s.lean)), step.turn ? 16 : 20 - 6 * Math.sin(t * Math.PI), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // The gesture: where the finger starts and where it should end
      let from = null;
      let to = null;
      if (card && (inp.mode === 'idle' || inp.mode === 'arming')) {
        const goal = step.goal?.(s);
        if (goal) {
          const way = swipe(step.use, s.limbs[step.use], goal);
          from = inp.mode === 'arming' ? { x: inp.startPx, y: inp.startPy } : startOn(card, way);
          to = { x: from.x + way.x, y: from.y + way.y };
        }
      } else if (inp.mode === 'aiming' && inp.limbKey === step.use) {
        const goal = step.goal?.(s);
        if (goal) {
          const way = swipe(step.use, { x: inp.aimStartX, y: inp.aimStartY }, goal);
          from = { x: inp.originPx, y: inp.originPy };
          to = { x: from.x + way.x, y: from.y + way.y };
        }
      } else if (step.use === 'body' && (inp.mode === 'idle' || inp.mode === 'body')) {
        const start = inp.mode === 'body' ? { x: inp.startPx, y: inp.startPy, hips: inp.startPelvisY } : { x: centerX, y: centerY, hips: s.pelvisY };
        from = start;
        const aside = step.hips ? step.hips.x - (inp.mode === 'body' ? inp.startPelvisX : s.pelvisX) : 0;
        const travel = practice.bodyPixels(aside, start.hips - step.lift);
        to = { x: start.x + travel.x, y: start.y + travel.y };
      }
      if (from) {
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

  // How the finger goes on the pad to take a limb from one place on the wall to another, in pixels
  function swipe(limb, from, to) {
    const perMetre = practice.view.joystickRadius / practice.travel(limb);
    return { x: (to.x - from.x) * perMetre, y: (from.y - to.y) * perMetre };
  }

  // Where on its card to start a swipe: the middle, or as far from it as the swipe needs to stay on the pad.
  // Not on the body button or the wheel round it
  function startOn(card, way) {
    const { width, padTop, padHeight, centerX, centerY, wheelRadius } = practice.view;
    const EDGE = 24; // px
    const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
    const along = (start, size, travel, low, high) =>
      clamp(clamp(start + size / 2, low + EDGE - travel, high - EDGE - travel), start + EDGE, start + size - EDGE);
    const x = along(card.x, width / 2, way.x, 0, width);
    const y = along(card.y, padHeight / 2, way.y, padTop, padTop + padHeight);
    const far = Math.hypot(x - centerX, y - centerY);
    const out = Math.max(1, (wheelRadius + EDGE) / far);
    return { x: centerX + (x - centerX) * out, y: centerY + (y - centerY) * out };
  }

  // The next thing to protect lights up once it is comfortably in reach: a bolt wanting a
  // quickdraw, or a quickdraw or anchor wanting the rope
  function drawInReach(ctx, s) {
    if (!s.rope.tied || s.rope.length !== null) return; // not on the way down
    const open = (at, i) => ({ i, at });
    const { gear } = run.steps;
    const top = gear[2];
    const next = gear.slice(0, 2).map((i) => (s.clipped.includes(i) ? null : open(s.placed.includes(i) ? practice.clipSpot(i) : practice.bolt(i), i)))
      .find(Boolean) || (s.clipped.includes(top) ? null : open(practice.anchorSpot(top - ANCHOR), top));
    if (!next) return;
    const easy = practice.travel('LH') / 2.2 * 0.9; // the arm a little short of straight
    if (!['LH', 'RH'].some((k) => Math.hypot(s.body.anchors[k].x - next.at.x, s.body.anchors[k].y - next.at.y) <= easy)) return;
    const at = practice.toScreen(next.at.x, next.at.y);
    const r = practice.view.scale * 0.17 * (1 + 0.1 * Math.sin(s.time * 7));
    ctx.save();
    const color = global.ChalkPhysics.signals().good;
    ctx.fillStyle = `${color}4d`;
    ctx.beginPath();
    ctx.arc(at.x, at.y, r, 0, Math.PI * 2);
    ctx.fill();
    for (const [style, width] of [['#0f172a', 7], [color, 4]]) {
      ctx.strokeStyle = style;
      ctx.lineWidth = width;
      ctx.stroke();
    }
    ctx.font = '900 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#0f172a';
    const label = next.i !== top && !s.placed.includes(next.i) ? T('IN REACH: HANG IT') : T('IN REACH: CLIP IT');
    ctx.strokeText(label, at.x, at.y - r - 8);
    ctx.fillStyle = color;
    ctx.fillText(label, at.x, at.y - r - 8);
    ctx.restore();
  }

  function begin(id) {
    if (run || global.ChalkMaps.editing !== null) return; // the gym is not there
    const lesson = LESSONS[id];
    const at = global.ChalkMaps.place(lesson.map);
    if (!at) return;
    write({ ...read(), offered: true }); // closing the page halfway is an answer too
    run = { id, lesson, steps: lesson.steps(at.shift), index: -1, wrong: 0, at }; // it starts once you have walked there
    document.body.classList.add('tutorial');
    $('lessonOffer').classList.add('hidden');
    $('guideOverlay').classList.add('hidden');
    $('coachExitBtn').textContent = T('Exit lesson');
    $('coachExitBtn').classList.remove('hidden', 'done');
    const x = lesson.x === undefined ? at.start : lesson.x + at.shift;
    practice.join(coach, x, x + lesson.partner, Boolean(lesson.rope), at.name);
  }

  // Lesson 1 skipped, or left halfway, counts as done: it is not offered again
  const skipBasics = () => write({ ...read(), basics: true });

  // You stay where you are. text: what your partner says to that
  function end(text = '') {
    if (run.id === 'basics') skipBasics();
    run = null;
    document.body.classList.remove('tutorial');
    $('coachExitBtn').classList.add('hidden');
    $('coachNextBtn').classList.add('hidden');
    $('coachShowBtn').classList.add('hidden');
    practice.leave(T(text));
  }

  // The lessons listed in the ? screen
  function list() {
    const editing = global.ChalkMaps.editing !== null;
    $('lessonsShut').classList.toggle('hidden', !editing);
    for (const [id, lesson] of Object.entries(LESSONS)) {
      $(lesson.button).textContent = `${read()?.[id] === true ? '✓ ' : ''}${T(lesson.title)}`;
      $(lesson.button).disabled = editing;
    }
  }

  $('coachExitBtn').addEventListener('click', () => end());
  $('coachNextBtn').addEventListener('click', () => enter(run.index + 1));
  $('coachShowBtn').addEventListener('click', showMe);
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
