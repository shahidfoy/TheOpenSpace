import * as THREE from 'three';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
export { ScenePass, InkPass } from './post/ink.js';
export { ContactPass, MirrorPass } from './post/contact.js';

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
    uGrain: { value: 0 }, uTime: { value: 0 }, // a breath of grain, so a night sky doesn't band (the streets go without the lens pass)
    uWarm: { value: 1 }, // the warm push in mids and highlights (golden hour more, overcast and night less)
    uSh: { value: new THREE.Vector3(-0.012, 0.008, 0.03) }, uHi: { value: new THREE.Vector3() }, // what the place adds to shadows and highlights
    uA1: { value: new THREE.Vector3(1, 0, 0) }, uA2: { value: new THREE.Vector3(1, 0, 0) }, uQuiet: { value: 0 }, uInk: { value: 0 }, uInkC: { value: new THREE.Vector3(0.055, 0.05, 0.09) }, // the two hues it lets sing, and how far the rest step back
  },
  fragmentShader: /* glsl */ `
    uniform float uAmt, uAspect, uFilter, uVig, uWarm, uQuiet, uInk, uGrain, uTime; uniform vec3 uSh, uHi, uA1, uA2, uInkC;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    vec4 graded(vec4 c) {
      if (uAmt <= 0.0 || uFilter > 4.5) return c;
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
      return vec4(mix(c.rgb, clamp(g, 0.0, 1.0), uAmt), c.a);
    }`,
};
// Tone mapping, the display's colour space and the grade, in one pass over the screen instead of two: three's own output
// pass (it follows the renderer's tone mapping by itself) with the grade as its last step.
export class GradePass extends OutputPass {
  constructor() {
    super();
    const m = this.material, own = THREE.UniformsUtils.clone(GradeShader.uniforms);
    delete own.tDiffuse;
    Object.assign(this.uniforms, own); // (the material holds this same object)
    const end = m.fragmentShader.lastIndexOf('}');
    m.fragmentShader = `${m.fragmentShader.slice(0, end)}
      gl_FragColor = graded(gl_FragColor);
      gl_FragColor.rgb += (hash(vUv * 1000.0 + uTime) - 0.5) * uGrain;
    }`.replace('void main()', () => `${GradeShader.fragmentShader}\nvoid main()`);
  }
}
