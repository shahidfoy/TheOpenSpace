import * as THREE from 'three';
import { lean } from '../lean.js';

// PAPER. What is left where you were a moment ago is not you: it is a figure of paper in the very pose you held, with the
// ink of your outline and the light of your class round its edge. It stands for a breath, tears from the head down, and its
// sheets flutter to the ground. (A substitution, as in the old ninja stories, with paper charms for the log.)
//
//   const D = new Doubles(ch, scene, colour)      one for each fighter (chars/temporal.js)
//   D.leave({ hold, tear })                        a paper double of the pose they are in now; returns it ({ over })
//   D.image(life)                                  only the outline and the aura of it, for a moment: a dash
//   papersOf(scene).burst(at, n, …) .ring(…)       loose sheets
//
// A figure is the body itself, frozen: the same shapes, the bones as they were, one shader of ours. So it has your hair,
// your coat and the sword in your hand, whoever you made.
const clamp = THREE.MathUtils.clamp, IDENT = new THREE.Matrix4();
const _v = new THREE.Vector3(), _e = new THREE.Euler(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4(), _c = new THREE.Color();

// ---------------- the shader: 0 paper, 1 the light round it (a shell, its far side), 2 an afterimage
const VERT = `#include <common>
#include <skinning_pars_vertex>
uniform float uShell; varying vec3 vRest, vRN, vW, vN; varying vec2 vUvP;
void main(){
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vRest = position; vRN = abs(normal); vUvP = uv;
  vec4 w = modelMatrix * vec4(transformed, 1.0); vec3 n = normalize(mat3(modelMatrix) * objectNormal);
  float far = distance(w.xyz, cameraPosition);
  w.xyz += n * uShell * clamp(far * 0.0042, 0.007, 0.05);
  vW = w.xyz; vN = n; gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FRAG = `uniform vec3 uCol; uniform float uShell, uImage, uTear, uFade, uTop, uFoot, uCut, uSeed; uniform sampler2D uMap; uniform vec3 uDye; varying vec3 vRest, vRN, vW, vN; varying vec2 vUvP;
float h2(vec2 p){ return fract(sin(dot(p, vec2(12.99, 78.23)) + uSeed) * 43758.5); }
void main(){
  vec4 own = texture2D(uMap, vUvP); if (uCut > 0.0 && own.a < uCut) discard;
  vec3 v = normalize(cameraPosition - vW), n = normalize(vN); float d = distance(cameraPosition, vW), near = 1.0 - smoothstep(0.9, 2.2, d);
  float f = 1.0 - abs(dot(n, v));
  if (uShell > 0.5 && gl_FrontFacing) discard;
  // the sheets it is made of: charms laid over each other, each a little off square
  vec2 p = vRN.y > 0.75 ? vRest.xz : vRN.x > vRN.z ? vRest.zy : vRest.xy; p += vec2(0.31, 0.07);
  vec2 g = p / vec2(0.105, 0.17); g.x += 0.5 * mod(floor(g.y), 2.0) + 0.12 * sin(g.y * 2.1); g.y += 0.16 * sin(floor(g.x) * 5.1);
  vec2 id = floor(g), q = fract(g); float r = h2(id);
  // it comes apart from the top, a sheet at a time
  float high = clamp((vW.y - uFoot) / max(0.1, uTop - uFoot), 0.0, 1.0), left = r * 0.45 + (1.0 - high) * 0.55, cut = max(uTear * 1.04, near);
  if (left < cut) discard;
  float hot = (1.0 - smoothstep(0.0, 0.07, left - cut)) * step(0.001, cut);
  if (uImage > 0.5) {
    // (one colour, but what you wear still tells: dark hair and cloth deep in it, a check still a check)
    float t = sqrt(dot(own.rgb * uDye, vec3(0.3, 0.55, 0.15))), wash = t > 0.56 ? 1.0 : t > 0.34 ? 0.7 : 0.42, rim = smoothstep(0.55, 0.95, f);
    gl_FragColor = vec4(mix(uCol * wash, mix(uCol, vec3(1.0), 0.3) * 1.25, rim), clamp(0.3 + 0.3 * (1.0 - wash) + rim, 0.0, 0.95) * uFade * (1.0 - near));
  } else if (uShell > 0.5) gl_FragColor = vec4(uCol * 1.35, uFade);
  else {
    float fw = fwidth(g.x) + fwidth(g.y), edge = min(min(q.x, 1.0 - q.x), min(q.y, 1.0 - q.y) * 1.6), w = max(0.035, fw);
    float line = 1.0 - smoothstep(w * 0.4, w, edge);
    // brush strokes down the middle of some, a red seal on a few
    vec2 b = (q - 0.5) * vec2(1.0, 1.0); float row = floor(q.y * 7.0), on = step(0.35, h2(id + row * 3.7)) * step(0.4, r);
    float ink = on * step(abs(b.x + (h2(id + row) - 0.5) * 0.12), 0.13 + 0.17 * h2(id * 1.7 + row)) * step(0.3, fract(q.y * 7.0)) * step(abs(b.y), 0.36);
    float seal = step(0.86, r) * step(abs(b.x), 0.2) * step(abs(b.y + 0.18), 0.13);
    ink *= 1.0 - smoothstep(0.5, 1.4, fw * 3.0);
    float lit = step(0.05, dot(n * sign(dot(n, v)), normalize(vec3(0.35, 0.8, 0.3))));
    vec3 c = mix(vec3(0.5, 0.45, 0.42), vec3(0.88, 0.83, 0.72), lit) * (0.9 + 0.16 * h2(id + 9.0));
    // what you wear, as an ink wash in three strengths: dark hair stays dark, a check stays a check
    float tone = sqrt(dot(own.rgb * uDye, vec3(0.3, 0.55, 0.15))), wash = tone > 0.56 ? 1.0 : tone > 0.34 ? 0.5 : 0.14;
    ink *= step(0.55, h2(id + 4.4));
    c *= vec3(wash, wash * 0.985, wash * 1.02);
    c = mix(c, vec3(0.03, 0.022, 0.03) + (1.0 - wash) * 0.75, ink * step(wash, 0.3) * 0.55); ink *= step(0.3, wash); // (and on the dark ones the brush writes in white)
    c = mix(c, vec3(0.03, 0.022, 0.03), max(line * 0.75, ink * 0.85) * (1.0 - smoothstep(9.0, 26.0, d))); c = mix(c, vec3(0.62, 0.05, 0.03), seal * 0.9);
    c = mix(c, uCol * 1.3, smoothstep(0.74, 0.88, f) * 0.8);
    gl_FragColor = vec4(mix(c, uCol * 2.2 + 0.25, hot), uFade);
  }
  #include <colorspace_fragment>
}`;
let blank = null;
const NONE = () => (blank ||= (() => { const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.needsUpdate = true; return t; })());
// (u: the figure's own uniforms, one set for all its pieces)
function stuff(u, shell, image) {
  return new THREE.ShaderMaterial({
    name: 'paper-double', vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, transparent: true, depthWrite: !image, toneMapped: false, forceSinglePass: true,
    uniforms: { ...u, uShell: { value: shell ? 1 : 0 }, uImage: { value: image ? 1 : 0 }, uMap: { value: NONE() }, uCut: { value: 0 }, uDye: { value: new THREE.Color(1, 1, 1) } },
  });
}
// (an image is seen through, and only its outermost surface may be: what is worn, never what is under it. So its depth first)
const veil = (u) => { const m = stuff(u, 0, 1); m.colorWrite = false; m.depthWrite = true; return m; };
// the shape without its face's morphs: one shader does for everybody then (and a paper face does not blink)
const plain = new WeakMap();
function plainOf(g) {
  let p = plain.get(g);
  if (!p || p.attributes.position !== g.attributes.position || p.index !== g.index) {
    p = new THREE.BufferGeometry(); p.index = g.index; for (const k of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight']) if (g.attributes[k]) p.attributes[k] = g.attributes[k];
    p.groups = g.groups; p.drawRange = g.drawRange; p.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); plain.set(g, p);
  }
  return p;
}
const ALL = new THREE.Sphere(new THREE.Vector3(), 1e6); // (three measures a skinned thing point by point if it doesn't know: 16 ms at a dash)
const still = () => {}, WHITE = new THREE.Color(1, 1, 1);

class Figure {
  constructor(D) {
    this.D = D; this.group = new THREE.Group(); this.group.name = 'paper-double'; this.group.visible = false; this.group.matrixWorldAutoUpdate = false;
    this.u = { uCol: { value: D.color }, uTear: { value: 0 }, uFade: { value: 1 }, uTop: { value: 1 }, uFoot: { value: 0 }, uSeed: { value: 0 } };
    this.bits = []; this.over = true; this.at = new THREE.Vector3(); D.scene.add(this.group);
  }
  // the body as it stands: every piece of it that is seen
  take(image) {
    const root = this.D.ch.root; let n = 0;
    root.traverseVisible((o) => {
      if (!o.isMesh || o.userData.ink || o.isInstancedMesh || !o.geometry?.attributes.normal || o.name === 'paper-double') return;
      const mat = [].concat(o.material).find((m) => m && m.visible !== false && !m.isOutline); if (!mat || (!o.isSkinnedMesh && mat.transparent)) return;
      let b = this.bits[n];
      if (b && (b.skin !== !!o.isSkinnedMesh || (b.skin && b.bones !== o.skeleton.bones.length))) { this.junk(b); b = null; }
      if (!b) b = this.bits[n] = this.piece(o, image);
      n++;
      const g = plainOf(o.geometry), src = mat.map || mat.uniforms?.map?.value || null, cut = src ? mat.alphaTest || mat.uniforms?.alphaTest?.value || (mat.transparent ? 0.5 : 0) : 0;
      for (const m of b.meshes) {
        m.geometry = g; m.visible = true;
        m.material.uniforms.uMap.value = src || NONE(); m.material.uniforms.uCut.value = cut; m.material.uniforms.uDye.value.copy(mat.uniforms?.litFactor?.value || mat.color || WHITE);
        if (b.skin) { m.matrixWorld.identity(); m.bindMatrix.copy(o.bindMatrix); } else m.matrixWorld.copy(o.matrixWorld);
      }
      if (b.skin) { o.skeleton.update(); b.skeleton.boneMatrices.set(o.skeleton.boneMatrices); if (b.skeleton.boneTexture) b.skeleton.boneTexture.needsUpdate = true; }
    });
    for (let i = n; i < this.bits.length; i++) for (const m of this.bits[i].meshes) m.visible = false;
    this.at.copy(root.position); this.u.uFoot.value = root.position.y - 0.05; this.u.uTop.value = root.position.y + this.D.ch.height * 1.06; this.u.uSeed.value = Math.random() * 9;
    this.group.visible = true;
  }
  // (a figure is a paper double or an image for good: they come out of two lists)
  piece(o, image) {
    const skin = !!o.isSkinnedMesh, b = { skin, meshes: [], bones: 0, skeleton: null };
    if (skin) { b.bones = o.skeleton.bones.length; b.skeleton = new THREE.Skeleton(o.skeleton.bones, o.skeleton.boneInverses); b.skeleton.boneMatrices = new Float32Array(o.skeleton.boneMatrices.length); b.skeleton.update = still; }
    for (const [shell, first] of image ? [[0, 1], [0]] : [[0], [1]]) {
      const mat = first ? veil(this.u) : stuff(this.u, shell, image), m = skin ? new THREE.SkinnedMesh(plainOf(o.geometry), mat) : new THREE.Mesh(plainOf(o.geometry), mat);
      if (skin) { m.boundingSphere = ALL; m.skeleton = b.skeleton; m.bindMode = 'detached'; m.bindMatrixInverse.copy(IDENT); }
      m.updateMatrixWorld = still; m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.frustumCulled = false; m.castShadow = m.receiveShadow = false; m.renderOrder = first ? 4 : image ? 5 : shell ? 2 : 3; m.name = 'paper-double';
      b.meshes.push(m); this.group.add(m);
    }
    return b;
  }
  junk(b) { for (const m of b.meshes) { m.removeFromParent(); m.material.dispose(); } b.skeleton?.boneTexture?.dispose(); }
  end() { this.over = true; this.group.visible = false; }
  dispose() { this.end(); this.bits.forEach((b) => this.junk(b)); this.bits = []; this.group.removeFromParent(); }
}

export class Doubles {
  constructor(ch, scene, color) {
    this.ch = ch; this.scene = scene; this.color = new THREE.Color(color); this.paper = []; this.images = []; this.sheets = papersOf(scene); this.sheets.users++;
    this.first = warm(this.color); scene.add(this.first);
  }
  pick(list, most) {
    let f = list.find((x) => x.over);
    if (!f) { if (list.length < most) list.push((f = new Figure(this))); else f = list.reduce((m, x) => (x.t / x.life > m.t / m.life ? x : m)); }
    f.over = false; f.t = 0; f.shed = 0; return f;
  }
  // hold: s it stands whole; tear: s it takes to come apart. Its sheets fly along `dir` if there is one
  leave({ hold = 0.32, tear = 0.55, dir = null } = {}) {
    if (!this.ch.root.visible) return { over: true };
    const f = this.pick(this.paper, lean() ? 1 : 3);
    f.hold = hold; f.life = hold + tear; f.dir = dir ? dir.clone() : null; f.take(false); f.u.uTear.value = 0; f.u.uFade.value = 1;
    return f;
  }
  image(life = 0.32) {
    if (!this.ch.root.visible) return null;
    const f = this.pick(this.images, lean() ? 2 : 6);
    f.life = life; f.hold = life; f.take(true); f.u.uTear.value = 0; f.u.uFade.value = 1;
    return f;
  }
  // come apart now
  tear(f, tear = 0.4) { if (f && !f.over && f.t < f.hold) { f.hold = f.t; f.life = f.t + tear; } }
  update(dt) {
    this.sheets.tick();
    for (const f of this.images) if (!f.over && (f.t += dt) >= f.life) f.end(); else if (!f.over) { const k = f.t / f.life; f.u.uFade.value = 1 - 0.45 * k; f.u.uTear.value = clamp((k - 0.2) / 0.8, 0, 1); } // (it goes the way the paper does, piece by piece)
    for (const f of this.paper) {
      if (f.over) continue;
      f.t += dt; const k = clamp((f.t - f.hold) / (f.life - f.hold), 0, 1); f.u.uTear.value = k;
      // the sheets leave it where it is tearing
      const n = Math.floor(k * (lean() ? 16 : 40)); if (n > f.shed) { const H = this.ch.height; this.sheets.burst(_v.copy(f.at).setY(f.at.y + H * (1.02 - k * 0.95)), n - f.shed, { r: 0.24, speed: f.dir ? 2.4 : 1.3, dir: f.dir, floor: f.at.y }); f.shed = n; }
      if (f.t >= f.life) f.end();
    }
  }
  clear() { for (const f of [...this.paper, ...this.images]) f.end(); }
  dispose() { for (const f of [...this.paper, ...this.images]) f.dispose(); this.first.removeFromParent(); this.first.traverse((o) => { o.material?.dispose(); }); this.sheets.release(); }
}

// one of each kind, hidden: made behind the loading picture, not at your first dash (patient.js knows them by the name)
function warm(color) {
  const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n), G = new THREE.Group();
  g.setAttribute('position', f([0, 0, 0, 0.001, 0, 0, 0, 0.001, 0], 3)); g.setAttribute('normal', f([0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); g.setAttribute('uv', f([0, 0, 1, 0, 0, 1], 2));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(12), 4)); g.setAttribute('skinWeight', f([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4));
  const u = { uCol: { value: color }, uTear: { value: 0 }, uFade: { value: 0 }, uTop: { value: 1 }, uFoot: { value: 0 }, uSeed: { value: 0 } }, bone = new THREE.Bone(), s = new THREE.SkinnedMesh(g, stuff(u, 0, 0));
  s.add(bone); s.bind(new THREE.Skeleton([bone])); G.add(s, new THREE.Mesh(g, stuff(u, 0, 0)));
  G.traverse((o) => { o.name = 'sword-fx'; o.visible = false; }); return G;
}

// ---------------- the loose sheets: one pool for each scene
const POOLS = new WeakMap();
export function papersOf(scene) { let p = POOLS.get(scene); if (!p) POOLS.set(scene, (p = new Papers(scene))); return p; }

let charm = null;
// a paper charm: cream, a double ink border, a column of brush strokes, a red seal
export function charmTexture() {
  return (charm ||= (() => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d');
    g.fillStyle = '#efe6d0'; g.fillRect(0, 0, 64, 128); g.strokeStyle = '#1a1318'; g.lineWidth = 3; g.strokeRect(4, 4, 56, 120); g.lineWidth = 1; g.strokeRect(8.5, 8.5, 47, 111);
    g.lineCap = 'round'; g.strokeStyle = '#120c12';
    const S = [[18, 22, 46, 20], [32, 16, 31, 40], [20, 34, 45, 33], [22, 46, 42, 45], [32, 40, 32, 62], [18, 62, 47, 58], [24, 70, 18, 84], [38, 68, 46, 82], [32, 66, 33, 90]];
    for (const [a, b, d, e] of S) { g.lineWidth = 3 + Math.abs((a * 7 + b) % 3); g.beginPath(); g.moveTo(a, b); g.quadraticCurveTo((a + d) / 2 + 2, (b + e) / 2 - 2, d, e); g.stroke(); }
    g.fillStyle = '#b3241a'; g.fillRect(24, 97, 16, 16); g.fillStyle = '#efe6d0'; g.fillRect(28, 100, 3, 10); g.fillRect(34, 100, 3, 10); g.fillRect(28, 104, 9, 2);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  })());
}

class Papers {
  constructor(scene) {
    this.scene = scene; this.users = 0; this.N = lean() ? 90 : 240; this.i = 0; this.last = performance.now(); this.live = 0;
    const g = new THREE.PlaneGeometry(0.1, 0.2, 1, 4), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.028 * Math.cos(p.getY(i) * 15)); // (never quite flat)
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ name: 'paper-sheets', map: charmTexture(), side: THREE.DoubleSide, toneMapped: false }), this.N);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.N * 3).fill(1), 3); this.mesh.frustumCulled = false; this.mesh.name = 'sword-fx'; this.mesh.count = 0; this.mesh.visible = false;
    this.list = Array.from({ length: this.N }, () => ({ life: 0, max: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), a: 0, b: 0, c: 0, wa: 0, wb: 0, ph: 0, size: 1, shade: 1, floor: 0, down: false, hold: null, from: new THREE.Vector3() }));
    scene.add(this.mesh);
  }
  next() { const s = this.list[this.i]; this.i = (this.i + 1) % this.N; s.hold = null; s.down = false; s.t = 0; s.a = Math.random() * 6.3; s.b = Math.random() * 6.3; s.c = Math.random() * 6.3; s.wa = (Math.random() - 0.5) * 11; s.wb = (Math.random() - 0.5) * 9; s.ph = Math.random() * 6.3; s.size = 0.8 + Math.random() * 0.5; s.shade = 0.74 + Math.random() * 0.24; this.mesh.visible = true; this.live = 1; return s; }
  // n sheets from a point (r: spread over so much round it), out and up, then down like leaves
  burst(at, n, { r = 0.15, speed = 2, dir = null, floor = -1e9, life = 2.4, up = 1 } = {}) {
    if (lean()) n = Math.ceil(n * 0.6);
    while (n-- > 0) {
      const s = this.next(), a = Math.random() * 6.283, k = Math.random();
      s.p.set(at.x + Math.cos(a) * r * k, at.y + (Math.random() - 0.5) * r, at.z + Math.sin(a) * r * k);
      s.v.set(Math.cos(a), 0.3 + Math.random() * up, Math.sin(a)).multiplyScalar(speed * (0.4 + Math.random() * 0.9)); if (dir) s.v.addScaledVector(dir, speed * (0.6 + Math.random()));
      s.floor = floor; s.life = s.max = life * (0.6 + Math.random() * 0.7);
    }
  }
  // n sheets that keep going round something ({ x, y, z }: read each frame) for a time: a guard, a mark. from: they fly there first.
  // Returns a handle: .end() lets them fall
  ring(of, n, { r = 0.8, h = 1.1, life = 1, spin = 4, size = 1.25, from = null, ok = null, tilt = 0.25 } = {}) {
    const H = { on: true, of, r, h, spin, ok, end() { this.on = false; } };
    for (let i = 0; i < n; i++) { const s = this.next(); s.hold = H; s.at = (i / n) * 6.283; s.up = (i % 2 ? 1 : -1) * tilt; s.from.copy(from || of); if (!from) s.from.y += h; s.p.copy(s.from); s.v.set(0, 0, 0); s.floor = of.y; s.life = s.max = life + 1.4; s.keep = life; s.size = size; }
    return H;
  }
  // (once a frame, whoever asks first; on the clock on the wall: they fall through a moment that stands still)
  tick() {
    const now = performance.now(), dt = Math.min(0.05, (now - this.last) / 1000); if (dt < 0.002) return; this.last = now;
    if (!this.live) return;
    let n = 0; const M = this.mesh, I = M.instanceColor;
    for (const s of this.list) {
      if (s.life <= 0) continue;
      s.life -= dt; s.t += dt; if (s.life <= 0) continue;
      if (s.hold) {
        const H = s.hold;
        if (!H.on || s.t > s.keep || (H.ok && !H.ok())) { s.hold = null; s.life = s.max = 1.4; s.v.set((Math.random() - 0.5) * 2.5, 1 + Math.random(), (Math.random() - 0.5) * 2.5); s.floor = H.of.y; }
        else {
          const a = s.at + s.t * H.spin, k = clamp(s.t / 0.22, 0, 1), e = k * k * (3 - 2 * k);
          _v.set(H.of.x + Math.cos(a) * H.r, H.of.y + H.h + s.up + Math.sin(s.t * 3 + s.ph) * 0.05, H.of.z + Math.sin(a) * H.r); s.p.lerpVectors(s.from, _v, e);
          s.a = 0; s.b = Math.PI / 2 - a; s.c = 0.12 * Math.sin(s.t * 5 + s.ph);
        }
      } else if (!s.down) {
        // (flat to the air it sails, edge on it drops)
        s.v.x *= Math.exp(-dt * 1.9); s.v.z *= Math.exp(-dt * 1.9); s.v.y += (-1.25 - s.v.y) * (1 - Math.exp(-dt * 2.6));
        const sway = Math.sin(s.t * 5 + s.ph); s.p.addScaledVector(s.v, dt); s.p.x += Math.cos(s.ph) * sway * 0.55 * dt; s.p.z += Math.sin(s.ph) * sway * 0.55 * dt;
        s.a += s.wa * dt * 0.6; s.b += s.wb * dt * 0.5; s.c = sway * 0.5;
        if (s.p.y < s.floor + 0.025) { s.p.y = s.floor + 0.025 + (s.ph % 1) * 0.012; s.down = true; s.a = -Math.PI / 2; s.c = s.ph; s.b = 0; s.life = Math.min(s.life, 1.1); s.max = Math.max(s.life, 0.01) * 1.6; }
      }
      const z = s.size * Math.min(1, s.life / 0.35) * (s.t < 0.08 && !s.hold ? 0.4 + s.t * 7.5 : 1);
      M.setMatrixAt(n, _m.compose(s.p, _q.setFromEuler(_e.set(s.a, s.b, s.c, 'YXZ')), _s.setScalar(z)));
      const q = s.shade * (s.down ? 0.86 : 0.88 + 0.12 * Math.sin(s.a * 2 + s.b)); I.setXYZ(n, q, q, q); n++;
    }
    M.count = n; M.instanceMatrix.needsUpdate = I.needsUpdate = true; M.visible = n > 0; this.live = n;
  }
  release() { if (--this.users > 0) return; this.mesh.removeFromParent(); this.mesh.dispose(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); POOLS.delete(this.scene); }
}
