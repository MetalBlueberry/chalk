/* Chalk — recognises the figure 8 you draw to tie into the rope. */
(function (global) {
  'use strict';

  const N = 64;
  const MIN_HEIGHT = 80; // px
  const TOLERANCE = 0.3; // mean distance to the ideal shape, in a box that runs from -1 to 1

  // N points evenly spaced along the path
  function resample(points) {
    const at = [0];
    for (let i = 1; i < points.length; i++) {
      at.push(at[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y));
    }
    const total = at[at.length - 1];
    const out = [];
    let j = 1;
    for (let i = 0; i < N; i++) {
      const s = (i / N) * total;
      while (j < points.length - 1 && at[j] < s) j++;
      const t = (s - at[j - 1]) / (at[j] - at[j - 1] || 1);
      out.push({
        x: points[j - 1].x + (points[j].x - points[j - 1].x) * t,
        y: points[j - 1].y + (points[j].y - points[j - 1].y) * t,
      });
    }
    return out;
  }

  function measure(points) {
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    const left = Math.min(...xs);
    const top = Math.min(...ys);
    return { left, top, w: Math.max(...xs) - left, h: Math.max(...ys) - top };
  }

  // Stretched to fill the same box, so size and proportions don't matter
  function normalize(points) {
    const b = measure(points);
    return points.map((p) => ({ x: ((p.x - b.left) / (b.w || 1)) * 2 - 1, y: ((p.y - b.top) / (b.h || 1)) * 2 - 1 }));
  }

  const trace = (fn) => normalize(resample(Array.from({ length: 257 }, (_, i) => fn(i / 256))));
  const TAU = Math.PI * 2;
  // An 8 that crosses in the middle, and two circles one on the other (either way round)
  const circles = (side) => (t) => (t < 0.5
    ? { x: side * Math.sin(t * 2 * TAU), y: Math.cos(t * 2 * TAU) - 1 }
    : { x: side * Math.sin((t - 0.5) * 2 * TAU), y: 1 - Math.cos((t - 0.5) * 2 * TAU) });
  const SHAPES = [
    trace((t) => ({ x: Math.sin(2 * t * TAU), y: -Math.cos(t * TAU) })),
    trace(circles(1)),
    trace(circles(-1)),
  ];

  // Whether a single stroke of screen points is an upright 8. It may start anywhere, going either way.
  function isFigure8(points) {
    if (points.length < 8) return false;
    const box = measure(points);
    if (box.h < MIN_HEIGHT || box.h < box.w * 1.1 || box.w < box.h * 0.2) return false;
    const drawn = normalize(resample(points));
    for (const shape of SHAPES) {
      for (let start = 0; start < N; start++) {
        for (const way of [1, -1]) {
          let sum = 0;
          for (let i = 0; i < N; i++) {
            const p = shape[(start + way * i + N) % N];
            sum += Math.hypot(drawn[i].x - p.x, drawn[i].y - p.y);
          }
          if (sum / N <= TOLERANCE) return true;
        }
      }
    }
    return false;
  }

  global.ChalkKnot = { isFigure8 };
})(window);
