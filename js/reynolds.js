/* Lab page: Reynolds' dye experiment (Experiment 6 of the lab handbook).
   A 20 mm pipe with water at 20 °C. The Reynolds number and friction factor are
   computed (64/Re when laminar, Blasius for a smooth pipe when turbulent).
   The dye motion is an illustration: a mean velocity profile plus travelling eddies
   whose strength grows with the Reynolds number. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const cv = $('pipe');
  if (!cv) return;
  const cx = cv.getContext('2d'), speed = $('speed');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const D = 0.02, NU = 1.0e-6, LENGTH = 1;      // metres, m²/s, metres of pipe on screen
  const N = 2600, NEEDLE = 0.07;
  const px = new Float32Array(N), py = new Float32Array(N), live = new Uint8Array(N);
  let next = 0, owed = 0, time = 0, V = 0.08, Re = 1600, eddy = 0;

  const waves = [[9, 1.0, 0.3, 0.86], [17, 0.8, 1.9, 0.95], [29, 0.65, 4.1, 1.04], [47, 0.5, 2.6, 0.9]];
  const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 1.63;
  const smooth = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

  const step = dt => {
    time += dt;
    owed += dt * V / LENGTH * 1500 * (Re < 2000 ? 2 : 1.5);
    while (owed >= 1) {
      owed--;
      px[next] = NEEDLE + Math.random() * 2 * V / LENGTH * dt; py[next] = gauss() * 0.018; live[next] = 1;
      next = (next + 1) % N;
    }
    const lam = 1 - smooth((Re - 2000) / 2000);
    const mix = smooth((Re - 3000) / 1500), swing = 3.1 - 1.9 * mix;
    for (let i = 0; i < N; i++) {
      if (!live[i]) continue;
      const x = px[i], y = py[i], w = 1 - y * y;
      const u = lam * 2 * w + (1 - lam) * 1.22 * Math.pow(Math.max(0.02, 1 - Math.abs(y)), 1 / 7);
      px[i] = x + u * V / LENGTH * dt;
      if (eddy > 0) {
        // Between 2000 and 4000 the disturbance comes in passing puffs.
        const puff = Re < 4000 ? smooth(0.5 + 1.4 * Math.sin(5.5 * (x - V * time)) + (Re - 3000) / 900) : 1;
        const grow = smooth((x - NEEDLE) * (2 + 7 * eddy));
        let v = 0;
        for (const [k, a, p, c] of waves) v += a * Math.sin(k * (x - c * V * time) + p + y * k * 0.06 + time * V * k * 0.9 * (p > 2 ? 1 : -1) * mix);
        const strength = eddy * puff * grow;
        // Even diffusion with reflecting walls, so dye fills the pipe and never piles up at the wall.
        py[i] = y + (v * w * swing * V * strength) * dt + gauss() * Math.sqrt((1.0 + 1.2 * mix) * V * strength * strength * dt);
        if (py[i] > 0.97) py[i] = 1.94 - py[i];
        if (py[i] < -0.97) py[i] = -1.94 - py[i];
      }
      if (px[i] > 1.02) live[i] = 0;
    }
  };

  const draw = () => {
    const box = cv.getBoundingClientRect();
    if (!box.width) return;
    const dpr = Math.min(devicePixelRatio || 1, 2), W = box.width, H = box.height;
    const pw = Math.round(W * dpr), ph = Math.round(H * dpr);
    if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx.clearRect(0, 0, W, H);
    const mid = H / 2, r = H * 0.38;
    const g = cx.createLinearGradient(0, mid - r, 0, mid + r);
    g.addColorStop(0, '#1f5a9e'); g.addColorStop(0.5, '#3179c4'); g.addColorStop(1, '#1f5a9e');
    cx.fillStyle = g; cx.fillRect(0, mid - r, W, r * 2);
    cx.fillStyle = '#a9bdd8'; cx.fillRect(0, mid - r - 4, W, 4); cx.fillRect(0, mid + r, W, 4);

    cx.fillStyle = '#ff6fa3';
    const s = Math.max(1.8, Math.min(2.8, W / 420));
    for (let i = 0; i < N; i++) if (live[i]) cx.fillRect(px[i] * W - s / 2, mid + py[i] * r - s / 2, s, s);

    // needle that feeds the dye
    const nx = NEEDLE * W;
    cx.strokeStyle = '#e9f1fa'; cx.lineWidth = 4; cx.lineCap = 'round'; cx.lineJoin = 'round';
    cx.beginPath(); cx.moveTo(nx - 26, 2); cx.lineTo(nx - 26, mid - 8); cx.quadraticCurveTo(nx - 26, mid, nx - 16, mid); cx.lineTo(nx, mid); cx.stroke();
  };

  const settle = () => { live.fill(0); owed = 0; const n = Math.min(420, Math.ceil(1.15 / V / 0.03)); for (let i = 0; i < n; i++) step(0.03); };

  const update = () => {
    V = +speed.value / 100;
    Re = V * D / NU;
    eddy = Re < 2000 ? 0 : 0.35 + 0.65 * smooth((Re - 2000) / 3000);
    $('speed-out').textContent = speed.value + ' cm/s';
    $('re').textContent = Math.round(Re).toLocaleString('en-US');
    const laminar = Re < 2000, turbulent = Re >= 4000;
    $('friction').textContent = laminar ? (64 / Re).toFixed(3) : turbulent ? (0.316 / Re ** 0.25).toFixed(3) : 'unsteady';
    $('regime').textContent = laminar ? 'Laminar flow' : turbulent ? 'Turbulent flow' : 'Transitional flow';
    $('regime-note').textContent = laminar ? 'Water slides in layers. The dye stays in one thin line.'
      : turbulent ? 'Eddies mix the dye across the pipe within a short distance.'
      : 'Calm stretches and bursts of mixing take turns.';
    if (calm) { settle(); draw(); }
  };
  speed.addEventListener('input', update);
  update(); settle(); draw();
  new ResizeObserver(draw).observe(cv);

  if (!calm) {
    let on = false, raf = 0, prev = 0;
    const loop = t => { const dt = Math.min(0.05, (t - (prev || t)) / 1000); prev = t; step(dt); draw(); raf = on ? requestAnimationFrame(loop) : 0; };
    new IntersectionObserver(e => { on = e[0].isIntersecting; prev = 0; if (on && !raf) raf = requestAnimationFrame(loop); }).observe(cv);
  }
})();
