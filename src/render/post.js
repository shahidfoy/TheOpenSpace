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
    uVig: { value: 1 },
  },
  vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime; uniform vec3 uSun; uniform float uAspect; uniform float uCA; uniform float uGrain; uniform float uVig;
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
      col *= mix(1.0, 1.0 - 0.5 * uVig, smoothstep(0.12, 0.7, r * 1.7));
      float n = fract(sin(dot(vUv * 1000.0 + uTime, vec2(12.9898, 78.233))) * 43758.5453);
      col += (n - 0.5) * uGrain;
      gl_FragColor = vec4(col, 1.0);
    }`,
};

// Runs straight after the scene render: replaces NaN / Inf pixels (and clamps runaway HDR) before
// bloom can blur them into large black blocks. Some GPU drivers (Direct3D via ANGLE) produce NaN
// where others don't, so this keeps one bad pixel from blacking out the screen.
export const SanitizeShader = {
  // uPeak: the brightest a light may be before the bloom sees it. A headlight is many times white, and down in the streets
  // at night its halo swallowed the whole car: there it is held down (the lamp stays white, the cloud round it goes)
  uniforms: { tDiffuse: { value: null }, uPeak: { value: 64 } },
  vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uPeak; varying vec2 vUv;
    // isnan() can be optimised away by some drivers, so also test the value against itself and a range
    bool bad(float x){ return isnan(x) || isinf(x) || !(x == x) || !(abs(x) < 1e6); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      if (bad(c.r) || bad(c.g) || bad(c.b)) c = vec4(0.0, 0.0, 0.0, 1.0);
      c.rgb = clamp(c.rgb, 0.0, 64.0);
      gl_FragColor = vec4(c.rgb * min(1.0, uPeak / max(max(c.r, max(c.g, c.b)), 1e-3)), 1.0);
    }`,
};

// INK OUTLINES for Earth's streets, the hand-drawn edge of a modern anime action game: dark lines along every
// silhouette and crease, found in the depth buffer. 1 / depth is linear across any flat surface in screen space,
// so its Laplacian is zero on walls, roads and roofs and spikes only where a surface ends or folds. The line is
// heaviest close up and thins away into the haze, and it only ever darkens (at night a tinted line would glow).
// The same pass adds CONTACT SHADE (uAO > 0, a cheap horizon-style ambient occlusion from the depth buffer): a soft
// lavender darkening where the street meets a wall, under kerbs and props, in window reveals. Runs on the HDR
// scene, before bloom.
// And WET GROUND (uWet > 0): the picture itself mirrored in level ground, marched through the same depth buffer, so
// the real windows, signs and lamps down the street stand in the wet paving: clear in the puddles, drawn out into
// soft streaks on the damp ground between. Only ground that asks for it does this: roads and paving write their alpha
// as 2 to 3 (3 the hardest, smoothest); grass, sand, roofs, floors indoors and water stay at 1.
export const InkShader = {
  uniforms: {
    tDiffuse: { value: null },
    tDepth: { value: null },
    uRes: { value: new THREE.Vector2(1, 1) },
    uNear: { value: 0.1 },
    uFar: { value: 1000 },
    uAmt: { value: 0 },
    uInk: { value: new THREE.Color(0.11, 0.08, 0.2) }, // navy-violet, never black
    uAO: { value: 0 },
    uProj: { value: new THREE.Vector2(1, 1) }, // projectionMatrix [0][0], [1][1]
    uWet: { value: 0 }, uSteps: { value: 20 },
    uV2W: { value: new THREE.Matrix4() }, // camera.matrixWorld: puddles lie still in the world
    uDq: { value: 1 / 65536 }, // the depth buffer's step: creases finer than its noise aren't inked
  },
  vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse, tDepth; uniform vec2 uRes; uniform float uNear, uFar, uAmt, uAO; uniform vec3 uInk; uniform vec2 uProj; uniform float uDq; uniform float uWet; uniform int uSteps; uniform mat4 uV2W;
    varying vec2 vUv;
    float lz(vec2 uv) { float z = texture2D(tDepth, uv).x * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
    vec3 vpos(vec2 uv, float z) { return vec3((uv * 2.0 - 1.0) / uProj * z, -z); }
    float hh(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
    float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hh(i), hh(i + vec2(1, 0)), f.x), mix(hh(i + vec2(0, 1)), hh(i + vec2(1, 1)), f.x), f.y); }
    // what a level mirror at P (view space) shows: rgb, and how sure it is in alpha
    vec4 mirror(vec3 P, vec3 up, float rough) {
      vec3 R = reflect(normalize(P), up);
      float j = hh(gl_FragCoord.xy * 0.013 + 0.37);
      float t = 0.25, last = 0.0;
      for (int i = 0; i < 24; i++) {
        if (i >= uSteps) break;
        vec3 q = P + R * t;
        if (q.z > -uNear) break;
        vec2 uv = q.xy * uProj / -q.z * 0.5 + 0.5;
        if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) break;
        float d = -q.z - lz(uv), len = t - last;
        if (d > 0.0 && d < 0.4 + len * 1.6) {
          float a = last, b = t;
          for (int k = 0; k < 5; k++) { // close in on where the ray went behind something
            float m = (a + b) * 0.5; vec3 w = P + R * m;
            uv = w.xy * uProj / -w.z * 0.5 + 0.5;
            if (-w.z - lz(uv) > 0.0) b = m; else a = m;
          }
          vec2 e = smoothstep(vec2(0.0), vec2(0.08), uv) * smoothstep(vec2(0.0), vec2(0.08), 1.0 - uv);
          // damp ground draws its lights out up and down: an even blur of what the ray met (jittering the ray instead
          // breaks a lamp into glitter), with the brightest held back so one hot pixel can't sparkle
          vec3 s = vec3(0.0); float st = rough * 0.09, wt = 0.0;
          for (int k = -3; k <= 3; k++) {
            float g = exp(-float(k * k) * 0.16);
            s += g * min(texture2D(tDiffuse, uv + vec2(0.0, (float(k) + (j - 0.5) * min(rough * 4.0, 1.0)) * st)).rgb, vec3(1.2)); wt += g;
          }
          return vec4(s / wt, e.x * e.y * (1.0 - smoothstep(0.7, 1.0, float(i) / float(uSteps))));
        }
        last = t; t = t * 1.32 + 0.12;
      }
      return vec4(0.0);
    }
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      if (uAmt <= 0.0) { gl_FragColor = c; return; }
      float z0 = lz(vUv);
      // a little thicker up close, as if inked at a fixed brush size on a nearer subject
      float th = mix(0.85, 1.35, 1.0 - smoothstep(2.0, 14.0, z0));
      vec2 px = th / uRes;
      float zl = lz(vUv - vec2(px.x, 0.0)), zr = lz(vUv + vec2(px.x, 0.0)), zd = lz(vUv - vec2(0.0, px.y)), zu = lz(vUv + vec2(0.0, px.y));
      float w0 = 1.0 / z0;
      float lap = (1.0 / zl + 1.0 / zr + 1.0 / zd + 1.0 / zu - 4.0 * w0) / w0;
      // silhouettes: a neighbour much farther away (the near side of the gap draws the line)
      float gap = max(max(zl, zr), max(zd, zu)) / z0 - 1.0;
      float sil = smoothstep(0.06, 0.16, gap);
      // creases: convex (outer corners, roof edges) strongest; concave (where a wall meets the street) lighter
      // (a fine depth buffer is still stepped: with the street camera's near plane at 8 cm a flat road far off reads
      // as a stair of tiny folds, so the crease threshold rises with depth, or the asphalt fills with dotted ink)
      float dq = uDq * z0 / uNear;
      float crease = smoothstep(0.012 + 8.0 * dq, 0.04 + 12.0 * dq, -lap) + 0.5 * smoothstep(0.015 + 8.0 * dq, 0.05 + 12.0 * dq, lap);
      // (the reference streets ink their people and props, not their architecture: creases fade out within a few
      // tens of metres, silhouettes by ~200 m, so the city reads as clean painted planes)
      float e = clamp(max(sil * (1.0 - smoothstep(25.0, 200.0, z0)), crease * (1.0 - smoothstep(12.0, 60.0, z0))), 0.0, 1.0);
      bool sky = z0 > uFar * 0.5;
      if (sky) e = 0.0;                     // never on the sky
      if (c.a > 1.2 && c.a < 1.8) e *= 0.22; // (leaves, shading/props.js: a hint of a line, or a crown is a scribble)
      vec3 col = c.rgb;
      // contact shade: for a few directions, how far the depth rises above this pixel's tangent plane nearby
      if (uAO > 0.0 && !sky && z0 < 120.0) {
        vec3 P = vpos(vUv, z0);
        vec3 N = normalize(cross(vpos(vUv + vec2(px.x, 0.0), zr) - vpos(vUv - vec2(px.x, 0.0), zl), vpos(vUv + vec2(0.0, px.y), zu) - vpos(vUv - vec2(0.0, px.y), zd)));
        float R = 1.1; // metres
        float rpx = clamp(R * uProj.y * 0.5 * uRes.y / z0, 3.0, 48.0);
        float ang = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * 6.2832;
        float occ = 0.0;
        for (int i = 0; i < 8; i++) {
          float a = ang + float(i) * 2.3998; // golden angle: an even spread
          float rr = rpx * (0.3 + 0.7 * fract(float(i) * 0.618 + 0.13));
          vec2 suv = vUv + vec2(cos(a), sin(a)) * rr / uRes;
          vec3 v = vpos(suv, lz(suv)) - P;
          float L = length(v);
          occ += max(0.0, dot(N, v) / max(L, 1e-3) - 0.15) * (1.0 - smoothstep(R * 0.6, R * 1.6, L));
        }
        occ = clamp(occ / 8.0 * 2.4, 0.0, 1.0) * uAO * (1.0 - smoothstep(60.0, 120.0, z0));
        col *= mix(vec3(1.0), vec3(0.62, 0.6, 0.74), occ);
      }
      float hard = clamp(c.a - 2.0, 0.0, 1.0), wetK = uWet * smoothstep(0.25, 0.45, uWet); // (a dry night's faint sheen isn't worth the march)
      if (wetK > 0.0 && hard > 0.05 && z0 < 90.0) {
        vec3 P = vpos(vUv, z0);
        vec3 N = normalize(cross(vpos(vUv + vec2(px.x, 0.0), zr) - vpos(vUv - vec2(px.x, 0.0), zl), vpos(vUv + vec2(0.0, px.y), zu) - vpos(vUv - vec2(0.0, px.y), zd)));
        vec3 up = vec3(uV2W[0].y, uV2W[1].y, uV2W[2].y); // the world's up, seen from the camera
        // (streets climb: anything within ~12 degrees of level counts, and mirrors about its own slope)
        float level = smoothstep(0.93, 0.985, dot(N, up)) * (1.0 - smoothstep(55.0, 90.0, z0));
        if (level > 0.01) {
          vec2 w = (uV2W * vec4(P, 1.0)).xz;
          float pud = smoothstep(0.7 - 0.12 * uWet, 0.75 - 0.1 * uWet, vn(w * 0.16) * 0.65 + vn(w * 0.6) * 0.35) * smoothstep(0.25, 0.6, uWet) * smoothstep(0.3, 1.0, hard); // (the road shader's puddles; paving drains, and keeps its joints)
          float cosV = max(dot(-normalize(P), up), 0.0);
          float k = level * wetK * hard * mix(0.08 + 0.34 * pow(1.0 - cosV, 3.0), 0.3 + 0.6 * pow(1.0 - cosV, 2.0), pud);
          // (about its own slope only where it really climbs: a flat street is draped in triangles a degree or so apart,
          // and each mirrored its own piece of the city, cut off along its edges)
          vec4 m = mirror(P, normalize(mix(up, N, 0.5 * smoothstep(0.035, 0.09, length(cross(N, up))))), mix(0.34, 0.03, pud));
          col = mix(col, m.rgb, k * m.a);
        }
      }
      // the line: a mild tinted ink that only ever darkens (lighter on dark surfaces, so night isn't a wireframe)
      float lum = dot(col, vec3(0.3, 0.59, 0.11));
      vec3 ink = min(col * 0.32 + uInk * 0.5 * min(1.0, lum * 2.5), col * 0.8);
      e *= 0.72;
      gl_FragColor = vec4(mix(c.rgb, col, uAmt), c.a);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, ink, e * uAmt);
    }`,
};

// THE STREET GRADE: a soft city base with vivid accents (signs, paint, clothes), lavender shadows, warm sunny mids and
// highlights, a gentle S-curve
// and a soft vignette, in display colour after tone mapping.
// Every city has a key of its own (streetSky.js KEYS): its shadows and lights lean its way, and of all the colours in the
// street two are let through at full voice while the rest step back a little. gradeKey hands the view's look over.
const _w = new THREE.Vector3(1, 1, 1).normalize();
export function gradeKey(u, { key, night = 0 }) {
  const mix = (v, a, b) => v.set(a[0] + (b[0] - a[0]) * night, a[1] + (b[1] - a[1]) * night, a[2] + (b[2] - a[2]) * night);
  mix(u.uSh.value, key.sh, key.shN); mix(u.uHi.value, key.hi, key.hiN);
  // (a hue as a direction round the grey axis, whatever its strength or lightness)
  for (const [v, a] of [[u.uA1.value, key.a1], [u.uA2.value, key.a2]]) { v.fromArray(a); v.addScaledVector(_w, -v.dot(_w)).normalize(); }
  u.uInkC.value.set(0.055 - 0.015 * night, 0.05 + 0.002 * night, 0.09); // (bluer after dark)
  u.uQuiet.value = key.quiet; u.uInk.value = 0.45 + 0.75 * night;
}
export const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uAmt: { value: 0 },
    uAspect: { value: 1 },
    uFilter: { value: 0 }, // photo mode: 0 ZZZ, 1 manga, 2 film, 3 neon, 4 noir, 5 off
    uVig: { value: 1 },
    uWarm: { value: 1 }, // the warm push in mids and highlights (golden hour more, overcast and night less)
    uSh: { value: new THREE.Vector3(-0.012, 0.008, 0.03) }, uHi: { value: new THREE.Vector3() }, // what the place adds to shadows and highlights
    uA1: { value: new THREE.Vector3(1, 0, 0) }, uA2: { value: new THREE.Vector3(1, 0, 0) }, uQuiet: { value: 0 }, uInk: { value: 0 }, uInkC: { value: new THREE.Vector3(0.055, 0.05, 0.09) }, // the two hues it lets sing, and how far the rest step back
  },
  vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uAmt, uAspect, uFilter, uVig, uWarm, uQuiet, uInk; uniform vec3 uSh, uHi, uA1, uA2, uInkC; varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      if (uAmt <= 0.0 || uFilter > 4.5) { gl_FragColor = c; return; }
      vec3 g = c.rgb;
      float l = dot(g, vec3(0.299, 0.587, 0.114));
      // vibrance, not saturation: the city's greys stay muted and cool while signs, paint and clothes pop
      float mx = max(g.r, max(g.g, g.b)), mn = min(g.r, min(g.g, g.b)), sat = (mx - mn) / max(mx, 1e-3);
      g = mix(vec3(l), g, 1.0 + 0.32 * smoothstep(0.12, 0.6, sat) * (1.0 - 0.6 * smoothstep(0.6, 0.9, sat)) - 0.04 * (1.0 - smoothstep(0.05, 0.2, sat)));
      vec3 ch = g - dot(g, vec3(1.0 / 3.0)); ch /= max(length(ch), 0.02);
      float sing = max(smoothstep(0.72, 0.94, dot(ch, uA1)), smoothstep(0.72, 0.94, dot(ch, uA2)));
      g = mix(vec3(l), g, 1.0 + 0.1 * sing * smoothstep(0.25, 0.5, sat) - uQuiet * (1.0 - sing));
      g = mix(g, g * g * (3.0 - 2.0 * g), 0.35);                   // a gentle S-curve: shade stays soft
      float sh = 1.0 - smoothstep(0.0, 0.55, l), hi = smoothstep(0.55, 1.0, l), mid = 1.0 - abs(l - 0.5) * 2.0;
      // the place's own shadows and lights, under sunny warm mids and highlights (the late-afternoon light of the street references)
      // (nothing in a printed picture is blacker than its ink: the darks rest on a deep tone of the same key)
      g += (uInkC + uSh * 0.8) * uInk * (1.0 - g);
      g += uSh * sh + uHi * hi + (vec3(0.03, 0.014, -0.012) * mid + vec3(0.045, 0.022, -0.035) * hi) * uWarm;
      vec2 q = (vUv - 0.5) * vec2(uAspect, 1.0);
      g *= 1.0 - 0.16 * uVig * smoothstep(0.45, 1.1, length(q));  // a light vignette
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
