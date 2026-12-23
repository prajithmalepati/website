/*
  The sculptures. Each shape is a small signed distance function that returns the distance
  to its surface and leaves the colour of the nearest part in HIT.
  baking() fills the shape's skin with points, one for each character available.
  Units: every shape fits roughly inside -1..1. y points down.
*/
(() => {
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const PAL = {
    white: hex("#f6f6f8"), black: hex("#0b0b0e"),
    duck: { body: hex("#ffd33d"), wing: hex("#eca21f"), bill: hex("#ff6a2b") },
    mushroom: { cap: hex("#ff3b30"), spot: hex("#fff3dc"), gill: hex("#d9a877"), stem: hex("#fbe6c8"), cheek: hex("#ff9b78") },
    planet: { ball: hex("#8a63ff"), band: hex("#c3b0ff"), storm: hex("#5a36e0"), ring: hex("#7fd8ff"), dust: hex("#e4f6ff"), moon: hex("#b9c3d6") },
    icecream: { cone: hex("#f0b368"), waffle: hex("#c07a3a"), top: hex("#fff0cd"), chip: hex("#96522c"), scoop: hex("#b5673c"), nut: hex("#ffe2ad"), cherry: hex("#f02845") },
    head: { skin: hex("#4fd3dc"), hair: hex("#ff8b3d"), nose: hex("#ffd9a0"), cheek: hex("#2aa9bd"), tongue: hex("#ff6d5a") },
    peak: { grass: hex("#8fc24a"), wood: hex("#4f8a3c"), stone: hex("#a59c92"), flag: hex("#ff5a3c"), path: hex("#6f6a5e"), done: hex("#ffd33d") },
    hand: { glove: hex("#4d8dff"), cuff: hex("#ff8a3d"), band: hex("#fff0d8") }
  };

  const { hypot, abs, max, min, sin, cos, atan2, sqrt, floor, PI } = Math;
  let HIT = PAL.white;
  let D = 1e9;
  const start = () => { D = 1e9; };
  const add = (d, c) => { if (d < D) { D = d; HIT = c; } };

  const sphere = (x, y, z, cx, cy, cz, r) => hypot(x - cx, y - cy, z - cz) - r;
  const ellipsoid = (x, y, z, cx, cy, cz, a, b, c) => {
    const px = x - cx, py = y - cy, pz = z - cz;
    const k0 = hypot(px / a, py / b, pz / c);
    const k1 = hypot(px / (a * a), py / (b * b), pz / (c * c)) || 1e-6;
    return k0 * (k0 - 1) / k1;
  };
  const capsule = (x, y, z, ax, ay, az, bx, by, bz, r) => {
    const px = x - ax, py = y - ay, pz = z - az;
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const t = max(0, min(1, (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz)));
    return hypot(px - dx * t, py - dy * t, pz - dz * t) - r;
  };
  const hash = (a, b, c) => { const s = sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return s - floor(s); };

  // Directions of the white spots on the mushroom cap.
  const SPOTS = [[0, -1, 0, .3], [.75, -.55, .4, .24], [-.7, -.5, .55, .26], [.1, -.5, .9, .27], [-.55, -.6, -.6, .25],
    [.5, -.5, -.75, .25], [.95, -.18, -.25, .18], [-.98, -.15, -.1, .19], [.55, -.12, .85, .16], [-.35, -.14, .95, .15], [0, -.2, -1, .2]]
    .map(([x, y, z, r]) => { const l = hypot(x, y, z); return [x / l, y / l, z / l, cos(r)]; });

  // The mountain's outline and the trail that winds up it.
  const TURNS = 2.75, rise = u => .06 + u * .85;
  const slope = (h, an) => { const t = max(0, 1 - h); return (1.02 * t ** .96 + .03) * (1 + (.17 * sin(an * 5 + 1.6 * sin(h * 8)) + .07 * sin(an * 11 - h * 13)) * min(1, t * 1.5)); };
  const trail = u => { const h = rise(u), angle = -2 * PI * TURNS * u, r = slope(h, angle); return { angle, x: cos(angle) * r, y: .86 - h * 1.84, z: sin(angle) * r }; };

  const SHAPES = {
    duck: {
      yaw: -.55, pitch: .1, b: [-1.08, 1.12, -.86, .9, -.72, .72],
      f(x, y, z) {
        start();
        add(ellipsoid(x, y, z, -.08, .34, 0, .76, .48, .54), PAL.duck.body);
        add(ellipsoid(x, y, z, -.74, .08, 0, .26, .2, .24), PAL.duck.body);
        add(sphere(x, y, z, .36, -.36, 0, .42), PAL.duck.body);
        add(ellipsoid(x, y, z, .84, -.28, 0, .24, .1, .22), PAL.duck.bill);
        const wing = ellipsoid(x, y, abs(z), -.18, .28, .5, .4, .24, .13);
        add(wing - .012, PAL.duck.wing);
        add(sphere(x, y, abs(z), .62, -.47, .31, .088), PAL.black);
        return D;
      }
    },
    mushroom: {
      yaw: .25, pitch: .06, b: [-1, 1, -.95, .95, -1, 1],
      f(x, y, z) {
        start();
        const cap = max(ellipsoid(x, y, z, 0, -.04, 0, .96, .84, .96), y - .06);
        let c = PAL.mushroom.cap;
        if (y > -.03) c = PAL.mushroom.gill;
        else {
          const l = hypot(x, (y + .04) * 1.12, z) || 1;
          for (const s of SPOTS) if ((x * s[0] + (y + .04) * 1.12 * s[1] + z * s[2]) / l > s[3]) { c = PAL.mushroom.spot; break; }
        }
        add(cap, c);
        const r = .3 + .1 * max(0, y) * max(0, y);
        let stem = max((hypot(x, z) - r) * .95, abs(y - .42) - .46);
        add(stem, PAL.mushroom.stem);
        add(sphere(abs(x), y, z, .13, .38, .3, .062), PAL.black);
        add(ellipsoid(x, y, z, 0, .53, .33, .075, .04, .05), PAL.mushroom.cap);
        add(sphere(abs(x), y, z, .25, .5, .21, .06), PAL.mushroom.cheek);
        return D;
      }
    },
    planet: {
      yaw: 0, pitch: .12, b: [-1.22, 1.22, -1, 1, -1.22, 1.22],
      f(x, y, z) {
        start();
        const a = .42, X = x * cos(a) + y * sin(a), Y = -x * sin(a) + y * cos(a);
        const band = Y + .05 * sin(atan2(z, X) * 3);
        const c = abs(band - .02) < .07 ? PAL.planet.storm : (band > .24 && band < .34) || (band < -.27 && band > -.36) ? PAL.planet.band : PAL.planet.ball;
        add(sphere(x, y, z, 0, 0, 0, .62), c);
        const rr = hypot(X, z);
        const ring = hypot(max(0, abs(rr - 1) - .15), Y) - .035;
        add(ring, rr > 1.06 ? PAL.planet.ring : rr > .95 ? PAL.planet.dust : PAL.planet.band);
        add(sphere(x, y, z, .74, -.78, .15, .15), PAL.planet.moon);
        return D;
      }
    },
    icecream: {
      yaw: .3, pitch: .08, b: [-.62, .62, -1.25, 1.1, -.62, .62],
      f(x, y, z) {
        start();
        const t = max(0, min(1, (y - .02) / 1.05));
        const rad = .46 * (1 - t) + .03 * t, an = atan2(z, x);
        const cone = max((hypot(x, z) - rad) * .92, -(y - .02), y - 1.07);
        const u = an * 1.6 + y * 5.2, v = an * 1.6 - y * 5.2;
        const waffle = abs(u - Math.round(u)) < .13 || abs(v - Math.round(v)) < .13;
        add(cone, waffle ? PAL.icecream.waffle : PAL.icecream.cone);
        const h = hash(Math.round(x * 14), Math.round(y * 14), Math.round(z * 14));
        const drip = .1 * sin(an * 5) * .5 + .02;
        add(max(sphere(x, y, z, 0, -.14, 0, .5), y - .12 - drip), h > .9 ? PAL.icecream.nut : PAL.icecream.scoop);
        add(sphere(x, y, z, .02, -.62, 0, .39), h > .88 ? PAL.icecream.chip : PAL.icecream.top);
        add(sphere(x, y, z, .06, -1.05, .02, .15), PAL.icecream.cherry);
        return D;
      }
    },
    head: {
      yaw: 0, pitch: 0, b: [-1.02, 1.02, -1.02, .92, -.96, .96],
      f(x, y, z) {
        start();
        add(ellipsoid(x, y, z, 0, 0, 0, .8, .86, .76), PAL.head.skin);
        const line = z < 0 ? .3 : .3 - z * .98 + .1 * sin(x * 7);
        add(max(ellipsoid(x, y, z, 0, -.04, -.03, .9, .95, .86), y - line), PAL.head.hair);
        add(sphere(abs(x), y, z, .82, .08, 0, .17), PAL.head.skin);
        add(sphere(x, y, z, 0, .1, .78, .12), PAL.head.nose);
        return D;
      },
      // 1 on the front of the face, where the eyes and mouth are painted.
      tag(x, y, z) { this.f(x, y, z); return z > .22 && HIT === PAL.head.skin ? 1 : -1; }
    },
    // A mountain with a trail wound around it and a flag on top. Open underneath, where nobody looks.
    peak: {
      yaw: 0, pitch: .2, b: [-1.2, 1.2, -1.3, .86, -1.2, 1.2],
      f(x, y, z) {
        start();
        const h = (.86 - y) / 1.84, an = atan2(z, x);
        if (h < .995) {
          const snow = h > .66 + .07 * sin(an * 5 + 1);
          add((hypot(x, z) - slope(h, an)) * .72, snow ? PAL.white : h > .4 + .06 * sin(an * 7 - 2) ? PAL.peak.stone : hash(Math.round(x * 9), Math.round(y * 9), Math.round(z * 9)) > .62 ? PAL.peak.wood : PAL.peak.grass);
        }
        add(capsule(x, y, z, 0, -.92, 0, 0, -1.26, 0, .026), PAL.white);
        add(max(abs(x - .15) - .13, abs(y + 1.17) - .08, abs(z - .03 * sin(x * 16)) - .03), PAL.peak.flag);
        return D;
      },
      // How far along the trail this point is, from 0 to 1, or -1 if it isn't on it.
      tag(x, y, z) {
        const h = (.86 - y) / 1.84, a = -atan2(z, x) / (2 * PI);
        if (h > .97 || y < -.93) return -1;
        for (let k = -1; k <= TURNS + 1; k++) { const u = (a + k) / TURNS; if (u >= -.01 && u <= 1 && abs(h - rise(u)) < .031) return max(0, u); }
        return -1;
      }
    },
    hand: {
      yaw: 0, pitch: 0, b: [-1, .72, -1.12, 1.15, -.4, .4],
      f(x, y, z) {
        start();
        const c = PAL.hand.glove;
        add(ellipsoid(x, y, z, 0, .2, 0, .42, .46, .2), c);
        add(capsule(x, y, z, -.26, -.02, 0, -.38, -.72, .03, .118), c);
        add(capsule(x, y, z, -.08, -.1, 0, -.11, -.92, .04, .122), c);
        add(capsule(x, y, z, .1, -.08, 0, .17, -.84, .03, .118), c);
        add(capsule(x, y, z, .27, .04, 0, .43, -.55, .02, .104), c);
        add(capsule(x, y, z, -.24, .36, .03, -.74, -.06, .1, .125), c);
        add(capsule(x, y, z, 0, .5, 0, 0, .8, 0, .22), c);
        const cuff = max(hypot(x, z * 1.15) - .34, abs(y - .94) - .17);
        add(cuff, y < .84 ? PAL.white : abs(y - .98) < .035 ? PAL.hand.band : PAL.hand.cuff);
        return D;
      }
    }
  };

  // Both are generators, so the work can pause between slices and never hold up a frame.
  function* collect(shape, s) {
    const [x0, x1, y0, y1, z0, z1] = shape.b, out = [];
    const zs = s * .866;
    for (let y = y0; y <= y1; y += s) {
      const layer = [];
      let k = 0;
      for (let z = z0; z <= z1; z += zs, k++) {
        const x00 = x0 + (k & 1 ? s / 2 : 0);
        for (let i = 0, x = x00; x <= x1; i++, x = x00 + i * s) {
          const d = shape.f(x, y, z);
          if (d <= 0 && d > -s) layer.push([x, y, z, HIT]);
          // Far from the skin, the distance says how many lattice cells hold nothing.
          else { const gap = (d > 0 ? d : -d - s) * .5 / s; if (gap > 1) i += floor(gap); }
        }
      }
      // Ordering each layer by angle makes a line of characters wind around the shape like thread.
      layer.sort((a, b) => atan2(a[2], a[0]) - atan2(b[2], b[0]));
      for (const p of layer) out.push(p);
      yield;
    }
    return out;
  }

  const done = new Map();
  function* baking(name, budget) {
    const key = `${name} ${budget}`, shape = SHAPES[name];
    if (done.has(key)) return done.get(key);
    // Point count grows with the square of fineness, so the last bake predicts the next one.
    let s = shape.fit ? shape.fit / sqrt(budget * .965) : .075, pts = [];
    for (let i = 0; i < 7; i++) {
      pts = yield* collect(shape, s);
      const q = pts.length / budget;
      shape.fit = s * sqrt(max(1, pts.length));
      if (q <= 1 && q > .9) break;
      s *= sqrt(max(q, .05) / .965);
    }
    while (pts.length > budget) { s *= 1.015; pts = yield* collect(shape, s); }
    const n = pts.length, xyz = new Float32Array(n * 3), rgb = new Float32Array(n * 3), nrm = new Float32Array(n * 3), deep = new Float32Array(n), tag = new Float32Array(n).fill(-1), h = .02;
    for (let i = 0; i < n; i++) {
      if (i % 200 === 199) yield;
      const [x, y, z, c] = pts[i];
      xyz.set([x, y, z], i * 3); rgb.set(c, i * 3);
      // Which way this bit of skin faces. Points facing away are drawn darker, so the shape reads as solid.
      const d = shape.f(x, y, z), g = [shape.f(x + h, y, z) - d, shape.f(x, y + h, z) - d, shape.f(x, y, z + h) - d], l = hypot(...g) || 1;
      nrm.set(g.map(v => v / l), i * 3); deep[i] = -d / max(.5, l / h);
      if (shape.tag) tag[i] = shape.tag(x, y, z);
    }
    const made = { name, n, xyz, rgb, nrm, deep, tag, r: s * .54, yaw: shape.yaw, pitch: shape.pitch };
    if (done.size > 24) done.clear();
    done.set(key, made);
    return made;
  }

  // The widest the mountain, its flag and the climbing duck get at each height, whichever way they are turned.
  const girth = h => { let r = 0; for (let a = 0; a < 64; a++) r = max(r, slope(h, a / 32 * PI)); return r; };
  const outline = [[.3, -1.28]];
  for (let i = 0; i <= 12; i++) { const h = i / 12; outline.push([girth(h), .86 - h * 1.84]); if (h > .05) outline.push([girth(h) * .92 + .17, .56 - h * 1.84]); }

  window.SHAPES = { PAL, baking, trail, outline };
})();
