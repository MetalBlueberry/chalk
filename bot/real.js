/* Chalk — how much a climb looks like a person's, from 0 to 100, worked out from its recording alone: so yours can be
 * measured with the same ruler as the bot's. Each thing a person would not do takes its share off.
 */
(function (global) {
  'use strict';

  const WIDTH = 16; // numbers per frame, see climbs.js
  const FPS = 20;
  const hypot = Math.hypot;

  // climb: whole, as from ChalkClimbs.clean. holds: those of its map. slips: how many limbs gave way, if known
  function real(climb, holds, slips = 0) {
    const { spotsOf } = global.ChalkHolds;
    const frames = [];
    for (let i = 0; i < climb.frames.length; i += WIDTH) {
      const before = frames[frames.length - 1];
      frames.push(climb.frames.slice(i, i + WIDTH).map((v, j) => (before ? before[j] + v : v)));
    }
    const lit = holds.map((h, n) => ({ n, h, spots: { hand: spotsOf(h, 'hand'), foot: spotsOf(h, 'foot') } })).filter(({ h }) => h.light !== 'off');

    // What each limb is on: a hold, the mat (-2) or the air (-1)
    const at = (f, l) => ({ x: f[3 + 2 * l] / 100, y: f[4 + 2 * l] / 100 });
    const touching = (f, l) => {
      const { x, y } = at(f, l);
      if (l > 1 && y < 0.05) return -2;
      let [found, near] = [-1, 0.035];
      for (const { n, spots } of lit) {
        for (const s of spots[l < 2 ? 'hand' : 'foot']) {
          const d = hypot(s.x - x, s.y - y);
          if (d < near) [found, near] = [n, d];
        }
      }
      return found;
    };
    const on = [0, 1, 2, 3].map((l) => {
      const row = frames.map((f) => touching(f, l));
      for (let a = 0; a < row.length;) { // passing over a hold is not being on it
        let b = a;
        while (b < row.length && row[b] === row[a]) b++;
        if (row[a] >= 0 && b - a < 3) row.fill(-1, a, b);
        a = b;
      }
      return row;
    });

    // From both feet off the mat to the top. What comes after is only the way down
    const [fx, fy] = climb.finish;
    const ends = lit.filter(({ h }) => h.type === 'finish' && (h.light || hypot(h.x - fx, h.y - fy) < 0.03)).map(({ n }) => n);
    const roped = climb.gear.some(([, g]) => g.tied);
    const belayed = climb.gear.some(([, g]) => g.hooked);
    const from = frames.findIndex((_, i) => on[2][i] !== -2 && on[3][i] !== -2 && (on[0][i] >= 0 || on[1][i] >= 0));
    if (from < 0) return { score: 0, why: {} };
    let to = -1;
    if (!roped) {
      to = frames.findIndex((_, i) => i > from && (belayed ? [0, 1].some((l) => ends.includes(on[l][i])) : [0, 1].every((l) => ends.includes(on[l][i]))));
    }
    if (to < 0) { // on rope, the last of the climbing is where the highest clip went in
      const high = frames.reduce((best, f, i) => (i > from && f[1] > frames[best][1] + 3 ? i : best), from);
      to = roped ? Math.max(from, ...climb.gear.filter(([, g]) => (g.clipped || []).length).map(([i]) => i).slice(-1), high) : high;
    }
    to = Math.min(to, frames.length - 1);
    if (to - from < FPS) return { score: 0, why: {} };

    // Each time a limb was in the air. A hand at work with the rope, a quickdraw or the chalk takes its time
    const gearAt = (i) => climb.gear.reduce((found, [n]) => (n <= i ? n : found), 0);
    const busy = (a, b) => roped && (gearAt(a) !== gearAt(b) || climb.gear.some(([n, g]) => n === gearAt(a) && (g.carry || (g.draws || []).some(Boolean))));
    const chalking = (a, b, l) => (b - a) / FPS < 3 && on[l][a - 1] >= 0 && on[l][a - 1] === on[l][b + 1] &&
      frames.slice(a, b + 1).some((f) => hypot(f[3 + 2 * l] - f[0], f[4 + 2 * l] - f[1]) < 25);
    const flights = [];
    on.forEach((row, l) => {
      for (let a = from; a <= to; a++) {
        if (row[a] !== -1) continue;
        let b = a;
        while (b < to && row[b + 1] === -1) b++;
        let path = 0;
        for (let i = a; i <= b; i++) path += hypot(frames[i][3 + 2 * l] - frames[i - 1 < 0 ? 0 : i - 1][3 + 2 * l], frames[i][4 + 2 * l] - frames[i - 1 < 0 ? 0 : i - 1][4 + 2 * l]) / 100;
        const [p, q] = [at(frames[Math.max(0, a - 1)], l), at(frames[Math.min(to, b + 1)], l)];
        flights.push({ l, a, b, time: (b - a + 1) / FPS, busy: l < 2 && (busy(Math.max(0, a - 2), Math.min(to, b + 2)) || chalking(a, b, l)), path, straight: hypot(p.x - q.x, p.y - q.y), left: a ? row[a - 1] : -1, took: b < to ? row[b + 1] : -1 });
        a = b;
      }
    });
    const moves = Math.max(4, flights.filter((f) => f.took >= 0 && f.took !== f.left).length);
    const share = (test) => {
      let n = 0;
      for (let i = from; i <= to; i++) if (test(i)) n++;
      return n / (to - from + 1);
    };
    const air = (l, i) => on[l][i] === -1;

    // The hips: how far they went, and how much of that was sideways and back again
    const hip = (i) => [frames[i][0] / 100, frames[i][1] / 100];
    let [aside, walked] = [0, 0];
    for (let i = from + 1; i <= to; i++) {
      const [dx, dy] = [hip(i)[0] - hip(i - 1)[0], hip(i)[1] - hip(i - 1)[1]];
      aside += Math.abs(dx);
      walked += hypot(dx, dy);
    }
    const gone = hypot(hip(to)[0] - hip(from)[0], hip(to)[1] - hip(from)[1]);
    const undone = aside - Math.abs(hip(to)[0] - hip(from)[0]);
    const crossed = (i) => [0, 2].some((l) => on[l][i] >= 0 && on[l + 1][i] >= 0 && on[l][i] !== on[l + 1][i] && frames[i][3 + 2 * l] > frames[i][5 + 2 * l] + 10);

    const why = {
      // Cutting loose, and hanging from one arm like that
      loose: share((i) => air(2, i) && air(3, i)) * 2.2 + share((i) => air(2, i) && air(3, i) && (air(0, i) || air(1, i))) * 3,
      // Hips that swing out and back, and that go about more than they get anywhere
      sway: Math.max(0, undone / Math.max(0.8, gone) - 0.25) * 0.5 + Math.max(0, walked / Math.max(0.8, gone) - 1.25) * 0.2,
      // A limb that waves about, looking for its place
      waving: flights.filter((f) => !f.busy).reduce((sum, f) => sum + Math.max(0, f.path - f.straight * 1.3 - (f.l < 2 ? 0.5 : 0.4)) * 1.2 + Math.max(0, f.time - 1.4) * 0.4, 0) / moves,
      // Feet put back where they were, and holds only tapped
      again: flights.filter((f) => f.l > 1 && f.took >= 0 && f.took === f.left).length / moves * 0.8,
      // A limb that goes back down, and both feet crowded on one hold
      back: flights.filter((f) => f.took >= 0 && f.left >= 0 && holds[f.took].y < holds[f.left].y - 0.1).length / moves * 1.2,
      crowded: share((i) => on[2][i] >= 0 && on[2][i] === on[3][i] && !holds[on[2][i]].big) * 0.5,
      crossed: share(crossed) * 0.5,
      // At the limit of an arm. The stress of a limb is 0 to 100
      strained: share((i) => Math.max(frames[i][12], frames[i][13]) > 75) * 0.9,
      slips: slips * 0.12,
    };
    return { score: Math.round(100 * Math.exp(-Object.values(why).reduce((a, b) => a + b))), why };
  }

  global.ChalkBotReal = { real };
})(typeof window === 'undefined' ? globalThis : window);
