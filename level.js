/* Chalk — the wall layout. A level is plain JSON (metres); edits made in the game are saved in this browser.
 *   spawn:  where you stand on the floor. The board is sized to fit what is on it.
 *   holds:  x, y, color (palette name or #rrggbb), shape (variant), type "finish" to end a climb,
 *           kind "sloper" / "edge" / "chip" (none = jug), big (takes two limbs), dir (edge, degrees), both (edge loads either way)
 *   belays: auto belay devices, x and y; the cord hangs below. A layout without the list gets one by each finish
 *   rope:   true for rope climbing: bolts (quickdraws hang on them) and anchors replace the belays
 *   labels: free text, x and y
 *   images: pictures on the wall, behind the holds: x, y (centre), w (width in metres) and src, which is
 *           a data:image/ URL or a picture file beside the game. Optional; the editor keeps them but cannot add them
 */
(function (global) {
  'use strict';

  const LIMIT = 200; // metres; only there to reject nonsense

  const num = (v, min, max) => typeof v === 'number' && v >= min && v <= max;

  // Returns a clean copy, or throws with a message a person can act on
  function parse(text) {
    const d = JSON.parse(text);
    if (!d || d.version !== 1) throw new Error('This is not a version 1 Chalk layout.');
    if (!Array.isArray(d.holds) || d.holds.length > 2000) throw new Error('holds must be a list.');
    const holds = d.holds.map((h, i) => {
      if (!num(h.x, -LIMIT, LIMIT) || !num(h.y, 0, LIMIT) || typeof h.color !== 'string') {
        throw new Error(`Hold ${i + 1} is missing x, y or color, or is too far away.`);
      }
      const shape = Number.isInteger(h.shape) && h.shape >= 0 && h.shape < 16 ? h.shape : 0;
      const hold = { x: h.x, y: h.y, color: h.color, shape };
      if (['sloper', 'edge', 'chip'].includes(h.kind)) hold.kind = h.kind;
      if (h.big && hold.kind !== 'chip') hold.big = true;
      if (hold.kind === 'edge' && num(h.dir, 0, 359)) hold.dir = h.dir;
      if (hold.kind === 'edge' && h.both) hold.both = true;
      if (h.type === 'finish') hold.type = 'finish';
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

  // A short, stable fingerprint of a map: everything a climb depends on.
  // Holds are sorted first, so listing them in another order does not change it.
  // Labels and pictures do not affect a climb, so they are left out.
  function mapHash(map) {
    const fmt = (v) => (Number.isInteger(v) ? String(v) : String(Math.round(v * 1000) / 1000));
    const hold = (h) => [fmt(h.x), fmt(h.y), h.color, h.shape, h.kind || '', h.big ? 1 : 0, h.dir || 0, h.both ? 1 : 0, h.type || ''].join(',');
    const point = (p) => `${fmt(p.x)},${fmt(p.y)}`;
    const holds = [...(map.holds || [])].map(hold).sort().join(';');
    const fixtures = ['belays', 'bolts', 'anchors']
      .map((k) => [...(map[k] || [])].map(point).sort().join(';')).join('|');
    const text = [holds, map.rope ? 1 : 0, fmt((map.spawn && map.spawn.x) || 0), fixtures].join('|');
    let hash = 0x811c9dc5; // FNV-1a, 32-bit
    for (let i = 0; i < text.length; i++) { hash ^= text.charCodeAt(i); hash = Math.imul(hash, 0x01000193) >>> 0; }
    return hash.toString(16).padStart(8, '0');
  }

  // The board is just what is on it, with a margin round the edges
  function bounds(level) {
    const items = [...level.holds, ...level.labels, ...level.belays, ...level.bolts, ...level.anchors, ...(level.images || [])];
    const xs = [level.spawn.x, ...items.map((i) => i.x)];
    return {
      left: Math.min(...xs) - 1,
      right: Math.max(...xs) + 1,
      top: Math.max(2, ...items.map((i) => i.y)) + 0.8,
    };
  }

  const stringify = (level) => {
    const list = (items) => items.map((i) => `    ${JSON.stringify(i)}`).join(',\n');
    return `{\n  "version": 1,\n  "spawn": ${JSON.stringify(level.spawn)},\n  "rope": ${level.rope},\n` +
      `  "holds": [\n${list(level.holds)}\n  ],\n  "labels": [\n${list(level.labels)}\n  ],\n  "belays": [\n${list(level.belays)}\n  ],\n  "bolts": [\n${list(level.bolts)}\n  ],\n  "anchors": [\n${list(level.anchors)}\n  ]` +
      (level.images?.length ? `,\n  "images": [\n${list(level.images)}\n  ]` : '') + '\n}';
  };

  global.ChalkLevel = { parse, stringify, bounds, mapHash };
})(window);
