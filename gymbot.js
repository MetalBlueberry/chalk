/* Chalk — somebody else climbing in the gym, with a partner who holds their rope. They replay saved climbs, by the same playback as "Show me how" (climbs.js),
 * on a body of their own (ChalkGame.guest), and walk along the mat from one route to the next. RULES.md M14
 */
(function (global) {
  'use strict';

  const KEPT = 'chalk.gymbot';
  const NEARBY = 3;      // they pick among this many maps, the closest to you
  const REST = [4, 10];  // how long they stand about after a climb (s)
  const RETRY = 5;       // ...and before looking again when there was nothing for them (s)
  const FAR = 6;         // this many screens away they stop, and come back near you

  const toggle = document.getElementById('gymbotToggle');
  try { toggle.checked = global.localStorage.getItem(KEPT) !== 'off'; } catch (_) { /* on, as at first */ }
  toggle.addEventListener('change', () => {
    try { global.localStorage.setItem(KEPT, toggle.checked ? 'on' : 'off'); } catch (_) { /* not remembered, but still applied */ }
    greet = toggle.checked;
  });

  let reel = null;  // the climb they are on, or on their way to
  let wait = 0;     // how long until they look for the next one (s)
  let last = null;  // the climb before
  let greet = false; // you have just asked for them: they walk in where you can see it
  let range = Infinity; // how many screens away is too far

  // A climb on one of the closest maps, never the one you are on or going to: { climb, shift }
  function choose(x) {
    const found = [];
    for (const { map, shift } of global.ChalkMaps.others(x)) {
      const climbs = global.ChalkClimbs.proper(map());
      if (climbs.length) found.push(climbs.map((climb) => ({ climb, shift })));
      if (found.length === NEARBY) break;
    }
    const fresh = found.map((climbs) => climbs.filter((c) => c.climb !== last)).filter((climbs) => climbs.length);
    const pick = (list) => list[Math.floor(Math.random() * list.length)];
    const from = fresh.length ? fresh : found; // the same one again if there is no other
    return from.length ? pick(pick(from)) : null;
  }

  function rest(seconds) {
    global.ChalkGame.guest.release();
    reel = null;
    wait = seconds;
  }

  // Gone at once
  function vanish() {
    global.ChalkGame.guest.leave();
    reel = null;
    wait = 0;
  }

  const play = (dt) => {
    const { guest } = global.ChalkGame;
    return guest.run(() => global.ChalkClimbs.run(reel, dt, { walkIn: guest.walkIn, walkOut: guest.walkOut }));
  };
  // Cuts the climb short: down to the mat
  function comeDown() {
    if (reel.part !== 'out' && reel.next !== 'out') global.ChalkGame.guest.run(() => global.ChalkClimbs.comeDown(reel));
  }

  // Switched off: they come down and walk away, and are gone once you cannot see them
  function goHome(dt) {
    const { guest } = global.ChalkGame;
    if (!guest.here || guest.outOfSight) return vanish();
    if (reel && reel.part !== 'in') {
      comeDown();
      if (play(dt)) rest(0);
      return;
    }
    if (reel) rest(0);
    guest.walkOff(dt);
  }

  // From ChalkGame, once per frame
  function tick(dt) {
    const { guest, bound, practice } = global.ChalkGame;
    if (global.ChalkMaps.editing !== null || global.ChalkGame.testing) return vanish();
    if (!toggle.checked) return goHome(dt);
    if (!guest.here) reel = null; // the wall changed
    if (guest.here && guest.far > range) vanish(); // nobody sees or hears them

    if (!reel) {
      if (guest.here) guest.stand(dt);
      wait -= dt;
      if (wait > 0) return;
      const next = choose(bound);
      if (!next) {
        wait = RETRY;
        return;
      }
      const to = global.ChalkClimbs.unroll(next.climb, next.shift);
      if (!guest.here) guest.enter(to.start, greet);
      greet = false;
      if (!guest.take(to)) { // you have its belay
        wait = RETRY;
        return;
      }
      last = next.climb;
      reel = to;
      range = Math.max(FAR, guest.farFrom(to.start) + FAR / 2);
    }

    // The route is yours if you get there first, and for a lesson or "Show me how" they come down
    if (global.ChalkMaps.together(bound, reel.start)) {
      if (reel.part === 'in') return rest(1);
      const needed = practice.watching || document.body.classList.contains('tutorial');
      if (needed) comeDown();
    }
    if (play(dt)) rest(REST[0] + Math.random() * (REST[1] - REST[0]));
  }

  global.ChalkGymBot = { tick };
})(window);
