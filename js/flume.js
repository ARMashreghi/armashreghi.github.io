/* Rotating annular flume: a particle model drawn with WebGL.
   Geometry follows the lab flume: inner radius 0.55 m, outer 0.75 m, 0.25 m of water.
   The lid and the channel turn in opposite directions at a 3:1 ratio.
   Sand settles, is lifted by turbulence near the bed and mixes upward (a random walk
   with a parabolic diffusivity). It is an illustration, not FLOW-3D output. */
(() => {
  'use strict';
  const canvas = document.getElementById('flume');
  if (!canvas) return;
  const stage = canvas.closest('.stage');

  const gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true });
  if (!gl) { stage.classList.add('no-gl'); return; }

  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const small = matchMedia('(max-width: 860px)').matches;

  /* ---------- geometry and physics constants ---------- */
  const R0 = 0.55, R1 = 0.75, H = 0.25, TAU = Math.PI * 2;
  const KAPPA = 0.41, WS = 0.019, UCRIT = 0.013, SPEEDUP = 2.5, DELTA = 0.012;
  const LOGD = Math.log((1 + DELTA) / DELTA);
  const RATIO = 3;

  const NS = small ? 7000 : 14000;   // moving sand
  const NB = small ? 5000 : 11000;   // resting bed
  const ND = small ? 2400 : 5000;    // dye
  const BURST = small ? 800 : 1500;

  const pts = new Float32Array((NS + NB + ND) * 4); // theta, r, y, kind
  const resting = new Uint8Array(NS);
  const life = new Float32Array(ND);
  let dyeHead = 0;

  let lidRpm = 8, wLid = 0, wBed = 0, uStar = 0;
  let aLid = 0, aBed = 0;

  const setLid = rpm => {
    lidRpm = rpm;
    wLid = rpm * TAU / 60;
    wBed = -wLid / RATIO;
    uStar = 0.05 * (wLid - wBed) * 0.65;
  };
  // Angular velocity between the counter-rotating floor (z=0) and lid (z=1): steep near both walls.
  const omega = z => wBed + (wLid - wBed) * (0.5 + Math.log((z + DELTA) / (1 - z + DELTA)) / (2 * LOGD));

  let spare = null;
  const gauss = () => {
    if (spare !== null) { const s = spare; spare = null; return s; }
    let u, v, s;
    do { u = Math.random() * 2 - 1; v = Math.random() * 2 - 1; s = u * u + v * v; } while (s >= 1 || s === 0);
    const m = Math.sqrt(-2 * Math.log(s) / s);
    spare = v * m;
    return u * m;
  };
  const radius = () => Math.sqrt(R0 * R0 + Math.random() * (R1 * R1 - R0 * R0));

  for (let i = 0; i < NS + NB; i++) {
    const k = i * 4;
    pts[k] = Math.random() * TAU;
    pts[k + 1] = radius();
    pts[k + 2] = 0;
    pts[k + 3] = (i < NS ? 0 : 1) + Math.random() * 0.98;
    if (i < NS) resting[i] = 1;
  }
  for (let i = 0; i < ND; i++) pts[(NS + NB + i) * 4 + 3] = 3;

  const step = dt => {
    aLid = (aLid + wLid * dt) % TAU;
    aBed = (aBed + wBed * dt) % TAU;
    const vs = dt * SPEEDUP;
    const excess = Math.max(0, (uStar / UCRIT) ** 2 - 1);
    const pick = 1 - Math.exp(-0.06 * excess * vs);
    const ku = KAPPA * uStar;

    for (let i = 0; i < NS; i++) {
      const k = i * 4;
      if (resting[i]) {
        pts[k] += wBed * dt;
        if (Math.random() < pick) { resting[i] = 0; pts[k + 2] = 0.004 + Math.random() * 0.012; }
        continue;
      }
      let y = pts[k + 2];
      const z = y / H;
      const K = ku * H * z * (1 - z) + 1e-6;
      y += (ku * (1 - 2 * z) - WS) * vs + Math.sqrt(2 * K * vs) * gauss();
      if (y > H) y = 2 * H - y;
      if (y <= 0.001) { y = 0; resting[i] = 1; }
      pts[k + 2] = y;
      pts[k] += omega(y / H) * dt;
    }
    for (let i = 0; i < ND; i++) {
      if (life[i] <= 0) continue;
      const k = (NS + NB + i) * 4;
      life[i] -= dt / 20;
      let y = pts[k + 2], r = pts[k + 1];
      const z = y / H;
      const K = ku * H * z * (1 - z) + 2e-6;
      y += ku * (1 - 2 * z) * vs + Math.sqrt(2 * K * vs) * gauss();
      if (y > H) y = 2 * H - y;
      if (y < 0) y = -y;
      r += Math.sqrt(K * vs) * gauss() * 0.7;
      if (r > R1) r = 2 * R1 - r;
      if (r < R0) r = 2 * R0 - r;
      pts[k + 1] = r;
      pts[k + 2] = y;
      pts[k] += omega(y / H) * dt;
      pts[k + 3] = life[i] > 0 ? 2 + Math.min(0.999, life[i]) : 3;
    }
  };

  const inject = (theta, r) => {
    r = Math.min(R1 - 0.02, Math.max(R0 + 0.02, r));
    for (let n = 0; n < BURST; n++) {
      const i = dyeHead; dyeHead = (dyeHead + 1) % ND;
      const k = (NS + NB + i) * 4;
      pts[k] = theta + gauss() * 0.045;
      pts[k + 1] = Math.min(R1, Math.max(R0, r + gauss() * 0.025));
      pts[k + 2] = H * (0.12 + 0.8 * Math.random());
      life[i] = 0.75 + Math.random() * 0.25;
      pts[k + 3] = 2 + life[i];
    }
  };

  /* ---------- shaders ---------- */
  const PROJECT = `
    uniform vec2 uF, uO, uPitch; uniform float uD;
    vec4 project(float th, float r, float y) {
      vec3 p = vec3(r * cos(th), y - 0.1, r * sin(th));
      float w = uD - (p.y * uPitch.x + p.z * uPitch.y);
      vec2 v = vec2(p.x, p.y * uPitch.y - p.z * uPitch.x);
      return vec4(v * uF + uO * w, 0.0, w);
    }`;
  const VS_POINT = `
    attribute vec4 a; uniform float uRot, uSize, uRipple; varying vec4 vC;
    ${PROJECT}
    void main() {
      float kind = floor(a.w), f = fract(a.w), th = a.x, y = a.z, size = 1.0;
      if (a.w >= 2.999) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vC = vec4(0.0); return; }
      float light = 1.0;
      if (kind == 1.0) {
        float ph = fract(a.x * 3.501409 + sin(a.y * 21.0) * 0.16);
        float h = ph < 0.72 ? ph / 0.72 : (1.0 - ph) / 0.28;
        y = -0.012 + h * 0.016 * uRipple;
        light = 0.62 + 0.5 * h * uRipple;
        th += uRot; size = 1.15;
      }
      gl_Position = project(th, a.y, y);
      float near = clamp((1.62 - (gl_Position.w - 1.1)) / 1.5, 0.0, 1.0);
      gl_PointSize = uSize * size * (kind == 2.0 ? 1.35 : 0.75 + 0.5 * f) / gl_Position.w;
      vec3 sand = mix(vec3(0.80, 0.58, 0.32), vec3(1.0, 0.88, 0.66), f) * light;
      if (kind == 2.0) vC = vec4(1.0, 0.24, 0.51, smoothstep(0.0, 0.35, f) * 0.85);
      else vC = vec4(sand, mix(0.32, 0.95, near));
    }`;
  const FS_POINT = `
    precision mediump float; varying vec4 vC;
    void main() {
      float d = length(gl_PointCoord - 0.5);
      float a = vC.a * (1.0 - smoothstep(0.32, 0.5, d));
      if (a < 0.01) discard;
      gl_FragColor = vec4(vC.rgb * a, a);
    }`;
  const VS_SOLID = `
    attribute vec4 a; uniform float uRot; varying float vZ;
    ${PROJECT}
    void main() { float th = a.x + uRot; vZ = sin(th); gl_Position = project(th, a.y, a.z); }`;
  const FS_SOLID = `
    precision mediump float; uniform vec4 uC; uniform float uSide; varying float vZ;
    void main() {
      if (uSide * vZ < -0.0001) discard;
      gl_FragColor = vec4(uC.rgb * uC.a, uC.a);
    }`;

  const compile = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const program = (vs, fs, names) => {
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
    gl.bindAttribLocation(p, 0, 'a');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = { p };
    for (const n of names) u[n] = gl.getUniformLocation(p, n);
    return u;
  };
  const CAM = ['uF', 'uO', 'uPitch', 'uD', 'uRot'];
  let point, solid;
  try {
    point = program(VS_POINT, FS_POINT, [...CAM, 'uSize', 'uRipple']);
    solid = program(VS_SOLID, FS_SOLID, [...CAM, 'uC', 'uSide']);
  } catch (e) { console.error(e); stage.classList.add('no-gl'); return; }

  /* ---------- flume body: rings, walls, marks ---------- */
  const mesh = [];
  const parts = {};
  const quad = (t0, r0, y0, t1, r1, y1, t2, r2, y2, t3, r3, y3) =>
    mesh.push(t0, r0, y0, 0, t1, r1, y1, 0, t2, r2, y2, 0, t2, r2, y2, 0, t1, r1, y1, 0, t3, r3, y3, 0);
  const part = (name, build) => { const s = mesh.length / 4; build(); parts[name] = [s, mesh.length / 4 - s]; };
  const SEG = 180;
  const flat = (ra, rb, y) => { for (let i = 0; i < SEG; i++) { const a = i / SEG * TAU, b = (i + 1) / SEG * TAU; quad(a, ra, y, a, rb, y, b, ra, y, b, rb, y); } };
  const wall = (r, ya, yb) => { for (let i = 0; i < SEG; i++) { const a = i / SEG * TAU, b = (i + 1) / SEG * TAU; quad(a, r, ya, a, r, yb, b, r, ya, b, r, yb); } };
  const RO = R1 + 0.012, RI = R0 - 0.012, LID = H + 0.012, BASE = -0.045;

  part('floor', () => flat(RI, RO, -0.016));
  part('inner', () => wall(RI, BASE, H + 0.03));
  part('outer', () => wall(RO, BASE, H + 0.03));
  part('plinth', () => wall(RO + 0.001, BASE, -0.014));
  part('rims', () => { flat(RO, RO + 0.009, H + 0.03); flat(RI - 0.009, RI, H + 0.03); });
  part('foot', () => { wall(RO + 0.002, BASE, BASE + 0.007); wall(RO + 0.002, -0.018, -0.013); });
  part('marks', () => { for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, w = i % 6 ? 0.0035 : 0.012; quad(a - w, RO + 0.003, BASE, a - w, RO + 0.003, -0.014, a + w, RO + 0.003, BASE, a + w, RO + 0.003, -0.014); } });
  part('lid', () => flat(R0, R1, LID));
  part('lidrim', () => { flat(R1 - 0.006, R1, LID + 0.001); flat(R0, R0 + 0.006, LID + 0.001); });
  part('spokes', () => {
    for (let i = 0; i < 4; i++) {
      const a = i / 4 * TAU;
      quad(a - 0.1, 0.05, LID + 0.03, a - 0.012, R1, LID + 0.004, a + 0.1, 0.05, LID + 0.03, a + 0.012, R1, LID + 0.004);
    }
    for (let i = 0; i < 36; i++) { const a = i / 36 * TAU; quad(a - 0.003, R0, LID + 0.002, a - 0.003, R1, LID + 0.002, a + 0.003, R0, LID + 0.002, a + 0.003, R1, LID + 0.002); }
  });
  part('hub', () => { flat(0, 0.06, LID + 0.031); wall(0.028, LID + 0.03, LID + 0.3); });

  const meshBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, meshBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh), gl.STATIC_DRAW);
  const ptBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, ptBuf);
  gl.bufferData(gl.ARRAY_BUFFER, pts, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  /* ---------- camera ---------- */
  const cam = { D: 2.2, sin: 0, cos: 0, fx: 1, fy: 1, ox: 0, oy: 0, size: 6 };
  const PITCH = 0.52;
  let pitch = PITCH, pitchGoal = PITCH;
  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    const aspect = w / h;
    // Half-width of the ring as a share of the canvas half-width, capped so it also fits the height.
    const span = Math.min(0.94, 1.25 / aspect);
    cam.fx = span * cam.D / 0.8;
    cam.fy = cam.fx * aspect;
    cam.oy = 0.1;
    cam.size = Math.max(3.4, w * span * 0.0085) * dpr * 1.25;
  };

  const useCam = u => {
    gl.useProgram(u.p);
    gl.uniform2f(u.uF, cam.fx, cam.fy);
    gl.uniform2f(u.uO, cam.ox, cam.oy);
    gl.uniform2f(u.uPitch, cam.sin, cam.cos);
    gl.uniform1f(u.uD, cam.D);
  };
  const shape = (name, rgb, alpha, rot = 0, side = 0) => {
    gl.uniform4f(solid.uC, rgb[0], rgb[1], rgb[2], alpha);
    gl.uniform1f(solid.uRot, rot);
    gl.uniform1f(solid.uSide, side);
    gl.drawArrays(gl.TRIANGLES, parts[name][0], parts[name][1]);
  };
  const GLASS = [0.62, 0.86, 0.9], STEEL = [0.16, 0.42, 0.68], DEEP = [0.02, 0.13, 0.16], PALE = [0.82, 0.94, 0.96];

  const render = () => {
    cam.sin = Math.sin(pitch); cam.cos = Math.cos(pitch);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    useCam(solid);
    gl.bindBuffer(gl.ARRAY_BUFFER, meshBuf);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
    shape('outer', GLASS, 0.10, 0, -1);
    shape('floor', DEEP, 0.9);
    shape('inner', GLASS, 0.07);

    useCam(point);
    gl.bindBuffer(gl.ARRAY_BUFFER, ptBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, pts);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
    gl.uniform1f(point.uRot, aBed);
    gl.uniform1f(point.uSize, cam.size);
    gl.uniform1f(point.uRipple, Math.min(1, Math.max(0.15, (uStar - UCRIT) / 0.015)));
    gl.drawArrays(gl.POINTS, NS, NB);
    gl.drawArrays(gl.POINTS, 0, NS);
    gl.drawArrays(gl.POINTS, NS + NB, ND);

    useCam(solid);
    gl.bindBuffer(gl.ARRAY_BUFFER, meshBuf);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
    shape('plinth', STEEL, 0.92, 0, 1);
    shape('marks', PALE, 0.75, aBed, 1);
    shape('foot', PALE, 0.35, 0, 1);
    shape('outer', GLASS, 0.06, 0, 1);
    shape('lid', GLASS, 0.07);
    shape('spokes', PALE, 0.2, aLid);
    shape('lidrim', PALE, 0.55);
    shape('rims', PALE, 0.5);
    shape('hub', STEEL, 0.95);
  };

  /* ---------- concentration profile ---------- */
  const BINS = 22;
  const prof = new Float32Array(BINS);
  const curve = document.getElementById('profile-line');
  const area = document.getElementById('profile-area');
  const stateEl = document.getElementById('flume-state');
  const lidOut = document.getElementById('lid-out');
  const bedOut = document.getElementById('bed-out');
  const sample = (blend) => {
    const c = new Float32Array(BINS);
    for (let i = 0; i < NS; i++) if (!resting[i]) c[Math.min(BINS - 1, pts[i * 4 + 2] / H * BINS | 0)]++;
    for (let b = 0; b < BINS; b++) prof[b] += (c[b] - prof[b]) * blend;
  };
  const drawProfile = () => {
    if (!curve) return;
    const top = NS * 0.11;
    let d = '';
    for (let b = 0; b < BINS; b++) {
      const x = 98 * Math.min(1, Math.sqrt(prof[b] / top)), y = 100 - (b + 0.5) / BINS * 100;
      d += (b ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1);
    }
    curve.setAttribute('d', d);
    area.setAttribute('d', d + 'L0 0L0 100Z');
  };
  const describe = () => {
    lidOut.textContent = lidRpm.toFixed(1) + ' rpm';
    bedOut.textContent = (lidRpm / RATIO).toFixed(1) + ' rpm, the other way';
    const e = (uStar / UCRIT) ** 2 - 1;
    stateEl.textContent = lidRpm === 0 ? 'Still water. All the sand is on the bed.'
      : e <= 0 ? 'Too slow to lift the sand. It rides on the bed.'
      : e < 2.5 ? 'The first grains are lifting off the bed.'
      : e < 12 ? 'Sand in suspension, most of it near the bed.'
      : 'Fast enough to carry sand up to the lid.';
  };

  /* ---------- run ---------- */
  const settle = (n, dt) => { for (let i = 0; i < n; i++) step(dt); };
  setLid(8);
  settle(90, 0.07);
  inject(1.15, 0.65);
  settle(calm ? 90 : 26, 0.033);
  sample(1);
  resize(); drawProfile(); describe(); render();

  let playing = !calm, onScreen = true, last = 0, tick = 0, idle = 0, raf = 0;
  const frame = now => {
    raf = 0;
    const dt = Math.min(0.04, last ? (now - last) / 1000 : 0.016);
    last = now;
    pitch += (pitchGoal - pitch) * Math.min(1, dt * 3);
    step(dt);
    sample(0.06);
    if (++tick % 5 === 0) drawProfile();
    idle += dt;
    if (idle > 17) { idle = 0; inject(0.9 + Math.random() * 1.2, 0.65); }
    render();
    schedule();
  };
  const schedule = () => { if (playing && onScreen && !raf) raf = requestAnimationFrame(frame); };
  const stop = () => { if (raf) cancelAnimationFrame(raf); raf = 0; last = 0; };
  schedule();

  const io = new IntersectionObserver(e => { onScreen = e[0].isIntersecting; onScreen ? schedule() : stop(); });
  io.observe(canvas);
  const ro = new ResizeObserver(() => { resize(); if (!raf) render(); });
  ro.observe(canvas);

  /* ---------- controls ---------- */
  const lid = document.getElementById('lid');
  const play = document.getElementById('play');
  const dye = document.getElementById('dye');
  const showPlay = () => { play.textContent = playing ? 'Pause' : 'Play'; play.setAttribute('aria-pressed', String(!playing)); };
  // When paused, jump to the new steady state so the controls still answer.
  const settleStill = (n) => { if (!playing) { settle(n, 0.05); sample(1); drawProfile(); render(); } };

  lid.addEventListener('input', () => { setLid(+lid.value); describe(); settleStill(80); });
  play.addEventListener('click', () => { playing = !playing; showPlay(); playing ? schedule() : stop(); });
  dye.addEventListener('click', () => { idle = 0; inject(1.35, 0.65); settleStill(14); });
  showPlay();

  // Click on the water: find the point of the ring under the pointer.
  canvas.addEventListener('click', ev => {
    const b = canvas.getBoundingClientRect();
    const X = (ev.clientX - b.left) / b.width * 2 - 1, Y = 1 - (ev.clientY - b.top) / b.height * 2;
    const h = H * 0.6 - 0.1, q = (Y - cam.oy) / cam.fy;
    const z = (q * (cam.D - h * cam.sin) - h * cam.cos) / (q * cam.cos - cam.sin);
    const w = cam.D - (h * cam.sin + z * cam.cos);
    const x = (X - cam.ox) * w / cam.fx, r = Math.hypot(x, z);
    if (r > R0 - 0.1 && r < R1 + 0.12) { idle = 0; inject(Math.atan2(z, x), r); settleStill(6); }
  });
  stage.addEventListener('pointermove', ev => {
    if (ev.pointerType !== 'mouse') return;
    const b = stage.getBoundingClientRect();
    pitchGoal = PITCH + (0.5 - (ev.clientY - b.top) / b.height) * -0.16;
  });

  canvas.addEventListener('webglcontextlost', ev => { ev.preventDefault(); playing = false; stop(); stage.classList.add('no-gl'); });
})();
