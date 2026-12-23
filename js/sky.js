/*
  The background: one full-screen drawing behind everything else.
  On the home page it is a night sky with a sun. Further down it turns into the contour lines of a map,
  tinted with the colour of whatever is on screen. The cursor lights up the part it is over.
*/
(() => {
  const { RAMP, LETTER, sheet, upload, program } = window.GLYPHS;

  const VERT = `#version 300 es
  layout(location=0) in vec2 q; void main(){ gl_Position = vec4(q, 0., 1.); }`;

  const FRAG = `#version 300 es
  precision highp float;
  uniform vec2 uRes, uSkin, uPtr; uniform float uDpr, uTime, uCell, uPan, uDusk, uStars, uLand, uLamp;
  uniform vec3 uSun, uTint; uniform vec4 uWave;
  out vec4 o;
  ${LETTER}
  const vec3 HOT = vec3(1., .83, .24), LOW = vec3(1., .29, .17);
  float hash(vec2 p){ p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  float land(vec2 c){ return sin(c.x * .0041 + uTime * .05) + sin(c.y * .0057 - uTime * .04 + c.x * .0018) + .8 * sin((c.x + c.y) * .0031 + uTime * .03); }
  vec3 fire(float y){ return mix(LOW, HOT, smoothstep(.75 - uDusk * .9, -1. - uDusk * .5, y)); }
  void main(){
    vec2 p = vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr - uRes * .5;
    float style = uWave.w > 0. ? mix(uSkin.x, uSkin.y, step(distance(p, uWave.xy), uWave.z)) : uSkin.x;
    vec2 pan = vec2(0., uPan), g = (p + pan) / uCell, id = floor(g), f = fract(g), c = (id + .5) * uCell - pan;
    float h = hash(id), k = hash(id + 71.3);
    vec2 at = style > .5 ? p : c;
    vec2 s = (at - uSun.xy) / max(uSun.z, 1.); float d = uSun.z > 1. ? length(s) : 9.;
    float lamp = uLamp * exp(-dot(at - uPtr, at - uPtr) / 26000.);
    vec3 col = vec3(0.); float ink = 0.;

    if (d < 1.) {
      // The sun. Its surface boils slowly.
      float z = sqrt(1. - d * d), boil = sin(s.x * 8. + uTime * .8 + sin(s.y * 7. - uTime * .55) * 1.6) * sin(s.y * 9. + uTime * .5);
      float v = clamp(.52 + .4 * z + .11 * boil, 0., .999);
      col = fire(s.y) * (.72 + .28 * z);
      if (style > .5) {
        float gap = 7., line = abs(fract((p.y - uSun.y) / gap - z * (.8 + .25 * boil)) - .5) * gap;
        ink = 1. - smoothstep(-.6, .6, (line - gap * .5 * v * .82) * uDpr);
      } else ink = letter(floor(v * ${RAMP.length}.), f, uCell * uDpr);
    } else {
      float glow = d < 2.2 ? pow(1. - (d - 1.) / 1.2, 2.6) * (.36 + .3 * uDusk) : 0.;
      float n = land(at) * 1.7, star = step(.9875, h) * uStars * (1. - min(1., glow * 3.));
      if (style > .5) {
        float edge = abs(fract(n + .5) - .5) / max(fwidth(n), 1e-5);
        ink = (1. - smoothstep(.25, 1.2, edge)) * uLand; col = uTint * (.2 + lamp * .7);
        vec2 q = abs(f - .5) * uCell; float cross = step(min(q.x, q.y), .6) * step(max(q.x, q.y), 1.5 + 3.5 * k);
        if (star * cross > .02) { ink = star; col = vec3(.85) * (.4 + .5 * k); }
        float ring = abs(fract(d * 9. - uTime * .12) - .5) * 2.;
        if (glow > .02 && ring < glow) { ink = 1.; col = LOW * (.35 + glow); }
      } else {
        float line = smoothstep(.74, .98, abs(fract(n) - .5) * 2.);
        float v = line * uLand * (.5 + .35 * k), tw = .5 + .5 * sin(uTime * (.5 + k * 2.2) + h * 900.);
        col = uTint * (.15 + .08 * k + lamp * .8);
        if (glow > h * .55) { v = glow * (.7 + .5 * k); col = LOW * (.3 + glow * .9); }
        if (star > .02) { v = .06 + .55 * k * (.55 + .45 * tw); col = mix(vec3(.62, .7, 1.), vec3(1., .93, .8), k) * star * (.4 + .6 * tw); }
        v = max(v, lamp * .32 * step(.55, k) * uLand);
        ink = v > .02 ? letter(floor(clamp(v, 0., .999) * ${RAMP.length}.), f, uCell * uDpr) : 0.;
      }
    }
    o = vec4(min(col, 1.) * ink, 1.);
  }`;

  window.createSky = (canvas, words) => {
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "high-performance" });
    if (!gl) return null;
    const art = sheet(words.chars);
    let pr, W = 1, H = 1, dpr = 1, lost = false;
    const init = () => {
      pr = program(gl, VERT, FRAG); gl.useProgram(pr.p);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      upload(gl, art);
    };
    init();
    const size = (w, h, d) => {
      W = w; H = h; dpr = d; canvas.width = Math.round(w * d); canvas.height = Math.round(h * d);
      canvas.style.width = `${w}px`; canvas.style.height = `${h}px`; gl.viewport(0, 0, canvas.width, canvas.height);
    };
    canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); lost = true; });
    canvas.addEventListener("webglcontextrestored", () => { init(); size(W, H, dpr); lost = false; });
    return {
      size,
      draw(s, skin) {
        if (lost) return;
        const u = pr.u;
        gl.uniform2f(u("uRes"), W, H); gl.uniform1f(u("uDpr"), dpr); gl.uniform1f(u("uTime"), s.time); gl.uniform1f(u("uCell"), s.cell); gl.uniform1f(u("uPan"), s.pan);
        gl.uniform3f(u("uSun"), s.sun.x, s.sun.y, s.sun.r); gl.uniform1f(u("uDusk"), s.dusk); gl.uniform1f(u("uStars"), s.stars); gl.uniform1f(u("uLand"), s.land);
        gl.uniform3f(u("uTint"), s.tint[0], s.tint[1], s.tint[2]); gl.uniform2f(u("uPtr"), s.x, s.y); gl.uniform1f(u("uLamp"), s.lamp);
        gl.uniform4f(u("uWave"), skin.x, skin.y, skin.r, skin.on ? 1 : 0); gl.uniform2f(u("uSkin"), skin.base, skin.next);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    };
  };
})();
