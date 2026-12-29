/* Chalk — position drawings and the in-game effort guide.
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

    // Draw holds under anchored limbs
    for (const k of P.LIMB_KEYS) {
      const l = pose.limbs[k];
      if (!l.anchored || (!pose.onWall && l.y === 0)) continue;
      ctx.fillStyle = '#f97316';
      ctx.strokeStyle = '#7c2d12';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(toX(l.x), toY(l.y), 7, 0, Math.PI * 2);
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

  const EFFORT_ORDER = ['Rest', 'Easy', 'Tiring', 'Hard', 'Very hard'];

  function renderGuide(container) {
    const items = P.BENCHMARK_POSES.filter((pose) => pose.guide)
      .map((pose) => {
        const ev = P.evaluatePose(pose.pelvisX, pose.pelvisY, pose.tilt, pose.limbs, pose.onWall);
        return { pose, ev, effort: P.effortOf(ev) };
      })
      .sort((a, b) => a.ev.coreDrain - b.ev.coreDrain ||
        EFFORT_ORDER.indexOf(a.effort) - EFFORT_ORDER.indexOf(b.effort));

    container.textContent = '';
    for (const { pose, ev, effort } of items) {
      const card = document.createElement('article');
      card.className = 'guide-card';
      card.innerHTML = `
        <canvas></canvas>
        <span class="effort effort-${effort.toLowerCase().replace(' ', '-')}">${effort}</span>
        <h3>${pose.guide.title}</h3>
        <p>${pose.guide.tip}</p>`;
      container.appendChild(card);
      drawPose(card.querySelector('canvas'), pose, ev);
    }
  }

  global.ChalkGuide = { drawPose, renderGuide };
})(window);
