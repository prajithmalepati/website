/*
  One WebGL canvas draws every object on the site out of a few thousand characters.
  Each section owns a "form" that says where its characters belong. Scrolling turns one form into the next.
  Positions are CSS pixels measured from the middle of the window, y down, z toward the viewer.

  Two styles share the same points. Style 0 draws a character at each one.
  Style 1 draws a short stroke that follows the surface, thick in the light and thin in the shade, like an engraving.
*/
(() => {
  const { PAL, baking, trail, outline } = window.SHAPES;
  const { RAMP, ROOM, LETTER, HOT, LOW, sheet, upload, program } = window.GLYPHS;
  const { sin, cos, hypot, abs, max, min, floor, ceil, round, sqrt, exp, PI } = Math;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const mix = (a, b, t) => a + (b - a) * t;
  const inOut = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
  const CAM = 1300, SIZE = 10;

  /* ---------- drawing ---------- */

  const VERT = `#version 300 es
  layout(location=0) in vec2 q; layout(location=1) in vec4 a; layout(location=2) in vec4 c; layout(location=3) in vec2 e;
  uniform vec2 uRes, uSkin; uniform float uCam, uDpr; uniform vec3 uLight, uTile; uniform vec4 uWave;
  out vec2 vq, vUv; flat out vec3 vInk; flat out vec4 vt; flat out float vFly;
  void main(){
    float s = uCam / (uCam - a.z);
    vec2 p = a.xy * s; float r = a.w * s;
    // The fourth colour number carries which character this is and whether it is in flight.
    float glyph = c.a, flag = floor(glyph / ${ROOM}.); glyph -= flag * ${ROOM}.; vFly = mod(flag, 2.);
    // A change of style spreads out from a point as a ring.
    float d = distance(p, uWave.xy);
    float style = uWave.w > 0. ? mix(uSkin.x, uSkin.y, step(d, uWave.z)) : uSkin.x;
    r *= 1. + uWave.w * .75 * (1. - smoothstep(0., 120., abs(d - uWave.z)));
    vec3 to = uLight - a.xyz; float near = 1. / (1. + dot(to, to) / 90000.);
    // Strong colours count as bright even when they are not light, so red and blue read as well as yellow.
    float top = max(c.r, max(c.g, c.b)), tone = top * .68 + dot(c.rgb, vec3(.3, .59, .11)) * .32, dim = step(tone, .24), say = step(2., flag); vFly += 2. * say;
    vec3 full = c.rgb * (1. + .3 * near); full /= max(1., max(full.r, max(full.g, full.b)));
    vInk = mix(full, c.rgb * 1.3 + .2 + near * .5, dim);
    float ch = mix(floor(clamp(tone * .86 + near * .2, 0., .999) * ${RAMP.length}.), glyph, max(dim, say));
    vec2 off = q * (r + 1.), grow = vec2((r + 1.) / r);
    float th = 0.;
    if (style > .5) {
      float len = length(e); vec2 along = len > .001 ? e / len : vec2(1., 0.);
      float L = r * max(.3, len) + .5;
      off = along * q.x * L + vec2(-along.y, along.x) * q.y * (r + 1.);
      th = r * clamp(.05 + pow(tone + near * .16, 1.6) * .66, .07, .74);
      vInk = mix(full, c.rgb + .22 + near * .4, dim) / max(.35, mix(top, 1., .35)) * .92; // lines keep their colour, the shade is in the width
    }
    vUv = vec2(0.);
    // A piece of the name: a tile of text, cut out along the smooth edge of the letter it belongs to.
    if (vFly > 1.5 && vFly < 2.5) { off = q * r * vec2(uTile.x, 1.); grow = vec2(1.); vUv = e + q * uTile.yz; vInk = full; }
    vq = q * grow; vt = vec4(style, ch, r * uDpr, th * uDpr);
    vec2 n = (p + off) / (uRes * .5);
    gl_Position = vec4(n.x, -n.y, 0., 1.);
  }`;
  const FRAG = `#version 300 es
  precision highp float;
  in vec2 vq, vUv; uniform sampler2D uMask; flat in vec3 vInk; flat in vec4 vt; flat in float vFly;
  out vec4 o;
  ${LETTER}
  void main(){
    if (vFly > 1.5 && vFly < 2.5) {
      float edge = smoothstep(.3, .7, texture(uMask, vUv).r), y = vq.y * .5 + .5;
      if (edge < .01) discard;
      float ink = vt.x > .5 ? 1. - smoothstep(vt.w * .5 - .5, vt.w * .5 + .5, abs(fract(y * 2.) - .5) * vt.z) : vt.y < .5 ? 0. : letter(vt.y, vec2(.5 + vq.x * .34, y), vt.z * 2.);
      o = vec4(mix(vInk * vec3(.6, .33, .3) * step(vt.x, .5), min(vInk, 1.), ink) * edge, edge);
      return;
    }
    float ink;
    if (vt.x > .5) {
      float y = abs(vq.y) * vt.z;
      ink = 1. - smoothstep(vt.w - .55, vt.w + .55, y);
    } else {
      if (max(abs(vq.x), abs(vq.y)) > 1.) discard;
      ink = letter(vt.y, vq * .5 + .5, vt.z * 2.);
    }
    // Each one sits on a black cell that hides whatever is behind it. In flight the cell goes away.
    float back = vFly > .5 ? ink : 1.;
    if (back < .004) discard;
    o = vec4(min(vInk, 1.) * ink, back);
  }`;

  function makeRenderer(canvas, chars) {
    const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: "high-performance" });
    if (!gl) return null;
    let W = 1, H = 1, dpr = 1, cap = 0, pr = null, lost = false, mask = null, slot = null, tile = [1, 0, 0];
    const art = sheet(chars);
    function init() {
      pr = program(gl, VERT, FRAG); gl.useProgram(pr.p);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      for (const [loc, n, off] of [[1, 4, 0], [2, 4, 16], [3, 2, 32]]) {
        gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, SIZE * 4, off); gl.vertexAttribDivisor(loc, 1);
      }
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      slot = null; picture(); upload(gl, art); cap = 0;
      gl.uniform1i(pr.u("uAtlas"), 0); gl.uniform1i(pr.u("uMask"), 1);
    }
    function picture() {
      if (!mask) return;
      gl.activeTexture(gl.TEXTURE1); if (slot) gl.deleteTexture(slot);
      slot = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, slot);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, mask);
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
      gl.activeTexture(gl.TEXTURE0);
    }
    init();
    const size = (w, h, d) => {
      W = w; H = h; dpr = d;
      canvas.width = round(w * d); canvas.height = round(h * d);
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    // Phones can take the graphics memory back while the page is in the background. Rebuild when it returns.
    canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); lost = true; });
    canvas.addEventListener("webglcontextrestored", () => { init(); size(W, H, dpr); lost = false; });
    return {
      size,
      setName(cv, t) { mask = cv; tile = t; if (!lost) picture(); },
      draw(data, n, light, skin) {
        if (lost) return;
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        if (!n) return;
        if (data.byteLength !== cap) { gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW); cap = data.byteLength; }
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, n * SIZE);
        gl.uniform2f(pr.u("uRes"), W, H); gl.uniform1f(pr.u("uCam"), CAM); gl.uniform1f(pr.u("uDpr"), dpr);
        gl.uniform3f(pr.u("uLight"), light.x, light.y, light.z); gl.uniform3fv(pr.u("uTile"), tile);
        gl.uniform4f(pr.u("uWave"), skin.x, skin.y, skin.r, skin.on ? 1 : 0); gl.uniform2f(pr.u("uSkin"), skin.base, skin.next);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
      }
    };
  }

  /* ---------- engine ---------- */

  function createEngine({ canvas, content, words, stages, goal, still, onSound }) {
    const R = makeRenderer(canvas, words.chars), spell = words.spell;
    if (!R) return null;

    let W = innerWidth, H = innerHeight, N = 0, dpr = 1, quality = 1;
    let P, C, PA, CA, PB, CB, DA, DB, off, vel, rnd, swirl, stag, data, order, fly;
    let awake = false; // true while anything is knocked out of place
    let forms = [], T = 0, time = 0, last = 0, running = false, layoutId = 0, inked = false;
    const ptr = { x: 0, y: 0, vx: 0, vy: 0, seen: false, inside: false, touch: false, lastMove: -9 };
    const light = { x: 0, y: -200, z: 170 };
    const hold = { on: false, timer: 0 };
    let spin = null;
    const override = { el: null, k: 0 };
    const sound = (kind, x) => onSound && onSound(kind, x);

    const boxes = new Map();
    const box = el => {
      let b = boxes.get(el);
      if (!b) { const r = el.getBoundingClientRect(); b = { x: r.left - W / 2, y: r.top - H / 2, w: r.width, h: r.height }; boxes.set(el, b); }
      return b;
    };
    // Phones hide their address bar while scrolling, so the canvas covers the tallest view.
    const probe = unit => { const d = document.createElement("div"); d.style.cssText = `position:fixed;top:0;width:0;visibility:hidden;height:100${unit}`; document.body.append(d); const h = d.offsetHeight; d.remove(); return h || innerHeight; };

    /* --- the two styles --- */
    const skin = { base: 0, next: 0, x: 0, y: 0, r: 0, k: 0, dir: 1, on: false };
    function setStyle(to, x = 0, y = 0) {
      if (skin.on) { if (to !== (skin.dir > 0 ? skin.next : skin.base)) skin.dir *= -1; return; }
      if (skin.base === to) return;
      if (still() || !running) { skin.base = to; return; }
      Object.assign(skin, { next: to, x, y, r: 0, k: 0, dir: 1, on: true });
    }
    function moveSkin(dt) {
      inked = skin.base === 1 || skin.on;
      if (!skin.on) return;
      skin.k = clamp(skin.k + skin.dir * dt / .95, 0, 1);
      skin.r = (hypot(W / 2 + abs(skin.x), H / 2 + abs(skin.y)) + 130) * (1 - (1 - skin.k) ** 1.7) - 1;
      if (skin.k >= 1) { skin.base = skin.next; skin.on = false; } else if (skin.k <= 0) skin.on = false;
    }

    /* --- the name, floating on the water --- */
    function makeName() {
      const st = stages.home, art = stages.art(), { cv, w, h } = art, pw = cv.width, ph = cv.height, im = cv.getContext("2d").getImageData(0, 0, pw, ph).data;
      const sum = new Float32Array((pw + 1) * (ph + 1));
      for (let y = 0; y < ph; y++) for (let x = 0, run = 0; x < pw; x++) { run += im[(y * pw + x) * 4] / 255; sum[(y + 1) * (pw + 1) + x + 1] = sum[y * (pw + 1) + x + 1] + run; }
      // Rows of small text, cut to the shape of the letters. Column by column, so the name comes apart from left to right.
      const rows = round(h / clamp(art.px * .092, 6, 14)), rh = h / rows, cols = round(w / (rh * .64)), cw = w / cols, X = [], Y = [], S = [], G = [], k = pw + 1;
      for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
        const x0 = floor(c * pw / cols), x1 = ceil((c + 1) * pw / cols), y0 = floor(r * ph / rows), y1 = ceil((r + 1) * ph / rows);
        const inkIn = sum[y1 * k + x1] - sum[y0 * k + x1] - sum[y1 * k + x0] + sum[y0 * k + x0];
        if (inkIn > .6) { G.push(inkIn / ((x1 - x0) * (y1 - y0))); X.push((c + .5) * cw); Y.push((r + .5) * rh); S.push(spell[(c + r * 47) % spell.length]); }
      }
      const n = X.length, say = new Uint8Array(N); R.setName(cv, [cw / rh, .5 / cols, .5 / rows]);
      for (let i = 0; i < N; i++) say[i] = S[floor(i * n / N)];
      // A small map of where every piece of the name is right now. The water mirrors this, so whatever happens to the name happens to its reflection.
      const PX = 24, PT = rows * 2, ew = cols + PX * 2, eh = rows + PT + 3, heap = new Float32Array(ew * eh), lead = new Int32Array(n);
      for (let i = N - 1; i >= 0; i--) lead[floor(i * n / N)] = i;
      const echo = { data: new Uint8Array(ew * eh), w: ew, h: eh, box: [art.x - PX * cw, art.y - PT * rh, ew * cw, eh * rh], turn: 0 };
      function mirror() {
        heap.fill(0);
        for (let j = 0; j < n; j++) {
          const q = lead[j] * 4, sc = CAM / (CAM - P[q + 2]), x = (X[j] + P[q] * sc - PA[q]) / cw - .5 + PX, y = (Y[j] + P[q + 1] * sc - PA[q + 1]) / rh - .5 + PT;
          const a = floor(x), b = floor(y); if (a < 0 || b < 0 || a > ew - 2 || b > eh - 2) continue;
          const u = x - a, v = (y - b) * G[j], k = b * ew + a, up = G[j] - v;
          heap[k] += (1 - u) * up; heap[k + 1] += u * up; heap[k + ew] += (1 - u) * v; heap[k + ew + 1] += u * v;
        }
        for (let i = 0; i < heap.length; i++) echo.data[i] = min(1, heap[i]) * 255;
        echo.turn++;
      }
      return {
        kind: "name", cells: n, say, echo, mirror, step() {},
        fill(A, B, t, _, D) {
          const b = box(st), calm = still(), tt = calm ? 2 : t, x0 = b.x + art.x, y0 = b.y + art.y;
          for (let i = 0; i < N; i++) {
            const j = floor(i * n / N), q = i * 4, twin = i && j === floor((i - 1) * n / N), x = X[j], y = Y[j], v = y / h;
            const u = x0 + x, wave = calm ? 0 : sin(u * .0058 + tt * .55) * 2.6 + sin(u * .0127 - tt * .8) * 1.6;
            A[q] = u; A[q + 1] = y0 + y + wave; A[q + 2] = 0; A[q + 3] = twin ? 0 : rh * .5;
            // A slow band of light passes over the letters.
            const lit = .86 + .14 * sin(u * .0046 - tt * .62 + v * 1.3), g = clamp((v - .05) / .9, 0, 1), m = g * g * (3 - 2 * g);
            B[q] = mix(HOT[0], LOW[0], m) * lit; B[q + 1] = mix(HOT[1], LOW[1], m) * lit; B[q + 2] = mix(HOT[2], LOW[2], m) * lit; B[q + 3] = 1;
            D[i * 2] = x / w; D[i * 2 + 1] = v;
          }
        }
      };
    }

    /* --- solid sculptures: projects, the head, the mountain, the hand --- */
    function baked(name, count) {
      let s = null, job = null;
      // Returns the shape once it is ready. With no deadline it finishes on the spot.
      return (until = Infinity) => {
        if (s) return s;
        job = job || baking(name, count);
        for (;;) {
          const r = job.next();
          if (r.done) return s = r.value;
          if (performance.now() > until) return null;
        }
      };
    }
    // The mountain turns all the way round as you climb, so its whole outline has to fit between the bar, the screen edge and the hint.
    function fitPeak(el, most) {
      const r = el.getBoundingClientRect(), top = r.top - el.closest(".climb").getBoundingClientRect().top, hint = el.querySelector(".hint"), hr = hint && hint.getBoundingClientRect();
      const x0 = r.left - W / 2, x1 = r.right - W / 2, y0 = top - H / 2, y1 = y0 + (hr && hr.height ? hr.top - r.top - 12 : r.height), cp = cos(.2), sp = sin(.2);
      const mx = (x0 + x1) / 2, my = y0 + r.height / 2; let x = mx, y = (y0 + y1) / 2, s = most;
      for (let n = 0; n < 14; n++) {
        let a = 1e9, b = -1e9, c = 1e9, d = -1e9;
        for (const [q, v] of outline) for (let i = 0; i < 24; i++) {
          const px = cos(i / 12 * PI) * q, pz = sin(i / 12 * PI) * q, k = CAM / (CAM - (pz * cp - v * sp) * s), sx = (x + px * s) * k, sy = (y + (v * cp + pz * sp) * s) * k;
          a = min(a, sx); b = max(b, sx); c = min(c, sy); d = max(d, sy);
        }
        x += ((x0 + x1) - (a + b)) / 2 * .8; y += ((y0 + y1) - (c + d)) / 2 * .8;
        s = min(most, s * min((x1 - x0) / (b - a), (y1 - y0) / (d - c)) * .985);
      }
      return { s: s * .92, x: x - mx, y: y - my };
    }
    function makeSolid(name, stageOf, opts = {}) {
      const kind = opts.kind || "object", crew = kind === "peak" ? round(clamp(N * .065, 170, 330)) : 0, M = N - crew;
      const get = baked(name, floor(M * .985)), getDuck = crew ? baked("duck", crew) : null;
      let s = null, pick = null, duck = null;
      const build = until => {
        if (s) return true;
        const a = get(until), d = a && getDuck ? getDuck(until) : null;
        if (!a || getDuck && !d) return false;
        s = a; duck = d; pick = new Int32Array(M);
        for (let i = 0; i < M; i++) { const j = floor(i * s.n / M); pick[i] = i && j === floor((i - 1) * s.n / M) ? -1 - j : j; }
        return true;
      };
      const f = {
        build, kind, name, yaw: 0, pitch: 0, vy: 0, vp: 0, roll: 0, size: opts.size || .47, wave: 1, poked: -9, gx: 0, gy: 0, blink: 0, nextBlink: 2, climb: 0, climbTo: 0,
        step(dt, t) {
          if (!(spin && spin.form === f)) {
            f.yaw += f.vy * dt; f.pitch += f.vp * dt;
            f.vy *= exp(-1.6 * dt); f.vp *= exp(-3 * dt);
            if (kind !== "head") {
              const home = round(f.yaw / (2 * PI)) * 2 * PI;
              if (abs(f.vy) < 1.2) f.yaw += (home - f.yaw) * (1 - exp(-1.1 * dt));
            }
            f.pitch += (0 - f.pitch) * (1 - exp(-1.6 * dt));
          }
          if (kind === "peak") f.climb = still() ? f.climbTo : f.climb + (f.climbTo - f.climb) * (1 - exp(-5 * dt));
          if (kind === "head") {
            const b = f.at(), tx = ptr.seen ? clamp((ptr.x - b.x) / (W * .5), -1, 1) : sin(t * .5) * .5, ty = ptr.seen ? clamp((ptr.y - b.y) / (H * .5), -1, 1) : sin(t * .37) * .25;
            const e = still() ? 1 : 1 - exp(-7 * dt);
            f.gx += (tx - f.gx) * e; f.gy += (ty - f.gy) * e;
            if (t > f.nextBlink) { f.blinkAt = t; f.nextBlink = t + 2 + Math.random() * 3.5; }
            const q = (t - (f.blinkAt || -9)) / .18;
            f.blink = still() ? 0 : t - f.poked < .55 ? 1 : q >= 0 && q < 1 ? sin(q * PI) : 0;
          }
          if (kind === "hand") {
            const b = f.at(), near = ptr.seen && hypot(ptr.x - b.x, ptr.y - b.y) < b.s * 1.3;
            f.wave += ((near ? 1.25 : .7) - f.wave) * (1 - exp(-3 * dt));
            f.phase = (f.phase || 0) + dt * (near ? 9.5 : 5);
            f.roll = still() ? .12 : sin(f.phase) * .2 * f.wave + .04;
          }
        },
        at() {
          let b = box(stageOf());
          const c = { x: b.x + b.w / 2, y: b.y + b.h / 2, s: min(b.w, b.h * 1.02) * f.size };
          if (kind === "peak") { const q = f.fit || (f.fit = fitPeak(stageOf(), c.s)); c.x += q.x; c.y += q.y; c.s = q.s; }
          if (override.k > 0 && override.el && kind === "object") {
            b = box(override.el);
            const e = override.k;
            c.x = mix(c.x, b.x + b.w / 2, e); c.y = mix(c.y, b.y + b.h / 2, e); c.s = mix(c.s, min(b.w, b.h * 1.02) * f.size, e);
          }
          return c;
        },
        fill(A, B, t, _, D) {
          build();
          const c = f.at(), calm = still(), isHead = kind === "head", isPeak = kind === "peak";
          const here = isPeak ? trail(f.climb) : null;
          const yaw = isPeak ? here.angle - PI / 2 + .5 + f.yaw : s.yaw + (isHead ? f.gx * .62 : f.yaw + (calm || kind === "hand" ? 0 : sin(t * .55) * .5));
          const pit = s.pitch + f.pitch + (isHead ? f.gy * .42 : calm || isPeak ? 0 : sin(t * .8) * .05);
          const cy = cos(yaw), sy = sin(yaw), cp = cos(pit), sp = sin(pit), cr = cos(f.roll), sr = sin(f.roll);
          const S = c.s, bob = calm || isPeak ? 0 : sin(t * 1.3) * S * .025, r = s.r * S;
          const gx = clamp(f.gx * 1.3, -1, 1) * .085, gy = clamp(f.gy * 1.3, -1, 1) * .075;
          const lid = -.33 + f.blink * .44, ouch = t - f.poked < .55;
          // Characters sit on a tidy grid just under the skin. Strokes need to lie exactly on it.
          const lift = skin.base === 1 ? skin.on ? 1 - skin.k : 1 : skin.on ? skin.k : 0;
          for (let i = 0; i < M; i++) {
            const pj = pick[i], j = pj < 0 ? -1 - pj : pj, k = j * 3, q = i * 4;
            const nx = s.nrm[k], ny = s.nrm[k + 1], nz = s.nrm[k + 2], u = lift * s.deep[j];
            const lx = s.xyz[k] + nx * u, ly = s.xyz[k + 1] + ny * u, lz = s.xyz[k + 2] + nz * u;
            let x = lx * cy + lz * sy, z = -lx * sy + lz * cy;
            let y = ly * cp + z * sp; z = -ly * sp + z * cp;
            if (f.roll) { const yy = y - .95, xx = x * cr - yy * sr; y = x * sr + yy * cr + .95; x = xx; }
            A[q] = c.x + x * S; A[q + 1] = c.y + y * S + bob; A[q + 2] = z * S; A[q + 3] = pj < 0 ? 0 : r;
            const face = -ny * sp + (-nx * sy + nz * cy) * cp;
            const lit = clamp(.62 + face * 1.5, .13, 1);
            let cr0 = s.rgb[k], cg0 = s.rgb[k + 1], cb0 = s.rgb[k + 2];
            if (isHead && s.tag[j] > 0) {
              const ex = lx > 0 ? .3 : -.3, dx = lx - ex, dy = ly + .1;
              let ink = null;
              if (dx * dx + dy * dy < .046 && ly > lid) {
                const px = dx - gx, py = dy - gy;
                ink = px * px + py * py < .0135 ? PAL.black : PAL.white;
              } else if (ouch ? lx * lx + (ly - .5) * (ly - .5) < .011 : ly > .37 && lx * lx + (ly - .34) * (ly - .34) < .078) {
                ink = !ouch && ly > .53 ? PAL.head.tongue : PAL.black;
              } else if ((abs(lx) - .53) ** 2 + (ly - .24) ** 2 < .012) ink = PAL.head.cheek;
              if (ink) { cr0 = ink[0]; cg0 = ink[1]; cb0 = ink[2]; }
            } else if (isPeak && s.tag[j] >= 0) {
              const ink = s.tag[j] <= f.climb + .004 ? PAL.peak.done : PAL.peak.path;
              cr0 = ink[0]; cg0 = ink[1]; cb0 = ink[2];
            }
            // The nearer side of a slope catches more light, so the ridges of the mountain show.
            const g = isPeak ? lit * clamp(.74 + (nx * cy + nz * sy) * -.42 - ny * .1, .34, 1) : lit;
            B[q] = cr0 * g; B[q + 1] = cg0 * g; B[q + 2] = cb0 * g; B[q + 3] = lit;
            if (inked) {
              // The direction around the shape, seen from here.
              const l = sqrt(nx * nx + nz * nz) || 1, tx = nz / l, tz = -nx / l, zz = -tx * sy + tz * cy;
              let ax = tx * cy + tz * sy, ay = zz * sp;
              if (f.roll) { const a0 = ax * cr - ay * sr; ay = ax * sr + ay * cr; ax = a0; }
              D[i * 2] = ax * 1.5; D[i * 2 + 1] = ay * 1.5;
            }
          }
          if (!duck) return;
          // The duck from the first project, climbing.
          const px = here.x * cy + here.z * sy, z0 = -here.x * sy + here.z * cy, py = here.y * cp + z0 * sp, pz = -here.y * sp + z0 * cp;
          const k = .17, hop = calm ? 0 : abs(sin(f.climb * 130)) * .03 * clamp(abs(f.climbTo - f.climb) * 60, 0, 1), tip = calm ? 0 : sin(f.climb * 130) * .12 * clamp(abs(f.climbTo - f.climb) * 60, 0, 1);
          const ca = cos(tip), sa = sin(tip);
          for (let i = 0; i < crew; i++) {
            const j = i % duck.n, a = j * 3, q = (M + i) * 4, dx = duck.xyz[a], dy = duck.xyz[a + 1], dz = duck.xyz[a + 2];
            A[q] = c.x + (px + (dx * ca - dy * sa) * k) * S; A[q + 1] = c.y + (py - .12 - hop + (dx * sa + dy * ca) * k) * S;
            A[q + 2] = (pz + .1 + dz * k) * S; A[q + 3] = i >= duck.n ? 0 : duck.r * k * S * 1.12;
            const lit = clamp(.7 + duck.nrm[a + 2] * 1.4, .13, 1);
            B[q] = duck.rgb[a] * lit; B[q + 1] = duck.rgb[a + 1] * lit; B[q + 2] = duck.rgb[a + 2] * lit; B[q + 3] = lit;
            if (inked) { D[(M + i) * 2] = 1.3 * (abs(duck.nrm[a + 2]) + .1); D[(M + i) * 2 + 1] = 0; }
          }
        }
      };
      return f;
    }

    /* --- a photo, if one is set in content.js --- */
    function makePortrait(img, stageOf) {
      const ar = img.width / img.height, rows = floor(sqrt(N / ar)), cols = floor(N / rows);
      const cv = document.createElement("canvas"); cv.width = cols; cv.height = rows;
      const cx = cv.getContext("2d"); cx.drawImage(img, 0, 0, cols, rows);
      const im = cx.getImageData(0, 0, cols, rows).data;
      let gx = 0, gy = 0;
      return {
        kind: "head", poked: -9, yaw: 0, pitch: 0, vy: 0, vp: 0,
        at() { const b = box(stageOf()); return { x: b.x + b.w / 2, y: b.y + b.h / 2, s: min(b.w / ar, b.h) * .5 }; },
        step(dt) {
          const e = 1 - exp(-6 * dt);
          this.yaw += this.vy * dt; this.vy *= exp(-1.6 * dt);
          gx += ((ptr.seen ? clamp(ptr.x / W, -.5, .5) : 0) - gx) * e; gy += ((ptr.seen ? clamp(ptr.y / H, -.5, .5) : 0) - gy) * e;
        },
        fill(A, B, t, _, D) {
          const c = this.at(), p = c.s * 2 / rows, yaw = still() ? 0 : gx * .9, pit = still() ? 0 : gy * .6;
          for (let i = 0; i < N; i++) {
            const q = i * 4;
            D[i * 2] = 1.1; D[i * 2 + 1] = 0;
            if (i >= cols * rows) { A[q + 3] = 0; continue; }
            const u = i % cols, v = floor(i / cols), k = i * 4;
            const x = (u - (cols - 1) / 2) * p, y = (v - (rows - 1) / 2) * p;
            const lum = (im[k] * .3 + im[k + 1] * .59 + im[k + 2] * .11) / 255, z = lum * p * 5;
            A[q] = c.x + x * cos(yaw) + z * sin(yaw); A[q + 1] = c.y + y * cos(pit) + z * sin(pit); A[q + 2] = z - x * sin(yaw) - y * sin(pit); A[q + 3] = p * .5;
            B[q] = im[k] / 255; B[q + 1] = im[k + 1] / 255; B[q + 2] = im[k + 2] / 255; B[q + 3] = 1;
          }
        }
      };
    }

    /* --- set up and resize --- */
    let portrait = null, warmId = 0;
    function layout() {
      W = innerWidth; H = max(innerHeight, probe("lvh")); boxes.clear();
      dpr = min(devicePixelRatio || 1, W * H > 2.4e6 ? 1.5 : 2) * quality;
      R.size(W, H, dpr);
      canvas.style.width = `${W}px`; canvas.style.height = `${H}px`;
      rnd = rnd || Float32Array.from({ length: 12000 }, Math.random);
      const n = W < 760 ? 3300 : 5600;
      if (n !== N) {
        N = n;
        [P, C, PA, CA, PB, CB] = Array.from({ length: 6 }, () => new Float32Array(N * 4));
        [DA, DB] = [new Float32Array(N * 2), new Float32Array(N * 2)];
        off = new Float32Array(N * 3); vel = new Float32Array(N * 3); swirl = new Float32Array(N * 3); stag = new Float32Array(N);
        data = new Float32Array(N * SIZE); order = new Int32Array(N); fly = new Uint8Array(N);
        for (let i = 0; i < N; i++) {
          const a = rnd[i % 12000] * 2 * PI, q = .35 + rnd[(i * 7) % 12000];
          swirl[i * 3] = cos(a) * q * 150; swirl[i * 3 + 1] = sin(a) * q * 110; swirl[i * 3 + 2] = (rnd[(i * 13) % 12000] - .25) * 460;
          stag[i] = .62 * i / N + .38 * rnd[(i * 3) % 12000];
        }
      }
      const size = { icecream: .4, planet: .42 };
      forms = [
        makeName(),
        ...content.projects.map(p => makeSolid(p.shape, () => stages.work, { size: size[p.shape] || .45 })),
        portrait ? makePortrait(portrait, () => stages.about) : makeSolid("head", () => stages.about, { kind: "head", size: .4 }),
        makeSolid("peak", () => stages.journey, { kind: "peak", size: .385 }),
        makeSolid("hand", () => stages.contact, { kind: "hand", size: .43 })
      ];
      clearTimeout(warmId); warmId = setTimeout(warm, 60);
    }
    // Build the remaining sculptures in small slices while the page is quiet.
    function warm() {
      const until = performance.now() + 3;
      if (!forms.every(f => !f.build || f.build(until))) warmId = setTimeout(warm, 12);
    }
    if (content.portrait) {
      const img = new Image();
      img.onload = () => { try { portrait = img; layout(); } catch (e) { portrait = null; console.warn("The portrait couldn't be read. Open the site through a web server, not by double-clicking the file.", e); layout(); } };
      img.onerror = () => console.warn(`No image found at ${content.portrait}. Showing the character instead.`);
      img.src = content.portrait;
    }

    /* --- one frame --- */
    function frame(now) {
      if (!running) return;
      requestAnimationFrame(frame);
      advance(now);
    }
    function advance(now) {
      const gap = (now - last) / 1000, dt = clamp(gap, .001, .05); last = now;
      tune(gap);
      boxes.clear(); moveSkin(dt);
      time += dt;
      const calm = still(), g = goal();
      if (calm) T = abs(g - T) < .004 ? g : T + clamp(g - T, -dt * 5, dt * 5);
      else T += (g - T) * (1 - exp(-7.5 * dt));
      if (abs(g - T) < .0008) T = g;
      ptr.vx *= exp(-9 * dt); ptr.vy *= exp(-9 * dt);

      const ia = clamp(floor(T), 0, forms.length - 1), ib = min(ia + 1, forms.length - 1), m = T - ia;
      const A = forms[ia], B = forms[ib];
      const mixing = m > .0005 && B !== A;
      A.step(dt, time);
      if (mixing) B.step(dt, time);
      A.fill(PA, CA, time, 0, DA);
      if (mixing) B.fill(PB, CB, time, 0, DB);

      const S = .55, scrubSwirl = min(1, W / 900);
      const mx = ptr.x, my = ptr.y, push = !calm && ptr.seen && ptr.inside && !ptr.touch && !spin;
      const gather = hold.on, RR = 74, drag = exp(-8.5 * dt), springs = !calm && (awake || push || gather);
      // Once a sculpture is whole, its far side is hidden behind the near one.
      const hide = !mixing && !awake && !push && override.k === 0 && !skin.on;
      let stir = 0, count = 0, zmin = 1e9, zmax = -1e9;
      const hw = W / 2 + 40, hh = H / 2 + 40;
      for (let i = 0; i < N; i++) {
        const q = i * 4, k = i * 3;
        let x = PA[q], y = PA[q + 1], z = PA[q + 2], r = PA[q + 3];
        let cr = CA[q], cg = CA[q + 1], cb = CA[q + 2], cl = CA[q + 3], e = 0;
        fly[i] = 0;
        if (mixing) {
          if (calm) {
            // Calm mode fades between sections in place. Nothing travels.
            if (m < .5) r *= 1 - m * 2;
            else { x = PB[q]; y = PB[q + 1]; z = PB[q + 2]; r = PB[q + 3] * (m * 2 - 1); cr = CB[q]; cg = CB[q + 1]; cb = CB[q + 2]; cl = CB[q + 3]; }
          } else {
            e = clamp(m * (1 + S) - S * stag[i], 0, 1);
            if (e > 0) {
              if (e > .16 && e < .84) fly[i] = 1;
              e = inOut(e);
              const s = sin(e * PI) * scrubSwirl;
              x += (PB[q] - x) * e + swirl[k] * s; y += (PB[q + 1] - y) * e + swirl[k + 1] * s; z += (PB[q + 2] - z) * e + swirl[k + 2] * s;
              r += (PB[q + 3] - r) * e;
              cr += (CB[q] - cr) * e; cg += (CB[q + 1] - cg) * e; cb += (CB[q + 2] - cb) * e; cl += (CB[q + 3] - cl) * e;
            }
          }
        }
        if (springs) {
          let ox = off[k], oy = off[k + 1], oz = off[k + 2], vx = vel[k], vy = vel[k + 1], vz = vel[k + 2];
          const sc = CAM / (CAM - z - oz);
          {
            const dx = (x + ox) * sc - mx, dy = (y + oy) * sc - my;
            if (push) {
              const d2 = dx * dx + dy * dy;
              if (d2 < RR * RR) {
                const d = sqrt(d2) || 1, f = (1 - d / RR) * 5200 * dt;
                vx += dx / d * f + ptr.vx * .05 * (1 - d / RR); vy += dy / d * f + ptr.vy * .05 * (1 - d / RR); vz += f * .55;
              }
            }
            if (gather) {
              const d = hypot(dx, dy) + 1, f = 5200 * dt * min(1, d / 90);
              vx -= dx / d * f - dy / d * f * .35; vy -= dy / d * f + dx / d * f * .35;
            }
          }
          const kS = gather ? 9 : 78;
          vx = (vx - ox * kS * dt) * drag; vy = (vy - oy * kS * dt) * drag; vz = (vz - oz * kS * dt) * drag;
          ox += vx * dt; oy += vy * dt; oz += vz * dt;
          off[k] = ox; off[k + 1] = oy; off[k + 2] = oz; vel[k] = vx; vel[k + 1] = vy; vel[k + 2] = vz;
          x += ox; y += oy; z += oz;
          const m1 = abs(ox) + abs(oy) + abs(oz) + (abs(vx) + abs(vy) + abs(vz)) * .05; if (m1 > stir) stir = m1;
        }
        P[q] = x; P[q + 1] = y; P[q + 2] = z; P[q + 3] = r;
        C[q] = cr; C[q + 1] = cg; C[q + 2] = cb; C[q + 3] = e;
        const sc = CAM / (CAM - z);
        if (r < .25 || hide && cl < .132 || z > CAM * .7 || abs(x) * sc > hw || abs(y) * sc > hh) continue;
        order[count++] = i;
        if (z < zmin) zmin = z; if (z > zmax) zmax = z;
      }
      if (springs) {
        awake = push || gather || stir > .06;
        if (!awake) { off.fill(0); vel.fill(0); }
      }
      if (A.kind === "name") A.mirror();
      paint(count, zmin, zmax, dt, mixing, A.kind === "name");
      if (api.onFrame) api.onFrame(T, forms, dt, time);
    }

    // Drawn far to near, so the near ones cover the far ones.
    const BINS = 1024, bins = new Int32Array(BINS + 1);
    function paint(count, zmin, zmax, dt, mixing, named) {
      bins.fill(0);
      const sc = (BINS - 1) / max(1, zmax - zmin);
      for (let a = 0; a < count; a++) bins[((P[order[a] * 4 + 2] - zmin) * sc | 0) + 1]++;
      for (let b = 0; b < BINS; b++) bins[b + 1] += bins[b];
      for (let a = 0; a < count; a++) {
        const o = order[a], i = o * 4, s = bins[(P[i + 2] - zmin) * sc | 0]++ * SIZE;
        const said = named && !(mixing && C[i + 3] > .5);
        data[s] = P[i]; data[s + 1] = P[i + 1]; data[s + 2] = P[i + 2]; data[s + 3] = P[i + 3];
        data[s + 4] = C[i]; data[s + 5] = C[i + 1]; data[s + 6] = C[i + 2]; data[s + 7] = (said ? forms[0].say[o] : spell[o % spell.length]) + (fly[o] + (said ? 2 : 0)) * ROOM;
        if (said) { data[s + 8] = DA[o * 2]; data[s + 9] = DA[o * 2 + 1]; }
        else if (inked) {
          const e = mixing ? C[i + 3] : 0, d = o * 2;
          let x = named ? 1.15 : DA[d], y = named ? 0 : DA[d + 1];
          if (e > 0) { x += (DB[d] - x) * e; y += (DB[d + 1] - y) * e; }
          if (fly[o]) { const a = sin(e * PI) * swirl[o * 3] * .02, c = cos(a), n = sin(a), x0 = x; x = x * c - y * n; y = x0 * n + y * c; }
          data[s + 8] = x; data[s + 9] = y;
        }
      }
      const idle = !ptr.seen || ptr.touch && time - ptr.lastMove > 2;
      const lx = idle && !still() ? sin(time * .45) * W * .36 : ptr.x, ly = idle && !still() ? cos(time * .6) * H * .24 : ptr.y;
      const e = 1 - exp(-10 * dt);
      light.x += (lx - light.x) * e; light.y += (ly - light.y) * e;
      R.draw(data, count, light, skin);
    }

    // If the machine can't keep up, draw fewer pixels.
    let slow = 0, ticks = 0;
    function tune(gap) {
      if (gap > .12) { slow = ticks = 0; return; } // a paused or background tab, not a slow machine
      if (++ticks < 40) return;
      slow = slow * .95 + (gap > .0205 ? .05 : 0);
      if (slow > .6 && quality > .5) { quality *= .72; slow = 0; ticks = 0; dpr = min(devicePixelRatio || 1, 2) * quality; R.size(W, H, dpr); if (api.onQuality) api.onQuality(quality); }
    }

    function burst(x, y, force, reach = 420) {
      if (still()) return;
      awake = true;
      for (let i = 0; i < N; i++) {
        const q = i * 4, k = i * 3, s = CAM / (CAM - P[q + 2]);
        const dx = P[q] * s - x, dy = P[q + 1] * s - y, d = hypot(dx, dy) + 1;
        if (d > reach) continue;
        const f = force * (1 - d / reach) * (.6 + rnd[i % 12000] * .8);
        vel[k] += dx / d * f; vel[k + 1] += dy / d * f; vel[k + 2] += f * (rnd[(i * 5) % 12000] - .3);
      }
    }
    // The name comes up out of the water.
    function surface() {
      if (still()) return;
      awake = true;
      for (let i = 0; i < N; i++) { const k = i * 3; off[k] = (rnd[i % 12000] - .5) * 60; off[k + 1] = 90 + rnd[(i * 7) % 12000] * 190 + 120 * i / N; off[k + 2] = 0; vel[k + 1] = -rnd[(i * 3) % 12000] * 300; }
    }

    /* --- pointer --- */
    const place = (x, y, touch) => {
      const now = performance.now() / 1000, dt = clamp(now - (ptr.stamp || 0), .004, .1);
      const nx = x - W / 2, ny = y - H / 2;
      if (ptr.seen && now - ptr.stamp < .2) { ptr.vx = mix(ptr.vx, (nx - ptr.x) / dt, .4); ptr.vy = mix(ptr.vy, (ny - ptr.y) / dt, .4); }
      ptr.x = nx; ptr.y = ny; ptr.seen = true; ptr.inside = true; ptr.touch = touch; ptr.stamp = now; ptr.lastMove = time;
    };
    const busy = t => t.closest && t.closest("a,button,input,textarea,select,.panel,.law-note,.sheet");
    const current = () => forms[clamp(round(T), 0, forms.length - 1)];

    addEventListener("pointermove", e => {
      place(e.clientX, e.clientY, e.pointerType === "touch");
      if (spin && spin.id === e.pointerId) {
        const f = spin.form, dx = e.clientX - spin.x, dy = e.clientY - spin.y;
        f.yaw += dx * .0085; if (f.kind !== "head") f.pitch = clamp(f.pitch + dy * .005, -1.1, 1.1);
        f.vy = mix(f.vy, dx * .0085 * 60, .4); f.vp = 0;
        spin.x = e.clientX; spin.y = e.clientY; spin.moved += abs(dx) + abs(dy);
        if (spin.moved > 8) { clearTimeout(hold.timer); if (hold.on) letGo(); }
      }
    }, { passive: true });
    addEventListener("touchmove", e => { const t = e.touches[0]; if (t) place(t.clientX, t.clientY, true); }, { passive: true });
    document.documentElement.addEventListener("pointerleave", () => { ptr.inside = false; });

    function letGo() {
      if (!hold.on) return;
      hold.on = false; burst(ptr.x, ptr.y, 2300, 900); sound("burst", ptr.x / W);
    }

    addEventListener("pointerdown", e => {
      if (e.button) return;
      boxes.clear();
      place(e.clientX, e.clientY, e.pointerType === "touch");
      const el = e.target, f = current();
      if (busy(el)) return;
      if (f.kind === "name") { burst(ptr.x, ptr.y, 900, 260); if (api.onDrop) api.onDrop(ptr.x, ptr.y); sound("drop", ptr.x / W); return; }
      const stage = el.closest && el.closest("[data-stage]");
      if (stage && f.at) {
        spin = { form: f, id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 }; capture(stage, e); document.documentElement.classList.add("grabbing");
        f.poked = time;
        if (f.kind === "hand") { f.wave = 2.6; burst(ptr.x, ptr.y, 1500, 520); sound("burst", ptr.x / W); }
        else if (f.kind === "head") { burst(ptr.x, ptr.y, 900, 300); sound("drop", ptr.x / W); }
        else { burst(ptr.x, ptr.y, 420, 220); sound("tick", ptr.x / W); }
      } else if (e.pointerType !== "touch") { burst(ptr.x, ptr.y, 1200); sound("drop", ptr.x / W); }
      if (!still() && (stage || e.pointerType !== "touch")) {
        clearTimeout(hold.timer);
        hold.timer = setTimeout(() => { hold.on = true; spin = null; }, 330);
      }
    });
    document.addEventListener("selectstart", e => { if (document.documentElement.classList.contains("grabbing")) e.preventDefault(); });
    const capture = (el, e) => { try { el.setPointerCapture(e.pointerId); } catch { /* the pointer already lifted */ } };
    const up = () => { clearTimeout(hold.timer); letGo(); spin = null; document.documentElement.classList.remove("grabbing"); };
    addEventListener("pointerup", up); addEventListener("pointercancel", up); addEventListener("blur", up);
    document.addEventListener("visibilitychange", () => document.hidden ? stop() : start());

    let rw = innerWidth, rh = innerHeight;
    addEventListener("resize", () => {
      // Phones resize the window when the address bar hides. Only a real change rebuilds anything.
      if (innerWidth === rw && abs(innerHeight - rh) < (matchMedia("(hover: none)").matches ? 140 : 1)) return;
      clearTimeout(layoutId); layoutId = setTimeout(() => { rw = innerWidth; rh = innerHeight; if (api.beforeLayout) api.beforeLayout(); layout(); if (api.onLayout) api.onLayout(); }, 180);
    });

    function start() { if (running) return; running = true; slow = ticks = 0; last = performance.now(); requestAnimationFrame(frame); }
    function stop() { running = false; }

    const api = {
      start, stop, layout, burst, surface, setStyle, skin, override, advance, get last() { return last; },
      get W() { return W; }, get H() { return H; }, get count() { return N; }, get T() { return T; }, set T(v) { T = v; },
      get forms() { return forms; }, get running() { return running; }, get quality() { return quality; }, pointer: ptr
    };
    layout();
    return api;
  }

  window.createEngine = createEngine;
})();
