/* Chalk — the wall layout. A level is plain JSON (metres); edits made in the game are saved in this browser.
 *   spawn:  where you stand on the floor. The board is sized to fit what is on it.
 *   holds:  x, y, color (palette name or #rrggbb), shape (variant), type "finish" to end a climb,
 *           kind "sloper" / "edge" / "chip" (none = jug), big (takes two limbs), dir (edge, degrees), both (edge loads either way)
 *   belays: auto belay devices, x and y; the cord hangs below. A layout without the list gets one by each finish
 *   rope:   true for rope climbing: bolts (quickdraws hang on them) and anchors replace the belays
 *   labels: free text, x and y
 */
(function (global) {
  'use strict';

  const KEY = 'chalk.level';
  const LIMIT = 200; // metres; only there to reject nonsense

  const DEFAULT = {
  "version": 1,
  "spawn": {"x":3.94},
  "holds": [
    {"x":1,"y":0.3,"color":"yellow","shape":0},
    {"x":1.6,"y":0.38,"color":"yellow","shape":1},
    {"x":1.3,"y":0.66,"color":"yellow","shape":2},
    {"x":0.88,"y":0.88,"color":"yellow","shape":1},
    {"x":1.72,"y":0.94,"color":"yellow","shape":0},
    {"x":1.26,"y":1.12,"color":"yellow","shape":1},
    {"x":1.02,"y":1.3,"color":"yellow","shape":0},
    {"x":1.56,"y":1.32,"color":"yellow","shape":2},
    {"x":0.94,"y":1.58,"color":"yellow","shape":2},
    {"x":1.62,"y":1.62,"color":"yellow","shape":0},
    {"x":1.3,"y":1.78,"color":"yellow","shape":1},
    {"x":1.82,"y":1.98,"color":"yellow","shape":2},
    {"x":0.92,"y":2.08,"color":"yellow","shape":0},
    {"x":1.52,"y":2.22,"color":"yellow","shape":2},
    {"x":1.22,"y":2.38,"color":"yellow","shape":0},
    {"x":0.84,"y":2.52,"color":"yellow","shape":1},
    {"x":1.28,"y":2.7,"color":"yellow","shape":1},
    {"x":1.64,"y":2.68,"color":"yellow","shape":2},
    {"x":1.8,"y":3,"color":"yellow","shape":0},
    {"x":0.96,"y":3.02,"color":"yellow","shape":2},
    {"x":1.32,"y":3.22,"color":"yellow","shape":1},
    {"x":1.62,"y":3.3,"color":"yellow","shape":0},
    {"x":0.98,"y":3.4,"color":"yellow","shape":1},
    {"x":1.56,"y":3.6,"color":"yellow","shape":0},
    {"x":1,"y":3.7,"color":"yellow","shape":2},
    {"x":1.3,"y":3.84,"color":"yellow","shape":1},
    {"x":1.64,"y":4.04,"color":"yellow","shape":1},
    {"x":1.06,"y":4.16,"color":"yellow","shape":0},
    {"x":1.36,"y":4.34,"color":"yellow","shape":2},
    {"x":1.34,"y":4.66,"color":"yellow","shape":2,"type":"finish"},
    {"x":3.65,"y":0.32,"color":"blue","shape":0},
    {"x":4.48,"y":0.45,"color":"blue","shape":1},
    {"x":4.07,"y":0.95,"color":"blue","shape":2},
    {"x":3.62,"y":1.55,"color":"blue","shape":0},
    {"x":4.28,"y":1.62,"color":"blue","shape":1},
    {"x":4,"y":2.15,"color":"blue","shape":2},
    {"x":3.36,"y":2.45,"color":"blue","shape":0},
    {"x":4.18,"y":2.78,"color":"blue","shape":1},
    {"x":3.82,"y":3.2,"color":"blue","shape":2},
    {"x":4.22,"y":3.55,"color":"blue","shape":0},
    {"x":3.54,"y":3.93,"color":"blue","shape":1},
    {"x":4.02,"y":4.25,"color":"blue","shape":2},
    {"x":3.9,"y":4.66,"color":"blue","shape":0,"type":"finish"},
    {"x":6.75,"y":0.46,"color":"red","shape":1},
    {"x":6.22,"y":0.97,"color":"red","shape":2},
    {"x":6.66,"y":1.38,"color":"red","shape":0},
    {"x":5.68,"y":1.95,"color":"red","shape":1},
    {"x":6.74,"y":2.69,"color":"red","shape":2},
    {"x":7.33,"y":1.9,"color":"red","shape":0},
    {"x":7.46,"y":3.11,"color":"red","shape":1},
    {"x":6.63,"y":4.04,"color":"red","shape":0},
    {"x":6.51,"y":4.66,"color":"red","shape":1,"type":"finish"},
    {"x":9.01,"y":0.96,"color":"purple","shape":1},
    {"x":9.42,"y":0.34,"color":"purple","shape":1},
    {"x":9.73,"y":1.09,"color":"purple","shape":2},
    {"x":10.25,"y":0.5,"color":"purple","shape":1},
    {"x":10.36,"y":1.83,"color":"purple","shape":2},
    {"x":10.8,"y":1.89,"color":"purple","shape":1},
    {"x":11.18,"y":0.92,"color":"purple","shape":1},
    {"x":11.76,"y":1.86,"color":"purple","shape":0},
    {"x":11.82,"y":1.35,"color":"purple","shape":2},
    {"x":10.83,"y":2.85,"color":"purple","shape":2},
    {"x":10,"y":2.46,"color":"purple","shape":2},
    {"x":9.23,"y":2.71,"color":"purple","shape":2},
    {"x":9.37,"y":3.86,"color":"purple","shape":0,"type":"finish"},
    {"x":10.11,"y":3.28,"color":"purple","shape":1},
    {"x":13.25,"y":0.32,"color":"teal","shape":3},
    {"x":14.08,"y":0.45,"color":"teal","shape":1,"kind":"chip"},
    {"x":13.67,"y":0.95,"color":"teal","shape":4,"big":true},
    {"x":13.22,"y":1.55,"color":"teal","shape":0,"kind":"sloper"},
    {"x":13.88,"y":1.62,"color":"teal","shape":0,"kind":"edge"},
    {"x":13.6,"y":2.15,"color":"teal","shape":1,"kind":"sloper","big":true},
    {"x":12.96,"y":2.45,"color":"teal","shape":2,"kind":"edge","dir":90},
    {"x":13.78,"y":2.78,"color":"teal","shape":0},
    {"x":13.42,"y":3.2,"color":"teal","shape":3,"kind":"edge"},
    {"x":13.82,"y":3.55,"color":"teal","shape":2,"kind":"sloper"},
    {"x":13.14,"y":3.93,"color":"teal","shape":1,"kind":"edge","dir":90},
    {"x":13.62,"y":4.25,"color":"teal","shape":2,"big":true},
    {"x":13.5,"y":4.66,"color":"teal","shape":0,"type":"finish"},
    {"x":13.3,"y":1.05,"color":"teal","shape":2,"kind":"chip"},
    {"x":13.25,"y":2.0,"color":"teal","shape":1,"kind":"edge","dir":180},
    {"x":13.95,"y":2.3,"color":"teal","shape":0,"kind":"chip"}
  ],
  "labels": [
    {"x":1.3,"text":"Yellow - Easy","color":"yellow"},
    {"x":3.9,"text":"Blue - Medium","color":"blue"},
    {"x":6.5,"text":"Red - Hard","color":"red"},
    {"x":9.07,"text":"Boulder","color":"purple"},
    {"x":13.5,"text":"Teal - Holds lab","color":"teal"}
  ]
};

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
    return { version: 1, spawn: { x: spawnX }, rope: Boolean(d.rope), holds, labels, belays, bolts, anchors };
  }

  // The board is just what is on it, with a margin round the edges
  function bounds(level) {
    const items = [...level.holds, ...level.labels, ...level.belays, ...level.bolts, ...level.anchors];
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
      `  "holds": [\n${list(level.holds)}\n  ],\n  "labels": [\n${list(level.labels)}\n  ],\n  "belays": [\n${list(level.belays)}\n  ],\n  "bolts": [\n${list(level.bolts)}\n  ],\n  "anchors": [\n${list(level.anchors)}\n  ]\n}`;
  };

  const fresh = () => parse(JSON.stringify(DEFAULT));

  function load() {
    try {
      const saved = global.localStorage.getItem(KEY);
      return saved ? parse(saved) : fresh();
    } catch (e) {
      return fresh();
    }
  }

  function save(level) {
    try { global.localStorage.setItem(KEY, stringify(level)); } catch (e) { /* private mode: keep in memory */ }
  }

  function reset() {
    try { global.localStorage.removeItem(KEY); } catch (e) { /* nothing saved */ }
    return fresh();
  }

  global.ChalkLevel = { load, save, reset, parse, stringify, bounds };
})(window);
