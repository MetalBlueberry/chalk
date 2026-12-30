/* Chalk — the help screen: hold types and a quick reference of positions.
 * Figures and labels are computed with the game's own physics, so the guide can't drift from the rules.
 */
(function (global) {
  'use strict';
  const P = global.ChalkPhysics;

  function drawPose(canvas, pose, ev) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = 240, h = 220;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Fit world around pelvis
    const scale = 84;
    const minY = Math.min(0, pose.pelvisY - 1.15);
    const cx = w * 0.5;
    const toX = (wx) => cx + (wx - 1.30) * scale;
    const toY = (wy) => h - 18 - (wy - minY) * scale;

    // Wall T-nut grid
    ctx.fillStyle = '#e0d3bc';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(92,72,48,0.18)';
    for (let y = 0; y <= 3; y += 0.35) {
      for (let x = 0.25; x <= 2.4; x += 0.35) {
        ctx.beginPath();
        ctx.arc(toX(x), toY(y), 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Floor mat if visible
    const matY = toY(0);
    if (matY < h) {
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(0, matY, w, h - matY);
    }

    // Draw the holds under anchored limbs
    const holds = P.LIMB_KEYS.map((k) => pose.limbs[k]).filter((l) => l.anchored && (pose.onWall || l.y !== 0));
    for (const { x: hx, y: hy, grip } of holds) {
      if (grip) { // a bit larger than life, to see which way it faces
        const H = global.ChalkHolds;
        H.drawHold(ctx, toX(hx), toY(hy), H.radiusOf(grip) * scale * 1.4, { ...grip, color: 'teal' });
        continue;
      }
      ctx.fillStyle = '#f97316';
      ctx.strokeStyle = '#7c2d12';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(toX(hx), toY(hy), 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Draw legs behind torso
    for (const k of ['LF', 'RF']) drawLimb(ctx, ev, k, toX, toY, scale);

    // Torso
    const b = ev.body;
    ctx.save();
    ctx.translate(toX(b.pelvisX), toY(b.pelvisY));
    ctx.rotate(-pose.tilt);
    const th = P.CONFIG.torsoHeight * scale;
    const sw = P.CONFIG.shoulderHalfWidth * scale;
    const hw = P.CONFIG.hipHalfWidth * scale;
    ctx.fillStyle = '#0ea5e9';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-hw, 0);
    ctx.lineTo(hw, 0);
    ctx.lineTo(sw * 1.06, -th);
    ctx.lineTo(-sw * 1.06, -th);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Arms on top
    for (const k of ['LH', 'RH']) drawLimb(ctx, ev, k, toX, toY, scale);

    // Head
    ctx.fillStyle = '#f1c29b';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(toX(b.headX), toY(b.headY), P.CONFIG.headRadius * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Balance cue: where the hips hang compared with the span of the feet on holds
    const feet = ['LF', 'RF'].filter((k) => pose.limbs[k].anchored).map((k) => pose.limbs[k]);
    if (pose.onWall && feet.length) {
      const lowY = toY(Math.min(...feet.map((f) => f.y))) + 13;
      const xs = feet.map((f) => toX(f.x));
      ctx.save();
      ctx.strokeStyle = '#0f172a';
      ctx.lineCap = 'round';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(Math.min(...xs) - 9, lowY);
      ctx.lineTo(Math.max(...xs) + 9, lowY);
      ctx.stroke();
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(toX(b.pelvisX), toY(b.pelvisY));
      ctx.lineTo(toX(b.pelvisX), lowY);
      ctx.stroke();
      ctx.restore();
    }

    // CoM dot
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(toX(b.pelvisX), toY(b.pelvisY), 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  function drawLimb(ctx, ev, k, toX, toY, scale) {
    const ik = ev.ik[k];
    const meta = P.LIMB_META[k];
    const col = P.stressToColor(ev.tensions[k]);
    const wu = (meta.isArm ? 0.082 : 0.105) * scale;
    const wl = (meta.isArm ? 0.068 : 0.085) * scale;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = wu + 3.5;
    ctx.beginPath();
    ctx.moveTo(toX(ik.rootX), toY(ik.rootY));
    ctx.lineTo(toX(ik.jointX), toY(ik.jointY));
    ctx.lineTo(toX(ik.endX), toY(ik.endY));
    ctx.stroke();

    ctx.strokeStyle = col;
    ctx.lineWidth = wu;
    ctx.beginPath();
    ctx.moveTo(toX(ik.rootX), toY(ik.rootY));
    ctx.lineTo(toX(ik.jointX), toY(ik.jointY));
    ctx.stroke();
    ctx.lineWidth = wl;
    ctx.beginPath();
    ctx.moveTo(toX(ik.jointX), toY(ik.jointY));
    ctx.lineTo(toX(ik.endX), toY(ik.endY));
    ctx.stroke();
    ctx.restore();
  }

  // Board order: positions (P1, P2, ...), kinds of hold (H), then the test-only T poses
  const byId = (a, b) => 'PHT'.indexOf(a.id[0]) - 'PHT'.indexOf(b.id[0]) || a.id.slice(1) - b.id.slice(1);
  const titleOf = (pose) => `${pose.id} · ${pose.guide ? pose.guide.title : pose.name}`;

  const HOLD_GUIDE = [
    { title: 'Jug', tip: 'Easy from any direction. Has a bolt in the middle.', hold: {} },
    { title: 'Sloper', tip: 'Smooth and round. Your hand works much harder; feet stand on it as usual.', hold: { kind: 'sloper' } },
    { title: 'Edge', tip: 'A ledge with a shadowed slot along one side. Pull or stand into the slot: hang below a slot on top, or stand right over it. The further you load it from that way, the worse it gets, hands and feet.', hold: { kind: 'edge' }, variants: [0, 45, 90, 180].map((dir, shape) => ({ kind: 'edge', shape, dir })) },
    { title: 'Two-way edge', tip: 'A slot on both opposite sides: top and bottom, or left and right. Load it into whichever suits you.', hold: { kind: 'edge', both: true }, variants: [0, 90, 45].map((dir, shape) => ({ kind: 'edge', shape, dir, both: true })) },
    { title: 'Foot chip', tip: 'Tiny. Only feet can use it.', hold: { kind: 'chip' } },
    { title: 'Big', tip: 'Any of jug, sloper or edge can be big: two limbs fit, so you can match hands or share with a foot.', hold: { big: true }, variants: [{ big: true }, { big: true, kind: 'sloper' }, { big: true, kind: 'edge' }] },
  ];

  function holdCard({ title, tip, hold, turns, variants }) {
    const H = global.ChalkHolds;
    const list = variants || H.SHAPES[hold.kind || 'jug'].map((_, shape) => ({ ...hold, shape, dir: turns ? turns[shape % turns.length] : 0 }));
    const card = document.createElement('article');
    card.className = 'guide-card hold-card';
    card.innerHTML = `<canvas></canvas><h3>${title}</h3><p>${tip}</p>`;
    const canvas = card.querySelector('canvas');
    const dpr = Math.min(global.devicePixelRatio || 1, 2);
    const w = 240, h = 70;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#e0d3bc';
    ctx.fillRect(0, 0, w, h);
    const step = w / list.length;
    list.forEach((o, i) => {
      // True relative sizes, scaled up to be readable
      H.drawHold(ctx, step * (i + 0.5), h / 2 - (o.kind === 'edge' ? 4 : 0), H.radiusOf(o) * 140, { ...o, color: 'teal' });
    });
    return card;
  }

  // Which way to load an edge: a hand hooks the slot and pulls away, a foot pushes into it
  function drawEdge(canvas) {
    const H = global.ChalkHolds;
    const dpr = Math.min(global.devicePixelRatio || 1, 2);
    const w = 240, h = 200;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#e0d3bc';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(92,72,48,0.3)';
    ctx.fillRect(w / 2, 6, 1, h - 12);
    ctx.fillRect(6, h / 2, w - 12, 1);
    ctx.textAlign = 'center';
    // [panel x, panel y, slot direction, hold, body part, its name, words]
    const panels = [
      [0, 0, 0, [60, 28], [60, 68], 'elbow', 'Hand: hang below'],
      [120, 0, 0, [60, 60], [60, 22], 'knee', 'Foot: stand over'],
      [0, 100, 270, [82, 34], [30, 58], 'elbow', 'Hand: pull away'],
      [120, 100, 270, [38, 56], [86, 30], 'knee', 'Foot: push into'],
    ];
    for (const [px, py, dir, [hx, hy], [bx, by], part, words] of panels) {
      const hand = part === 'elbow';
      ctx.save();
      ctx.translate(px, py);
      H.drawHold(ctx, hx, hy, H.radiusOf({}) * 170, { kind: 'edge', shape: 0, dir, color: 'teal' });
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(hx, hy);
      ctx.stroke();
      ctx.fillStyle = '#0ea5e9';
      ctx.beginPath();
      ctx.arc(bx, by, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.stroke();
      // The force on the hold: a hand pulls towards the elbow, a foot pushes away from the knee
      const angle = hand ? Math.atan2(by - hy, bx - hx) : Math.atan2(hy - by, hx - bx);
      const tip = hand ? 26 : -12;
      const at = [hx + Math.cos(angle) * tip, hy + Math.sin(angle) * tip];
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.moveTo(at[0] + Math.cos(angle) * 9, at[1] + Math.sin(angle) * 9);
      for (const turn of [2.4, -2.4]) ctx.lineTo(at[0] + Math.cos(angle + turn) * 8, at[1] + Math.sin(angle + turn) * 8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 9px system-ui, sans-serif';
      ctx.fillText(part, bx + (dir ? 0 : 30), by + (dir ? (by > hy ? 17 : -11) : 3));
      ctx.font = '900 11px system-ui, sans-serif';
      ctx.fillText(words, 60, 93);
      ctx.restore();
    }
  }

  function edgeCard() {
    const card = document.createElement('article');
    card.className = 'guide-card explained';
    card.innerHTML = '<h3>How to load an edge</h3><div class="panes"><div class="pane"><canvas style="aspect-ratio: 240 / 200"></canvas></div></div>' +
      '<p class="note">A hand hooks the slot and pulls away from it. A foot pushes into it, with your knee on the slot side. What counts is your forearm or shin.</p>';
    drawEdge(card.querySelector('canvas'));
    return card;
  }

  // How effort is worked out, with every number taken from strain.js
  function effortCards() {
    const S = global.ChalkStrain;
    const percent = (v) => `${Math.round(v * 100)}%`;
    const colourOf = (strain) => (strain <= S.GREEN ? 'green' : strain <= S.YELLOW ? 'yellow' : 'red');
    const lasts = (strain) => {
      const rate = S.tireRate(strain);
      if (rate <= 0) return 'recovers';
      const seconds = 1 / rate;
      return seconds > 90 ? 'minutes' : `${Math.round(seconds)} s`;
    };
    const works = (strain) => `<td class="strain-${colourOf(strain)}">${percent(strain)}</td><td>${lasts(strain)}</td>`;
    const table = (head, rows) => `<table class="rules"><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr>${rows.map((r) => `<tr>${r}</tr>`).join('')}</table>`;
    const card = (title, html) => {
      const el = document.createElement('article');
      el.className = 'guide-card explained rules-card';
      el.innerHTML = `<h3>${title}</h3>${html}`;
      return el;
    };

    // The same body on different holds, standing on two good feet: with both hands at `y`, and with only the right one
    const strainOn = (y, grip, both) => S.evaluate({
      onWall: true, pelvisX: 1.3, pelvisY: 1, tilt: 0,
      limbs: {
        LH: { x: 1, y, anchored: both, grip: grip(-1) },
        RH: { x: 1.6, y, anchored: true, grip: grip(1) },
        LF: { x: 1.1, y: 0.2, anchored: true },
        RF: { x: 1.5, y: 0.2, anchored: true },
      },
    }).strain.RH;
    const tryHold = (name, y, grip) => {
      const both = strainOn(y, grip, true);
      return `<td>${name}</td><td class="strain-${colourOf(both)}">${percent(both)}</td>${works(strainOn(y, grip, false))}`;
    };
    const edge = (dir, turn = 0) => (side) => ({ kind: 'edge', dir: (dir + side * turn + 360) % 360 });
    const high = 1.9;
    const waist = 1.15;

    const limits = (rows) => rows.map(([name, ...most]) => `<td>${name}</td>${most.map((v) => `<td>${v ? percent(v) : '–'}</td>`).join('')}`);
    return [
      card('1 · What a limb feels', `
        <p>Your hands and feet share your weight in the way that costs you least. Each limb then works at a share of its full strength. Its <b>weakest part</b> decides: elbow or knee, shoulder or hip, or its grip on the hold.</p>
        ${table(['Works at', 'Fresh limb slips after'], [0.15, 0.3, 0.4, 0.5, 0.6, 0.7].map(works))}
        <p>Sweaty hands tire up to twice as fast: chalk up. A hand or foot off the wall recovers.</p>`),
      card('2 · What each hold gives', `
        <p>The most load, as a share of your weight, that keeps a <b>hand</b> green on a straight arm:</p>
        ${table(['Hand on', 'Its way', 'Across', 'Backwards', 'Holding you in'], limits(S.LIMITS.hands))}
        <p>Your body hangs a bit out from the wall, so your hands always have to <b>hold you in</b> as well. That is what makes slopers and edges tiring. The loads add up.</p>
        <p>An edge only holds you in while you pull its own way at least as hard. If not, your fingers start to slip and the hand tires fast, <b>even when the dial is green</b>: the dial shows the angle, the colour of the hand shows the work.</p>
        <p><b>Upside-down edges</b> are best below your shoulders: your fingers curl up behind them, so they need about a third of that pull and hold you in as well as a jug. Above your head they lose that.</p>
        ${table(['Foot on', 'Its way', 'Across', 'Backwards'], limits(S.LIMITS.feet))}
        <p>A foot can carry all your weight on any hold, unless it is an edge turned the wrong way. What tires a leg is its bent knee, or hips far from the foot.</p>`),
      card('3 · Same body, different holds', `
        <p>Standing tall on two good feet. When one hand lets go to reach, the other takes it all:</p>
        ${table(['Hands on', 'Both on', 'One on', 'It slips after'], [
          tryHold('Jugs, overhead', high, () => null),
          tryHold('Edges, overhead', high, edge(0)),
          tryHold('Slopers, overhead', high, () => ({ kind: 'sloper' })),
          tryHold('Side pulls, overhead', high, edge(0, -90)),
          tryHold('Edges to push out on, overhead', high, edge(0, 90)),
          tryHold('Upside-down edges, overhead', high, edge(180)),
          tryHold('Jugs, at the waist', waist, () => null),
          tryHold('Upside-down edges, at the waist', waist, edge(180)),
        ])}`),
      card('4 · The effort score', `
        <p>Every second adds the <b>square</b> of the work of each part of each limb, plus how far you are out of balance. So one limb at 80% costs as much as four at 40%: spread the load.</p>
        <p>Standing tall is almost free. Holding a limb in the air costs a little, and so does each hand move with no foot on. The score only goes up; what makes you fall is a tired limb slipping.</p>
        <p><b>To climb cheaply:</b> feet first, legs straight, arms long, hips over your feet, and be quick on slopers and thin edges.</p>`),
    ];
  }

  // A faint climber to copy, as a layout image (see level.js). `limbs` says where each hand and foot is;
  // one with `free` set is in the air
  function ghost(hips, limbs) {
    const all = {};
    for (const k of P.LIMB_KEYS) all[k] = { x: limbs[k].x, y: limbs[k].y, anchored: !limbs[k].free };
    const { body, ik } = P.computeSkeleton(hips.x, hips.y, 0, all);
    const head = P.CONFIG.headRadius;
    const points = [[body.headX, body.headY + head]];
    for (const k of P.LIMB_KEYS) points.push([body.anchors[k].x, body.anchors[k].y], [ik[k].jointX, ik[k].jointY], [all[k].x, all[k].y]);
    const pad = 0.12;
    const left = Math.min(...points.map((p) => p[0])) - pad;
    const right = Math.max(...points.map((p) => p[0])) + pad;
    const bottom = Math.min(...points.map((p) => p[1])) - pad;
    const top = Math.max(...points.map((p) => p[1])) + pad;
    const px = 200; // per metre
    const at = (x, y) => `${((x - left) * px).toFixed(1)},${((top - y) * px).toFixed(1)}`;
    const lines = P.LIMB_KEYS.map((k) => `<polyline points="${at(body.anchors[k].x, body.anchors[k].y)} ${at(ik[k].jointX, ik[k].jointY)} ${at(all[k].x, all[k].y)}"/>`);
    const torso = ['LF', 'RF', 'RH', 'LH'].map((k) => at(body.anchors[k].x, body.anchors[k].y)).join(' ');
    const [hx, hy] = at(body.headX, body.headY).split(',');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round((right - left) * px)}" height="${Math.round((top - bottom) * px)}">` +
      `<g opacity="0.4" fill="none" stroke="#0f172a" stroke-width="13" stroke-linecap="round" stroke-linejoin="round">${lines.join('')}` +
      `<polygon points="${torso}" fill="#0f172a"/><circle cx="${hx}" cy="${hy}" r="${head * px - 6}" fill="#0f172a"/></g></svg>`;
    return { x: (left + right) / 2, y: (top + bottom) / 2, w: right - left, src: `data:image/svg+xml,${encodeURIComponent(svg)}` };
  }

  function renderGuide(container) {
    const items = P.BENCHMARK_POSES.filter((pose) => pose.id[0] === 'P')
      .sort(byId)
      .map((pose) => {
        const ev = global.ChalkStrain.evaluate(pose);
        return { pose, ev, effort: ev.effort };
      });

    container.textContent = '';
    const heading = (text) => {
      const h = document.createElement('h4');
      h.className = 'guide-heading';
      h.textContent = text;
      container.appendChild(h);
    };
    heading('Holds');
    for (const entry of HOLD_GUIDE) container.appendChild(holdCard(entry));
    container.appendChild(edgeCard());
    heading('How effort is worked out');
    for (const card of effortCards()) container.appendChild(card);
    heading('Positions (reference)');
    for (const { pose, ev, effort } of items) {
      const card = document.createElement('article');
      card.className = 'guide-card';
      card.innerHTML = `
        <canvas></canvas>
        <span class="effort effort-${effort.toLowerCase().replace(' ', '-')}">${effort}</span>
        <h3>${titleOf(pose)}</h3>
        <p>${pose.guide.tip}</p>`;
      container.appendChild(card);
      drawPose(card.querySelector('canvas'), pose, ev);
    }
  }

  global.ChalkGuide = { drawPose, renderGuide, byId, titleOf, edgeCard, ghost };
})(window);

// Run from your own computer, the page is not stamped: read the commit from the repository itself
(async () => {
  const label = document.getElementById('appVersion');
  if (label.textContent !== 'local') return;
  try {
    const read = async (path) => {
      const res = await fetch(path, { cache: 'no-cache' });
      if (!res.ok) throw new Error();
      return (await res.text()).trim();
    };
    const head = await read('.git/HEAD');
    const hash = head.startsWith('ref: ') ? await read(`.git/${head.slice(5)}`) : head;
    label.textContent = `local · ${hash.slice(0, 7)}`;
  } catch (_) { /* no repository to ask */ }
})();

// GitHub Pages lets a browser keep the page for a while, and a phone can keep a tab for days.
// So the published game asks which version is current, when it opens and when you come back to it.
(() => {
  const running = document.getElementById('appVersion').textContent.split(' ')[0];
  if (running === 'local') return;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'update-btn';
  button.textContent = 'New version · tap to update';
  let latest = '';
  // A new address, so no cached copy can answer. A shared map in it is kept.
  button.addEventListener('click', () => location.replace(`${location.pathname}?v=${latest}${location.hash}`));
  async function check() {
    if (document.hidden) return;
    try {
      const res = await fetch(`version.txt?${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return;
      latest = (await res.text()).trim();
      if (latest && latest !== running) document.getElementById('phoneFrame').append(button);
    } catch (_) { /* offline */ }
  }
  document.addEventListener('visibilitychange', check);
  check();
})();
