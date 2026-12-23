/*
  The alphabet everything is drawn with. One texture holds nine signs from faint to dense,
  then every letter used in content.js, so the site is literally drawn with your own words.
*/
(() => {
  const RAMP = ".:-=+*#%@", CELL = 48, ACROSS = 16, DOWN = 8, ROOM = ACROSS * DOWN;

  function read(content) {
    const story = [content.name, content.intro, content.about, ...content.skills, ...content.projects.map(p => `${p.title}. ${p.summary || ""}`), ...content.journey.map(s => s.title)]
      .filter(Boolean).map(t => t.trim().replace(/[.\s]+$/, "")).join(". ") + ". ";
    const chars = [...new Set([...story])].filter(c => c.trim()).slice(0, ROOM - RAMP.length);
    const at = new Map(chars.map((c, i) => [c, i + RAMP.length]));
    return { chars, spell: Uint8Array.from([...story], c => at.get(c) || 0) };
  }

  function sheet(chars) {
    const cv = document.createElement("canvas"); cv.width = CELL * ACROSS; cv.height = CELL * DOWN;
    const cx = cv.getContext("2d"); cx.fillStyle = "#000"; cx.fillRect(0, 0, cv.width, cv.height);
    cx.fillStyle = "#fff"; cx.textAlign = "center"; cx.textBaseline = "alphabetic";
    [...RAMP, ...chars].slice(0, ROOM).forEach((ch, i) => {
      const x = (i % ACROSS + .5) * CELL, y = Math.floor(i / ACROSS) * CELL, sign = i < RAMP.length;
      const font = px => { cx.font = `${sign ? 800 : 650} ${px}px Anybody, "Arial Black", sans-serif`; return cx.measureText(ch); };
      if (!sign) { font(42); cx.fillText(ch, x, y + CELL * .78, CELL - 6); return; }
      // Fonts draw signs like * and - small. Scale each one to its place in the ramp.
      let m = font(40);
      const want = CELL * (.3 + .62 * i / (RAMP.length - 1));
      const big = Math.max(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent, m.actualBoundingBoxLeft + m.actualBoundingBoxRight);
      m = font(Math.min(120, 40 * want / big));
      cx.fillText(ch, x, y + CELL / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    });
    return cv;
  }

  function upload(gl, cv) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, cv);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return t;
  }

  function program(gl, vert, frag) {
    const sh = (type, src) => {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vert)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, frag));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
    const cache = {};
    return { p, u: n => cache[n] === undefined ? cache[n] = gl.getUniformLocation(p, n) : cache[n] };
  }

  // Shared by both shaders: pick a character out of the texture.
  const LETTER = `
  uniform sampler2D uAtlas;
  float letter(float g, vec2 at, float size){
    vec2 cell = vec2(mod(g, ${ACROSS}.), floor(g / ${ACROSS}.));
    return textureLod(uAtlas, (cell + clamp(at, .02, .98)) / vec2(${ACROSS}., ${DOWN}.), max(0., log2(${CELL}. / size))).r;
  }`;

  // The name as a picture. The engine turns it into characters and the water reflects it.
  function title(name, maxW, maxH, stacked, font, sharp) {
    const pen = document.createElement("canvas").getContext("2d", { willReadFrequently: true }), all = name.trim().split(/\s+/).slice(0, 5);
    const set = px => { pen.font = `${font.weight} ${px}px ${font.family}`; if ("fontStretch" in pen) pen.fontStretch = font.stretch; if ("letterSpacing" in pen) pen.letterSpacing = `${px * font.space}px`; pen.textBaseline = "alphabetic"; };
    set(100);
    const size = lines => { const m = lines.map(l => pen.measureText(l)); return Math.min(maxW / Math.max(...m.map(k => k.actualBoundingBoxRight + k.actualBoundingBoxLeft)), maxH / (lines.length * font.line * 100)) * 100; };
    const best = words => {
      let top = null;
      for (let bits = 0; bits < 1 << (words.length - 1); bits++) {
        const lines = [words[0]];
        for (let i = 1; i < words.length; i++) if ((bits >> (i - 1)) & 1) lines.push(words[i]); else lines[lines.length - 1] += ` ${words[i]}`;
        if (!stacked && lines.length > 1 && words.length < 4) continue;
        const px = size(lines); if (!top || px > top.px) top = { px, lines };
      }
      return top;
    };
    // A very long name would shrink to nothing on a phone, so the first name goes alone. The full one stays in the bar and the page title.
    let fit = best(all); if (fit.px < 38 && all.length > 1) fit = best(all.slice(0, 1));
    const px = Math.min(fit.px, font.most) * sharp; set(px);
    const ms = fit.lines.map(l => pen.measureText(l)), left = Math.max(...ms.map(m => m.actualBoundingBoxLeft)), up = Math.max(...ms.map(m => m.actualBoundingBoxAscent)), down = Math.max(...ms.map(m => m.actualBoundingBoxDescent));
    const cv = pen.canvas; cv.width = Math.ceil(left + Math.max(...ms.map(m => m.actualBoundingBoxRight)) + 4);
    const base = up + 2 + (fit.lines.length - 1) * px * font.line; cv.height = Math.ceil(base + down + 3);
    set(px); pen.fillStyle = "#000"; pen.fillRect(0, 0, cv.width, cv.height); pen.fillStyle = "#fff";
    fit.lines.forEach((l, i) => pen.fillText(l, left + 2, up + 2 + i * px * font.line));
    return { cv, w: cv.width / sharp, h: cv.height / sharp, base: base / sharp, px: px / sharp, lines: fit.lines };
  }

  // Warm at the top, hot at the bottom, like the last light before it gets dark. The same mix in JavaScript and in the shaders.
  const HOT = [1, .84, .36], LOW = [1, .4, .22];
  const FIRE = `vec3 fire(float y){ return mix(vec3(${HOT.map(v => v.toFixed(3)).join()}), vec3(${LOW.map(v => v.toFixed(3)).join()}), smoothstep(.05, .95, y)); }`;

  window.GLYPHS = { RAMP, ROOM, LETTER, FIRE, HOT, LOW, title, read, sheet, upload, program };
})();
