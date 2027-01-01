/* Chalk — the wall layout. A level is plain JSON (metres); edits made in the game are saved in this browser.
 *   spawn:  where you stand on the floor. The board is sized to fit what is on it.
 *   holds:  x, y, color (palette name or #rrggbb), shape (variant), type "finish" to end a climb,
 *           start 1 or 2: a boulder starts here, with that many hands on it (2 needs a big one),
 *           kind "edge" / "chip" (none = jug), sloper (any kind), big (takes two limbs, not a chip), dir (how far it is
 *           turned, degrees; the way an edge loads), both (edge loads either way)
 *   belays: auto belay devices, x and y; the cord hangs below. A layout without the list gets one by each finish
 *   rope:   true for rope climbing: bolts (quickdraws hang on them) and anchors replace the belays
 *   labels: free text, x and y
 *   images: pictures on the wall, behind the holds: x, y (centre), w (width in metres) and src, which is
 *           a data:image/ URL or a picture file beside the game. Optional; the editor keeps them but cannot add them
 */
(function (global) {
  'use strict';
  const { T } = global.ChalkLang;

  const LIMIT = 200; // metres; only there to reject nonsense

  const num = (v, min, max) => typeof v === 'number' && v >= min && v <= max;

  // An edge turns all the way round. Anything else tilts up to MOST_TILT degrees to each side, and stops there
  const MOST_TILT = 45;
  function turnOf(kind, dir) {
    if (kind === 'edge' || dir <= MOST_TILT || dir >= 360 - MOST_TILT) return dir;
    return dir < 180 ? MOST_TILT : 360 - MOST_TILT;
  }

  // Returns a clean copy, or throws with a message a person can act on
  function parse(text) {
    const d = JSON.parse(text);
    if (!d || d.version !== 1) throw new Error(T('This is not a version 1 Chalk layout.'));
    if (!Array.isArray(d.holds) || d.holds.length > 2000) throw new Error(T('holds must be a list.'));
    const holds = d.holds.map((h, i) => {
      if (!num(h.x, -LIMIT, LIMIT) || !num(h.y, 0, LIMIT) || typeof h.color !== 'string') {
        throw new Error(T`Hold ${i + 1} is missing x, y or color, or is too far away.`);
      }
      const shape = Number.isInteger(h.shape) && h.shape >= 0 && h.shape < 16 ? h.shape : 0;
      const hold = { x: h.x, y: h.y, color: h.color, shape };
      if (['edge', 'chip'].includes(h.kind)) hold.kind = h.kind;
      if (h.sloper || h.kind === 'sloper') hold.sloper = true; // it was a kind of its own once
      if (h.big && hold.kind !== 'chip') hold.big = true;
      if (num(h.dir, 0, 359) && turnOf(hold.kind, h.dir)) hold.dir = turnOf(hold.kind, h.dir);
      if (hold.kind === 'edge' && h.both) hold.both = true;
      if (num(h.size, 0.2, 1.5)) hold.size = h.size;
      if (['off', 'hand', 'foot', 'start', 'finish'].includes(h.light)) { // the light board (lightboard.js)
        hold.light = h.light;
        hold.lean = num(h.lean, 0, 70) ? h.lean : 0;
      }
      if (h.type === 'finish') hold.type = 'finish';
      else if ((h.start === 1 || h.start === 2) && hold.kind !== 'chip') hold.start = global.ChalkHolds.shared(hold) ? h.start : 1;
      return hold;
    });
    const labels = (Array.isArray(d.labels) ? d.labels : [])
      .filter((l) => num(l.x, -LIMIT, LIMIT) && typeof l.text === 'string')
      .map((l) => ({
        x: l.x,
        y: num(l.y, -0.3, LIMIT) ? l.y : -0.14, // on the mat
        text: l.text.slice(0, 60),
        color: typeof l.color === 'string' ? l.color : 'teal',
      }));
    // Only pictures carried in the layout or served with the game: a shared wall must not call out elsewhere
    const safeSrc = (src) => typeof src === 'string' && src.length <= 200000 && (/^data:image\/(png|jpeg|webp|gif|svg\+xml)[;,]/.test(src)
      || (/^[\w-][\w./-]*\.(png|jpe?g|webp|gif|svg)$/i.test(src) && !src.includes('..')));
    const images = (Array.isArray(d.images) ? d.images : [])
      .filter((m) => num(m.x, -LIMIT, LIMIT) && num(m.y, -0.3, LIMIT) && num(m.w, 0.05, 20) && safeSrc(m.src))
      .slice(0, 50)
      .map((m) => ({ x: m.x, y: m.y, w: m.w, src: m.src }));
    const spawnX = d.spawn && num(d.spawn.x, -LIMIT, LIMIT) ? d.spawn.x : 0;
    // Fixtures a layout does not list are put by each finish
    const near = (dx, dy) => holds.filter((h) => h.type === 'finish')
      .map((h) => ({ x: Math.round((h.x + dx) * 100) / 100, y: Math.round((h.y + dy) * 100) / 100 }));
    const points = (list, fallback) => (Array.isArray(list)
      ? list.filter((p) => num(p.x, -LIMIT, LIMIT) && num(p.y, 0, LIMIT)).map((p) => ({ x: p.x, y: p.y }))
      : fallback());
    const belays = points(d.belays, () => near(0.25, 0.55));
    const bolts = points(d.bolts, () => [-2.7, -1.8, -0.9].flatMap((dy) => near(0.15, dy)).filter((p) => p.y >= 0.9));
    const anchors = points(d.anchors, () => near(0.2, 0.3));
    return { version: 1, spawn: { x: spawnX }, rope: Boolean(d.rope), holds, labels, belays, bolts, anchors, images };
  }

  // The board is just what is on it, with a margin round the edges. It ends there for all to see (RULES.md R1a)
  function bounds(level) {
    const items = [...level.holds, ...level.labels, ...level.belays, ...level.bolts, ...level.anchors, ...(level.images || [])];
    const xs = [level.spawn.x, ...items.map((i) => i.x), ...(level.ends || [])]; // where the first and last thing of the gym end
    const wide = level.labels.map(({ x, text }) => [x, text.length * 0.05 + 0.22]); // and no label behind it
    return {
      left: Math.min(Math.min(...xs) - 1.18, ...wide.map(([x, half]) => x - half)),
      right: Math.max(Math.max(...xs) + 1.18, ...wide.map(([x, half]) => x + half)),
      top: Math.max(2, ...items.map((i) => i.y)) + 0.8,
    };
  }

  // What there is to finish: every finish hold, and every anchor that has none beside it (it needs none on rope)
  const beside = (finish, anchor) => Math.abs(finish.x - anchor.x) < 0.8;
  const ends = (level) => {
    const finishes = level.holds.filter((h) => h.type === 'finish')
      .filter((h, i, all) => !h.light || all.findIndex((o) => o.light) === i); // two end lights are one finish, a hand on each
    return [...finishes, ...level.anchors.filter((a) => !finishes.some((f) => beside(f, a)))
      .map((a) => ({ id: `anchor ${a.x} ${a.y}`, x: a.x, y: a.y, kind: 'anchor' }))];
  };
  // A finish with no belay or anchor over it is the top of a boulder
  const isBoulder = (level, finish) => ![...level.anchors, ...level.belays].some((p) => beside(finish, p));
  // A boulder starts and ends with both hands (RULES.md BL1, BL5). '' if this one can, else what is missing
  const boulderNeeds = (level, finish) => {
    if (!global.ChalkHolds.shared(finish)) return T('make the finish Big, so both hands fit.');
    const marks = level.holds.filter((h) => h.start);
    const both = marks.some((h) => h.start === 2 || marks.some((o) => o !== h && o.start !== 2 && Math.hypot(o.x - h.x, o.y - h.y) < 2));
    return both ? '' : T('mark a start for both hands: two holds, or a Big one for both.');
  };
  // Rope needs bolts to clip on the way up and an anchor to end at
  const canRope = (level) => level.bolts.length > 0 && level.anchors.length > 0;
  // How a map can be climbed: a boulder from both hands on its start to both on its finish, an auto belay needs one
  // over a finish, and rope needs bolts and an anchor. For each, '' if it can be, else what is missing
  const styles = (level) => {
    const finishes = level.holds.filter((h) => h.type === 'finish');
    const over = (points) => finishes.some((f) => points.some((p) => beside(f, p)));
    const needs = finishes.filter((f) => isBoulder(level, f)).map((f) => boulderNeeds(level, f));
    const none = T('mark a hold as the finish.');
    return {
      boulder: !finishes.length ? none : !needs.length ? T('it needs a finish with no belay or anchor over it.')
        : needs.includes('') ? '' : needs[0],
      belay: !finishes.length ? none : over(level.belays) ? ''
        : level.belays.length ? T('the belay is too far to the side. Put it above the finish.') : T('put a belay above the finish.'),
      rope: canRope(level) ? '' : level.anchors.length ? T('put bolts to clip on the way up.') : T('put an anchor where the route ends.'),
    };
  };
  // The one an anchor belongs to
  const endAt = (level, anchor) => ends(level).filter((e) => beside(e, anchor))
    .sort((a, b) => Math.abs(a.x - anchor.x) - Math.abs(b.x - anchor.x))[0];

  // Tells one map from another by everything you can climb on or clip. Names, labels, pictures, the start and
  // the order of things do not count. (FNV-1a)
  function mapHash(level) {
    const list = (items, keys) => items.map((i) => JSON.stringify([...keys.map((k) => i[k] ?? 0), ...(i.start ? [i.start] : []), ...(i.light ? [i.light, i.lean] : [])])).sort().join();
    const text = [
      list(level.holds, ['x', 'y', 'color', 'shape', 'kind', 'sloper', 'big', 'dir', 'both', 'type']),
      ...[level.belays, level.bolts, level.anchors].map((points) => list(points, ['x', 'y'])),
    ].join('|');
    let hash = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
    return (hash >>> 0).toString(16).padStart(8, '0');
  }

  const stringify = (level) => {
    const list = (items) => items.map((i) => `    ${JSON.stringify(i)}`).join(',\n');
    return `{\n  "version": 1,\n  "spawn": ${JSON.stringify(level.spawn)},\n  "rope": ${level.rope},\n` +
      `  "holds": [\n${list(level.holds)}\n  ],\n  "labels": [\n${list(level.labels)}\n  ],\n  "belays": [\n${list(level.belays)}\n  ],\n  "bolts": [\n${list(level.bolts)}\n  ],\n  "anchors": [\n${list(level.anchors)}\n  ]` +
      (level.images?.length ? `,\n  "images": [\n${list(level.images)}\n  ]` : '') + '\n}';
  };

  global.ChalkLevel = { MOST_TILT, turnOf, parse, stringify, bounds, mapHash, beside, ends, isBoulder, boulderNeeds, canRope, styles, endAt };
})(window);
