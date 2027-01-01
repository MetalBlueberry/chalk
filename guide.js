/* Chalk — the help screen: hold types and a quick reference of positions.
 * Figures and labels are computed with the game's own physics, so the guide can't drift from the rules.
 */
(function (global) {
  'use strict';
  const { T } = global.ChalkLang;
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
    const holds = P.LIMB_KEYS.map((k) => ({ ...pose.limbs[k], isHand: P.LIMB_META[k].isArm })).filter((l) => l.anchored && (pose.onWall || l.y !== 0));
    for (const { x: hx, y: hy, grip, isHand } of holds) {
      if (grip) { // a bit larger than life, to see which way it faces
        const H = global.ChalkHolds;
        const [spot] = H.spotsOf({ ...grip, x: 0, y: 0 }, isHand ? 'hand' : 'foot');
        H.drawHold(ctx, toX(hx - spot.x * 1.4), toY(hy - spot.y * 1.4), H.radiusOf(grip) * scale * 1.4, { ...grip, color: 'teal' });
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
  const titleOf = (pose) => `${pose.id} · ${T(pose.guide ? pose.guide.title : pose.name)}`;

  // The colours a limb can have, as the wall shows them
  const SHADES = Object.fromEntries([['green', 0], ['yellow', 0.3], ['orange', 0.5], ['red', 1]]
    .map(([name, strain]) => [name, P.stressToColor(global.ChalkStrain.colour(strain))]));

  // A canvas of w by h, sharp on any screen
  function surface(canvas, w, h) {
    const dpr = Math.min(global.devicePixelRatio || 1, 2);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }

  const tipCard = (title, html) => {
    const card = document.createElement('article');
    card.className = 'guide-card tip-card';
    card.innerHTML = `<h3>${T(title)}</h3>${html}`;
    return card;
  };

  function colourCard() {
    const S = global.ChalkStrain;
    const says = { green: 'Recovers', yellow: 'Holds steady', orange: 'Tires', red: T`Slips in ${Math.round(1 / S.tireRate(1))} s` };
    return tipCard('The colour of a limb', `
      <div class="colours">${Object.entries(says).map(([name, what]) =>
        `<div><i style="background:${SHADES[name]}"></i><b>${T(name[0].toUpperCase() + name.slice(1))}</b>${T(what)}</div>`).join('')}</div>
      <p>${T('Shaking means it is almost spent. A sweaty hand tires faster: chalk up.')}</p>`);
  }

  // [name, the hold, for a hand, for a foot], each with the colour it feels like
  const HOLDS = [
    ['Jug', { color: 'yellow' }, ['green', 'Easy, any way'], ['green', 'Easy']],
    ['Edge', { kind: 'edge', color: 'blue' }, ['yellow', 'Easy its own way, hard sideways'], ['yellow', 'The same']],
    ['Foot chip', { kind: 'chip', color: 'teal' }, ['red', 'Not for hands'], ['green', 'Easy']],
  ];
  const SLOPING = [
    ['Sloper', { sloper: true, color: 'orange' }, ['orange', 'Twice as hard'], ['yellow', 'Stand right over it']],
    ['Sloping edge', { kind: 'edge', sloper: true, color: 'orange' }, ['red', 'Twice as hard as an edge'], ['yellow', 'Stand right over it']],
    ['Sloping chip', { kind: 'chip', sloper: true, color: 'orange' }, ['red', 'Not for hands'], ['yellow', 'Stand right over it']],
  ];

  // One kind of hold. Tapping its picture shows the next design
  function holdRow([name, hold, hand, foot]) {
    const H = global.ChalkHolds;
    const row = document.createElement('div');
    row.className = 'hold-row';
    const word = ([colour, text]) => `<span class="dot" style="--c:${SHADES[colour]}">${T(text)}</span>`;
    row.innerHTML = `<button type="button" aria-label="${T`${T(name)}: show another design`}"><canvas></canvas><b>${T(name)}</b></button>${word(hand)}${word(foot)}`;
    const canvas = row.querySelector('canvas');
    let shape = 0;
    const draw = () => H.drawHold(surface(canvas, 78, 44), 39, 22, H.radiusOf(hold) * (hold.kind ? 190 : 140), { ...hold, shape, dir: 0 });
    draw();
    row.querySelector('button').addEventListener('click', () => {
      shape = (shape + 1) % H.designsOf(hold).length;
      draw();
    });
    return row;
  }

  function holdsCard() {
    const card = tipCard('Holds', `<div class="hold-row head"><span>${T('Tap to see others')}</span><span>${T('Hand')}</span><span>${T('Foot')}</span></div>`);
    const note = (html) => {
      const p = document.createElement('p');
      p.innerHTML = T(html);
      card.append(p);
    };
    card.append(...HOLDS.map(holdRow));
    note('<b>Any of them can be sloping:</b> smooth and round, with no lip to hold on to.');
    card.append(...SLOPING.map(holdRow));
    note('Big holds have room for two. An edge with a lip on both sides works either way.');
    return card;
  }

  // A hand on an edge, loaded some degrees off its own way
  function lineCard() {
    const H = global.ChalkHolds;
    const ways = [['Good', 10], ['Poor', 62], ['Backwards', 135]];
    const card = tipCard('The line on an edge', `
      <div class="three">${ways.map(([words]) => `<div><canvas></canvas><b>${T(words)}</b></div>`).join('')}</div>
      <p>${T('It is the way you load the hold. <b>Move your hips until it is green.</b> A foot on a sloper has one too: stand right over it.')}</p>`);
    const scale = 170;
    const hold = { kind: 'edge', shape: 0, dir: 0, color: 'blue', x: 0, y: 0 };
    const [spot] = H.spotsOf(hold, 'hand');
    const [x, y] = [55 + spot.x * scale, 52 - spot.y * scale];
    card.querySelectorAll('canvas').forEach((canvas, i) => {
      const ctx = surface(canvas, 110, 110);
      ctx.fillStyle = '#e0d3bc';
      ctx.fillRect(0, 0, 110, 110);
      const off = ways[i][1] * Math.PI / 180;
      const dial = { dir: 0, angles: global.ChalkStrain.ANGLES.edge, way: [Math.sin(off), -Math.cos(off)] };
      H.drawHold(ctx, 55, 52, H.radiusOf(hold) * scale, hold);
      H.drawDialArc(ctx, x, y, scale, dial);
      H.drawTip(ctx, x, y, scale, { isHand: true });
      H.drawDialLine(ctx, x, y, scale, dial);
    });
    return card;
  }

  const tipsCard = () => tipCard('Climb with less effort', `
    <ul class="tips">
      <li>${T('<b>Feet first.</b> Legs are stronger than arms.')}</li>
      <li>${T('<b>Arms long, legs straight.</b> Bent ones tire.')}</li>
      <li>${T('<b>Hips over your feet.</b>')}</li>
      <li>${T('<b>Lean to reach.</b> Turn the wheel round the body button. A tap puts it back.')}</li>
      <li>${T('<b>Rest an arm.</b> Tap its card: it lets go and hangs.')}</li>
      <li>${T('<b>Spread the load.</b> One limb working hard costs more than four working a little.')}</li>
    </ul>`);

  // Folded away, for who wants them: every number comes from strain.js
  function numbersCard() {
    const S = global.ChalkStrain;
    const percent = (v) => `${Math.round(v * 100)}%`;
    const seconds = (strain) => `${Math.round(1 / S.tireRate(strain))} s`;
    const table = (head, rows) => `<table class="rules"><tr>${head.map((h) => `<th>${T(h)}</th>`).join('')}</tr>${rows.map((r) => `<tr>${r}</tr>`).join('')}</table>`;
    const times = (rows) => rows.map(([name, ...all]) => `<td>${T(name)}</td>${all.map((v) =>
      `<td class="strain-${v < 1.05 ? 'green' : v < 1.8 ? 'yellow' : v < 3.5 ? 'orange' : 'red'}">×${Number(v.toFixed(1))}</td>`).join('')}`);
    const card = document.createElement('article');
    card.className = 'guide-card tip-card';
    card.innerHTML = `<details><summary>${T('The numbers')}</summary>
      ${table(['Colour', 'Of its strength', 'A fresh limb'], [
        `<td class="strain-green">${T('Green')}</td><td>${T`up to ${percent(S.GREEN)}`}</td><td>${T`recovers in ${Math.round(1 / S.RECOVER)} s or more`}</td>`,
        `<td class="strain-yellow">${T('Yellow')}</td><td>${T`up to ${percent(S.STEADY)}`}</td><td>${T('stays as it is')}</td>`,
        `<td class="strain-orange">${T('Orange')}</td><td>${T`up to ${percent(S.FULL)}`}</td><td>${T`slips after ${seconds(0.4)} at 40%, ${seconds(0.6)} at 60%`}</td>`,
        `<td class="strain-red">${T('Red')}</td><td>${T('above that')}</td><td>${T`slips after ${seconds(1)}`}</td>`,
      ])}
      <p>${T('How many times harder than a jug, for a hand:')}</p>
      ${table(['', 'Its way', 'Sideways', 'Backwards', 'Pulling you in'], times(S.HARDER.hands))}
      <p>${T('And for a foot, than on a jug or a foot chip:')}</p>
      ${table(['', 'Standing', 'Sideways', 'Backwards'], times(S.HARDER.feet))}</details>`;
    return card;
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
      h.textContent = T(text);
      container.appendChild(h);
    };
    container.append(colourCard(), holdsCard(), lineCard(), tipsCard(), numbersCard());
    heading('Positions (reference)');
    for (const { pose, ev, effort } of items) {
      const card = document.createElement('article');
      card.className = 'guide-card';
      card.innerHTML = `
        <canvas></canvas>
        <span class="effort effort-${effort.toLowerCase().replace(' ', '-')}">${T(effort)}</span>
        <h3>${titleOf(pose)}</h3>
        <p>${T(pose.guide.tip)}</p>`;
      container.appendChild(card);
      drawPose(card.querySelector('canvas'), pose, ev);
    }
  }

  global.ChalkGuide = { drawPose, renderGuide, byId, titleOf };
})(window);
