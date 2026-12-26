/* Hydraulic jump tool, on the Home and Lab pages. Home shows it without the readouts. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const put = (id, text) => { const e = $(id); if (e) e.textContent = text; };
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- hydraulic jump ----------
     Sequent depth from momentum (Belanger), energy loss from the two depths.
     Classes and behaviour follow Experiment 7 of the lab handbook. */
  const cv = $('jump'), cx = cv.getContext('2d'), fr = $('froude');
  const kinds = [
    [1.7, 'Undular jump', 'Smooth waves on the surface. No stilling basin needed.'],
    [2.5, 'Weak jump', 'Small rollers on the surface and little energy lost.'],
    [4.5, 'Oscillating jump', 'An unstable jet sends irregular waves downstream. They may leave the basin.'],
    [9, 'Steady jump', 'Well balanced. It burns off 45 to 70% of the energy.'],
    [99, 'Strong jump', 'A powerful jet. The basin needs protection against cavitation.']
  ];
  const foam = Array.from({ length: 260 }, () => [Math.random(), Math.random(), Math.random()]);
  let F = 5.5, phase = 0, W = 0, HT = 0;

  const drawJump = () => {
    const box = cv.getBoundingClientRect();
    if (!box.width) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    W = box.width; HT = box.height;
    const pw = Math.round(W * dpr), ph = Math.round(HT * dpr);
    if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx.clearRect(0, 0, W, HT);

    const ratio = (Math.sqrt(1 + 8 * F * F) - 1) / 2;
    const ground = HT - 34;
    const y2 = Math.min(ground - 46, 36 * ratio), y1 = y2 / ratio;
    const gate = W * 0.13, start = W * 0.3;
    const len = Math.min(W * 0.46, Math.max(60, 5.2 * y2));
    const e1 = y1 * (1 + F * F / 2);
    const pond = Math.min(ground - 14, Math.max(y2 + 18, e1));

    const surface = x => {
      if (x < gate) return pond;
      if (x < start) return y1 + (Math.min(pond * 0.35, y1 * 1.7) - y1) * Math.exp(-(x - gate) / 12);
      const s = (x - start) / len;
      if (F < 1.7) {
        const rise = y2 - (y2 - y1) * Math.exp(-s * 5);
        return rise + (y2 - y1) * 0.55 * Math.exp(-s * 1.1) * Math.sin(s * 17 - phase * 0.4);
      }
      const t = Math.min(1, Math.max(0, s));
      const base = y1 + (y2 - y1) * (1 - (1 - t) ** 2.1);
      const rough = F < 2.5 ? 0.02 : F < 4.5 ? 0.075 : F < 9 ? 0.035 : 0.06;
      const swell = F >= 2.5 && F < 4.5 ? 0.05 * Math.sin(s * 5 - phase * 1.3) * Math.min(1, s) : 0;
      return base + y2 * (rough * Math.sin(s * 23 - phase * 3) * Math.sin(Math.PI * Math.min(1, t * 1.05)) + swell);
    };

    // water
    const g = cx.createLinearGradient(0, ground - pond, 0, ground);
    g.addColorStop(0, '#4f9fe0'); g.addColorStop(1, '#1f5a9e');
    cx.beginPath(); cx.moveTo(0, ground);
    for (let x = 0; x <= W; x += 2) cx.lineTo(x, ground - surface(x));
    cx.lineTo(W, ground); cx.closePath(); cx.fillStyle = g; cx.fill();
    cx.beginPath();
    for (let x = gate + 1; x <= W; x += 2) cx.lineTo(x, ground - surface(x));
    cx.strokeStyle = '#dcecfb'; cx.lineWidth = 2; cx.lineJoin = 'round'; cx.stroke();

    // roller foam
    if (F >= 1.7) {
      const amount = Math.min(1, (F - 1.4) / 5);
      cx.fillStyle = '#ffffff';
      foam.forEach(([a, b, c], i) => {
        if (i > foam.length * amount) return;
        const t = (a + phase * 0.012 * (0.5 + c)) % 1;
        const x = start + t * len * 0.92, top = surface(x);
        const y = y1 * 0.9 + (top - y1 * 0.9) * (0.25 + 0.75 * Math.abs(Math.sin(b * 6 + phase * 0.35)));
        cx.globalAlpha = 0.75 * (1 - t) ** 0.8;
        cx.beginPath(); cx.arc(x, ground - y, 1 + c * 2.4, 0, 7); cx.fill();
      });
      cx.globalAlpha = 1;
    }

    // gate and bed
    cx.fillStyle = '#9fb4d0';
    cx.fillRect(gate - 5, ground - pond - 30, 10, pond + 30 - Math.min(pond * 0.35, y1 * 1.7));
    cx.fillStyle = '#eec27a'; cx.fillRect(0, ground, W, 5);

    // depths
    cx.font = '500 14px Archivo, sans-serif'; cx.fillStyle = '#e9f1fa'; cx.strokeStyle = '#e9f1fa'; cx.lineWidth = 1.5;
    const mark = (x, h, label) => {
      cx.beginPath(); cx.moveTo(x, ground); cx.lineTo(x, ground - h); cx.moveTo(x - 4, ground - h); cx.lineTo(x + 4, ground - h); cx.stroke();
      cx.textAlign = 'center'; cx.fillText(label, x, ground + 24);
    };
    mark((gate + start) / 2 + 6, y1, 'depth before');
    mark(W - 46, surface(W - 46), 'after');
  };

  const setJump = () => {
    F = +fr.value;
    const ratio = (Math.sqrt(1 + 8 * F * F) - 1) / 2;
    const lost = (ratio - 1) ** 3 / (4 * ratio) / (1 + F * F / 2) * 100;
    const k = kinds.find(k => F <= k[0]);
    put('froude-out', F.toFixed(1));
    put('jump-ratio', ratio.toFixed(1) + '×');
    put('jump-loss', (lost < 1 ? '<1' : lost.toFixed(0)) + '%');
    put('jump-kind', k[1]);
    put('jump-note', k[2]);
    drawJump();
  };
  fr.addEventListener('input', setJump);
  setJump();
  const ro = new ResizeObserver(drawJump);
  ro.observe(cv);
  if (document.fonts) document.fonts.ready.then(drawJump);
  if (!calm) {
    let on = false, raf = 0, prev = 0;
    const loop = t => { phase += Math.min(0.05, (t - (prev || t)) / 1000) * 2.4; prev = t; drawJump(); raf = on ? requestAnimationFrame(loop) : 0; };
    const io = new IntersectionObserver(e => { on = e[0].isIntersecting; prev = 0; if (on && !raf) raf = requestAnimationFrame(loop); });
    io.observe(cv);
  }
})();
