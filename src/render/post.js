import * as THREE from 'three';

// Final lens pass (after tone mapping): radial chromatic aberration, sun flare with
// anamorphic streak and ghosts, vignette and film grain.
export const LensShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uSun: { value: new THREE.Vector3(0.5, 0.5, 0) },
    uAspect: { value: 1 },
    uCA: { value: 0.012 },
    uGrain: { value: 0.035 },
  },
  vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime; uniform vec3 uSun; uniform float uAspect; uniform float uCA; uniform float uGrain;
    varying vec2 vUv;
    void main(){
      vec2 d = vUv - 0.5;
      float r = dot(d, d);
      vec2 off = d * uCA * r * 4.0;
      vec3 col = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
      if (uSun.z > 0.01) {
        vec2 a = vUv - uSun.xy; a.x *= uAspect;
        float l = length(a);
        col += vec3(1.0, 0.86, 0.62) * exp(-l * 7.0) * 0.28 * uSun.z;
        col += vec3(0.55, 0.78, 1.0) * exp(-abs(a.y) * 160.0) * exp(-abs(a.x) * 2.2) * 0.3 * uSun.z;
        vec2 axis = 0.5 - uSun.xy;
        for (int i = 1; i < 5; i++) {
          float fi = float(i);
          vec2 gd = vUv - (uSun.xy + axis * fi * 0.52); gd.x *= uAspect;
          float s = 0.018 + 0.022 * fi;
          float ring = smoothstep(s, s * 0.7, length(gd)) - 0.6 * smoothstep(s * 0.85, s * 0.5, length(gd));
          col += mix(vec3(0.3, 0.6, 1.0), vec3(1.0, 0.55, 0.25), fi / 4.0) * ring * 0.07 * uSun.z;
        }
      }
      col *= mix(1.0, 0.5, smoothstep(0.12, 0.7, r * 1.7));
      float n = fract(sin(dot(vUv * 1000.0 + uTime, vec2(12.9898, 78.233))) * 43758.5453);
      col += (n - 0.5) * uGrain;
      gl_FragColor = vec4(col, 1.0);
    }`,
};

// Runs straight after the scene render: replaces NaN / Inf pixels (and clamps runaway HDR) before
// bloom can blur them into large black blocks. Some GPU drivers (Direct3D via ANGLE) produce NaN
// where others don't, so this keeps one bad pixel from blacking out the screen.
export const SanitizeShader = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; varying vec2 vUv;
    // isnan() can be optimised away by some drivers, so also test the value against itself and a range
    bool bad(float x){ return isnan(x) || isinf(x) || !(x == x) || !(abs(x) < 1e6); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      if (bad(c.r) || bad(c.g) || bad(c.b)) c = vec4(0.0, 0.0, 0.0, 1.0);
      gl_FragColor = vec4(clamp(c.rgb, 0.0, 64.0), 1.0);
    }`,
};

// INK OUTLINES for Earth's streets, the hand-drawn edge of a modern anime action game: dark lines along every
// silhouette and crease, found in the depth buffer. 1 / depth is linear across any flat surface in screen space,
// so its Laplacian is zero on walls, roads and roofs and spikes only where a surface ends or folds. The line is
// heaviest close up and thins away into the haze. Runs on the HDR scene, before bloom.
export const InkShader = {
  uniforms: {
    tDiffuse: { value: null },
    tDepth: { value: null },
    uRes: { value: new THREE.Vector2(1, 1) },
    uNear: { value: 0.1 },
    uFar: { value: 1000 },
    uAmt: { value: 0 },
    uInk: { value: new THREE.Color(0.11, 0.08, 0.2) }, // navy-violet, never black
  },
  vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse, tDepth; uniform vec2 uRes; uniform float uNear, uFar, uAmt; uniform vec3 uInk;
    varying vec2 vUv;
    float lz(vec2 uv) { float z = texture2D(tDepth, uv).x * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      if (uAmt <= 0.0) { gl_FragColor = c; return; }
      float z0 = lz(vUv);
      // a little thicker up close, as if inked at a fixed brush size on a nearer subject
      float th = mix(0.9, 1.4, 1.0 - smoothstep(2.0, 14.0, z0));
      vec2 px = th / uRes;
      float zl = lz(vUv - vec2(px.x, 0.0)), zr = lz(vUv + vec2(px.x, 0.0)), zd = lz(vUv - vec2(0.0, px.y)), zu = lz(vUv + vec2(0.0, px.y));
      float w0 = 1.0 / z0;
      float lap = (1.0 / zl + 1.0 / zr + 1.0 / zd + 1.0 / zu - 4.0 * w0) / w0;
      // silhouettes: a neighbour much farther away (the near side of the gap draws the line)
      float gap = max(max(zl, zr), max(zd, zu)) / z0 - 1.0;
      float sil = smoothstep(0.06, 0.16, gap);
      // creases: convex (outer corners, roof edges) strongest; concave (where a wall meets the street) lighter
      float crease = smoothstep(0.012, 0.04, -lap) + 0.55 * smoothstep(0.015, 0.05, lap);
      float e = clamp(max(sil, crease), 0.0, 1.0);
      e *= 1.0 - smoothstep(120.0, 700.0, z0); // fades into the distance
      e *= step(z0, uFar * 0.5);             // never on the sky
      vec3 ink = c.rgb * 0.3 + uInk * 0.5; // a mild, tinted line: the city stays soft and characters sit in it
      e *= 0.75;
      gl_FragColor = vec4(mix(c.rgb, ink, e * uAmt), c.a);
    }`,
};

// THE STREET GRADE: a soft city base with vivid accents (signs, paint, clothes), lavender shadows, warm sunny mids and
// highlights, a gentle S-curve
// and a soft vignette, in display colour after tone mapping.
export const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uAmt: { value: 0 },
    uAspect: { value: 1 },
    uFilter: { value: 0 }, // photo mode: 0 ZZZ, 1 manga, 2 film, 3 neon, 4 noir, 5 off
    uVig: { value: 1 },
  },
  vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uAmt, uAspect, uFilter, uVig; varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      if (uAmt <= 0.0 || uFilter > 4.5) { gl_FragColor = c; return; }
      vec3 g = c.rgb;
      float l = dot(g, vec3(0.299, 0.587, 0.114));
      // vibrance, not saturation: the city's greys stay muted and cool while signs, paint and clothes pop
      float mx = max(g.r, max(g.g, g.b)), mn = min(g.r, min(g.g, g.b)), sat = (mx - mn) / max(mx, 1e-3);
      g = mix(vec3(l), g, 1.0 + 0.7 * smoothstep(0.12, 0.6, sat) - 0.04 * (1.0 - smoothstep(0.05, 0.2, sat)));
      g = mix(g, g * g * (3.0 - 2.0 * g), 0.35);                   // a gentle S-curve: shade stays soft
      float sh = 1.0 - smoothstep(0.0, 0.55, l), hi = smoothstep(0.55, 1.0, l), mid = 1.0 - abs(l - 0.5) * 2.0;
      // lifted lavender shadows, sunny warm mids and highlights (the late-afternoon light of the street references)
      g += vec3(0.0, -0.012, 0.05) * sh + vec3(0.03, 0.014, -0.012) * mid + vec3(0.045, 0.022, -0.035) * hi;
      vec2 q = (vUv - 0.5) * vec2(uAspect, 1.0);
      g *= 1.0 - 0.28 * uVig * smoothstep(0.35, 1.05, length(q));  // vignette
      g = clamp(g, 0.0, 1.0);
      // the photo filters
      float L = dot(g, vec3(0.299, 0.587, 0.114));
      if (uFilter > 0.5 && uFilter < 1.5) {          // manga: ink-black, paper-white, halftone dots in the greys
        vec2 px = gl_FragCoord.xy / 5.0, cell = fract(px) - 0.5;
        float dot_ = step(length(cell), sqrt(clamp((0.6 - L) / 0.48, 0.0, 1.0)) * 0.6);
        float t = L > 0.6 ? 1.0 : L < 0.12 ? 0.0 : 1.0 - dot_;
        g = mix(vec3(0.07, 0.06, 0.08), vec3(0.97, 0.95, 0.9), t);
      } else if (uFilter > 1.5 && uFilter < 2.5) {   // film: warm, lifted blacks, faded, with grain
        g = mix(vec3(L), g, 0.8) * vec3(1.06, 1.0, 0.88) + vec3(0.05, 0.035, 0.02);
        g = g * 0.9 + (hash(gl_FragCoord.xy + fract(uAspect * 7.0)) - 0.5) * 0.06;
      } else if (uFilter > 2.5 && uFilter < 3.5) {   // neon: teal shadows, magenta highlights, extra pop
        g = mix(g, g * g * (3.0 - 2.0 * g), 0.4);
        g += vec3(-0.04, 0.03, 0.07) * (1.0 - smoothstep(0.0, 0.5, L)) + vec3(0.09, -0.02, 0.06) * smoothstep(0.5, 1.0, L);
      } else if (uFilter > 3.5) {                     // noir: hard black and white
        float n = smoothstep(0.08, 0.85, L); g = vec3(n * n * (3.0 - 2.0 * n));
      }
      gl_FragColor = vec4(mix(c.rgb, clamp(g, 0.0, 1.0), uAmt), c.a);
    }`,
};
