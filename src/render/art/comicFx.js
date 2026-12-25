import * as THREE from 'three';
import { PAL, JP_FONT, rng } from './punkArt.js';

// THE MARKS A BLOW LEAVES, printed in the game's own three inks (burnt orange, ink, paper) and ranked, so you know from
// the shape alone how hard it landed:
//   light     a slash under a metre and four shards. No word: a page where every jab shouts says nothing
//   heavy     a two metre crescent and ten shards
//   wedge     a launcher or a counter: a wedge driven through, the ground cracks, and one word
//   ko        the last word: a six metre tear standing BEHIND the fighters, dark inside, so they are cut out against it, and
//             a big word
// Every mark has three values: a small paper core, an orange body, an ink edge that sits a little out of register, like
// cheap print. They tear open in two frames and are eaten away from the tail; nothing glows, nothing fills the screen.
// The shapes are drawn in the shader, so they stay sharp at any size; a few quads in a pool.
//
//   const fx = new ComicFx(group); fx.hit(pos, 'heavy', camera, { along, tint, ground }); fx.update(dt)

const COL = { paper: new THREE.Color(0.86, 0.82, 0.73), orange: new THREE.Color(PAL.orange), ink: new THREE.Color(PAL.ink), pale: new THREE.Color('#7fd4ff') };
const RANK = {
  //      kind, metres across, life, shards, word height, behind the body (m; under nought: just in front of the one hit, and
  //      so still behind you, whose back is to the camera)
  light: { kind: 0, size: 1.0, life: 0.17, shards: 4, back: -0.25 },
  heavy: { kind: 1, size: 2.1, life: 0.26, shards: 10, back: -0.3 },
  wedge: { kind: 2, size: 2.7, life: 0.34, shards: 12, word: 0.78, back: 0.35, crack: 2.6 },
  ko: { kind: 3, size: 6.2, life: 0.62, shards: 22, word: 1.35, back: 0.9, crack: 4.2 },
};
const WORDS = { wedge: ['ズバッ', 'ガッ', 'ドン'], ko: ['ドカーン', 'バキッ'] };
const ALL = [...WORDS.wedge, ...WORDS.ko];

const VERT = 'varying vec2 vP; void main() { vP = position.xy * 2.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const FRAG = /* glsl */ `
varying vec2 vP; uniform float uKind, uT, uSeed; uniform vec3 uPaper, uBody, uInk;
float h1(float n) { return fract(sin(n * 91.17 + uSeed * 17.3) * 43758.5453); }
float n1(float x) { float i = floor(x), f = fract(x); return mix(h1(i), h1(i + 1.0), f); }
// how far inside the shape (over 0: in), 1 at its heart
float shape(vec2 p) {
  if (uKind < 0.5) { // a slash: a lens, a little bent, open from the near end, gone from the same end
    float y = p.y + 0.16 * p.x * p.x - 0.08, w = 0.15 * pow(max(0.0, 1.0 - p.x * p.x), 1.4);
    w *= step(p.x, mix(-1.0, 1.3, min(1.0, uT / 0.22)));
    w -= 0.17 * smoothstep(0.0, 0.5, (uT - 0.35) * 1.9 - (p.x + 1.0) * 0.5 + 0.12 * n1(p.x * 9.0));
    return (w - abs(y)) / 0.15;
  }
  if (uKind < 1.5) { // a crescent, its inner side combed out by the speed
    vec2 q = p + vec2(0.45, 0.0); float r = length(q), a = atan(q.y, q.x), u = a / 1.15;
    float th = 0.52 * pow(max(0.0, 1.0 - u * u), 0.9);
    th *= 0.62 + 0.38 * n1(r * 21.0 + 3.0) ;
    th *= step(u, mix(-1.0, 1.2, min(1.0, uT / 0.2)));
    th *= 1.0 - smoothstep(0.0, 0.6, (uT - 0.3) * 1.9 - (u + 1.0) * 0.45);
    float outer = 1.36 - r, inner = r - (1.36 - th);
    return min(outer * 2.2, inner) / 0.3;
  }
  if (uKind < 2.5) { // a wedge: a point where it went in, ragged where it came out
    float x = (p.x + 1.0) * 0.5, open = min(1.0, uT / 0.14), end = open * (0.72 + 0.28 * n1(p.y / max(x, 0.08) * 7.0));
    float w = 0.02 + 0.42 * x * x;
    w -= 0.5 * smoothstep(0.35, 1.0, uT) * (0.5 + 0.7 * n1(x * 13.0));
    return min((w - abs(p.y)) / 0.2, (end - x) * 5.0);
  }
  // the tear: one long gash down the falling line, ragged lips, sharp at both ends; it snaps open and is pulled shut
  float x = abs(p.x) / (0.5 + 0.5 * min(1.0, uT / 0.07)), s = p.y > 0.0 ? 5.0 : 23.0;
  float w = 0.21 * (1.0 - pow(min(x, 1.0), 1.4)) + (n1(p.x * 8.0 + s) - 0.4) * 0.12 * (1.0 - x) + (n1(p.x * 27.0 + s) - 0.5) * 0.035 * (1.0 - x);
  w = w * (1.0 - smoothstep(0.5, 1.0, uT)) - 0.03 * step(1.0, x);
  return (w - abs(p.y)) / 0.2;
}
void main() {
  float ko = step(2.5, uKind), d = shape(vP), dI = shape(vP + vec2(0.022, -0.026) * (1.0 - 0.45 * ko));
  float w = max(fwidth(d), 0.01), edge = uKind < 0.5 ? 0.62 : uKind < 1.5 ? 0.3 : 0.26;
  float ink = smoothstep(-edge - w, -edge + w, dI), body = smoothstep(-w, w, d);
  float core = smoothstep(0.62 - w, 0.62 + w, d) * (1.0 - smoothstep(0.35, 0.7, uT));
  // (the big one is open: orange lips with a hair of paper, and ink inside, breaking up into dots, so whoever falls in
  // front of it is cut out bright against the dark)
  if (ko > 0.5) {
    vec2 c = fract(mat2(0.8, -0.6, 0.6, 0.8) * vP * 30.0) - 0.5;
    float in_ = smoothstep(0.3 - w, 0.3 + w, d), dots = step(length(c), 0.6 * sqrt(clamp(0.62 - d, 0.0, 0.32)));
    core = smoothstep(0.2 - w, 0.2 + w, d) * (1.0 - in_);
    body *= 1.0 - in_ * (1.0 - dots); ink = max(ink, in_);
  }
  float a = max(ink, body);
  if (a < 0.01) discard;
  vec3 col = mix(mix(uInk, uBody, body), uPaper, core * body);
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}`;
// cracks in the ground: jagged rays, ink, with the heat still in them for a moment
const CRACK = /* glsl */ `
varying vec2 vP; uniform float uT, uSeed; uniform vec3 uBody, uInk;
float h1(float n) { return fract(sin(n * 91.17 + uSeed * 17.3) * 43758.5453); }
float n1(float x) { float i = floor(x), f = fract(x); return mix(h1(i), h1(i + 1.0), f); }
void main() {
  float r = length(vP), a = atan(vP.y, vP.x) / 6.2831853 + 0.5, best = -1.0;
  for (int i = 0; i < 9; i++) {
    float k = float(i), at = (k + 0.15 + 0.7 * h1(k)) / 9.0, len = (0.4 + 0.6 * h1(k + 20.0)) * min(1.0, uT / 0.05);
    float b = a - at + (n1(r * 9.0 + k * 7.0) - 0.5) * 0.045 / max(r, 0.25); b -= floor(b + 0.5);
    best = max(best, 0.05 * (1.0 - r / len) - abs(b) * 6.2831853 * r * 0.9);
  }
  best = max(best, 0.09 - r);
  float w = fwidth(best) + 0.001, m = smoothstep(-w, w, best), hot = smoothstep(0.012, 0.02, best) * (1.0 - smoothstep(0.1, 0.35, uT));
  float al = m * 0.85 * (1.0 - smoothstep(0.6, 1.0, uT));
  if (al < 0.01) discard;
  gl_FragColor = vec4(mix(uInk, uBody, hot), al);
  #include <colorspace_fragment>
}`;

// the words: heavy katakana leaning on the falling line, cut by it, with the orange plate slipped out of register
function wordSheet() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256 * ALL.length;
  const g = c.getContext('2d');
  ALL.forEach((w, i) => {
    const put = (dx, dy, fn) => { g.save(); g.translate(512 + dx, i * 256 + 130 + dy); g.transform(1, -0.07, -0.2126, 1, 0, 0); g.font = `900 176px ${JP_FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'miter'; g.miterLimit = 3; const m = g.measureText(w).width; if (m > 860) g.scale(860 / m, 1); fn(); g.restore(); };
    put(9, 9, () => { g.strokeStyle = g.fillStyle = PAL.ink; g.lineWidth = 34; g.strokeText(w, 0, 0); g.fillText(w, 0, 0); });
    put(-7, -6, () => { g.strokeStyle = PAL.orange; g.lineWidth = 14; g.strokeText(w, 0, 0); });
    put(0, 0, () => { g.fillStyle = PAL.paper; g.fillText(w, 0, 0); });
    // the cut through the lettering
    g.save(); g.globalCompositeOperation = 'source-atop'; g.strokeStyle = PAL.ink; g.lineWidth = 7; g.beginPath(); g.moveTo(90, i * 256 + 178); g.lineTo(940, i * 256 + 92); g.stroke(); g.restore();
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

const SHARDS = 72;
const _v = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), _f = new THREE.Vector3(), _q = new THREE.Quaternion(), _o = new THREE.Object3D(), Z = new THREE.Vector3(0, 0, 1);

export class ComicFx {
  constructor(parent, n = 9) {
    const quad = new THREE.PlaneGeometry(1, 1);
    const mark = (frag) => new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: frag, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uKind: { value: 0 }, uT: { value: 0 }, uSeed: { value: 0 }, uPaper: { value: COL.paper }, uBody: { value: COL.orange }, uInk: { value: COL.ink } },
    });
    const pool = (k, frag, order) => Array.from({ length: k }, () => {
      const m = new THREE.Mesh(quad, mark(frag)); m.visible = false; m.frustumCulled = false; m.renderOrder = order; parent.add(m);
      return { m, t: 0, life: 0 };
    });
    this.marks = pool(n, FRAG, 30);
    this.cracks = pool(3, CRACK, 4);
    for (const c of this.cracks) { c.m.rotation.x = -Math.PI / 2; Object.assign(c.m.material, { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }); }
    this.sheet = null; // (the lettering is drawn when the first word is spoken for)
    this.words = Array.from({ length: 2 }, () => {
      const m = new THREE.Mesh(quad.clone(), new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false }));
      m.visible = false; m.renderOrder = 32; parent.add(m);
      return { m, t: 0, life: 0, p0: new THREE.Vector3(), side: new THREE.Vector3() };
    });
    // the shards: flat chips of paper, ink and orange
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.32, 0, 0.75, 0, 0, -0.28, 0.4, 0], 3));
    this.shards = new THREE.InstancedMesh(tri, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false }), SHARDS);
    this.shards.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(SHARDS * 3), 3);
    _o.scale.setScalar(0); _o.updateMatrix(); for (let i = 0; i < SHARDS; i++) this.shards.setMatrixAt(i, _o.matrix);
    this.shards.frustumCulled = false; this.shards.visible = false; parent.add(this.shards);
    this.chips = Array.from({ length: SHARDS }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, max: 1, s: 0.1, r: 0, w: 0 }));
    this.i = this.ci = this.wi = this.chip = 0; this.R = rng(7);
  }
  warm() { this.sheet ||= wordSheet(); }

  // pos: where it lands (world). along: the way the blade or the blow was going. tint: another body colour (a counter is pale)
  hit(pos, rank, camera, { along = null, ground = null, tint = null, still = false } = {}) {
    const K = RANK[rank], R = this.R, s = this.marks[this.i++ % this.marks.length], u = s.m.material.uniforms;
    camera.matrixWorld.extractBasis(_r, _u, _f);
    // (turned to the camera, its long side along the blow as you see it; a blow straight at you takes a slant of its own)
    let ax = along ? along.dot(_r) : 0, ay = along ? along.dot(_u) : 0;
    let a = Math.hypot(ax, ay) > 0.35 ? Math.atan2(ay, ax) : (R() < 0.5 ? -0.5 : Math.PI + 0.5) + (R() - 0.5) * 0.5;
    if (rank === 'ko') a = Math.PI / 2 + 0.2094; // the falling line, 12 degrees off the vertical
    s.m.quaternion.copy(camera.quaternion).multiply(_q.setFromAxisAngle(Z, a));
    s.m.position.copy(pos);
    if (K.back) s.m.position.addScaledVector(_f, -K.back);
    s.m.material.depthTest = !!K.back;
    s.m.scale.setScalar(K.size);
    if (K.kind === 2) s.m.position.addScaledVector(_r, Math.cos(a) * K.size * 0.3).addScaledVector(_u, Math.sin(a) * K.size * 0.3);
    u.uKind.value = K.kind; u.uSeed.value = Math.floor(R() * 40); u.uT.value = still ? 0.25 : 0.03; u.uBody.value = tint ? COL.pale : COL.orange;
    Object.assign(s, { t: 0, life: K.life, still }); s.m.visible = true;
    // the shards fly the way of the blow, and up
    for (let i = 0; i < (still ? 0 : K.shards); i++) {
      const c = this.chips[this.chip++ % SHARDS], sp = 2.5 + R() * (rank === 'light' ? 2.5 : 6);
      _v.copy(_r).multiplyScalar(Math.cos(a) * 0.8 + (R() - 0.5) * 1.7).addScaledVector(_u, Math.sin(a) * 0.8 + (R() - 0.3) * 1.6).addScaledVector(_f, (R() - 0.3) * 0.8).normalize();
      c.p.copy(pos).addScaledVector(_v, 0.15); c.v.copy(_v).multiplyScalar(sp);
      c.life = c.max = 0.28 + R() * (rank === 'light' ? 0.15 : 0.35); c.s = (0.05 + R() * 0.09) * (rank === 'ko' ? 1.7 : rank === 'light' ? 0.8 : 1.15); c.r = R() * 6; c.w = (R() - 0.5) * 18; c.q = _q.copy(camera.quaternion).clone();
      const col = R(), C = col < 0.45 ? (tint ? COL.pale : COL.orange) : col < 0.75 ? COL.ink : COL.paper;
      this.shards.instanceColor.setXYZ((this.chip - 1) % SHARDS, C.r, C.g, C.b); this.shards.instanceColor.needsUpdate = true;
    }
    if (K.crack && ground != null) {
      const c = this.cracks[this.ci++ % this.cracks.length], cu = c.m.material.uniforms;
      c.m.position.set(pos.x, ground + 0.03, pos.z); c.m.scale.setScalar(K.crack); cu.uSeed.value = Math.floor(R() * 40); cu.uT.value = 0;
      Object.assign(c, { t: 0, life: 1.6 }); c.m.visible = true;
    }
    if (K.word) this.word(rank, pos, K.word, a, camera);
  }
  // one word, beside the blow and above it, on the side that has more room
  word(rank, pos, high, a, camera) {
    this.warm();
    const W = this.words[this.wi++ % 2], list = WORDS[rank], i = ALL.indexOf(list[Math.floor(this.R() * list.length)]), uv = W.m.geometry.attributes.uv, n = ALL.length;
    if (!W.m.material.map) { W.m.material.map = this.sheet; W.m.material.needsUpdate = true; }
    uv.setXY(0, 0, 1 - i / n); uv.setXY(1, 1, 1 - i / n); uv.setXY(2, 0, 1 - (i + 1) / n); uv.setXY(3, 1, 1 - (i + 1) / n); uv.needsUpdate = true;
    const side = Math.cos(a) >= 0 ? 1 : -1;
    W.side.copy(_r).multiplyScalar(side * high * 1.55).addScaledVector(_u, high * 0.95);
    // (a phone held upright has no side to put it on: smaller, and over them in the middle of the screen)
    if (camera.aspect < 0.8) { high *= 0.52; W.side.copy(_r).multiplyScalar(_v.setFromMatrixPosition(camera.matrixWorld).sub(pos).dot(_r)).addScaledVector(_u, 1.5); }
    W.p0.copy(pos).add(W.side); W.high = high; W.t = 0; W.life = rank === 'ko' ? 0.95 : 0.6; W.m.visible = true;
  }

  // dt: real time, so the marks finish their business through a hit-stop
  update(dt, camera) {
    for (const s of this.marks) {
      if (s.life <= 0) continue;
      s.t += dt;
      if (s.t >= s.life) { s.life = 0; s.m.visible = false; continue; }
      if (!s.still) s.m.material.uniforms.uT.value = Math.max(0.03, s.t / s.life);
    }
    for (const c of this.cracks) {
      if (c.life <= 0) continue;
      c.t += dt;
      if (c.t >= c.life) { c.life = 0; c.m.visible = false; continue; }
      c.m.material.uniforms.uT.value = c.t / c.life;
    }
    for (const W of this.words) {
      if (W.life <= 0) continue;
      W.t += dt;
      if (W.t >= W.life) { W.life = 0; W.m.visible = false; continue; }
      // slammed on: in at one and a half times its size, home in four frames, held, cut away flat at the end
      const k = Math.min(1, W.t / 0.066), out = Math.max(0, (W.t - W.life + 0.09) / 0.09), z = W.high * (1.5 - 0.5 * k * (2 - k));
      W.m.scale.set(z * 4, z * (1 - out * 0.96), 1); W.m.position.copy(W.p0);
      if (camera) W.m.quaternion.copy(camera.quaternion);
    }
    let any = false;
    for (let i = 0; i < SHARDS; i++) {
      const c = this.chips[i];
      if (c.life <= 0) continue;
      c.life -= dt; any = true;
      c.v.y -= 9 * dt; c.v.multiplyScalar(Math.exp(-2.2 * dt)); c.p.addScaledVector(c.v, dt); c.r += c.w * dt;
      _o.position.copy(c.p); _o.quaternion.copy(c.q).multiply(_q.setFromAxisAngle(Z, c.r));
      const s = c.life <= 0 ? 0 : c.s * Math.min(1, (c.life / c.max) * 2.2);
      _o.scale.set(s * 1.7, s, s); _o.updateMatrix(); this.shards.setMatrixAt(i, _o.matrix);
    }
    if (any) this.shards.instanceMatrix.needsUpdate = true;
    this.shards.visible = any;
  }
  // the street's origin moved: everything still in the air goes with it
  shift(dx, dz) {
    for (const s of [...this.marks, ...this.cracks]) { s.m.position.x -= dx; s.m.position.z -= dz; }
    for (const w of this.words) { w.p0.x -= dx; w.p0.z -= dz; }
    for (const c of this.chips) { c.p.x -= dx; c.p.z -= dz; }
  }
}

// THE STRUCK FRAME: for two frames of a heavy blow the two who fight are printed in two flat colours, the way a page
// draws the panel where it lands: the one hit in orange and ink, the one hitting in paper and ink. The bodies only,
// never the screen, and never more than twice a second (streetFight.js).
const DUO_V = `
#include <common>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
uniform mat3 uUv; varying vec2 vM; varying vec3 vN;
void main() {
  vM = (uUv * vec3(uv, 1.0)).xy;
  #include <beginnormal_vertex>
  #include <morphnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <morphtarget_vertex>
  #include <skinning_vertex>
  #include <project_vertex>
  vN = normalize(transformedNormal);
}`;
const DUO_F = `
uniform sampler2D uMap; uniform float uHasMap, uCut; uniform vec3 uCol, uA, uB; varying vec2 vM; varying vec3 vN;
void main() {
  vec4 t = uHasMap > 0.5 ? texture2D(uMap, vM) : vec4(1.0);
  if (t.a < max(uCut, 0.3)) discard;
  float k = dot(normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0), normalize(vec3(-0.6, 0.45, 0.6))), L = sqrt(dot(t.rgb * uCol, vec3(0.3, 0.59, 0.11)));
  gl_FragColor = vec4(mix(uB, uA, step(0.42, k * 0.62 + L * 0.4)), 1.0);
  #include <colorspace_fragment>
}`;
const DUO = new WeakMap(), W1 = new THREE.Color(1, 1, 1), M3 = new THREE.Matrix3();
function duoOf(m, foe) {
  if (m.visible === false || m.colorWrite === false) return m;
  let d = DUO.get(m);
  if (!d) DUO.set(m, (d = {}));
  return (d[foe ? 'foe' : 'me'] ||= new THREE.ShaderMaterial({
    name: 'struck', vertexShader: DUO_V, fragmentShader: DUO_F, side: m.side, toneMapped: false,
    uniforms: { uMap: { value: m.map || null }, uHasMap: { value: m.map ? 1 : 0 }, uCut: { value: m.alphaTest || 0 }, uCol: { value: m.color || W1 }, uUv: { value: m.map?.matrix || M3 }, uA: { value: foe ? COL.orange : COL.paper }, uB: { value: COL.ink } },
  }));
}
// put a body in two colours; returns what puts it back
export function struck(root, foe) {
  const was = [];
  root?.traverse((o) => {
    if (!o.isSkinnedMesh || o.userData.ink || o.userData.shadow) return;
    const m = o.material; was.push(() => { o.material = m; });
    o.material = Array.isArray(m) ? m.map((x) => duoOf(x, foe)) : duoOf(m, foe);
  });
  return () => { for (const f of was) f(); };
}
