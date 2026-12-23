/* Page content, navigation, the project sheet, sound, and the "Why it works" notes. */
(() => {
  const C = window.CONTENT, root = document.documentElement;
  const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease3 = t => t * t * (3 - 2 * t);
  const make = (tag, props = {}, ...kids) => { const el = Object.assign(document.createElement(tag), props); el.append(...kids.filter(k => k != null)); return el; };
  const svg = d => { const t = document.createElement("template"); t.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`; return t.content.firstChild; };
  const ARROW = "M4 12h15M13 6l6 6-6 6", BACK = "M20 12H5M11 6l-6 6 6 6";
  const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage is blocked, the setting lasts for this visit */ } } };
  const quiet = matchMedia("(prefers-reduced-motion: reduce)");
  let moves = store.get("motion") ? store.get("motion") === "on" : !quiet.matches;
  root.classList.toggle("moves", moves);

  /* ---------- content ---------- */

  document.title = C.pageTitle;
  $("meta[name=description]").content = C.pageDescription;
  $$("[data-text]").forEach(el => { el.textContent = C[el.dataset.text]; });
  // The key hint follows the number of projects. Only single digits have a key.
  const keyCount = Math.min(9, C.projects.length), kbd = n => make("kbd", { textContent: n });
  $("#key-hint").replaceChildren(...(keyCount > 1 ? [kbd(1), " to ", kbd(keyCount)] : [kbd(1)]));

  const mouse = { x: -1, y: -1 };
  const titles = C.projects.map((p, k) => {
    const b = make("button", { type: "button", className: "title" }, make("strong", {}, p.title, svg(ARROW)), make("small", { textContent: `${p.kind}, ${p.year}` }));
    b.setAttribute("aria-haspopup", "dialog");
    b.addEventListener("click", () => openProject(k, b));
    // Browsers also send a move event when the page scrolls under a still mouse. Only a real move counts.
    b.addEventListener("pointermove", e => { if (e.pointerType === "mouse" && (e.screenX !== mouse.x || e.screenY !== mouse.y)) preview = k; mouse.x = e.screenX; mouse.y = e.screenY; });
    b.addEventListener("pointerleave", () => { preview = -1; });
    b.addEventListener("focus", () => { if (open < 0 && b.matches(":focus-visible")) scrollTo({ top: stopFor(k), behavior: "instant" }); });
    b.style.setProperty("--mine", `var(--${p.field === "cobalt" ? "sky" : p.field})`);
    $("#titles").append(make("li", {}, b));
    return b;
  });
  C.facts.forEach(f => $("#facts").append(make("div", {}, make("dt", { textContent: f.label }), make("dd", { textContent: f.value }))));
  // A plain list to read, and the same words circling the head.
  $("#facts").prepend(make("div", {}, make("dt", { textContent: "What I do" }), make("dd", { textContent: C.skills.join(", ") })));
  const labels = C.skills.map(t => { const li = make("li", {}, make("span", { textContent: t })); $("#ring").append(li); return { li, near: null }; });
  const steps = C.journey.map((j, i) => {
    const b = make("button", { type: "button", className: "step" }, make("small", { textContent: j.when }), make("strong", { textContent: j.title }), make("span", { textContent: j.text }));
    b.addEventListener("click", () => scrollTo({ top: stepAt(i), behavior: moves ? "smooth" : "instant" }));
    const li = make("li", {}, b); $("#steps").append(li); return { li, b };
  });
  const noise = n => Array.from({ length: n }, () => "=+*#%@"[Math.random() * 6 | 0]).join("");
  $$(".btn .ink").forEach(el => { el.textContent = Array.from({ length: 5 }, () => noise(44)).join("\n"); });
  $(".wake s").textContent = "~ ".repeat(400);
  $("#mail").textContent = C.email;
  $("#write").href = `mailto:${C.email}`;
  C.links.forEach(l => {
    const el = l.url ? make("a", { href: l.url, textContent: l.label, rel: "me noopener" }) : make("span", { textContent: l.label });
    $("#links").append(make("li", {}, el));
  });
  const heads = $$(".wide").map(h => {
    const text = h.textContent;
    h.setAttribute("aria-label", text); h.textContent = "";
    const ls = [...text].map(ch => { const s = make("span", { textContent: ch }); s.setAttribute("aria-hidden", "true"); h.append(s); return s; });
    return { h, ls, w: null, base: 60, set: 0 };
  });

  /* ---------- sound: off until asked for ---------- */

  let audio = null, soundOn = false, lastSound = 0;
  function sound(kind, pan = 0) {
    if (!soundOn || !audio) return;
    const now = audio.currentTime;
    if (now - lastSound < .028) return; lastSound = now;
    const hit = (f, len, vol, at = 0) => {
      const o = audio.createOscillator(), g = audio.createGain(), p = audio.createStereoPanner();
      o.type = "triangle"; o.frequency.setValueAtTime(f * (1 + Math.random() * .12), now + at); o.frequency.exponentialRampToValueAtTime(f * .72, now + at + len);
      g.gain.setValueAtTime(vol, now + at); g.gain.exponentialRampToValueAtTime(.0001, now + at + len);
      p.pan.value = clamp(pan * 1.6, -1, 1); o.connect(g).connect(p).connect(audio.destination); o.start(now + at); o.stop(now + at + len + .02);
    };
    if (kind === "tick") hit(2100, .05, .05);
    else if (kind === "clack") hit(980, .07, .11);
    else if (kind === "drop") { hit(640, .11, .11); hit(1500, .05, .04, .03); }
    else for (let i = 0; i < 12; i++) hit(700 + Math.random() * 1700, .06, .05, i * .021 + Math.random() * .02);
  }

  /* ---------- engine ---------- */

  let preview = -1, open = -1, keys = [], engine = null, sky = null, maxScroll = 1, wide = innerWidth, spotTops = [], trailTop = 0, trailLen = 1;
  const goal = () => {
    if (open >= 0) return open + 1;
    let g = 0; const y = scrollY;
    for (const [a, b] of keys) g += clamp((y - a) / (b - a), 0, 1);
    const n = C.projects.length;
    if (preview >= 0 && g > .8 && g < n + .4) return preview + 1;
    return g;
  };
  function measure() {
    if (!engine) return;
    const vh = innerHeight, top = id => $(id).getBoundingClientRect().top + scrollY, n = C.projects.length;
    const work = top("#work"), step = vh * .8;
    $("#work").style.height = `${vh + step * n}px`;
    keys = [[vh * .1, work - bar.offsetHeight - 6]]; // links stop a bar's height early, so the drawing is whole by then
    for (let k = 0; k < n - 1; k++) keys.push([work + step * (k + .62), work + step * (k + 1.08)]);
    // If the steps are taller than the screen, show one at a time.
    const list = $("#steps"), text = $(".climb-text"); list.classList.remove("tight");
    list.classList.toggle("tight", text.offsetHeight > $(".climb").clientHeight - bar.offsetHeight - 30);
    trailLen = vh * .55 * C.journey.length; $("#journey").style.height = `${vh + trailLen}px`;
    for (const id of ["#about", "#journey", "#contact"]) keys.push([top(id) - vh * .92, top(id) - vh * .16]);
    // The last section can sit closer than a full screen to the end of the page, so its drawing must finish by then.
    const end = root.scrollHeight - vh, last = keys[keys.length - 1];
    if (last[1] > end - 4) { last[1] = end - 4; last[0] = Math.min(last[0], end - vh * .6); }
    maxScroll = Math.max(1, end); wide = root.clientWidth; spotTops = ["#work", "#about", "#journey", "#contact"].map(top); trailTop = spotTops[2];
  }
  const stepAt = i => trailTop + trailLen * i / Math.max(1, C.journey.length - 1);
  const stopFor = k => $("#work").getBoundingClientRect().top + scrollY + innerHeight * .8 * (k + .3);

  /* ---------- home: the name floats, the sun can be moved ---------- */

  const hero = $("#top"), nameEl = $("#name"), seaEl = $("#sea"), sunEl = $(".sun");
  const names = C.name.trim().split(/\s+/).slice(0, 5), pen = document.createElement("canvas").getContext("2d");
  let letters = [], shape = "", size = 100, seaTop = 0, heroH = 0, heldLetter = null;
  const sun = { x: 0, y: 0, tx: 0, ty: 0, r: 0, fx: null, fy: null, held: false, up: 0 };
  nameEl.setAttribute("aria-label", C.name);

  function placeName() {
    const w = nameEl.clientWidth; heroH = hero.clientHeight;
    const box = hero.getBoundingClientRect(), top = $(".acts", hero).getBoundingClientRect().bottom - box.top;
    pen.font = `100px ${getComputedStyle(nameEl).fontFamily}`; if ("fontKerning" in pen) pen.fontKerning = "none";
    const width = t => pen.measureText(t).width - 1.2 * t.length, room = heroH * .97 - top - heroH * .25;
    // Try every way of breaking the name into lines and keep the one that lets it be biggest.
    const fit = names => {
    let best = null;
    for (let bits = 0; bits < 1 << (names.length - 1); bits++) {
      const lines = [[names[0]]];
      for (let i = 1; i < names.length; i++) (bits >> (i - 1)) & 1 ? lines.push([names[i]]) : lines[lines.length - 1].push(names[i]);
      const say = lines.map(l => l.join(" ")), px = Math.min(w * 98 / Math.max(...say.map(width)), Math.max(40, room / (say.length * .86 + .06)), 460);
      const score = px * (1 - .1 * (say.length - 1));
      if (!best || score > best.score) best = { say, px, score };
    }
    return best;
    };
    // A very long name would shrink to nothing on a phone, so the first name goes alone. The full one stays in the bar and the page title.
    let best = fit(names); if (best.px < 40 && names.length > 1) best = fit(names.slice(0, 1));
    size = best.px;
    if (best.say.join("\n") !== shape) {
      shape = best.say.join("\n"); nameEl.replaceChildren(); letters = [];
      best.say.forEach((line, n) => {
        const row = make("span", { className: "line" }); row.setAttribute("aria-hidden", "true");
        for (const ch of line) {
          const el = make("span", { className: ch === " " ? "" : "letter", textContent: ch }); if (ch === " ") el.style.cssText = "display:inline-block;white-space:pre";
          row.append(el); if (ch !== " ") letters.push({ el, last: n === best.say.length - 1, x: 0, y: 0, vx: 0, vy: 0, a: 0, va: 0, wait: 0 });
        }
        nameEl.append(row);
      });
    }
    const m = pen.measureText("x"), A = m.fontBoundingBoxAscent / 100, D = m.fontBoundingBoxDescent / 100, below = (.86 + D - A) / 2;
    const block = size * (best.say.length * .86 + .06), sea = clamp((heroH - top - block) * .74, heroH * .24, heroH * .44);
    seaTop = heroH - sea; seaEl.style.height = `${sea}px`;
    nameEl.style.fontSize = `${size}px`; nameEl.style.bottom = `${sea - size * (.095 + below)}px`;
    const x0 = nameEl.offsetLeft; letters.forEach(l => { l.hx = x0 + l.el.offsetLeft + l.el.offsetWidth / 2; });
    const W = innerWidth, nameTop = seaTop - block, barH = bar.offsetHeight;
    sun.r = clamp(Math.min(W * .23, heroH * .27), 80, 420);
    sun.min = barH + sun.r * .3; sun.max = seaTop + sun.r * .45;
    sun.dx = W * (W < 760 ? .7 : .735); sun.dy = clamp(W < 760 ? nameTop - sun.r * .12 : barH + sun.r * 1.14, sun.min, seaTop - sun.r * .5);
    sun.tx = sun.fx == null ? sun.dx : sun.fx * W; sun.ty = sun.fy == null ? sun.dy : clamp(sun.fy * heroH, sun.min, sun.max);
    sunEl.style.width = sunEl.style.height = `${sun.r * 2}px`;
  }
  function openHome() {
    // The sun comes up and the letters drop into the water, one after another.
    sun.x = sun.tx; sun.y = seaTop + sun.r * 1.2;
    letters.forEach((l, i) => { l.y = -seaTop - size; l.vy = 0; l.a = (Math.random() - .5) * .9; l.wait = .25 + i * Math.min(.055, .9 / letters.length); });
  }
  function moveHome(dt, T) {
    const f = engine.forms[0], W = engine.W, k = 1 - Math.exp(-(sun.held ? 24 : sun.fx == null ? 4.2 : 16) * dt);
    sun.x += (sun.tx - sun.x) * (moves ? k : 1); sun.y += (sun.ty - sun.y) * (moves ? k : 1);
    sunEl.style.transform = `translate(${sun.x - sun.r}px, ${sun.y - sun.r}px)`;
    engine.sun.x = sun.x - W / 2; engine.sun.up = clamp((seaTop + sun.r * .4 - sun.y) / (sun.r * .8), 0, 1);
    for (const l of letters) {
      if (l.wait > 0) { l.wait -= dt; if (l.wait > 0) { l.el.style.transform = `translate(0, ${l.y}px)`; continue; } }
      const x = l.hx + l.x - W / 2, soft = l.last ? 1 : .55, want = f.at(x) * soft, tilt = (f.at(x + 40) - f.at(x - 40)) / 80 * soft;
      if (l === heldLetter) {
        const gx = l.gx - l.x, gy = l.gy - l.y, e = 1 - Math.exp(-30 * dt);
        l.vx = l.vx * .7 + gx * e / dt * .3; l.vy = l.vy * .7 + gy * e / dt * .3; l.x += gx * e; l.y += gy * e; l.a += (clamp(l.vx * .0006, -.5, .5) - l.a) * e;
      } else if (!moves) { l.x = l.y = l.a = l.vx = l.vy = 0; }
      else {
        // Two small steps keep the springs steady on slow screens.
        for (let i = 0; i < 2; i++) {
          const h = dt / 2, above = l.y < want - size * .25;
          l.vy += (above ? 3400 : (want - l.y) * 92) * h; l.vy *= Math.exp(-(above ? .4 : 4.6) * h);
          l.vx += -l.x * 46 * h; l.vx *= Math.exp(-5.5 * h);
          l.va += (tilt - l.a) * 70 * h + l.vx * .0004 * h; l.va *= Math.exp(-5 * h);
          const was = l.y; l.x += l.vx * h; l.y += l.vy * h; l.a += l.va * h;
          if (l.vy > 420 && was < want && l.y >= want) {
            if (l.last) engine.splash(x, seaTop - scrollY - engine.H / 2 + 14, clamp(l.vy * .011, 5, 20));
            l.vy *= .42;
          }
        }
      }
      l.el.style.transform = `translate(${l.x.toFixed(2)}px, ${l.y.toFixed(2)}px) rotate(${l.a.toFixed(4)}rad)`;
    }
  }
  nameEl.addEventListener("pointerdown", e => {
    const l = letters.find(q => q.el === e.target); if (!l || !moves || !engine || e.button) return;
    heldLetter = l; l.wait = 0; l.sx = e.clientX - l.x; l.sy = e.clientY - l.y; l.gx = l.x; l.gy = l.y; l.far = 0; l.el.setPointerCapture(e.pointerId); root.classList.add("grabbing");
  });
  nameEl.addEventListener("pointermove", e => { const l = heldLetter; if (l) { l.gx = e.clientX - l.sx; l.gy = e.clientY - l.sy; l.far = Math.max(l.far, Math.hypot(l.gx, l.gy)); } });
  const drop = () => { const l = heldLetter; if (!l) return; heldLetter = null; root.classList.remove("grabbing"); if (l.far < 8) { l.vy = 1300; engine.splash(l.hx - engine.W / 2, seaTop - scrollY - engine.H / 2 + 14, 13); } };
  for (const t of ["pointerup", "pointercancel", "lostpointercapture"]) nameEl.addEventListener(t, drop);
  nameEl.addEventListener("pointerover", e => { const l = letters.find(q => q.el === e.target); if (l && e.pointerType === "mouse" && !heldLetter && moves && l.wait <= 0) { l.vy += 330; sound("tick", l.hx / innerWidth - .5); } });
  sunEl.addEventListener("pointerdown", e => { if (e.button) return; sun.held = true; sun.ox = e.clientX - sun.x; sun.oy = e.clientY - sun.y; sunEl.setPointerCapture(e.pointerId); root.classList.add("grabbing"); });
  sunEl.addEventListener("pointermove", e => {
    if (!sun.held) return;
    sun.tx = clamp(e.clientX - sun.ox, 0, innerWidth); sun.ty = clamp(e.clientY - sun.oy, sun.min, sun.max); sun.fx = sun.tx / innerWidth; sun.fy = sun.ty / heroH;
  });
  for (const t of ["pointerup", "pointercancel"]) sunEl.addEventListener(t, () => { if (sun.held) { sun.held = false; root.classList.remove("grabbing"); sound("drop"); } });

  /* ---------- background ---------- */

  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const TINT = { cobalt: rgb("#5a72ff"), pink: rgb("#ff9ddb"), butter: rgb("#ffd33d"), tomato: rgb("#ff5a3c") }, tint = [...TINT.cobalt];
  const tints = ["cobalt", ...C.projects.map(p => TINT[p.field] ? p.field : "pink"), "pink", "cobalt", "butter"].map(k => TINT[k]);
  const back = { time: 3, pan: 0, cell: 12, sun: { x: 0, y: 0, r: 0 }, dusk: 0, stars: 1, land: 0, tint, x: 0, y: 0, lamp: 0 };
  let since = 0, seen = "";
  function paintSky(T, dt, time) {
    const e = 1 - Math.exp(-5 * dt), want = tints[clamp(Math.round(T), 0, tints.length - 1)], q = engine.pointer, onHome = scrollY < heroH;
    for (let i = 0; i < 3; i++) tint[i] += (want[i] - tint[i]) * e;
    back.lamp += ((q.inside && !q.touch && moves ? 1 : 0) - back.lamp) * e;
    back.x = q.x; back.y = q.y; back.pan = scrollY * .22; back.cell = innerWidth < 760 ? 10 : 12;
    back.sun.x = sun.x - engine.W / 2; back.sun.y = sun.y - scrollY - engine.H / 2; back.sun.r = onHome ? sun.r : 0;
    back.dusk = ease3(clamp((sun.y - seaTop + sun.r * 1.7) / (sun.r * 2), 0, 1));
    back.stars = (.5 + .5 * back.dusk) * (1 - clamp(T, 0, 1) * .75); back.land = ease3(clamp(T * 1.2 - .2, 0, 1));
    if (moves) back.time = time + 3;
    // The background only needs about 60 drawings a second, and none at all while nothing changes.
    const now = `${scrollY} ${T.toFixed(3)} ${sun.x.toFixed(1)} ${sun.y.toFixed(1)} ${engine.skin.on} ${engine.skin.base} ${tint[0].toFixed(3)}`;
    since += dt;
    if (now === seen && (!moves || since < .0155)) return;
    seen = now; since = 0; sky.draw(back, engine.skin);
  }
  const fitSky = () => { if (sky) { sky.size(engine.W, engine.H, Math.min(devicePixelRatio || 1, 1.5) * engine.quality); seen = ""; } };

  /* ---------- the bar ---------- */

  const bar = $(".bar"), fish = $(".fish"), wake = $(".wake"), wakeText = $(".wake s"), eyes = $(".face i"), arm = $(".face b");
  let shown = -2, dragFish = false, fishAt = -1, way = 1, wag = 0, look = 0, blinkIn = 3, blinking = 0, still = 0, stepOn = -1;
  // The face looks at the cursor, blinks, dozes off when nothing happens, and has an opinion about each section.
  const MOODS = ["o_o", "*_*", "^_^", "o_o;", "^o^"];
  function moveFace(dt) {
    const q = engine.pointer, mood = MOODS[linkOn + 1] || MOODS[0];
    still = q.lastMove !== moveFace.m || scrollY !== moveFace.y ? 0 : still + dt; moveFace.m = q.lastMove; moveFace.y = scrollY;
    blinkIn -= dt; if (blinkIn < 0) { blinking = .13; blinkIn = 2 + Math.random() * 4; }
    blinking -= dt;
    const asleep = still > 25 && moves, t = asleep ? "-_-" : blinking > 0 && moves && mood === "o_o" ? "-_-" : mood, z = asleep ? "z" : linkOn === 3 ? "/" : "";
    if (eyes.textContent !== t) eyes.textContent = t;
    if (arm.textContent !== z) arm.textContent = z;
    const want = q.seen && !asleep && t.length === 3 ? clamp((q.x + innerWidth / 2 - 60) / 420, -.7, .8) : 0, to = look + (want - look) * (1 - Math.exp(-9 * dt));
    if (Math.abs(to - look) > .002) { look = to; eyes.style.transform = `translateX(${(look * .9).toFixed(3)}ch)`; }
  }
  function moveFish(dt, time) {
    const at = 30 + clamp(scrollY / maxScroll, 0, 1) * (wide - 60), d = at - fishAt;
    if (d) { if (Math.abs(d) > .4 && fishAt >= 0) { const w = d > 0 ? 1 : -1; if (w !== way) { way = w; fish.textContent = way > 0 ? "><>" : "<><"; } wag = 1; } fishAt = at; wake.style.transform = `translateX(${at - wide}px)`; wakeText.style.transform = `translateX(${wide - at}px)`; }
    if (d || wag > .02) { wag *= Math.exp(-3 * dt); fish.style.transform = `translate(${at}px, ${moves ? (Math.sin(time * 15) * wag * 2.4).toFixed(2) : 0}px) rotate(${moves ? (Math.sin(time * 15 + 1) * wag * .2).toFixed(3) : 0}rad)`; }
  }

  function onFrame(T, forms, dt, time) {
    const rects = moves ? heads.map(o => o.h.getBoundingClientRect()) : null; // read first, write after
    // Which project is showing
    const n = C.projects.length, k = T > .55 && T < n + .5 ? clamp(Math.round(T) - 1, 0, n - 1) : -1;
    if (k !== shown) { shown = k; titles.forEach((b, i) => b.classList.toggle("now", i === k)); }
    if (scrollY < heroH) moveHome(dt, T);
    moveRing(T, forms[n + 1], time);
    // The climb
    const q = clamp((scrollY - trailTop) / trailLen, 0, 1), on = Math.round(q * (steps.length - 1));
    forms[n + 2].climbTo = q;
    if (on !== stepOn) { stepOn = on; steps.forEach((s, i) => { s.li.className = i === on ? "on" : ""; s.b.classList.toggle("now", i === on); if (i === on) s.b.setAttribute("aria-current", "step"); else s.b.removeAttribute("aria-current"); }); }
    moveFish(dt, time); moveFace(dt);
    if (sky) paintSky(T, dt, time);
    if (rects) stretch(rects, dt);
  }

  let ringOn = null, ringR = 200, ringS = 1;
  function fitRing() {
    const st = $("#stage-about"), half = Math.max(...labels.map(l => l.li.offsetWidth)) / 2;
    ringS = Math.min(st.clientWidth, st.clientHeight * 1.02) * .4; ringR = Math.max(ringS, Math.min(ringS * 1.7, st.clientWidth / 2 + 12 - half * .84));
  }
  function moveRing(T, f, time) {
    const away = Math.abs(T - C.projects.length - 1), on = away < .3 && open < 0;
    if (on !== ringOn) { ringOn = on; if (!on) labels.forEach(l => { l.li.style.opacity = 0; }); }
    if (!on) return;
    const fade = 1 - clamp((away - .06) / .22, 0, 1), turn = (f.yaw || 0) + (moves ? time * .26 : .5);
    labels.forEach((l, i) => {
      const a = turn + i / labels.length * Math.PI * 2, x = Math.sin(a) * ringR, z = Math.cos(a), near = z > .05;
      if (near !== l.near) { l.near = near; l.li.className = near ? "near" : ""; }
      l.li.style.transform = `translate(${x.toFixed(1)}px, ${(ringS * (.34 + z * .5)).toFixed(1)}px) scale(${(.84 + z * .22).toFixed(3)})`;
      l.li.style.opacity = (fade * (near ? 1 : .42 + z * .1)).toFixed(3);
    });
  }

  // Headings widen as they rise up the screen, and each letter swells near the cursor.
  const touch = matchMedia("(hover: none)").matches;
  if (touch) heads.forEach(o => { o.h.style.transformOrigin = "0 50%"; o.h.style.fontVariationSettings = '"wdth" 114, "wght" 900'; });
  function stretch(rects, dt) {
    const px = engine.pointer.x + innerWidth / 2, py = engine.pointer.y + innerHeight / 2, hot = !touch && engine.pointer.inside && !engine.pointer.touch;
    const ease = 1 - Math.exp(-13 * dt);
    heads.forEach((o, n) => {
      const r = rects[n];
      if (r.bottom < 0 || r.top > innerHeight) return;
      const p = clamp((innerHeight - r.top) / (innerHeight * .78), 0, 1);
      o.base += (52 + 62 * p - o.base) * ease;
      const near = hot && py > r.top - 90 && py < r.bottom + 90 && px > r.left - 160 && px < r.right + 160;
      if (near || o.w) {
        // Letters move on their own while the cursor is close, then rejoin the word.
        if (!o.w) o.w = o.ls.map(() => o.base);
        const mid = near ? o.ls.map(s => { const q = s.getBoundingClientRect(); return clamp(1 - Math.hypot(q.left + q.width / 2 - px, (q.top + q.height / 2 - py) * .8) / 170, 0, 1); }) : null;
        let off = 0;
        o.ls.forEach((s, i) => {
          const want = clamp(o.base + (mid ? mid[i] * 46 : 0), 50, 150);
          o.w[i] += (want - o.w[i]) * ease; off = Math.max(off, Math.abs(o.w[i] - o.base));
          s.style.fontVariationSettings = `"wdth" ${o.w[i].toFixed(1)}, "wght" ${Math.round(900 - Math.max(0, o.w[i] - o.base) * 5.6)}`;
        });
        if (!near && off < .4) { o.w = null; o.set = 0; o.ls.forEach(s => { s.style.fontVariationSettings = ""; }); }
      }
      if (touch) {
        // Changing letter widths makes the browser lay the text out again. Phones get the same motion as a cheap stretch.
        const k = Math.round(o.base / 114 * 200) / 200;
        if (k !== o.set) { o.set = k; o.h.style.transform = k > .994 ? "" : `scaleX(${k})`; }
        return;
      }
      const w = Math.round(o.base * 2) / 2;
      if (!o.w && w !== o.set) { o.set = w; o.h.style.fontVariationSettings = `"wdth" ${w}, "wght" 900`; }
    });
  }

  /* ---------- the project sheet ---------- */

  const sheet = $("#sheet"), floods = $("#floods"), canvas = $("#field"), outside = [bar, $("#main"), $("footer"), $("#legend")];
  const FIELD = { cobalt: ["#3d5bff", "#ffffff"], pink: ["#ff9ddb", "#000000"], butter: ["#ffd33d", "#000000"], tomato: ["#ff4b2b", "#000000"] };
  let opener = null, dlg = 0, dlgGoal = 0;

  function flood(color, x, y) {
    const el = make("div"); el.style.background = color; floods.append(el);
    const from = `circle(0px at ${x}px ${y}px)`, to = `circle(${Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 20}px at ${x}px ${y}px)`;
    const a = el.animate(moves ? [{ clipPath: from }, { clipPath: to }] : [{ opacity: 0 }, { opacity: 1 }], { duration: moves ? 560 : 160, easing: "cubic-bezier(.32,.72,0,1)", fill: "both" });
    a.finished.then(() => { while (floods.firstChild && floods.firstChild !== el && floods.contains(el)) floods.firstChild.remove(); }).catch(() => {});
    return { el, from, to };
  }

  function render(k) {
    const p = C.projects[k], [field, ink] = FIELD[p.field] || FIELD.pink, n = C.projects.length, next = (k + 1) % n;
    sheet.style.setProperty("--field", field); sheet.style.setProperty("--ink", ink);
    const back = make("button", { type: "button", className: "back" }, svg(BACK), "All work");
    back.addEventListener("click", closeProject);
    const meta = make("dl", { className: "meta rise" });
    for (const [a, b] of [["What", p.kind], ["When", p.year], ["My part", p.role]]) meta.append(make("div", {}, make("dt", { textContent: a }), make("dd", { textContent: b })));
    const body = make("div", { className: "body rise" });
    for (const [a, b] of [["The problem", p.problem], ["What I did", p.work], ["What changed", p.result]]) if (b) body.append(make("h3", { textContent: a }), make("p", { textContent: b }));
    const shots = make("div", { className: "shots rise" });
    if (p.images.length) p.images.forEach(i => shots.append(make("img", { src: i.src || i, alt: i.alt || "", loading: "lazy" })));
    else shots.append(make("div", { className: "slot" }, make("p", { textContent: "Your screenshots go here. Add them to this project's images list in content.js." })));
    const link = p.link ? make("a", { className: "live rise", href: p.link, textContent: `Visit ${p.title}` }) : null;
    const go = make("button", { type: "button", className: "next rise" }, make("span", { textContent: `Next: ${C.projects[next].title}` }), svg(ARROW));
    go.addEventListener("click", e => swap(next, e));
    const h = make("h2", { id: "sheet-title", className: "rise", textContent: p.title, tabIndex: -1 });
    h.style.outline = "none";
    const panel = make("div", { className: "panel" }, make("div", { className: "back-row" }, back), h, make("p", { className: "sum rise", textContent: p.summary }), meta, body, shots, link, go);
    $$(".rise", panel).forEach((el, i) => el.style.setProperty("--i", Math.min(i, 5)));
    const stage = make("div", { className: "panel-stage" }); stage.dataset.stage = ""; stage.setAttribute("aria-hidden", "true");
    sheet.replaceChildren(make("div", { className: "panel-grid" }, panel, stage));
    sheet.scrollTop = 0;
    sheet.getAnimations().forEach(a => a.cancel());
    sheet.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, delay: moves ? 190 : 60, fill: "backwards", easing: "ease" });
    if (engine) engine.override.el = stage;
  }
  const centre = e => e && e.clientX ? [e.clientX, e.clientY] : [innerWidth * .7, innerHeight * .5];

  function openProject(k, from, push = true) {
    if (open >= 0) return swap(k);
    opener = from || titles[k]; open = k; dlgGoal = 1;
    const r = opener.getBoundingClientRect(), on = r.width && r.top > 0 && r.top < innerHeight;
    if (engine) { canvas.classList.add("front"); }
    flood((FIELD[C.projects[k].field] || FIELD.pink)[0], on ? r.left + Math.min(r.width, 340) / 2 : innerWidth / 2, on ? r.top + r.height / 2 : innerHeight / 2);
    render(k); sheet.hidden = false; sheet.classList.remove("leaving");
    outside.forEach(el => { el.inert = true; });
    // Hide the page's own scrollbar, and pad by its width so nothing behind the sheet jumps.
    const gap = innerWidth - root.clientWidth; root.style.overflow = "hidden"; 
    if (gap) document.body.style.paddingRight = `${gap}px`, bar.style.paddingRight = `calc(var(--gut) + ${gap}px)`;
    $(".back", sheet).focus({ preventScroll: true });
    // The page returns to the project itself, so the browser must not restore its own idea of the scroll position.
    if (push) { history.scrollRestoration = "manual"; history.pushState({ project: k }, "", `#project-${k + 1}`); }
    sound("drop");
  }
  function swap(k, e) {
    open = k; flood((FIELD[C.projects[k].field] || FIELD.pink)[0], ...centre(e)); render(k);
    $("#sheet-title").focus({ preventScroll: true });
    history.replaceState({ project: k }, "", `#project-${k + 1}`); sound("drop");
  }
  function closeProject() { if (open >= 0) history.state && history.state.project != null && history.length > 1 ? history.back() : finishClose(); }
  function finishClose() {
    if (open < 0) return;
    const k = open;
    // Come back to the project you were reading, even if you moved to another one inside the sheet.
    root.style.overflow = document.body.style.paddingRight = bar.style.paddingRight = "";
    outside.forEach(el => { el.inert = false; });
    const settle = () => scrollTo({ top: stopFor(k), behavior: "instant" });
    settle(); requestAnimationFrame(settle); setTimeout(() => { history.scrollRestoration = "auto"; }, 300);
    open = -1; dlgGoal = 0; sheet.classList.add("leaving");
    const back = titles[k], r = back.getBoundingClientRect(), x = r.left + Math.min(r.width, 340) / 2, y = r.top + r.height / 2;
    back.focus({ preventScroll: true }); preview = -1;
    const el = floods.lastChild, done = () => { floods.replaceChildren(); canvas.classList.remove("front"); sheet.hidden = true; sheet.replaceChildren(); sheet.classList.remove("leaving"); };
    if (!el) return done();
    while (floods.firstChild !== el) floods.firstChild.remove();
    const big = Math.hypot(innerWidth, innerHeight);
    el.animate(moves ? [{ clipPath: `circle(${big}px at ${x}px ${y}px)` }, { clipPath: `circle(0px at ${x}px ${y}px)` }] : [{ opacity: 1 }, { opacity: 0 }], { duration: moves ? 380 : 140, easing: "cubic-bezier(.32,.72,0,1)", fill: "both" }).finished.then(() => { if (open < 0) done(); }).catch(() => {});
  }
  addEventListener("popstate", e => {
    const k = e.state && e.state.project;
    if (k != null) openProject(k, null, false); else if (open >= 0) finishClose();
  });
  // Keep Tab inside the sheet while it is open.
  sheet.addEventListener("keydown", e => {
    if (e.key !== "Tab") return;
    const f = $$("a,button", sheet), a = f[0], z = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === a || !f.includes(document.activeElement))) { z.focus(); e.preventDefault(); }
    else if (!e.shiftKey && document.activeElement === z) { a.focus(); e.preventDefault(); }
  });
  addEventListener("keydown", e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest("input,textarea")) return;
    if (e.key === "Escape") { if (open >= 0) closeProject(); else if ($(".law.open")) openLaw(null); else if (root.classList.contains("laws")) setWhy(false); }
    if (e.key.toLowerCase() === "a" && !e.repeat) { const q = engine && engine.pointer; if (q) flipStyle(q.inside ? q.x + innerWidth / 2 : innerWidth / 2, q.inside ? q.y + innerHeight / 2 : innerHeight / 2); }
    const d = +e.key; if (d >= 1 && d <= C.projects.length && d - 1 !== open) openProject(d - 1);
    if (open >= 0 && e.key === "ArrowRight") swap((open + 1) % C.projects.length);
    if (open >= 0 && e.key === "ArrowLeft") swap((open + C.projects.length - 1) % C.projects.length);
  });

  /* ---------- settings ---------- */

  const motionBtn = $("#motion"), soundBtn = $("#sound"), whyBtn = $("#why");
  const setMotion = on => { moves = on; root.classList.toggle("moves", on); motionBtn.setAttribute("aria-pressed", on); };
  setMotion(moves);
  motionBtn.addEventListener("click", () => { setMotion(!moves); store.set("motion", moves ? "on" : "off"); });
  // Two ways to draw everything: characters or engraved lines.
  const styleBtn = $("#style"); let asInk = store.get("style") === "ink";
  const showStyle = () => { root.classList.toggle("inked", asInk); styleBtn.setAttribute("aria-pressed", asInk); };
  function flipStyle(x, y) {
    if (!engine) return;
    asInk = !asInk; store.set("style", asInk ? "ink" : "text"); showStyle();
    engine.setStyle(asInk ? 1 : 0, x - innerWidth / 2, y - innerHeight / 2); sound("burst");
  }
  styleBtn.addEventListener("click", () => { const r = styleBtn.getBoundingClientRect(); flipStyle(r.left + r.width / 2, r.top + r.height / 2); });
  soundBtn.addEventListener("click", () => {
    soundOn = !soundOn; soundBtn.setAttribute("aria-pressed", soundOn);
    if (soundOn) { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); lastSound = 0; sound("burst"); }
  });

  /* ---------- contact ---------- */

  const status = $("#copy-status"), copyLabel = $("#copy span"); let copyTimer = 0;
  $("#copy").addEventListener("click", async () => {
    clearTimeout(copyTimer);
    try {
      await navigator.clipboard.writeText(C.email);
      copyLabel.textContent = "Copied"; status.textContent = `${C.email} is on your clipboard.`;
      if (engine) { const b = $("#copy").getBoundingClientRect(); engine.burst(b.left + b.width / 2 - innerWidth / 2, b.top - innerHeight / 2, 900, 700); } sound("burst");
    } catch {
      const r = document.createRange(); r.selectNodeContents($("#mail")); const s = getSelection(); s.removeAllRanges(); s.addRange(r);
      status.textContent = "Your browser blocked the copy. The address is selected, so press Ctrl+C or Cmd+C.";
    }
    copyTimer = setTimeout(() => { copyLabel.textContent = "Copy the address"; status.textContent = ""; }, 5000);
  });

  /* ---------- navigation state ---------- */

  const links = $$(".bar nav a"), spots = links.map(a => $(a.getAttribute("href")));
  let linkOn = -2;
  const onScroll = () => {
    const y = scrollY + innerHeight * .45;
    let on = -1; spotTops.forEach((t, i) => { if (y >= t) on = i; });
    if (scrollY >= maxScroll - 4) on = links.length - 1;
    if (on === linkOn) return;
    linkOn = on;
    links.forEach((a, i) => { if (i === on) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); });
  };
  addEventListener("scroll", () => { preview = -1; onScroll(); }, { passive: true });

  // The fish can be dragged to move through the page.
  fish.addEventListener("pointerdown", e => { dragFish = true; fish.setPointerCapture(e.pointerId); root.classList.add("grabbing"); e.stopPropagation(); });
  fish.addEventListener("pointermove", e => { if (dragFish) scrollTo({ top: clamp((e.clientX - 30) / (root.clientWidth - 60), 0, 1) * (root.scrollHeight - innerHeight), behavior: "instant" }); });
  for (const t of ["pointerup", "pointercancel"]) fish.addEventListener(t, () => { dragFish = false; root.classList.remove("grabbing"); });
  $$(".stage").forEach(s => s.addEventListener("pointerdown", () => s.classList.add("used")));

  /* ---------- why it works ---------- */

  const G = ["Gestalt", "#ff9ddb", "#000"], U = ["Law of UX", "#ffd33d", "#000"], N = ["Nielsen heuristic", "#3d5bff", "#fff"];
  // [where, kind, name, note, position, side]
  const LAWS = [
    [".bar nav", U, "Jakob's law", "Name on the left, page links beside it. People already know this layout from other sites, so the bar stays familiar and the rest gets to be strange.", "left:0;top:64px", ""],
    [".swim", N, "Visibility of system status", "The fish shows how far down the page you are, and which way you're going. Drag it to move.", "left:56%;top:30px", ""],
    [".tools", N, "User control and freedom", "Change the drawing style, or turn sound and motion off, at any time. Sound starts off. Motion starts off if your device asks for less of it.", "right:0;top:64px", "right"],
    [".hero", U, "Aesthetic-usability effect", "People forgive small problems in things they enjoy using. The sun and the water earn that goodwill in the first second.", "right:4%;top:48%", "right"],
    [".hero", G, "Figure and ground", "White letters come forward, the sun sits behind them and the water crosses in front. Three layers give a flat screen some depth.", "right:4%;top:63%", "right"],
    [".hero", G, "Closure", "The water hides the bottom of every letter. Your eye fills in the rest and still reads a name.", "left:4%;top:88%", "up"],
    [".hero .acts", U, "Von Restorff effect", "One solid button and one outlined. The thing that differs is the thing you remember, so it goes on the main action.", "left:0;top:calc(100% + 12px)", ""],
    [".hero .acts", U, "Fitts's law", "Big targets are quicker to hit. Both buttons are 60 pixels tall and sit side by side.", "left:calc(100% + 14px);top:14px", ""],
    [".work-list", N, "Recognition rather than recall", "Every project stays listed while you scroll, so you never have to remember what else there was.", "right:0;top:-34px", "right"],
    [".work-list", U, "Miller's law", "A short list fits in working memory. A long one would blur together.", "right:0;top:52%", "right"],
    ["#stage-work", G, "Common fate", "Thousands of characters turn together, so you see one object.", "left:4%;top:17%", ""],
    ["#stage-work", U, "Doherty threshold", "Hover over a title and the drawing starts to change on the next frame. Replies under 400 milliseconds keep people engaged.", "right:0;top:62%", "right up"],
    ["#stage-about", G, "Prägnanz", "Two discs, a dot and a curve. The mind takes the simplest reading, and that reading is a face.", "left:4%;top:2%", ""],
    ["#stage-about", G, "Continuity", "The words follow one path around the head, so you read them as a single set even when some are hidden.", "left:4%;top:94%", "up"],
    ["#facts", G, "Proximity", "Each label sits close to its answer and further from the next pair, so no lines are needed.", "right:0;top:-34px", "right"],
    ["#facts", N, "Aesthetic and minimalist design", "Skills are plain words. No percentages, because nobody is 87% good at anything.", "right:0;bottom:-44px", "right up"],
    ["#stage-journey", N, "Match with the real world", "A path up a mountain already means progress, so nobody has to explain the drawing.", "right:0;top:4%", "right"],
    ["#steps", U, "Goal-gradient effect", "People speed up when they can see the finish. The flag is in view from the first step.", "right:0;bottom:-40px", "right up"],
    ["#stage-journey", G, "Similarity", "The part of the trail you've climbed is yellow. One colour, one meaning.", "left:4%;top:12%", ""],
    [".contact .acts", N, "Error prevention", "Copying the address stops typing mistakes before they happen.", "left:0;top:calc(100% + 10px)", ""],
    ["#links", N, "Help with errors", "If the browser blocks the copy, the page says so, selects the address and tells you which keys to press.", "right:0;top:-6px", "right up"],
    ["#stage-contact", U, "Peak-end rule", "People judge a visit by its best moment and its last one. So the last thing here waves at you.", "left:4%;top:17%", ""],
    ["#stage-contact", U, "Serial position effect", "First and last items stick. Work comes first and the way to reach me comes last.", "right:2%;top:56%", "right up"],
    ["footer .keys", N, "Flexibility and efficiency", "Number keys open projects from anywhere, and the arrow keys move between them.", "left:0;top:-38px", "up"],
    ["footer #count", N, "Help and documentation", "These notes are the manual. They stay out of the way until you ask.", "left:0;top:-38px", "up"]
  ];
  function buildLaws() {
    LAWS.forEach(([where, kind, name, note, pos, side], i) => {
      const host = $(where); if (!host) return;
      if (getComputedStyle(host).position === "static") host.style.position = "relative";
      const id = `law-${i}`, b = make("button", { type: "button", textContent: name });
      const n = make("div", { className: "law-note", id }, make("b", { textContent: kind[0] }), note);
      const w = make("div", { className: `law ${side}` }, b, n);
      w.style.cssText = `${pos};--c:${kind[1]};--ci:${kind[2]}`;
      b.setAttribute("aria-expanded", "false"); b.setAttribute("aria-controls", id);
      b.addEventListener("click", () => openLaw(w.classList.contains("open") && !w.over ? null : w));
      w.addEventListener("pointerenter", e => { if (e.pointerType === "mouse") { w.over = true; openLaw(w); } });
      w.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") { w.over = false; openLaw(null); } });
      host.append(w);
    });
  }
  function openLaw(w) { $$(".law.open").forEach(o => { if (o !== w) { o.classList.remove("open"); $("button", o).setAttribute("aria-expanded", "false"); } }); if (w) { w.classList.add("open"); $("button", w).setAttribute("aria-expanded", "true"); } }
  const legend = $("#legend"), phone = matchMedia("(max-width: 900px)");
  const homeOf = where => { const el = $(where), sec = el && el.closest("section"); return sec ? sec.id : el && el.closest("footer") ? "contact" : "top"; };
  let legendFor = "";
  function fillLegend() {
    if (!root.classList.contains("laws")) return;
    // Phones have no room for floating chips, so the panel lists the notes for the section on screen.
    const here = phone.matches ? $$("main > section").filter(x => x.getBoundingClientRect().top < innerHeight * .5).pop() || $("#top") : null;
    const id = here ? here.id : "key";
    if (id === legendFor) return;
    legendFor = id;
    const hide = make("button", { type: "button", className: "hide", textContent: "Hide the notes" });
    hide.addEventListener("click", () => { setWhy(false); whyBtn.focus(); });
    if (!here) {
      const key = [G, U, N].map(k => { const i = make("i"); i.style.background = k[1]; return make("span", {}, i, k === G ? "Gestalt" : k === U ? "Laws of UX" : "Nielsen's heuristics"); });
      legend.replaceChildren(...key, hide);
      return;
    }
    const text = make("p", { className: "strip-note" }), row = make("div", { className: "strip" });
    const chips = LAWS.filter(l => homeOf(l[0]) === id).map(([, kind, name, note]) => {
      const b = make("button", { type: "button", className: "chip", textContent: name });
      b.style.setProperty("--c", kind[1]); b.style.setProperty("--ci", kind[2]);
      b.addEventListener("click", () => { chips.forEach(c => c.setAttribute("aria-pressed", c === b)); text.replaceChildren(make("b", { textContent: `${kind[0]}. ` }), note); });
      row.append(b);
      return b;
    });
    legend.replaceChildren(row, text, hide);
    if (chips[0]) chips[0].click();
  }
  addEventListener("scroll", () => { if (phone.matches) fillLegend(); }, { passive: true });
  phone.addEventListener("change", () => { legendFor = ""; fillLegend(); });
  function setWhy(on) {
    if (on && !$(".law")) buildLaws();
    root.classList.toggle("laws", on); whyBtn.setAttribute("aria-pressed", on); legend.hidden = !on; openLaw(null);
    legendFor = ""; fillLegend();
  }
  whyBtn.addEventListener("click", () => setWhy(!root.classList.contains("laws")));

  /* ---------- start ---------- */

  const stages = { sea: seaEl, work: $("#stage-work"), about: $("#stage-about"), journey: $("#stage-journey"), contact: $("#stage-contact") };
  const place = () => { placeName(); fitRing(); };
  async function begin() {
    const need = ["100px Caprasimo", "900 100px Anybody", '400 20px "Schibsted Grotesk"'].map(f => document.fonts.load(f, C.name));
    try { await Promise.race([Promise.all(need), new Promise(r => setTimeout(r, 2500))]); } catch { /* the fallback faces draw instead */ }
    place();
    let words;
    try { words = window.GLYPHS.read(C); engine = window.createEngine({ canvas, content: C, words, stages, goal, still: () => !moves, onSound: sound }); }
    catch (e) { console.error(e); engine = null; }
    if (!engine) { root.classList.add("plain"); $("#count").textContent = ""; placeName(); }
    measure(); onScroll();
    if (engine) {
      try { sky = window.createSky($("#sky"), words); } catch (e) { console.error(e); } // the page still works on plain black
      fitSky();
      $("#count").textContent = `Drawn live with ${engine.count.toLocaleString("en")} characters.`;
      engine.onFrame = (T, forms, dt, time) => {
        dlg += (dlgGoal - dlg) * (moves ? 1 - Math.exp(-9 * dt) : 1); if (Math.abs(dlgGoal - dlg) < .001) dlg = dlgGoal;
        engine.override.k = dlg; if (!dlg) engine.override.el = null;
        onFrame(T, forms, dt, time);
      };
      engine.beforeLayout = place;
      engine.onLayout = () => { measure(); onScroll(); fitSky(); };
      engine.onQuality = fitSky;
      engine.T = goal();
      showStyle(); engine.setStyle(asInk ? 1 : 0);
      sun.x = sun.tx; sun.y = sun.ty;
      if (moves && scrollY < heroH * .6 && !location.hash) openHome();
      engine.start();
    }
    const m = /^#project-(\d+)$/.exec(location.hash);
    if (m && C.projects[m[1] - 1]) { history.replaceState(null, "", location.pathname + location.search); openProject(m[1] - 1); }
    // Fonts, images or your own longer text can change the page height, so measure again whenever it does.
    new ResizeObserver(() => { if (open < 0) { measure(); onScroll(); } }).observe(document.body);
    window.site = { engine, sky, sun, goal, measure, stepAt, get letters() { return letters; }, get keys() { return keys; }, get seaTop() { return seaTop; } };
  }
  begin();
})();
