/*
  The background: one full-screen drawing behind everything else.
  On the home page it is still water, written out of the words in content.js, with the name reflected in it. Above it are a few stars, and a moon going through its phases.
  Further down it turns into the contour lines of a map, tinted with the colour of whatever is on screen.
  On a project page the same lines are printed on that project's colour.
*/
(() => {
  const { RAMP, LETTER, FIRE, sheet, upload, program } = window.GLYPHS;
  const DROPS = 8;

  const VERT = `#version 300 es
  layout(location=0) in vec2 q; void main(){ gl_Position = vec4(q, 0., 1.); }`;

  const FRAG = `#version 300 es
  precision highp float;
  uniform vec2 uRes, uSkin, uPtr; uniform float uDpr, uTime, uCell, uPan, uLand, uLamp, uWater, uSaid;
  uniform vec2 uPool; uniform vec3 uTint; uniform vec4 uWave, uName, uPage, uMoon, uEcho, uStreak[2]; uniform vec2 uFlash; uniform float uLow; uniform vec3 uDrops[${DROPS}];
  uniform sampler2D uMask, uSay; // uMask: where the pieces of the name are at this moment
  out vec4 o;
  ${LETTER}
  ${FIRE}
  float hash(vec2 p){ p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  float land(vec2 c){ return sin(c.x * .0041 + uTime * .05) + sin(c.y * .0057 - uTime * .04 + c.x * .0018) + .8 * sin((c.x + c.y) * .0031 + uTime * .03); }

  // How bright a falling star is at a point: full at its head, nothing at the end of its tail.
  float streak(vec2 at, float wide){
    float b = 0.;
    for (int i = 0; i < 2; i++) {
      if (uFlash[i] < .01) continue;
      vec2 to = uStreak[i].xy - at; float len = max(length(uStreak[i].zw), 1.); vec2 way = uStreak[i].zw / len;
      float along = dot(to, way) / len, off = abs(to.x * way.y - to.y * way.x);
      if (along > -.02 && along < 1. && off < wide) b = max(b, pow(1. - max(along, 0.), 1.6) * uFlash[i]);
    }
    return b;
  }

  // The lit part of the moon. q runs from -1 to 1 across it. uMoon.w is the phase: 0 full, half a turn later there is no moon.
  float moon(vec2 q, float soft){
    float r2 = dot(q, q); if (r2 > 1.) return 0.;
    float edge = sqrt(max(1. - q.y * q.y, 0.)), a = uMoon.w, t = cos(a) * edge, lit = a < 3.14159265 ? smoothstep(soft, -soft, q.x - t) : smoothstep(soft, -soft, -q.x - t);
    lit *= smoothstep(0., .06, 1. + cos(a)); // the last sliver goes out completely
    // One large dark sea off to the left, with a few bays running into it.
    float seas = smoothstep(.5, .22, length((q - vec2(-.34, -.14)) * vec2(1.15, .8))) + smoothstep(.32, .12, length(q - vec2(.02, -.42))) + smoothstep(.26, .1, length(q - vec2(-.12, .24))) + .7 * smoothstep(.2, .08, length(q - vec2(.52, -.3)));
    return lit * (1. - .4 * min(seas, 1.)) * (.74 + .2 * sqrt(1. - r2));
  }
  const vec3 MOON = vec3(.93, .95, 1.);

  // Water seen from just above the surface. Lines of text get taller and further apart as they come toward you.
  vec4 water(vec2 p, float style){
    float H = uPool.y - uPool.x, y0 = p.y - uPool.x, v = clamp(y0 / H, 0., 1.);
    float ring = 0.;
    for (int i = 0; i < ${DROPS}; i++) {
      float age = uDrops[i].z; if (age > 4.) continue;
      float r = length(vec2(p.x - uDrops[i].x, (p.y - uDrops[i].y) * 2.7)), e = (r - age * 210.) / 52.;
      ring += sin(e * 3.) * exp(-e * e - age * 1.15);
    }
    float t = uTime, x = p.x;
    float swell = sin(x * .0058 + t * .55 + v * 5.) * .5 + sin(x * .0127 - t * .8 + v * 9.) * .3 + sin(x * .026 + t * 1.2 - v * 17.) * .2;
    float y = y0 - (swell * mix(1.5, 13., v) + ring * mix(3., 13., v));
    if (y < 0.) return vec4(0.);
    const float K = 4.5; float R = floor(H / 13.), base = log(1. + K);
    float s = log(1. + K * y / H) / base * R, row = floor(s), a = H * (exp(base * row / R) - 1.) / K, h = H * (exp(base * (row + 1.) / R) - 1.) / K - a;
    if (row >= R) return vec4(0.);
    float w = h * .64, u = x / w + row * 11.37 + t * (.12 + .05 * sin(row * 2.1)), col = floor(u);
    float cx = x + (.5 - fract(u)) * w, cy = a + h * .5, d = cy / H;
    float crest = sin(cx * .0058 + t * .55 + d * 5. + .9) * .5 + sin(cx * .0127 - t * .8 + d * 9. + .8) * .32 + sin(cx * .026 + t * 1.2 - d * 17.) * .18;
    float fade = smoothstep(1., .5, d) * smoothstep(0., .03, d);
    float light = (.09 + .5 * smoothstep(-.1, .95, crest) + .5 * abs(ring)) * fade;
    vec3 c = vec3(.86, .84, .8) * light;
    // What the water sees, upside down and pulled about by the waves.
    vec2 up = vec2(cx + swell * mix(2., 30., d) + ring * 22., uPool.x - cy * .92);
    // The moon, stretched out as it is on real water, with a loose path of light on the crests around it.
    vec2 mq = vec2((up.x - uMoon.x) / (uMoon.z * 1.15), (cy + ring * 9. - uLow) / (uMoon.z * 1.65));
    float full = .5 + .5 * cos(uMoon.w), wide = uMoon.z * .75 + cy * .1, dx = (up.x - uMoon.x) / wide;
    float disc = moon(mq, .22) * (.5 + .5 * smoothstep(-.8, .5, crest)), path = exp(-dx * dx) * smoothstep(-.25, .8, crest) * full * .3;
    float shine = max(disc * .92, path) * fade;
    c = max(c, MOON * shine); light = max(light, shine);
    float fell = streak(up, h * .5) * .45 * fade; c = max(c, vec3(1., .95, .86) * fell); light = max(light, fell);
    // The name, wherever its pieces are.
    vec2 m = (up - uName.xy) / uName.zw, en = (up - uEcho.xy) / uEcho.zw;
    float hit = en.x > 0. && en.x < 1. && en.y > 0. && en.y < 1. ? smoothstep(.36, .62, texture(uMask, en).r) * uSaid : 0.;
    float glow = (.34 + .66 * smoothstep(-.7, .7, crest)) * mix(.8, .1, clamp(cy / uName.w * .9, 0., 1.)) * fade;
    c = mix(c, fire(m.y) * glow, hit);
    if (style > .5) { float th = clamp(max(c.r, light) * .95, .05, .6) * h * .5; return vec4(c / max(.4, max(c.r, .01)) * .75, 1. - smoothstep(th - .6 / uDpr, th + .6 / uDpr, abs(fract(s) - .5) * h)); }
    float n = mod(col + row * 41., ${"float(textureSize(uSay, 0).x)"}), g = floor(texelFetch(uSay, ivec2(int(n), 0), 0).r * 255. + .5);
    if (g < .5) { if (hit < .5 && disc < .3) return vec4(0.); g = 6.; }
    return vec4(c, letter(g, vec2(.5 + (fract(u) - .5) * .68, fract(s)), h * uDpr));
  }

  // Faint stars, and one that falls.
  vec4 stars(vec2 p, float style){
    vec2 pan = vec2(0., uPan), g = (p + pan) / uCell, id = floor(g), f = fract(g), c = (id + .5) * uCell - pan;
    float h = hash(id + 9.1), k = hash(id + 31.7), high = smoothstep(uPool.x - 30., uPool.x - 300., c.y);
    vec3 col = mix(vec3(.72, .8, 1.), vec3(1., .92, .78), k);
    float b = streak(style > .5 ? p : c, style > .5 ? 1.6 : uCell * .52);
    if (style > .5 && b > .02) return vec4(vec3(1., .95, .86) * b, 1.);
    if (b > .04) return vec4(vec3(1., .95, .86) * b * .9, letter(floor(clamp(b * 5.8, 0., 5.)), f, uCell * uDpr));
    // The moon is cut out of small rows of characters, like the name.
    vec2 q = (p - uMoon.xy) / uMoon.z; float r = length(q);
    if (r < 1.04) {
      float ch = clamp(uMoon.z / 4.4, 5.5, 9.5), rim = 1. - smoothstep(1. - 1.6 / (uMoon.z * uDpr), 1., r);
      vec2 mg = (p - uMoon.xy) / vec2(ch * .64, ch), mf = fract(mg), mc = floor(mg);
      float word = floor(texelFetch(uSay, ivec2(int(mod(mc.x + mc.y * 47. + 400., float(textureSize(uSay, 0).x))), 0), 0).r * 255. + .5);
      float lit = moon(q, .1) + .05 * sin(uMoon.w) * sin(uMoon.w);
      float mark = style > .5 ? smoothstep(.1, .3, abs(fract(q.y * uMoon.z / 4.4) - .5)) : word < .5 ? 0. : letter(word, vec2(.5 + (mf.x - .5) * .68, mf.y), ch * uDpr);
      return vec4(MOON * lit * mix(.5, 1.14, mark), rim);
    }
    if (h < .987) return vec4(0.);
    float glow = (.2 + .42 * k * k) * (.72 + .28 * sin(uTime * (.35 + k * 1.3) + h * 4000.)) * high;
    if (style > .5) { vec2 q = abs(f - .5) * uCell; return vec4(col * glow, step(min(q.x, q.y), .5) * step(max(q.x, q.y), 1. + 2.2 * k)); }
    return vec4(col * glow, letter(k > .9 ? 5. : k > .62 ? 4. : 0., f, uCell * uDpr));
  }

  void main(){
    vec2 p = vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr - uRes * .5;
    float style = uWave.w > 0. ? mix(uSkin.x, uSkin.y, step(distance(p, uWave.xy), uWave.z)) : uSkin.x;
    vec3 col = vec3(0.); float ink = 0.;
    if (uWater > .004 && p.y > uPool.x - 24. && p.y < uPool.y) { vec4 w = water(p, style); col = w.rgb * uWater; ink = w.a; }
    if (uWater > .004 && ink < .01 && p.y < uPool.x) { vec4 w = stars(p, style); col = w.rgb * uWater; ink = w.a; }
    if (uLand > .004) {
      vec2 pan = vec2(0., uPan), g = (p + pan) / uCell, id = floor(g), f = fract(g), c = (id + .5) * uCell - pan, at = style > .5 ? p : c;
      float h = hash(id), k = hash(id + 71.3), n = land(at + pan * .35) * 1.7, lamp = uLamp * exp(-dot(at - uPtr, at - uPtr) / 26000.);
      vec3 lit = uTint * (.16 + .08 * k + lamp * .8); float mark;
      if (style > .5) mark = (1. - smoothstep(.25, 1.2, abs(fract(n + .5) - .5) / max(fwidth(n), 1e-5))) * uLand;
      else {
        float v = max(smoothstep(.74, .98, abs(fract(n) - .5) * 2.) * uLand * (.5 + .35 * k), lamp * .32 * step(.55, k) * uLand);
        mark = v > .02 ? letter(floor(clamp(v, 0., .999) * ${RAMP.length}.), f, uCell * uDpr) : 0.;
      }
      if (uPage.a > .5) { float a = mark * (${"(.55 + .45 * k)"} * uPage.r + lamp * .3); o = vec4(vec3(uPage.g) * a, a); return; }
      if (mark > ink * .5) { col = lit; ink = mark; }
    }
    o = vec4(min(col, 1.) * ink, ink);
  }`;

  window.createSky = (canvas, words) => {
    const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: "high-performance" });
    if (!gl) return null;
    const art = sheet(words.chars), line = Uint8Array.from(words.spell).slice(0, 2048);
    let pr, W = 1, H = 1, dpr = 1, lost = false, echo = null, turn = -1;
    const listen = now => {
      if (!now || now === echo && now.turn === turn) return;
      gl.activeTexture(gl.TEXTURE1);
      if (now === echo) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, now.w, now.h, gl.RED, gl.UNSIGNED_BYTE, now.data);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, now.w, now.h, 0, gl.RED, gl.UNSIGNED_BYTE, now.data);
      gl.activeTexture(gl.TEXTURE0); echo = now; turn = now.turn;
    };
    const init = () => {
      pr = program(gl, VERT, FRAG); gl.useProgram(pr.p);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, line.length, 1, 0, gl.RED, gl.UNSIGNED_BYTE, line);
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 1, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array(1)); echo = null;
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
      gl.activeTexture(gl.TEXTURE0); upload(gl, art);
      gl.uniform1i(pr.u("uAtlas"), 0); gl.uniform1i(pr.u("uMask"), 1); gl.uniform1i(pr.u("uSay"), 2);
    };
    init();
    const size = (w, h, d) => {
      W = w; H = h; dpr = d; canvas.width = Math.round(w * d); canvas.height = Math.round(h * d);
      canvas.style.width = `${w}px`; canvas.style.height = `${h}px`; gl.viewport(0, 0, canvas.width, canvas.height);
    };
    canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); lost = true; });
    canvas.addEventListener("webglcontextrestored", () => { init(); size(W, H, dpr); lost = false; });
    return {
      size, drops: DROPS,
      draw(s, skin) {
        if (lost) return;
        listen(s.echo);
        const u = pr.u, f = (n, v) => gl.uniform1f(u(n), v);
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform2f(u("uRes"), W, H); f("uDpr", dpr); f("uTime", s.time); f("uCell", s.cell); f("uPan", s.pan); f("uLand", s.land); f("uLamp", s.lamp); f("uWater", s.water); f("uSaid", s.said);
        gl.uniform2f(u("uPool"), s.pool[0], s.pool[1]); gl.uniform4fv(u("uName"), s.name); gl.uniform4fv(u("uPage"), s.page); gl.uniform4fv(u("uStreak"), s.streak); gl.uniform2fv(u("uFlash"), s.flash); gl.uniform4fv(u("uMoon"), s.moon); gl.uniform4fv(u("uEcho"), s.mirror); f("uLow", s.low); gl.uniform3fv(u("uDrops"), s.drops);
        gl.uniform3f(u("uTint"), s.tint[0], s.tint[1], s.tint[2]); gl.uniform2f(u("uPtr"), s.x, s.y);
        gl.uniform4f(u("uWave"), skin.x, skin.y, skin.r, skin.on ? 1 : 0); gl.uniform2f(u("uSkin"), skin.base, skin.next);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    };
  };
})();
