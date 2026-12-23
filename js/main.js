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

  /* ---------- home ---------- */

  const hero = $("#top"), pool = { top: 0, end: 0 }, moon = { x: 0, y: 0, r: 40, low: 0 }; let art = null, heroH = 1;
  const NAME = { family: 'Anybody, "Arial Black", sans-serif', weight: 900, stretch: "expanded", space: .02, line: .94, most: 190 };
  function placeName() {
    const W = root.clientWidth, narrow = W < 760, gut = parseFloat(getComputedStyle($(".hero-foot")).paddingLeft); heroH = hero.clientHeight;
    const foot = $(".hero-foot").offsetHeight, barH = bar.offsetHeight;
    art = window.GLYPHS.title(C.name, narrow ? W - 2 * gut : Math.min(W * .78, 1500), heroH * (narrow ? .3 : .27), narrow, NAME, Math.min(2, Math.max(1, devicePixelRatio || 1)));
    // The waterline sits a little below the middle of the space between the bar and the words at the bottom.
    pool.top = Math.round(barH + (heroH - barH - foot) * (narrow ? .47 : .49)); pool.end = heroH - foot * (narrow ? .84 : .55);
    art.x = Math.round((W - art.w) / 2); art.y = Math.round(pool.top - art.base - art.px * .03);
    // The moon hangs in the space above the name. Its reflection is as far below the waterline, or as far as there is water.
    const room = art.y - barH;
    moon.r = clamp(Math.min(W * .018 + 14, room * .145), 11, 44); moon.x = W * (narrow ? .79 : .77); moon.y = barH + Math.max(moon.r + 4, room * .4);
    moon.low = Math.min((pool.top - moon.y) / .92, (pool.end - pool.top) * .52);
  }

  /* ---------- background ---------- */

  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const TINT = { cobalt: rgb("#5a72ff"), mint: rgb("#35cf8b"), butter: rgb("#ffd33d"), tomato: rgb("#ff5a3c"), aqua: rgb("#5fdbe3"), moss: rgb("#a5d152"), ember: rgb("#ff9a52") }, tint = [...TINT.cobalt];
  const tints = ["cobalt", ...C.projects.map(p => TINT[p.field] ? p.field : "mint"), "aqua", "moss", "ember"].map(k => TINT[k]);
  const back = { time: 3, pan: 0, cell: 12, land: 0, water: 1, said: 1, pool: [0, 1], name: [0, 0, 1, 1], page: [0, 0, 0, 0], drops: new Float32Array(24).fill(9), tint, x: 0, y: 0, lamp: 0, streak: new Float32Array(8), flash: [0, 0], moon: [0, 0, 1, 0], low: 0, echo: null, mirror: [0, 0, 1, 1] };
  // How strongly the lines print on each project colour, and whether they are black or white.
  const PRINT = { cobalt: [.42, 0], mint: [.24, 0], butter: [.2, 0], tomato: [.24, 0] };
  let since = 0, seen = "", nextDrop = 0, wakeX = 0, wakeY = 0, mapIn = 1;
  // Stars fall on their own every few seconds. Each takes the next direction out of a shuffled set, so two in a row never look the same.
  const WAYS = [16, 164, 44, 136, 72, 108, -14, 194, 30, 150]; let bag = [], lastWay = 999, nextFall = 1.8;
  const falling = [0, 1].map(() => ({ q: 1, wait: 0, x: 0, y: 0, dx: 1, dy: 0, far: 1, long: 1, last: 1 }));
  function launch(s, wait = 0) {
    if (bag.length < 3) bag.push(...[...WAYS].sort(() => Math.random() - .5));
    const w = innerWidth, top = bar.offsetHeight, room = pool.top - top - 14, other = bag.findIndex(v => Math.abs(v - lastWay) > 34), way = lastWay = bag.splice(Math.max(0, other), 1)[0], a = (way + (Math.random() - .5) * 14) * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a);
    // Steep ones have less sky to cross before they reach the water.
    const far = Math.min(w < 760 ? 330 : 620, w * .8, room / Math.max(.15, Math.abs(dy))) * (.75 + Math.random() * .25), slack = room - far * Math.abs(dy);
    const mx = (Math.random() - .5) * w * .72, my = top + far * Math.abs(dy) / 2 + slack * Math.random() * .6 - engine.H / 2;
    Object.assign(s, { q: 0, wait, dx, dy, far, x: mx - dx * far / 2, y: my - dy * far / 2, long: Math.min(200, far * .42), last: .45 + far / 1150 });
  }
  function fall(dt, T) {
    if (!moves || T > .3 || open >= 0) { back.flash = [0, 0]; return; }
    nextFall -= dt;
    if (nextFall < 0) { launch(falling[0]); if (Math.random() < .3) launch(falling[1], .25 + Math.random() * .5); nextFall = 3 + Math.random() * 4; }
    falling.forEach((s, i) => {
      if (s.q >= 1) { back.flash[i] = 0; return; }
      if (s.wait > 0) { s.wait -= dt; back.flash[i] = 0; return; }
      s.q = Math.min(1, s.q + dt / s.last);
      const go = s.far * (1 - (1 - s.q) ** 1.6), tail = s.long * Math.min(1, s.q * 3.2);
      back.streak.set([s.x + s.dx * go, s.y + s.dy * go - scrollY, s.dx * tail, s.dy * tail], i * 4); back.flash[i] = Math.sin(Math.PI * Math.min(1, s.q * 1.02)) ** .8;
    });
  }
  function drop(x, y, late = 0) { if (!moves) return; if (y < pool.top - scrollY - engine.H / 2 - 40) return; const i = nextDrop++ % 8 * 3; back.drops[i] = x; back.drops[i + 1] = Math.max(y, pool.top - scrollY - engine.H / 2 + 6); back.drops[i + 2] = late; }
  function paintSky(T, dt, time) {
    const e = 1 - Math.exp(-5 * dt), want = tints[clamp(Math.round(T), 0, tints.length - 1)], q = engine.pointer, mid = engine.H / 2, home = 1 - clamp(T * 1.6, 0, 1), onPage = $("#sky").classList.contains("front");
    for (let i = 0; i < 3; i++) tint[i] += (want[i] - tint[i]) * e;
    back.lamp += ((q.inside && !q.touch && moves ? 1 : 0) - back.lamp) * e;
    mapIn = onPage ? 0 : mapIn + (1 - mapIn) * e;
    back.x = q.x; back.y = q.y; back.pan = (scrollY + (onPage ? sheet.scrollTop : 0)) * .22; back.cell = innerWidth < 760 ? 10 : 12;
    back.pool[0] = pool.top - scrollY - mid; back.pool[1] = pool.end - scrollY - mid;
    back.name = [art.x - innerWidth / 2, art.y - scrollY - mid, art.w, art.h];
    back.water = scrollY < heroH ? ease3(home) : 0; back.said = clamp(1 - T * 2.6, 0, 1);
    // Full, half, crescent, none and back again, once every 40 seconds.
    back.moon = [moon.x - innerWidth / 2, moon.y - scrollY - mid, moon.r, (back.time - 3) / 40 % 1 * Math.PI * 2]; back.low = moon.low;
    const echo = engine.forms[0].echo; back.echo = echo; back.mirror = [echo.box[0] - innerWidth / 2, echo.box[1] - scrollY - mid, echo.box[2], echo.box[3]];
    back.land = onPage ? 1 : ease3(clamp(T * 1.5 - .5, 0, 1)) * mapIn;
    if (onPage) { const [a, w] = PRINT[C.projects[Math.max(0, open)].field] || PRINT.mint; back.page = [a, w, 0, 1]; } else back.page[3] = 0;
    // The cursor leaves rings behind it in the water.
    let rings = false;
    for (let i = 2; i < 24; i += 3) if (back.drops[i] < 4) { back.drops[i] += dt; rings = true; }
    if (T < .4 && q.inside && open < 0 && Math.hypot(q.x - wakeX, (q.y - wakeY) * 2) > 90) { wakeX = q.x; wakeY = q.y; if (q.y > back.pool[0]) drop(q.x, q.y, .35); }
    fall(dt, T);
    if (moves) back.time = time + 3;
    // The background only needs about 60 drawings a second, and none at all while nothing changes.
    const now = `${scrollY} ${sheet.scrollTop} ${open} ${onPage} ${T.toFixed(3)} ${mapIn.toFixed(2)} ${engine.skin.on} ${engine.skin.base} ${tint[0].toFixed(3)}`;
    since += dt;
    if (now === seen && (!moves || since < .0155)) return;
    seen = now; since = 0; sky.draw(back, engine.skin);
  }
  const fitSky = () => { if (sky) { sky.size(engine.W, engine.H, Math.min(devicePixelRatio || 1, 1.5) * engine.quality); seen = ""; } };

  /* ---------- the bar ---------- */

  const bar = $(".bar"), eyes = $$(".face i"), arms = $$(".face b");
  let shown = -2, look = 0, blinkIn = 3, blinking = 0, still = 0, stepOn = -1;
  // The face looks at the cursor, blinks, dozes off when nothing happens, and has an opinion about each section.
  const MOODS = ["o_o", "*_*", "^_^", "o_o;", "^o^"];
  function moveFace(dt) {
    const q = engine.pointer, mood = MOODS[linkOn + 1] || MOODS[0];
    still = q.lastMove !== moveFace.m || scrollY !== moveFace.y ? 0 : still + dt; moveFace.m = q.lastMove; moveFace.y = scrollY;
    blinkIn -= dt; if (blinkIn < 0) { blinking = .13; blinkIn = 2 + Math.random() * 4; }
    blinking -= dt;
    const asleep = still > 25 && moves, t = asleep ? "-_-" : blinking > 0 && moves && mood === "o_o" ? "-_-" : mood, z = asleep ? "z" : linkOn === 3 ? "/" : "";
    if (eyes[0].textContent !== t) eyes.forEach(e => { e.textContent = t; });
    if (arms[0].textContent !== z) arms.forEach((a, i) => { a.textContent = i && z === "/" ? "\\" : z; }); // the phone face waves with its other hand
    const want = q.seen && !asleep && t.length === 3 ? clamp((q.x + innerWidth / 2 - 60) / 420, -.7, .8) : 0, to = look + (want - look) * (1 - Math.exp(-9 * dt));
    if (Math.abs(to - look) > .002) { look = to; eyes.forEach(e => { e.style.transform = `translateX(${(look * .9).toFixed(3)}ch)`; }); }
  }
  function onFrame(T, forms, dt, time) {
    const rects = moves ? heads.map(o => o.h.getBoundingClientRect()) : null; // read first, write after
    // Which project is showing
    const n = C.projects.length, k = T > .55 && T < n + .5 ? clamp(Math.round(T) - 1, 0, n - 1) : -1;
    if (k !== shown) { shown = k; titles.forEach((b, i) => b.classList.toggle("now", i === k)); }
    moveRing(T, forms[n + 1], time);
    // The climb
    const q = clamp((scrollY - trailTop) / trailLen, 0, 1), on = Math.round(q * (steps.length - 1));
    forms[n + 2].climbTo = q;
    if (on !== stepOn) { stepOn = on; steps.forEach((s, i) => { s.li.className = i === on ? "on" : ""; s.b.classList.toggle("now", i === on); if (i === on) s.b.setAttribute("aria-current", "step"); else s.b.removeAttribute("aria-current"); }); }
    moveFace(dt);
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
  const FIELD = { cobalt: ["#3d5bff", "#ffffff"], mint: ["#35cf8b", "#000000"], butter: ["#ffd33d", "#000000"], tomato: ["#ff4b2b", "#000000"] };
  let opener = null, dlg = 0, dlgGoal = 0;

  function flood(color, x, y) {
    const el = make("div"); el.style.background = color; floods.append(el);
    const from = `circle(0px at ${x}px ${y}px)`, to = `circle(${Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 20}px at ${x}px ${y}px)`;
    const a = el.animate(moves ? [{ clipPath: from }, { clipPath: to }] : [{ opacity: 0 }, { opacity: 1 }], { duration: moves ? 560 : 160, easing: "cubic-bezier(.32,.72,0,1)", fill: "both" });
    a.finished.then(() => { while (floods.firstChild && floods.firstChild !== el && floods.contains(el)) floods.firstChild.remove(); }).catch(() => {});
    return { el, from, to };
  }

  function render(k) {
    const p = C.projects[k], [field, ink] = FIELD[p.field] || FIELD.mint, n = C.projects.length, next = (k + 1) % n;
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
    if (engine) { canvas.classList.add("front"); $("#sky").classList.add("front"); }
    flood((FIELD[C.projects[k].field] || FIELD.mint)[0], on ? r.left + Math.min(r.width, 340) / 2 : innerWidth / 2, on ? r.top + r.height / 2 : innerHeight / 2);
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
    open = k; flood((FIELD[C.projects[k].field] || FIELD.mint)[0], ...centre(e)); render(k);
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
    const el = floods.lastChild, done = () => { floods.replaceChildren(); canvas.classList.remove("front"); $("#sky").classList.remove("front"); sheet.hidden = true; sheet.replaceChildren(); sheet.classList.remove("leaving"); };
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
    if (e.key === "Escape") { if (open >= 0) closeProject(); else if (!tools.hidden) { openTools(false); gear.focus(); } else if ($(".law.open")) openLaw(null); else if (root.classList.contains("laws")) setWhy(false); }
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
  const gear = $("#gear"), tools = $("#tools"), openTools = on => { tools.hidden = !on; gear.setAttribute("aria-expanded", on); };
  gear.addEventListener("click", () => openTools(tools.hidden));
  $("#foot-gear").addEventListener("click", () => { openTools(true); $("button", tools).focus(); });
  addEventListener("pointerdown", e => { if (!tools.hidden && !e.target.closest(".more,#foot-gear")) openTools(false); });
  $(".more").addEventListener("focusout", e => { if (e.relatedTarget && !e.relatedTarget.closest(".more")) openTools(false); });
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

  const nav = $(".bar nav"), links = $$("a", nav), hugs = $$(".hug", nav);
  let linkOn = -2, sides = [];
  // The brackets hold the current link, and lean over to whichever one you point at.
  function fitHug() {
    const x = nav.getBoundingClientRect().left, w = hugs[0].offsetWidth;
    sides = links.map(a => { const r = document.createRange(); r.selectNodeContents(a); const b = r.getBoundingClientRect(); return [b.left - x - w - 3, b.right - x + 3]; });
    hug(linkOn, true);
  }
  function hug(i, snap) {
    const on = i >= 0 && sides[i];
    if (on) {
      snap = snap || !nav.classList.contains("hugging");
      hugs.forEach((h, k) => { if (snap) h.style.transition = "opacity 160ms ease"; h.style.transform = `translateX(${sides[i][k]}px)`; });
      if (snap) { void nav.offsetWidth; hugs.forEach(h => { h.style.transition = ""; }); }
    }
    nav.classList.toggle("hugging", !!on);
  }
  links.forEach((a, i) => a.addEventListener("pointerenter", e => { if (e.pointerType === "mouse") hug(i); }));
  nav.addEventListener("pointerleave", () => hug(linkOn));
  const onScroll = () => {
    const y = scrollY + innerHeight * .45;
    let on = -1; spotTops.forEach((t, i) => { if (y >= t) on = i; });
    if (scrollY >= maxScroll - 4) on = links.length - 1;
    if (on === linkOn) return;
    linkOn = on; hug(on);
    links.forEach((a, i) => { if (i === on) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); });
  };
  addEventListener("scroll", () => { preview = -1; onScroll(); }, { passive: true });

  $$(".stage").forEach(s => s.addEventListener("pointerdown", () => s.classList.add("used")));

  /* ---------- why it works ---------- */

  const G = ["Gestalt", "#5fdbe3", "#000"], U = ["Law of UX", "#ffd33d", "#000"], N = ["Nielsen heuristic", "#3d5bff", "#fff"];
  // [where, kind, name, note, position, side]
  const LAWS = [
    [".bar nav", U, "Jakob's law", "Name on the left, page links beside it. People already know this layout from other sites, so the bar stays familiar and the rest gets to be strange.", "right:calc(100% + 24px);top:64px", "right"],
    [".bar nav", N, "Visibility of system status", "The brackets always hold the section you're in, and slide to the next one as you move.", "right:120px;top:64px", "right"],
    [".more", N, "User control and freedom", "Settings turns motion and sound off at any time. Sound starts off. Motion starts off if your device asks for less of it.", "right:0;top:58px", "right"],
    [".hero", U, "Aesthetic-usability effect", "People forgive small problems in things they enjoy looking at. The water earns that goodwill in the first second.", "right:4%;top:20%", "right"],
    [".hero", G, "Figure and ground", "The name is the only thing in colour, so it comes forward and the grey water drops back.", "left:4%;top:22%", ""],
    [".hero", G, "Closure", "There are no letters here, only separate characters. Your eye joins them up and reads a name.", "left:46%;top:16%", ""],
    [".hero .acts", U, "Von Restorff effect", "One solid button and one plain. The thing that differs is the thing you remember, so it goes on the main action.", "right:0;bottom:calc(100% + 12px)", "right up"],
    [".hero .intro", U, "Fitts's law", "Big targets are quicker to hit. Both buttons are over 50 pixels tall and sit side by side.", "left:0;bottom:calc(100% + 12px)", "up"],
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
    hide.addEventListener("click", () => { setWhy(false); gear.focus(); });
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
  whyBtn.addEventListener("click", () => { setWhy(!root.classList.contains("laws")); openTools(false); });

  /* ---------- start ---------- */

  const stages = { home: hero, art: () => art, work: $("#stage-work"), about: $("#stage-about"), journey: $("#stage-journey"), contact: $("#stage-contact") };
  const place = () => { placeName(); fitRing(); fitHug(); };
  async function begin() {
    const need = ["500 15px \"Martian Mono\"", "900 100px Anybody", '400 20px "Schibsted Grotesk"'].map(f => document.fonts.load(f, C.name));
    try { await Promise.race([Promise.all(need), new Promise(r => setTimeout(r, 2500))]); } catch { /* the fallback faces draw instead */ }
    let words;
    try { place(); words = window.GLYPHS.read(C); engine = window.createEngine({ canvas, content: C, words, stages, goal, still: () => !moves, onSound: sound }); }
    catch (e) { console.error(e); engine = null; }
    if (!engine) { root.classList.add("plain"); $("#count").textContent = ""; }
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
      engine.onDrop = drop;
      if (moves && scrollY < heroH * .6 && !location.hash) engine.surface();
      engine.start();
    }
    const m = /^#project-(\d+)$/.exec(location.hash);
    if (m && C.projects[m[1] - 1]) { history.replaceState(null, "", location.pathname + location.search); openProject(m[1] - 1); }
    // Fonts, images or your own longer text can change the page height, so measure again whenever it does.
    new ResizeObserver(() => { if (open < 0) { measure(); onScroll(); } }).observe(document.body);
    window.site = { engine, sky, back, pool, moon, falling, goal, measure, stepAt, get art() { return art; }, get keys() { return keys; } };
  }
  begin();
})();
