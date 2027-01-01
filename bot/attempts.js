/* Chalk — the bot gives a route a few goes, each in another manner, and says which was best.
 * Runs where page.js has stood in for the page: in worker.js for the game, in try.mjs from the command line.
 */
(function (global) {
  'use strict';

  // The game's files it needs, in order, and the bot's own
  const GAME = ['lang.js', 'physics.js', 'strain.js', 'holds.js', 'boards.js', 'level.js', 'lightboard.js', 'climbs.js', 'maps.js', 'guide.js', 'knot.js', 'game.js'];
  const BOT = ['bot/plan.js', 'bot/real.js', 'bot/climber.js'];

  const PERSON = { natural: true, nw: 0.7, reach: 0.98, slack: 0.98, eff: 0.6, stay: 0.9, travel: 1.2, far: 0.5, fuss: 0.8 };
  // What it may do when it sees no way on like that: move a hand with a foot off or swap hands, then reach as far as its limbs
  // stretch, then hang from its hands,
  // then anything
  const MORE = { dear: 6, loose: 1.5, swap: true };
  const LONG = { ...MORE, reach: 1.03, slack: 1.03 };
  const HANG = { ...MORE, nofeet: true, campus: 9 };
  const ANY = { reach: 1, swap: true };
  const ways = (own = {}, first = 0) => [{}, MORE, LONG, HANG].map((o) => ({ ...PERSON, ...own, ...o })).concat(ANY).slice(first);
  const MANNERS = [
    { plans: ways({ still: 2.5 }), weight: 3 },
    { plans: ways({ nw: 1.1, still: 4 }), weight: 6, leans: true },
    { plans: ways({ nw: 0.5, still: 1.5 }), weight: 12 },
    { plans: ways({ nw: 0.5 }, 1), weight: 3 },
    { plans: ways({ nw: 0.8, stay: 1.3, still: 5 }), weight: 8, tempo: 1.5, calm: 1.35, leans: true },
    { plans: ways({ nw: 0.4 }, 3), weight: 6 },
    { plans: ways({}, 4), weight: 3 },
  ];
  const ASIDE = [0, 0.12, -0.12, 0.25, -0.25];

  // What localStorage has to hold for the wall to be just this map
  const storeFor = (map, rope) => ({
    'chalk.maps': JSON.stringify([{ kind: 'own', name: 'bot', data: map },
      ...['rope', 'boards', 'brushes'].map((gear) => ({ kind: 'gear', gear, hidden: true }))]),
    'chalk.rope': JSON.stringify(rope),
  });

  // The one that looks most like a person. Of those that failed, the highest
  function better(a, b) {
    if (!b) return true;
    if (a.ok !== b.ok) return a.ok;
    if (!a.ok) return a.height > b.height + 0.01;
    return a.real !== b.real ? a.real > b.real : a.effort < b.effort;
  }

  // Attempt number n at the finish `index` of the map. Each has its own manner; numbers come round to the same with other luck
  function attempt(page, index, n, late) {
    const { ChalkLevel, ChalkGame } = global;
    const end = ChalkLevel.ends(ChalkGame.level)[index];
    const manner = MANNERS[n % MANNERS.length];
    const round = Math.floor(n / MANNERS.length);
    // Its own colour first. If the route is not of one colour, any hold
    const go = global.ChalkBotClimber.climb(page, end, { ...manner, seed: n + 1, colour: round % 2 === 0, aside: ASIDE[round % ASIDE.length] }, late);
    const [climb] = go.ok ? global.ChalkClimbs.clean([go.climb]) : [];
    const real = climb ? global.ChalkBotReal.real(climb, global.ChalkMaps.mapAt(ChalkGame.x).holds, go.slips).score : 0;
    return { ...go, real, climb: go.ok ? { ...go.climb, real } : go.climb };
  }

  global.ChalkBotAttempts = { GAME, BOT, storeFor, better, attempt };
})(typeof window === 'undefined' ? globalThis : window);
