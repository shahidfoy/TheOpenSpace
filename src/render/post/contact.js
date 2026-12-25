import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// WHAT THE STREET'S DEPTH TELLS US, worked out on a quarter of the pixels and joined up again in the ink pass (ink.js),
// which knows from the depth where an edge runs. Two passes, each looking only at the scene's own depth:
//  - CONTACT SHADE: how closed in a point is, over half a metre (a kerb, a sill, a shoe on the paving) and over three
//    (the foot of a wall, the ground under a car). Every point looks a different way in a pattern of four by four, and one
//    blur of four by four that keeps to its own surface takes that pattern out again: no grain, nothing that crawls;
//  - THE WET GROUND'S MIRROR: where on the screen each point of level, wet ground finds what it mirrors. It keeps the
//    place, not the colour, so the ink pass still reads the picture itself at full sharpness.
const VERT = /* glsl */ `void main() { gl_Position = vec4(position.xy, 1.0, 1.0); }`;
const DEPTH = /* glsl */ `
  uniform sampler2D tDepth; uniform vec2 uRes, uProj; uniform float uNear, uFar;
  // (each of these pixels stands for the lower left one of four)
  float lzAt(ivec2 p) { float z = texelFetch(tDepth, clamp(p, ivec2(0), ivec2(uRes) - 1), 0).x * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
  vec3 vpos(vec2 uv, float z) { return vec3((uv * 2.0 - 1.0) / uProj * z, -z); }
  vec3 at(ivec2 p) { return vpos((vec2(p) + 0.5) / uRes, lzAt(p)); }
  // the way a surface faces, taken from whichever neighbour lies on it (across an edge the other one doesn't)
  vec3 facing(ivec2 p, vec3 P) {
    vec3 l = P - at(p - ivec2(1, 0)), r = at(p + ivec2(1, 0)) - P, d = P - at(p - ivec2(0, 1)), u = at(p + ivec2(0, 1)) - P;
    return normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(d.z) < abs(u.z) ? d : u));
  }
`;
const SHADE = /* glsl */ `
  ${DEPTH}
  uniform float uOn; uniform int uTaps;
  void main() {
    ivec2 h = ivec2(gl_FragCoord.xy), p = h * 2;
    float z = lzAt(p);
    if (z > 120.0) { gl_FragColor = vec4(0.0, 1.0 / z, 0.0, 1.0); return; }
    vec3 P = vpos((vec2(p) + 0.5) / uRes, z), N = facing(p, P);
    int k = (h.x & 3) * 4 + (h.y & 3);
    float ang = float((k * 7) & 15) / 16.0 * 6.2832, m = uProj.y * 0.5 * uRes.y / z; // (m: pixels in a metre here)
    float a = 0.0, b = 0.0;
    for (int i = 0; i < 12; i++) {
      if (i >= uTaps) break;
      bool wide = (i & 1) == 1;
      float R = wide ? 3.0 : 0.5, f = (float(i / 2) + 0.5 + float(k) / 16.0) / (float(uTaps / 2) + 0.5), t = ang + float(i) * 2.39996;
      float rp = clamp(R * m, 2.5, wide ? 110.0 : 70.0);
      vec3 v = at(p + ivec2(vec2(cos(t), sin(t)) * rp * (0.12 + 0.88 * f * f))) - P;
      float L = length(v), o = max(0.0, dot(N, v) / max(L, 1e-3) - (wide ? 0.12 : 0.16) - 0.0012 * z) * (1.0 - smoothstep(R * 0.45, R * 1.25, L));
      if (wide) b += o; else a += o;
    }
    float n = float(uTaps / 2);
    float occ = 1.0 - (1.0 - min(a / n * 1.9, 0.85)) * (1.0 - min(b / n * 1.5, 0.7));
    gl_FragColor = vec4(occ * uOn * (1.0 - smoothstep(60.0, 120.0, z)), 1.0 / z, 0.0, 1.0);
  }`;
// 1 / depth runs straight across any flat surface on the screen: its slope here says what it should be over there, so a
// road seen at a graze is still one surface
const BLUR = /* glsl */ `
  uniform sampler2D tShade; uniform vec2 uHalf;
  vec2 g(ivec2 p) { return texelFetch(tShade, clamp(p, ivec2(0), ivec2(uHalf) - 1), 0).xy; }
  void main() {
    ivec2 p = ivec2(gl_FragCoord.xy); vec2 c = g(p);
    float l = c.y - g(p - ivec2(1, 0)).y, r = g(p + ivec2(1, 0)).y - c.y, d = c.y - g(p - ivec2(0, 1)).y, u = g(p + ivec2(0, 1)).y - c.y;
    vec2 s = vec2(abs(l) < abs(r) ? l : r, abs(d) < abs(u) ? d : u);
    float sum = c.x, wt = 1.0;
    for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) {
      if (x == 0 && y == 0) continue;
      vec2 q = g(p + ivec2(x, y));
      float w = max(0.0, 1.0 - abs(q.y - c.y - dot(s, vec2(x, y))) / (c.y * 0.05));
      sum += q.x * w; wt += w;
    }
    gl_FragColor = vec4(sum / wt, c.y, 0.0, 1.0);
  }`;
const MIRROR = /* glsl */ `
  ${DEPTH}
  uniform sampler2D tScene; uniform mat4 uV2W; uniform int uSteps;
  void main() {
    ivec2 h = ivec2(gl_FragCoord.xy), p = h * 2;
    gl_FragColor = vec4(0.0);
    float z = lzAt(p);
    if (z > 90.0 || texelFetch(tScene, p, 0).a < 2.05) return; // (only the ground that asks for it: see ink.js)
    vec2 uv0 = (vec2(p) + 0.5) / uRes;
    vec3 P = vpos(uv0, z), N = facing(p, P), up = vec3(uV2W[0].y, uV2W[1].y, uV2W[2].y); // the world's up, seen from the camera
    // (streets climb: anything within ~12 degrees of level counts, and mirrors about its own slope. But only where it
    // really climbs: a flat street is draped in triangles a degree or so apart, and each would mirror its own piece of the
    // city, cut off along its edges)
    float level = smoothstep(0.93, 0.985, dot(N, up));
    if (level < 0.01) return;
    vec3 R = reflect(normalize(P), normalize(mix(up, N, 0.5 * smoothstep(0.035, 0.09, length(cross(N, up))))));
    float t = 0.25, last = 0.0;
    for (int i = 0; i < 24; i++) {
      if (i >= uSteps) break;
      vec3 q = P + R * t;
      if (q.z > -uNear) break;
      vec2 uv = q.xy * uProj / -q.z * 0.5 + 0.5;
      if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) break;
      float d = -q.z - lzAt(ivec2(uv * uRes)), len = t - last;
      if (d > 0.0 && d < 0.4 + len * 1.6) {
        float a = last, b = t;
        for (int k = 0; k < 5; k++) { // close in on where the ray went behind something
          float m = (a + b) * 0.5; vec3 w = P + R * m;
          uv = w.xy * uProj / -w.z * 0.5 + 0.5;
          if (-w.z - lzAt(ivec2(uv * uRes)) > 0.0) b = m; else a = m;
        }
        // (what it can't see it can't mirror: near the edge of the picture it lets go over a good stretch, so no reflection
        // ends along a line)
        vec2 e = smoothstep(vec2(0.0), vec2(0.1, 0.05), uv) * smoothstep(vec2(0.0), vec2(0.1, 0.2), 1.0 - uv);
        gl_FragColor = vec4(uv - uv0, e.x * e.y * (1.0 - smoothstep(0.75, 1.0, float(i) / float(uSteps))) * level, 1.0);
        return;
      }
      last = t; t = t * 1.32 + 0.12;
    }
    gl_FragColor = vec4(0.0, 0.0, 0.0, level); // (level, but it met nothing)
  }`;

// the picture drawn out up and down, small: what damp ground shows of it. (Smeared here once and read soft, it needs no
// scatter of samples in the ink pass, which stood on the road as a fine weave.) The brightest is held back, or one hot
// pixel sparkles
const SMEAR = /* glsl */ `
  uniform sampler2D tScene; uniform vec2 uRes;
  void main() {
    vec2 uv = gl_FragCoord.xy * 4.0 / uRes; vec3 s = vec3(0.0); float wt = 0.0;
    for (int k = -4; k <= 4; k++) {
      float g = exp(-float(k * k) * 0.09);
      vec2 o = vec2(float(k & 1) * 5.0 - 2.5, float(k) * 0.0085 * uRes.y) + vec2(0.5);
      s += g * min(texture2D(tScene, uv + o / uRes).rgb, vec3(1.2)); wt += g;
    }
    gl_FragColor = vec4(s / wt, 1.0);
  }`;

class HalfPass extends Pass {
  constructor(src, uniforms) {
    super();
    this.needsSwap = false; // (these write their own small picture: the frame goes by untouched)
    this.src = src; // the scene's target (ink.js ScenePass)
    this.quad = new FullScreenQuad(null);
    this.shared = { tDepth: { value: src.depthTexture }, uRes: { value: new THREE.Vector2(1, 1) }, uProj: { value: new THREE.Vector2(1, 1) }, uNear: { value: 0.1 }, uFar: { value: 1000 } };
    this.uniforms = { ...this.shared, ...uniforms };
    this.rt = this.target();
  }
  target() { return new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); }
  mat(name, fragmentShader, uniforms = this.uniforms) { return new THREE.ShaderMaterial({ name, uniforms, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false, blending: THREE.NoBlending }); }
  camera(cam) { const u = this.uniforms, e = cam.projectionMatrix.elements; u.uProj.value.set(e[0], e[5]); u.uNear.value = cam.near; u.uFar.value = cam.far; }
  setSize(w, h) { this.uniforms.uRes.value.set(w, h); this.rt.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); }
  draw(renderer, mat, rt) { this.quad.material = mat; renderer.setRenderTarget(rt); this.quad.render(renderer); }
  dispose() { this.rt.dispose(); this.quad.dispose(); }
}

export class ContactPass extends HalfPass {
  constructor(src) {
    super(src, { uOn: { value: 0 }, uTaps: { value: 12 } });
    this.raw = this.target();
    this.shade = this.mat('contact-shade', SHADE);
    this.blur = this.mat('contact-blur', BLUR, { tShade: { value: this.raw.texture }, uHalf: { value: new THREE.Vector2(1, 1) } });
  }
  setSize(w, h) { super.setSize(w, h); this.raw.setSize(this.rt.width, this.rt.height); this.blur.uniforms.uHalf.value.set(this.rt.width, this.rt.height); }
  render(renderer) { this.draw(renderer, this.shade, this.raw); this.draw(renderer, this.blur, this.rt); }
  dispose() { super.dispose(); this.raw.dispose(); this.shade.dispose(); this.blur.dispose(); }
}

export class MirrorPass extends HalfPass {
  constructor(src) {
    super(src, { tScene: { value: src.texture }, uV2W: { value: new THREE.Matrix4() }, uSteps: { value: 20 } });
    this.march = this.mat('wet-mirror', MIRROR);
    this.soft = this.target(); this.soft.texture.minFilter = this.soft.texture.magFilter = THREE.LinearFilter;
    this.smear = this.mat('wet-smear', SMEAR);
  }
  setSize(w, h) { super.setSize(w, h); this.soft.setSize(Math.ceil(w / 4), Math.ceil(h / 4)); }
  render(renderer) { this.draw(renderer, this.march, this.rt); this.draw(renderer, this.smear, this.soft); }
  dispose() { super.dispose(); this.march.dispose(); this.soft.dispose(); this.smear.dispose(); }
}
