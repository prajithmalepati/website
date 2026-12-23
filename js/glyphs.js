/*
  The alphabet everything is drawn with. One texture holds nine signs from faint to dense,
  then every letter used in content.js, so the site is literally drawn with your own words.
*/
(() => {
  const RAMP = ".:-=+*#%@", CELL = 48, ACROSS = 16, DOWN = 8, ROOM = ACROSS * DOWN;

  function read(content) {
    const story = [content.name, content.intro, content.about, ...content.skills, ...content.projects.map(p => `${p.title}. ${p.summary || ""}`), ...content.journey.map(s => s.title)]
      .filter(Boolean).join(". ") + ". ";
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

  window.GLYPHS = { RAMP, ROOM, LETTER, read, sheet, upload, program };
})();
