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
  "spawn": {"x": 15.65},
  "rope": true,
  "holds": [
    {"x": 1, "y": 0.3, "color": "yellow", "shape": 0},
    {"x": 1.6, "y": 0.38, "color": "yellow", "shape": 1},
    {"x": 1.3, "y": 0.66, "color": "yellow", "shape": 2},
    {"x": 0.88, "y": 0.88, "color": "yellow", "shape": 1},
    {"x": 1.72, "y": 0.94, "color": "yellow", "shape": 0},
    {"x": 1.26, "y": 1.12, "color": "yellow", "shape": 1},
    {"x": 1.02, "y": 1.3, "color": "yellow", "shape": 0},
    {"x": 1.56, "y": 1.32, "color": "yellow", "shape": 2},
    {"x": 0.94, "y": 1.58, "color": "yellow", "shape": 2},
    {"x": 1.62, "y": 1.62, "color": "yellow", "shape": 0},
    {"x": 1.3, "y": 1.78, "color": "yellow", "shape": 1},
    {"x": 1.82, "y": 1.98, "color": "yellow", "shape": 2},
    {"x": 0.92, "y": 2.08, "color": "yellow", "shape": 0},
    {"x": 1.52, "y": 2.22, "color": "yellow", "shape": 2},
    {"x": 1.22, "y": 2.38, "color": "yellow", "shape": 0},
    {"x": 0.84, "y": 2.52, "color": "yellow", "shape": 1},
    {"x": 1.28, "y": 2.7, "color": "yellow", "shape": 1},
    {"x": 1.64, "y": 2.68, "color": "yellow", "shape": 2},
    {"x": 1.8, "y": 3, "color": "yellow", "shape": 0},
    {"x": 0.96, "y": 3.02, "color": "yellow", "shape": 2},
    {"x": 1.32, "y": 3.22, "color": "yellow", "shape": 1},
    {"x": 1.62, "y": 3.3, "color": "yellow", "shape": 0},
    {"x": 0.98, "y": 3.4, "color": "yellow", "shape": 1},
    {"x": 1.56, "y": 3.6, "color": "yellow", "shape": 0},
    {"x": 1, "y": 3.7, "color": "yellow", "shape": 2},
    {"x": 1.3, "y": 3.84, "color": "yellow", "shape": 1},
    {"x": 1.64, "y": 4.04, "color": "yellow", "shape": 1},
    {"x": 1.06, "y": 4.16, "color": "yellow", "shape": 0},
    {"x": 1.36, "y": 4.34, "color": "yellow", "shape": 2},
    {"x": 1.34, "y": 4.66, "color": "yellow", "shape": 2, "type": "finish"},
    {"x": 3.65, "y": 0.32, "color": "blue", "shape": 0},
    {"x": 4.48, "y": 0.45, "color": "blue", "shape": 1},
    {"x": 4.07, "y": 0.95, "color": "blue", "shape": 2},
    {"x": 3.62, "y": 1.55, "color": "blue", "shape": 0},
    {"x": 4.28, "y": 1.62, "color": "blue", "shape": 1},
    {"x": 4, "y": 2.15, "color": "blue", "shape": 2},
    {"x": 3.36, "y": 2.45, "color": "blue", "shape": 0},
    {"x": 4.18, "y": 2.78, "color": "blue", "shape": 1},
    {"x": 3.82, "y": 3.2, "color": "blue", "shape": 2},
    {"x": 4.22, "y": 3.55, "color": "blue", "shape": 0},
    {"x": 3.54, "y": 3.93, "color": "blue", "shape": 1},
    {"x": 4.02, "y": 4.25, "color": "blue", "shape": 2},
    {"x": 3.9, "y": 4.66, "color": "blue", "shape": 0, "type": "finish"},
    {"x": 6.75, "y": 0.46, "color": "red", "shape": 1},
    {"x": 6.22, "y": 0.97, "color": "red", "shape": 2},
    {"x": 6.66, "y": 1.38, "color": "red", "shape": 0},
    {"x": 5.68, "y": 1.95, "color": "red", "shape": 1},
    {"x": 6.74, "y": 2.69, "color": "red", "shape": 2},
    {"x": 7.33, "y": 1.9, "color": "red", "shape": 0},
    {"x": 7.46, "y": 3.11, "color": "red", "shape": 1},
    {"x": 6.63, "y": 4.04, "color": "red", "shape": 0},
    {"x": 6.51, "y": 4.66, "color": "red", "shape": 1, "type": "finish"},
    {"x": 9.01, "y": 0.96, "color": "purple", "shape": 1},
    {"x": 9.42, "y": 0.34, "color": "purple", "shape": 1},
    {"x": 9.73, "y": 1.09, "color": "purple", "shape": 2},
    {"x": 10.25, "y": 0.5, "color": "purple", "shape": 1},
    {"x": 10.36, "y": 1.83, "color": "purple", "shape": 2},
    {"x": 10.8, "y": 1.89, "color": "purple", "shape": 1},
    {"x": 11.18, "y": 0.92, "color": "purple", "shape": 1},
    {"x": 11.76, "y": 1.86, "color": "purple", "shape": 0},
    {"x": 11.82, "y": 1.35, "color": "purple", "shape": 2},
    {"x": 10.83, "y": 2.85, "color": "purple", "shape": 2},
    {"x": 10, "y": 2.46, "color": "purple", "shape": 2},
    {"x": 9.23, "y": 2.71, "color": "purple", "shape": 2},
    {"x": 9.37, "y": 3.86, "color": "purple", "shape": 0, "type": "finish"},
    {"x": 10.11, "y": 3.28, "color": "purple", "shape": 1},
    {"x": 13.25, "y": 0.32, "color": "teal", "shape": 3},
    {"x": 14.08, "y": 0.45, "color": "teal", "shape": 1, "kind": "chip"},
    {"x": 13.67, "y": 0.95, "color": "teal", "shape": 4, "big": true},
    {"x": 13.22, "y": 1.55, "color": "teal", "shape": 0, "kind": "sloper"},
    {"x": 13.88, "y": 1.62, "color": "teal", "shape": 0, "kind": "edge"},
    {"x": 13.6, "y": 2.15, "color": "teal", "shape": 1, "kind": "sloper", "big": true},
    {"x": 12.96, "y": 2.45, "color": "teal", "shape": 2, "kind": "edge", "dir": 90},
    {"x": 13.78, "y": 2.78, "color": "teal", "shape": 0},
    {"x": 13.42, "y": 3.2, "color": "teal", "shape": 3, "kind": "edge"},
    {"x": 13.82, "y": 3.55, "color": "teal", "shape": 2, "kind": "sloper"},
    {"x": 13.14, "y": 3.93, "color": "teal", "shape": 1, "kind": "edge", "dir": 90},
    {"x": 13.62, "y": 4.25, "color": "teal", "shape": 2, "big": true},
    {"x": 13.5, "y": 4.66, "color": "teal", "shape": 0, "type": "finish"},
    {"x": 13.3, "y": 1.05, "color": "teal", "shape": 2, "kind": "chip"},
    {"x": 13.25, "y": 2, "color": "teal", "shape": 1, "kind": "edge", "dir": 180},
    {"x": 13.95, "y": 2.3, "color": "teal", "shape": 0, "kind": "chip"},
    {"x": 6.32, "y": 3.48, "color": "red", "shape": 0, "kind": "chip"},
    {"x": 15.35, "y": 1.01, "color": "white", "shape": 0, "kind": "edge", "dir": 310},
    {"x": 16.19, "y": 0.9, "color": "white", "shape": 0, "kind": "edge", "dir": 50},
    {"x": 15.46, "y": 0.36, "color": "white", "shape": 2, "kind": "chip"},
    {"x": 15.86, "y": 1.58, "color": "white", "shape": 0, "kind": "edge", "big": true},
    {"x": 15.39, "y": 2.13, "color": "white", "shape": 2, "kind": "edge", "big": true, "dir": 295},
    {"x": 15.88, "y": 2.59, "color": "white", "shape": 2, "big": true},
    {"x": 16.48, "y": 3.14, "color": "white", "shape": 2, "kind": "edge", "dir": 40},
    {"x": 15.57, "y": 3.45, "color": "white", "shape": 2, "kind": "edge", "dir": 305},
    {"x": 16.32, "y": 4.03, "color": "white", "shape": 0, "kind": "edge", "dir": 50},
    {"x": 15.87, "y": 4.4, "color": "white", "shape": 2, "kind": "edge", "dir": 315},
    {"x": 16.2, "y": 4.93, "color": "white", "shape": 0, "kind": "edge", "big": true, "type": "finish"},
    {"x": 2.55, "y": 0.35, "color": "green", "shape": 0},
    {"x": 3.05, "y": 0.72, "color": "green", "shape": 1, "kind": "sloper"},
    {"x": 2.6, "y": 1.05, "color": "green", "shape": 2, "kind": "chip"},
    {"x": 3.1, "y": 1.42, "color": "green", "shape": 0, "kind": "sloper", "big": true},
    {"x": 2.55, "y": 1.78, "color": "green", "shape": 1, "kind": "chip"},
    {"x": 3.05, "y": 2.12, "color": "green", "shape": 2, "kind": "sloper"},
    {"x": 2.6, "y": 2.48, "color": "green", "shape": 0},
    {"x": 3.1, "y": 2.85, "color": "green", "shape": 1, "kind": "chip"},
    {"x": 2.55, "y": 3.2, "color": "green", "shape": 2, "kind": "sloper"},
    {"x": 3.05, "y": 3.55, "color": "green", "shape": 0, "big": true},
    {"x": 2.6, "y": 3.9, "color": "green", "shape": 1, "kind": "chip"},
    {"x": 3.05, "y": 4.28, "color": "green", "shape": 1, "kind": "sloper"},
    {"x": 2.85, "y": 4.66, "color": "green", "shape": 2, "type": "finish"},
    {"x": 8.1, "y": 0.35, "color": "coral", "shape": 0, "kind": "edge", "dir": 0},
    {"x": 8.7, "y": 0.7, "color": "coral", "shape": 1, "kind": "edge", "dir": 90},
    {"x": 8.15, "y": 1.05, "color": "coral", "shape": 2, "kind": "edge", "dir": 180, "both": true},
    {"x": 8.65, "y": 1.42, "color": "coral", "shape": 0, "kind": "edge", "dir": 270},
    {"x": 8.1, "y": 1.78, "color": "coral", "shape": 1, "kind": "edge", "dir": 90, "both": true},
    {"x": 8.7, "y": 2.12, "color": "coral", "shape": 2, "kind": "sloper", "big": true},
    {"x": 8.15, "y": 2.48, "color": "coral", "shape": 0, "kind": "edge", "dir": 0},
    {"x": 8.65, "y": 2.85, "color": "coral", "shape": 1, "kind": "edge", "dir": 180},
    {"x": 8.1, "y": 3.2, "color": "coral", "shape": 2, "kind": "edge", "dir": 270},
    {"x": 8.7, "y": 3.55, "color": "coral", "shape": 0, "kind": "edge", "dir": 90},
    {"x": 8.15, "y": 3.9, "color": "coral", "shape": 1, "kind": "edge", "dir": 180},
    {"x": 8.65, "y": 4.28, "color": "coral", "shape": 1, "kind": "edge", "dir": 270},
    {"x": 8.4, "y": 4.66, "color": "coral", "shape": 2, "kind": "edge", "dir": 0, "type": "finish"},
    {"x": 17.55, "y": 0.35, "color": "orange", "shape": 0, "kind": "sloper"},
    {"x": 18.1, "y": 0.72, "color": "orange", "shape": 1, "kind": "sloper", "big": true},
    {"x": 17.55, "y": 1.08, "color": "orange", "shape": 2, "kind": "chip"},
    {"x": 18.1, "y": 1.45, "color": "orange", "shape": 0, "kind": "sloper"},
    {"x": 17.55, "y": 1.82, "color": "orange", "shape": 1, "kind": "sloper", "big": true},
    {"x": 18.1, "y": 2.18, "color": "orange", "shape": 2, "kind": "chip"},
    {"x": 17.55, "y": 2.55, "color": "orange", "shape": 0, "kind": "sloper"},
    {"x": 18.1, "y": 2.9, "color": "orange", "shape": 1, "kind": "edge", "dir": 90},
    {"x": 17.55, "y": 3.25, "color": "orange", "shape": 2, "kind": "sloper", "big": true},
    {"x": 18.1, "y": 3.6, "color": "orange", "shape": 0, "kind": "chip"},
    {"x": 17.55, "y": 3.95, "color": "orange", "shape": 1, "kind": "sloper"},
    {"x": 18.1, "y": 4.3, "color": "orange", "shape": 2, "kind": "sloper"},
    {"x": 17.8, "y": 4.66, "color": "orange", "shape": 0, "kind": "sloper", "type": "finish"}
  ],
  "labels": [
    {"x": 1.3, "y": -0.14, "text": "Yellow - Easy", "color": "yellow"},
    {"x": 3.9, "y": -0.14, "text": "Blue - Medium", "color": "blue"},
    {"x": 6.5, "y": -0.14, "text": "Red - Hard", "color": "red"},
    {"x": 9.07, "y": -0.14, "text": "Boulder", "color": "purple"},
    {"x": 13.5, "y": -0.14, "text": "Teal - Holds lab", "color": "teal"},
    {"x": 2.85, "y": -0.14, "text": "Green - Traverse", "color": "green"},
    {"x": 8.4, "y": -0.14, "text": "Coral - Edges", "color": "coral"},
    {"x": 17.8, "y": -0.14, "text": "Orange - Slopers", "color": "orange"}
  ],
  "belays": [
    {"x": 1.59, "y": 5.21},
    {"x": 4.15, "y": 5.21},
    {"x": 6.76, "y": 5.21},
    {"x": 9.62, "y": 4.41},
    {"x": 13.75, "y": 5.21},
    {"x": 3.1, "y": 5.21},
    {"x": 8.65, "y": 5.21},
    {"x": 18.05, "y": 5.21}
  ],
  "bolts": [
    {"x": 1.49, "y": 1.96},
    {"x": 6.66, "y": 1.96},
    {"x": 9.52, "y": 1.16},
    {"x": 13.65, "y": 1.96},
    {"x": 1.49, "y": 2.86},
    {"x": 4.05, "y": 2.86},
    {"x": 6.66, "y": 2.86},
    {"x": 10.52, "y": 1.38},
    {"x": 13.65, "y": 2.86},
    {"x": 1.49, "y": 3.76},
    {"x": 4.05, "y": 3.76},
    {"x": 6.66, "y": 3.76},
    {"x": 9.54, "y": 3.24},
    {"x": 13.65, "y": 3.76},
    {"x": 10.33, "y": 2.65},
    {"x": 11.33, "y": 2.26},
    {"x": 3.99, "y": 1.5},
    {"x": 16, "y": 2.17},
    {"x": 16.14, "y": 3.32},
    {"x": 16.31, "y": 4.34},
    {"x": 2.85, "y": 1.96},
    {"x": 2.85, "y": 2.86},
    {"x": 2.85, "y": 3.76},
    {"x": 8.4, "y": 1.96},
    {"x": 8.4, "y": 2.86},
    {"x": 8.4, "y": 3.76},
    {"x": 17.8, "y": 1.96},
    {"x": 17.8, "y": 2.86},
    {"x": 17.8, "y": 3.76}
  ],
  "anchors": [
    {"x": 1.54, "y": 4.96},
    {"x": 4.1, "y": 4.96},
    {"x": 6.71, "y": 4.96},
    {"x": 9.57, "y": 4.16},
    {"x": 13.7, "y": 4.96},
    {"x": 16.53, "y": 5.26},
    {"x": 3.05, "y": 4.96},
    {"x": 8.6, "y": 4.96},
    {"x": 18.0, "y": 4.96}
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
