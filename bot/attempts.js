/* Chalk — the bot gives a route a few goes, each in another manner, and says which was best.
 * Runs where page.js has stood in for the page: in worker.js for the game, in try.mjs from the command line.
 */
(function (global) {
  'use strict';

  // The game's files it needs, in order, and the bot's own
  const GAME = ['physics.js', 'strain.js', 'holds.js', 'boards.js', 'level.js', 'lightboard.js', 'climbs.js', 'maps.js', 'guide.js', 'knot.js', 'game.js'];
  const BOT = ['bot/plan.js', 'bot/climber.js'];

  const PERSON = { natural: true, nw: 0.7, reach: 0.98, slack: 0.98, eff: 0.6, stay: 0.9, travel: 1.2, far: 0.5, fuss: 0.8 };
  const MANNERS = [
    { plan: { ...PERSON }, weight: 3 },
    { plan: { ...PERSON, loose: 1.5, swap: true, nofeet: true, campus: 9 }, weight: 3 },
    { plan: { reach: 1 }, weight: 3 },
    { plan: { ...PERSON, loose: 1.5, swap: true, nofeet: true, campus: 9, nw: 0.4 }, weight: 6 },
    { plan: { reach: 1, swap: true }, weight: 6 },
  ];
  const ASIDE = [0, 0.12, -0.12, 0.25, -0.25];

  // What localStorage has to hold for the wall to be just this map
  const storeFor = (map, rope) => ({
    'chalk.maps': JSON.stringify([{ kind: 'own', name: 'bot', data: map },
      ...['rope', 'boards', 'brushes'].map((gear) => ({ kind: 'gear', gear, hidden: true }))]),
    'chalk.rope': JSON.stringify(rope),
  });

  // Fewer slips first, then less effort. Of those that failed, the highest
  function better(a, b) {
    if (!b) return true;
    if (a.ok !== b.ok) return a.ok;
    if (!a.ok) return a.height > b.height + 0.01;
    return a.slips !== b.slips ? a.slips < b.slips : a.effort < b.effort;
  }

  // Attempt number n at the finish `index` of the map. Each has its own manner; numbers come round to the same with other luck
  function attempt(page, index, n, late) {
    const { ChalkLevel, ChalkGame } = global;
    const end = ChalkLevel.ends(ChalkGame.level)[index];
    const manner = MANNERS[n % MANNERS.length];
    const round = Math.floor(n / MANNERS.length);
    // Its own colour first. If the route is not of one colour, any hold
    return global.ChalkBotClimber.climb(page, end, { ...manner, seed: n + 1, colour: round % 2 === 0, aside: ASIDE[round % ASIDE.length] }, late);
  }

  global.ChalkBotAttempts = { GAME, BOT, storeFor, better, attempt };
})(typeof window === 'undefined' ? globalThis : window);
