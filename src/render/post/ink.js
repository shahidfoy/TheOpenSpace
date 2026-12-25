import * as THREE from 'three';
import { Pass } from 'three/addons/postprocessing/Pass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

// THE SCENE, drawn into a target of its own. Only this one is multisampled and only this one has a depth buffer: the
// passes after it read it, and work in plain buffers. (They used to share the composer's pair: on ULTRA every full-screen
// pass was then multisampled and resolved as well, depth and all, and the ink pass had to take care which of the two
// depths was this frame's. Reading the one it draws into blacks the screen.)
export class ScenePass extends Pass {
  constructor(samples) {
    super();
    this.needsSwap = false;
    this.scene = this.camera = null;
    this.rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples });
    this.rt.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
  }
  setSize(w, h) { this.rt.setSize(w, h); }
  render(renderer) {
    // The frame's alpha says what a surface is (ink.js below): 1 anything, 1.5 leaves, 2 to 3 wet ground. A glow laid over
    // it adds its light, but by three's rule its alpha too, and then a shoe or a wheel in a pool of lamplight counted as
    // leaves, and in two pools as wet ground. While the scene is drawn, glows leave the alpha as they found it.
    const gl = renderer.getContext(), was = gl.blendFuncSeparate;
    gl.blendFuncSeparate = (a, b, c, d) => was.call(gl, a, b, ...(b === gl.ONE ? [gl.ZERO, gl.ONE] : [c, d]));
    try {
      renderer.setRenderTarget(this.rt);
      renderer.clear();
      renderer.render(this.scene, this.camera);
    } finally { delete gl.blendFuncSeparate; }
  }
  dispose() { this.rt.depthTexture.dispose(); this.rt.dispose(); }
}

// LIGHT THAT LIES ON THE GROUND ONLY. A pool of lamplight is a flat glow a hand's breadth over the road, and one laid over
// the whole Scramble hangs higher still where the street dips: everything it passes in front of, shoes, shins and
// wheels, was washed out in the ground's own colour. The ground says it is ground (its alpha is near 3, everyone else's is
// 1), so a glow marked here is multiplied by that alpha as it is laid on: the road takes it whole, a shoe a third.
export function groundGlow(m) {
  const k = { value: 1 };
  Object.assign(m, { blending: THREE.CustomBlending, premultipliedAlpha: true, blendSrc: THREE.DstAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  m.onBeforeCompile = (sh) => { sh.uniforms.uGround = k; sh.fragmentShader = `uniform float uGround;\n${sh.fragmentShader}`.replace('#include <premultiplied_alpha_fragment>', '#include <premultiplied_alpha_fragment>\n  gl_FragColor.rgb *= uGround;'); };
  m.customProgramCacheKey = () => 'ground-glow';
  m.onBeforeRender = (r) => { k.value = r.getRenderTarget() ? 1 / 2.8 : 1; }; // (LOW draws straight to the screen, which has no alpha: there it is a plain glow)
  return m;
}

// INK OUTLINES for Earth's streets, the hand-drawn edge of a modern anime action game: dark lines along every
// silhouette and crease, found in the depth buffer. 1 / depth is linear across any flat surface in screen space,
// so its Laplacian is zero on walls, roads and roofs and spikes only where a surface ends or folds. The line is
// heaviest close up and thins away into the haze, and it only ever darkens (at night a tinted line would glow).
// The same pass lays on the CONTACT SHADE (uAO > 0, contact.js): a soft violet darkening where the street meets a wall,
// under kerbs, cars and props, in window reveals. Runs on the HDR scene, before bloom.
// And WET GROUND (uWet > 0): the picture itself mirrored in level ground, so the real windows, signs and lamps down the
// street stand in the wet paving: clear in the puddles, drawn out into soft streaks on the damp ground between. contact.js
// finds the place each point mirrors. Only ground that asks for it does this: roads and paving write their alpha
// as 2 to 3 (3 the hardest, smoothest); grass, sand, roofs, floors indoors and water stay at 1.
// It ends by CLEANING the frame before bloom can blur a bad pixel into a large black block: some GPU drivers (Direct3D
// via ANGLE) produce NaN where others don't. This part runs everywhere, in space and aboard too.
export const InkShader = {
  uniforms: {
    tDiffuse: { value: null },
    tDepth: { value: null },
    tShade: { value: null }, tMirror: { value: null }, tSoft: { value: null },
    uRes: { value: new THREE.Vector2(1, 1) },
    uNear: { value: 0.1 },
    uFar: { value: 1000 },
    uAmt: { value: 0 },
    uInk: { value: new THREE.Color(0.11, 0.08, 0.2) }, // navy-violet, never black
    uAO: { value: 0 },
    uProj: { value: new THREE.Vector2(1, 1) }, // projectionMatrix [0][0], [1][1]
    uWet: { value: 0 },
    uHaze: { value: new THREE.Color(0, 0, 0) }, // what wet ground shows where the picture has nothing for it: the air down the street
    uV2W: { value: new THREE.Matrix4() }, // camera.matrixWorld: puddles lie still in the world
    uDq: { value: 1 / 65536 }, // the depth buffer's step: creases finer than its noise aren't inked
    // uPeak: the brightest a light may be before the bloom sees it. A headlight is many times white, and down in the streets
    // at night its halo swallowed the whole car: there it is held down (the lamp stays white, the cloud round it goes)
    uPeak: { value: 64 },
  },
  vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse, tDepth, tShade, tMirror, tSoft; uniform vec2 uRes; uniform float uNear, uFar, uAmt, uAO, uPeak; uniform vec3 uInk, uHaze; uniform vec2 uProj; uniform float uDq; uniform float uWet; uniform mat4 uV2W;
    varying vec2 vUv;
    float lz(vec2 uv) { float z = texture2D(tDepth, uv).x * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
    vec3 vpos(vec2 uv, float z) { return vec3((uv * 2.0 - 1.0) / uProj * z, -z); }
    float hh(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
    float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hh(i), hh(i + vec2(1, 0)), f.x), mix(hh(i + vec2(0, 1)), hh(i + vec2(1, 1)), f.x), f.y); }
    // isnan() can be optimised away by some drivers, so also test the value against itself and a range
    bool bad(float x) { return isnan(x) || isinf(x) || !(x == x) || !(abs(x) < 1e6); }
    vec4 clean(vec3 c) {
      if (bad(c.r) || bad(c.g) || bad(c.b)) c = vec3(0.0);
      c = clamp(c, 0.0, 64.0);
      return vec4(c * min(1.0, uPeak / max(max(c.r, max(c.g, c.b)), 1e-3)), 1.0);
    }
    // the contact shade at this pixel: the four small pixels round it, each as far as it lies on the same surface
    float shadeAt(float w0) {
      ivec2 p = ivec2(gl_FragCoord.xy), q = p / 2, hi = textureSize(tShade, 0) - 1; vec2 f = vec2(p & 1) * 0.5;
      float s = 0.0, wt = 1e-4;
      for (int i = 0; i < 4; i++) {
        ivec2 o = ivec2(i & 1, i >> 1);
        vec2 g = texelFetch(tShade, min(q + o, hi), 0).xy, b = mix(1.0 - f, f, vec2(o));
        float w = (b.x * b.y + 0.002) * max(0.002, 1.0 - abs(g.y - w0) / (w0 * 0.08));
        s += g.x * w; wt += w;
      }
      return s / wt;
    }
    // what the wet ground here mirrors: rgb, and how sure it is in alpha
    vec4 mirrored(float rough) {
      ivec2 p = ivec2(gl_FragCoord.xy), q = p / 2, hi = textureSize(tMirror, 0) - 1; vec2 f = vec2(p & 1) * 0.5;
      // the four small pixels round this one: how sure together, and the place from those that met the same thing
      vec4 n = vec4(0.0); vec2 at = vec2(0.0); float sure = 0.0, wt = 0.0, best = 0.0; vec4 T[4]; float B[4];
      for (int i = 0; i < 4; i++) {
        ivec2 o = ivec2(i & 1, i >> 1); vec2 b = mix(1.0 - f, f, vec2(o));
        T[i] = texelFetch(tMirror, min(q + o, hi), 0); B[i] = b.x * b.y + 1e-3;
        sure += T[i].z * B[i]; wt += B[i];
        if (T[i].z * B[i] > best) { best = T[i].z * B[i]; n = T[i]; }
      }
      sure /= wt; if (sure < 0.004) return vec4(0.0);
      float ws = 0.0;
      for (int i = 0; i < 4; i++) { float w = B[i] * T[i].z * step(length(T[i].xy - n.xy), 0.02); at += T[i].xy * w; ws += w; }
      vec2 uv = vUv + at / max(ws, 1e-4);
      // damp ground draws its lights out up and down (the small, smeared picture, read over a stretch); a puddle is a mirror
      vec3 s = vec3(0.0); float sw = 0.0;
      if (rough < 0.9) s = min(textureLod(tDiffuse, uv, 0.0).rgb, vec3(1.2));
      if (rough > 0.1) {
        vec3 d = vec3(0.0);
        for (int k = -2; k <= 2; k++) { float g = exp(-float(k * k) * 0.3); d += g * textureLod(tSoft, uv + vec2(0.0, float(k) * 0.03), 0.0).rgb; sw += g; }
        s = mix(s, d / sw, smoothstep(0.1, 0.9, rough));
      }
      return vec4(s, sure);
    }
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      if (uAmt <= 0.0) { gl_FragColor = clean(c.rgb); return; }
      float z0 = lz(vUv);
      bool sky = z0 > uFar * 0.5;
      vec3 col = c.rgb;
      // a little thicker up close, as if inked at a fixed brush size on a nearer subject
      float th = mix(0.85, 1.35, 1.0 - smoothstep(2.0, 14.0, z0));
      vec2 px = th / uRes;
      float zl = lz(vUv - vec2(px.x, 0.0)), zr = lz(vUv + vec2(px.x, 0.0)), zd = lz(vUv - vec2(0.0, px.y)), zu = lz(vUv + vec2(0.0, px.y));
      float w0 = 1.0 / z0, e = 0.0;
      if (!sky && z0 < 200.0) { // (never on the sky)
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
        // tens of metres, silhouettes by ~150 m, so the city reads as clean painted planes)
        e = clamp(max(sil * (1.0 - smoothstep(20.0, 150.0, z0)), crease * mix(1.0, 0.6, smoothstep(4.0, 10.0, z0)) * (1.0 - smoothstep(10.0, 36.0, z0))), 0.0, 1.0);
        if (c.a > 1.2 && c.a < 1.8) e *= 0.22; // (leaves, shading/props.js: a hint of a line, or a crown is a scribble)
      }
      if (uAO > 0.0 && !sky && z0 < 120.0) {
        // (where a lamp or the sun lies strongly on it, light wins)
        float occ = shadeAt(w0) * uAO * (1.0 - 0.5 * smoothstep(0.5, 1.4, dot(col, vec3(0.3, 0.59, 0.11))));
        col *= mix(vec3(1.0), vec3(0.4, 0.37, 0.56), occ);
      }
      float hard = clamp(c.a - 2.0, 0.0, 1.0), wetK = uWet * smoothstep(0.25, 0.45, uWet); // (a dry night's faint sheen isn't worth the march)
      if (wetK > 0.0 && hard > 0.05 && z0 < 90.0) {
        float level = texelFetch(tMirror, min(ivec2(gl_FragCoord.xy) / 2, textureSize(tMirror, 0) - 1), 0).w * (1.0 - smoothstep(55.0, 90.0, z0));
        if (level > 0.01) {
          vec3 P = vpos(vUv, z0), up = vec3(uV2W[0].y, uV2W[1].y, uV2W[2].y); // the world's up, seen from the camera
          vec2 w = (uV2W * vec4(P, 1.0)).xz;
          float pud = smoothstep(0.7 - 0.12 * uWet, 0.75 - 0.1 * uWet, vn(w * 0.16) * 0.65 + vn(w * 0.6) * 0.35) * smoothstep(0.25, 0.6, uWet) * smoothstep(0.3, 1.0, hard); // (the road shader's puddles; paving drains, and keeps its joints)
          float cosV = max(dot(-normalize(P), up), 0.0);
          float k = level * wetK * hard * mix(0.08 + 0.34 * pow(1.0 - cosV, 3.0), 0.3 + 0.6 * pow(1.0 - cosV, 2.0), pud);
          vec4 m = mirrored(1.0 - pud);
          // (where the picture has nothing to give, the ground shows the air down the street: the shine goes on, and no
          // reflection ends in dry asphalt)
          col = mix(col, mix(uHaze, m.rgb, m.a), k * max(m.a, 0.2 * smoothstep(0.35, 0.8, uWet)));
          e *= 1.0 - 0.7 * pud * k; // (and no line is drawn on a mirror)
        }
      }
      // the line: a mild tinted ink that only ever darkens (lighter on dark surfaces, so night isn't a wireframe)
      float lum = dot(col, vec3(0.3, 0.59, 0.11));
      vec3 ink = min(col * 0.32 + uInk * 0.5 * min(1.0, lum * 2.5), col * 0.8);
      gl_FragColor = clean(mix(mix(c.rgb, col, uAmt), ink, e * 0.72 * uAmt));
    }`,
};

export class InkPass extends ShaderPass {
  constructor(src, shade, mirror) {
    super(InkShader);
    this.src = src;
    this.uniforms.tDepth.value = src.depthTexture;
    this.uniforms.tShade.value = shade?.rt.texture ?? null; this.uniforms.tMirror.value = mirror?.rt.texture ?? null; this.uniforms.tSoft.value = mirror?.soft.texture ?? null;
  }
  setSize(w, h) { this.uniforms.uRes.value.set(w, h); }
  render(renderer, write) { super.render(renderer, write, this.src); } // (it reads the scene's own target, not the composer's)
}
