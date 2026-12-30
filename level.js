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
  "spawn": {"x":1.49},
  "rope": false,
  "holds": [
    {"x":1.16,"y":0.3,"color":"yellow","shape":0},
    {"x":1.76,"y":0.38,"color":"yellow","shape":1},
    {"x":1.46,"y":0.66,"color":"yellow","shape":2},
    {"x":1.04,"y":0.88,"color":"yellow","shape":1},
    {"x":1.88,"y":0.94,"color":"yellow","shape":0},
    {"x":1.42,"y":1.12,"color":"yellow","shape":1},
    {"x":1.18,"y":1.3,"color":"yellow","shape":0},
    {"x":1.72,"y":1.32,"color":"yellow","shape":2},
    {"x":1.1,"y":1.58,"color":"yellow","shape":2},
    {"x":1.78,"y":1.62,"color":"yellow","shape":0},
    {"x":1.46,"y":1.78,"color":"yellow","shape":1},
    {"x":1.98,"y":1.98,"color":"yellow","shape":2},
    {"x":1.08,"y":2.08,"color":"yellow","shape":0},
    {"x":1.68,"y":2.22,"color":"yellow","shape":2},
    {"x":1.38,"y":2.38,"color":"yellow","shape":0},
    {"x":1,"y":2.52,"color":"yellow","shape":1},
    {"x":1.44,"y":2.7,"color":"yellow","shape":1},
    {"x":1.8,"y":2.68,"color":"yellow","shape":2},
    {"x":1.96,"y":3,"color":"yellow","shape":0},
    {"x":1.12,"y":3.02,"color":"yellow","shape":2},
    {"x":1.48,"y":3.22,"color":"yellow","shape":1},
    {"x":1.78,"y":3.3,"color":"yellow","shape":0},
    {"x":1.5,"y":3.6,"color":"yellow","shape":2,"type":"finish"},
    {"x":3.67,"y":0.32,"color":"blue","shape":0},
    {"x":4.5,"y":0.45,"color":"blue","shape":1},
    {"x":4.09,"y":0.95,"color":"blue","shape":2},
    {"x":3.64,"y":1.55,"color":"blue","shape":0},
    {"x":4.3,"y":1.62,"color":"blue","shape":1},
    {"x":4.02,"y":2.15,"color":"blue","shape":2},
    {"x":3.38,"y":2.45,"color":"blue","shape":0},
    {"x":4.2,"y":2.78,"color":"blue","shape":1},
    {"x":3.84,"y":3.2,"color":"blue","shape":2},
    {"x":4.24,"y":3.55,"color":"blue","shape":0},
    {"x":3.92,"y":4.2,"color":"blue","shape":0,"type":"finish"},
    {"x":6.19,"y":0.32,"color":"teal","shape":3},
    {"x":7.02,"y":0.45,"color":"teal","shape":1,"kind":"chip"},
    {"x":6.61,"y":0.95,"color":"teal","shape":4,"big":true},
    {"x":6.16,"y":1.55,"color":"teal","shape":0,"kind":"sloper"},
    {"x":6.82,"y":1.62,"color":"teal","shape":0,"kind":"edge"},
    {"x":6.54,"y":2.15,"color":"teal","shape":1,"kind":"sloper","big":true},
    {"x":5.9,"y":2.45,"color":"teal","shape":2,"kind":"edge","dir":90},
    {"x":6.72,"y":2.78,"color":"teal","shape":0},
    {"x":6.36,"y":3.2,"color":"teal","shape":3,"kind":"edge"},
    {"x":6.76,"y":3.55,"color":"teal","shape":2,"kind":"sloper"},
    {"x":6.08,"y":3.93,"color":"teal","shape":1,"kind":"edge","dir":90},
    {"x":6.56,"y":4.25,"color":"teal","shape":2,"big":true},
    {"x":6.44,"y":4.66,"color":"teal","shape":0,"type":"finish"},
    {"x":6.24,"y":1.05,"color":"teal","shape":2,"kind":"chip"},
    {"x":6.19,"y":2,"color":"teal","shape":1,"kind":"edge","dir":180},
    {"x":6.89,"y":2.3,"color":"teal","shape":0,"kind":"chip"},
    {"x":8.42,"y":0.35,"color":"green","shape":0},
    {"x":8.92,"y":0.72,"color":"green","shape":1,"kind":"sloper"},
    {"x":8.47,"y":1.05,"color":"green","shape":2,"kind":"chip"},
    {"x":8.97,"y":1.42,"color":"green","shape":0,"kind":"sloper","big":true},
    {"x":8.42,"y":1.78,"color":"green","shape":1,"kind":"chip"},
    {"x":8.92,"y":2.12,"color":"green","shape":2,"kind":"sloper"},
    {"x":8.47,"y":2.48,"color":"green","shape":0},
    {"x":8.97,"y":2.85,"color":"green","shape":1,"kind":"chip"},
    {"x":8.42,"y":3.2,"color":"green","shape":2,"kind":"sloper"},
    {"x":8.92,"y":3.55,"color":"green","shape":0,"big":true},
    {"x":8.47,"y":3.9,"color":"green","shape":1,"kind":"chip"},
    {"x":8.92,"y":4.28,"color":"green","shape":1,"kind":"sloper"},
    {"x":8.42,"y":4.34,"color":"green","shape":2,"kind":"sloper"},
    {"x":8.92,"y":4.69,"color":"green","shape":0,"big":true},
    {"x":8.47,"y":5.04,"color":"green","shape":1,"kind":"chip"},
    {"x":8.92,"y":5.42,"color":"green","shape":1,"kind":"sloper"},
    {"x":8.72,"y":5.8,"color":"green","shape":2,"type":"finish"},
    {"x":10.37,"y":0.35,"color":"coral","shape":0,"kind":"edge","dir":0},
    {"x":10.97,"y":0.7,"color":"coral","shape":1,"kind":"edge","dir":90},
    {"x":10.42,"y":1.05,"color":"coral","shape":2,"kind":"edge","dir":180,"both":true},
    {"x":10.92,"y":1.42,"color":"coral","shape":0,"kind":"edge","dir":270},
    {"x":10.37,"y":1.78,"color":"coral","shape":1,"kind":"edge","dir":90,"both":true},
    {"x":10.97,"y":2.12,"color":"coral","shape":2,"kind":"sloper","big":true},
    {"x":10.42,"y":2.48,"color":"coral","shape":0,"kind":"edge","dir":0},
    {"x":10.92,"y":2.85,"color":"coral","shape":1,"kind":"edge","dir":180},
    {"x":10.37,"y":3.2,"color":"coral","shape":2,"kind":"edge","dir":270},
    {"x":10.97,"y":3.55,"color":"coral","shape":0,"kind":"edge","dir":90},
    {"x":10.42,"y":3.9,"color":"coral","shape":1,"kind":"edge","dir":180},
    {"x":10.92,"y":4.28,"color":"coral","shape":1,"kind":"edge","dir":270},
    {"x":10.42,"y":4.64,"color":"coral","shape":1,"kind":"edge","dir":180},
    {"x":10.92,"y":5.02,"color":"coral","shape":1,"kind":"edge","dir":270},
    {"x":10.67,"y":5.4,"color":"coral","shape":2,"kind":"edge","dir":0,"type":"finish"},
    {"x":13.44,"y":0.46,"color":"red","shape":1},
    {"x":12.91,"y":0.97,"color":"red","shape":2},
    {"x":13.35,"y":1.38,"color":"red","shape":0},
    {"x":12.37,"y":1.95,"color":"red","shape":1},
    {"x":13.43,"y":2.69,"color":"red","shape":2},
    {"x":14.02,"y":1.9,"color":"red","shape":0},
    {"x":14.15,"y":3.11,"color":"red","shape":1},
    {"x":13.32,"y":4.04,"color":"red","shape":0},
    {"x":13.2,"y":4.66,"color":"red","shape":1,"type":"finish"},
    {"x":13.01,"y":3.48,"color":"red","shape":0,"kind":"chip"},
    {"x":15.55,"y":0.35,"color":"orange","shape":0,"kind":"sloper"},
    {"x":16.1,"y":0.72,"color":"orange","shape":1,"kind":"sloper","big":true},
    {"x":15.55,"y":1.08,"color":"orange","shape":2,"kind":"chip"},
    {"x":16.1,"y":1.45,"color":"orange","shape":0,"kind":"sloper"},
    {"x":15.55,"y":1.82,"color":"orange","shape":1,"kind":"sloper","big":true},
    {"x":16.1,"y":2.18,"color":"orange","shape":2,"kind":"chip"},
    {"x":15.55,"y":2.55,"color":"orange","shape":0,"kind":"sloper"},
    {"x":16.1,"y":2.9,"color":"orange","shape":1,"kind":"edge","dir":90},
    {"x":15.55,"y":3.25,"color":"orange","shape":2,"kind":"sloper","big":true},
    {"x":16.1,"y":3.6,"color":"orange","shape":0,"kind":"chip"},
    {"x":15.8,"y":4.2,"color":"orange","shape":0,"kind":"sloper","type":"finish"},
    {"x":17.5,"y":1.01,"color":"white","shape":0,"kind":"edge","dir":310},
    {"x":18.34,"y":0.9,"color":"white","shape":0,"kind":"edge","dir":50},
    {"x":17.61,"y":0.36,"color":"white","shape":2,"kind":"chip"},
    {"x":18.01,"y":1.58,"color":"white","shape":0,"kind":"edge","big":true},
    {"x":17.54,"y":2.13,"color":"white","shape":2,"kind":"edge","big":true,"dir":295},
    {"x":18.03,"y":2.59,"color":"white","shape":2,"big":true},
    {"x":18.63,"y":3.14,"color":"white","shape":2,"kind":"edge","dir":40},
    {"x":17.72,"y":3.45,"color":"white","shape":2,"kind":"edge","dir":305},
    {"x":18.47,"y":4.03,"color":"white","shape":0,"kind":"edge","dir":50},
    {"x":18.02,"y":4.4,"color":"white","shape":2,"kind":"edge","dir":315},
    {"x":18.63,"y":4.41,"color":"white","shape":2,"kind":"edge","dir":40},
    {"x":17.72,"y":4.72,"color":"white","shape":2,"kind":"edge","dir":305},
    {"x":18.47,"y":5.3,"color":"white","shape":0,"kind":"edge","dir":50},
    {"x":18.02,"y":5.67,"color":"white","shape":2,"kind":"edge","dir":315},
    {"x":18.35,"y":6.2,"color":"white","shape":0,"kind":"edge","big":true,"type":"finish"},
    {"x":20.83,"y":0.96,"color":"purple","shape":1},
    {"x":21.24,"y":0.34,"color":"purple","shape":1},
    {"x":21.55,"y":1.09,"color":"purple","shape":2},
    {"x":22.07,"y":0.5,"color":"purple","shape":1},
    {"x":22.18,"y":1.83,"color":"purple","shape":2},
    {"x":22.62,"y":1.89,"color":"purple","shape":1},
    {"x":23,"y":0.92,"color":"purple","shape":1},
    {"x":23.58,"y":1.86,"color":"purple","shape":0},
    {"x":23.64,"y":1.35,"color":"purple","shape":2},
    {"x":22.65,"y":2.85,"color":"purple","shape":2},
    {"x":21.82,"y":2.46,"color":"purple","shape":2},
    {"x":21.05,"y":2.71,"color":"purple","shape":2},
    {"x":21.19,"y":3.86,"color":"purple","shape":0,"type":"finish"},
    {"x":21.93,"y":3.28,"color":"purple","shape":1},
    {"x":27.85,"y":0.35,"color":"blue","shape":1},
    {"x":28.35,"y":0.68,"color":"blue","shape":2},
    {"x":27.85,"y":1.02,"color":"blue","shape":0},
    {"x":28.35,"y":1.35,"color":"blue","shape":1},
    {"x":27.85,"y":1.68,"color":"blue","shape":2},
    {"x":28.35,"y":2.02,"color":"blue","shape":0},
    {"x":27.85,"y":2.35,"color":"blue","shape":1},
    {"x":28.35,"y":2.7,"color":"blue","shape":2},
    {"x":28.1,"y":3.05,"color":"blue","shape":2,"big":true,"type":"finish"},
    {"x":24.75,"y":0.35,"color":"black","shape":0},
    {"x":25.3,"y":0.5,"color":"black","shape":1,"kind":"chip"},
    {"x":24.65,"y":0.85,"color":"black","shape":2},
    {"x":25.15,"y":1.18,"color":"black","shape":0,"kind":"edge","dir":0},
    {"x":25.7,"y":1.35,"color":"black","shape":1,"kind":"sloper"},
    {"x":26.2,"y":1.68,"color":"black","shape":2,"kind":"edge","dir":90},
    {"x":26.55,"y":2.15,"color":"black","shape":0,"kind":"sloper","big":true},
    {"x":26.05,"y":2.45,"color":"black","shape":1},
    {"x":25.55,"y":2.6,"color":"black","shape":2,"kind":"edge","dir":0},
    {"x":25.05,"y":2.9,"color":"black","shape":0,"kind":"sloper","big":true},
    {"x":24.8,"y":3.45,"color":"black","shape":1,"kind":"edge","dir":270},
    {"x":25.3,"y":3.75,"color":"black","shape":2},
    {"x":25.8,"y":4.05,"color":"black","shape":0,"kind":"sloper"},
    {"x":26.15,"y":4.3,"color":"black","shape":1,"big":true},
    {"x":26.55,"y":4.55,"color":"black","shape":2,"big":true,"type":"finish"},
    {"x":27.05,"y":3.9,"color":"white","shape":0,"big":true},
    {"x":27.3,"y":3.15,"color":"white","shape":1,"big":true},
    {"x":27.05,"y":2.4,"color":"white","shape":2,"big":true}
  ],
  "labels": [
    {"x":1.49,"y":-0.14,"text":"First Steps · 3","color":"yellow"},
    {"x":3.94,"y":-0.14,"text":"Blue Sky · 4+","color":"blue"},
    {"x":6.46,"y":-0.14,"text":"Sampler · 6a","color":"teal"},
    {"x":8.7,"y":-0.14,"text":"Zigzag · 6a+","color":"green"},
    {"x":10.67,"y":-0.14,"text":"Razor's Edge · 6c","color":"coral"},
    {"x":13.26,"y":-0.14,"text":"Long Reach · 7a","color":"red"},
    {"x":15.82,"y":-0.14,"text":"Slippery Slope · 7a+","color":"orange"},
    {"x":18.07,"y":-0.14,"text":"Tilted · 7b","color":"white"},
    {"x":22.24,"y":-0.14,"text":"Boulder: The Cave · 6b","color":"purple"},
    {"x":25.6,"y":-0.14,"text":"Boulder: High Rock · 6c+","color":"black"},
    {"x":28.1,"y":-0.14,"text":"Boulder: Pebbles · 3","color":"blue"}
  ],
  "belays": [
    {"x":1.75,"y":4.15},
    {"x":4.17,"y":4.75},
    {"x":6.69,"y":5.21},
    {"x":8.97,"y":6.35},
    {"x":10.92,"y":5.95},
    {"x":13.45,"y":5.21},
    {"x":16.05,"y":4.75},
    {"x":18.6,"y":6.75}
  ],
  "bolts": [
    {"x":1.65,"y":1.96},
    {"x":1.65,"y":2.86},
    {"x":4.01,"y":1.5},
    {"x":4.07,"y":2.86},
    {"x":6.59,"y":1.96},
    {"x":6.59,"y":2.86},
    {"x":6.59,"y":3.76},
    {"x":8.72,"y":1.96},
    {"x":8.72,"y":2.86},
    {"x":8.72,"y":3.76},
    {"x":8.72,"y":4.66},
    {"x":10.67,"y":1.96},
    {"x":10.67,"y":2.86},
    {"x":10.67,"y":3.76},
    {"x":10.67,"y":4.66},
    {"x":13.35,"y":1.96},
    {"x":13.35,"y":2.86},
    {"x":13.35,"y":3.76},
    {"x":15.8,"y":1.96},
    {"x":15.8,"y":2.86},
    {"x":18.15,"y":2.17},
    {"x":18.29,"y":3.32},
    {"x":18.46,"y":4.34},
    {"x":18.46,"y":5.24}
  ],
  "anchors": [
    {"x":1.7,"y":3.9},
    {"x":4.12,"y":4.5},
    {"x":6.64,"y":4.96},
    {"x":8.92,"y":6.1},
    {"x":10.87,"y":5.7},
    {"x":13.4,"y":4.96},
    {"x":16,"y":4.5},
    {"x":18.68,"y":6.5}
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
