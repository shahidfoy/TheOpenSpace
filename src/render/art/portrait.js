import * as THREE from 'three';
import { RIPE } from '../patient.js';
import { mine } from '../../creator/mine.js';

// PORTRAITS OF THE REAL CHARACTERS, for the dialogue pages, the squad's cards and the cut-ins. The model itself is put
// into a pose with a face, drawn once in flat two-tone light with an ink line, cut out like a sticker (ink, then paper)
// and kept as a picture. Nobody is drawn by hand.
//
//   studio.use(app)                      once, when the street starts
//   await studio.bust(ch, mood)          a picture's address: ch a loaded VrmChar, mood one of MOODS
//   await studio.eyes(ch)                a strip of three pictures, one under the other: lids down, opening, wide open
//   studio.cast(id, mood)                the same busts made beforehand (public/characters/busts), for people who are
//                                        not in memory: loading a whole model for one line would stop the street
//
// It borrows the body that is walking about: its bones, face and materials are changed, drawn and put back inside one
// call, between two frames. It has materials of its own and no lights, so the street's shaders are never made again.

export const MOODS = ['calm', 'grin', 'sharp', 'shock'];
const D = Math.PI / 180;
// who plays the people on your phone and in the stories: the game's own characters (the second one steps in while you
// are the first). All of them busts made beforehand
const CAST = {
  Rosa: ['himari', 'ao'], Pip: ['tsunoko', 'nemesia'], Kiko: ['akane', 'tsunoko'], Vee: ['ao', 'nemesia'], Mika: ['nemesia', 'himari'], Jun: ['tbb', 'actor3'], 'The Fixer': ['actor5', 'actor3'],
  'Silver Jacket': ['actor3', 'tbb'], Crew: ['tbb', 'actor3'], Chef: ['actor3', 'tbb'], 'Bodega Owner': ['himari', 'ao'], Landlord: ['actor3', 'actor5'],
};
// az: how far round to the side the camera is (degrees), up: how high; face: the expressions; bones: on top of arms hanging
// down; turn: how much of the way back to the camera the head goes
const SHOTS = {
  calm: { az: 24, up: -3, turn: 0.55, face: { relaxed: 0.35 }, bones: { head: [0.02, 0, 0.05] } },
  grin: { az: -27, up: 3, turn: 0.75, face: { happy: 0.75, aa: 0.25 }, bones: { spine: [0.06, 0, 0], head: [0.05, 0, -0.17] } },
  sharp: { az: 33, up: -9, turn: 0.75, face: { angry: 0.9 }, bones: { spine: [-0.16, 0, 0], head: [-0.13, 0, 0.09] } },
  shock: { az: -14, up: 7, turn: 0.5, face: { surprised: 1 }, bones: { spine: [0.13, 0, 0], neck: [0.05, 0, 0], head: [0.05, 0, 0.08], leftShoulder: [0, 0, -0.14], rightShoulder: [0, 0, 0.14] } },
};
const ARMS = { leftUpperArm: [0, 0.05, 1.2], leftLowerArm: [0, -0.15, 0], rightUpperArm: [0, -0.05, -1.2], rightLowerArm: [0, 0.15, 0] };

const VERT = /* glsl */ `
#include <common>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
uniform mat3 uUv; uniform float uPush;
varying vec2 vM; varying vec3 vN, vP;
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
  float nl = length(objectNormal);
  if (nl > 1e-4) transformed += objectNormal / nl * uPush; // (the ink line: the same body, a little fatter, seen from behind)
  #include <project_vertex>
  vN = normalize(transformedNormal); vP = mvPosition.xyz;
}`;
// kind: 1 face, 2 skin, 3 hair, 4 cloth, 5 eyes and the lines of the face (flat), 9 the ink line
const FRAG = /* glsl */ `
#include <common>
uniform sampler2D uMap; uniform float uHasMap, uCut, uKind, uClear, uAmt, uMode; uniform vec3 uCol, uShade, uTint, uRef, uHead, uRim;
varying vec2 vM; varying vec3 vN, vP;
float edge(float a, float x) { float w = max(fwidth(x), 0.004); return smoothstep(a - w, a + w, x); }
void main() {
  vec4 t = uHasMap > 0.5 ? texture2D(uMap, vM) : vec4(1.0);
  if (t.a < uCut) discard;
  vec3 c;
  if (uKind > 8.5) c = mix(t.rgb * uCol * 0.1, vec3(0.006, 0.005, 0.008), 0.75);
  else {
    vec3 A = t.rgb * uCol;
    if (uKind > 4.5) c = A;
    else {
      // (black clothes keep their cloth in the shade colour and the picture: see chars/charLight.js)
      if (uKind > 2.5) { A = max(A, t.rgb * uShade); float L = dot(A, vec3(0.3, 0.59, 0.11)); A += 0.035 * (0.3 + sqrt(dot(t.rgb, vec3(0.3, 0.59, 0.11)))) * vec3(1.05, 0.95, 1.1) * (1.0 - smoothstep(0.02, 0.2, L)); }
      vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0), h = normalize(vP - uHead);
      if (uKind < 1.5) n = normalize(mix(n, h, 0.75)); else if (uKind > 2.5 && uKind < 3.5) n = normalize(mix(n, h, 0.5));
      float k = dot(n, normalize(vec3(-0.62, 0.42, 0.66)));
      float lit = edge(uKind < 2.5 ? 0.13 : 0.42, k);
      vec3 sh = uKind < 2.5 ? vec3(0.78, 0.5, 0.53) : vec3(0.36, 0.33, 0.52);
      c = A * mix(sh, vec3(1.04, 1.0, 0.96), lit);
      // one hard edge of light from the far side
      float f = 1.0 - max(dot(n, normalize(-vP)), 0.0);
      c = mix(c, uRim * (0.35 + A * 0.9), edge(0.55, f) * edge(0.35, dot(n, normalize(vec3(0.86, 0.3, -0.35)))) * (uKind > 1.5 ? 0.9 : 0.0));
    }
    // the wardrobe's colours (vrmChar.js patchRecolor)
    if (uAmt > 0.5) {
      if (uMode > 0.5) c *= uTint / max(uRef, vec3(0.05));
      else { float l = dot(c, vec3(0.299, 0.587, 0.114)); c = uTint * (0.12 + l * 1.15) + max(vec3(0.0), vec3(l - 0.85)) * 0.6; }
    }
  }
  gl_FragColor = sRGBTransferOETF(vec4(clamp(c, 0.0, 1.0), uClear > 0.5 ? t.a : 1.0));
}`;
const kindOf = (n) => (/EyeHighlight|Eyeline|Eyelash|Brow|Mouth|_EYE|EyeIris|EyeWhite/i.test(n) ? 5 : /Face_\d+_SKIN|Face_SKIN/i.test(n) ? 1 : /_SKIN|hada/i.test(n) ? 2 : /_HAIR|hair/i.test(n) ? 3 : 4);
const FLAT = new WeakMap(), WHITE = new THREE.Color(1, 1, 1), HEAD = { value: new THREE.Vector3() }, PUSH = { value: 0.001 }, NONE = { value: 0 }, I3 = new THREE.Matrix3();
function flatOf(m, ink) {
  if (m.visible === false) return m;
  let f = FLAT.get(m);
  if (f) return f;
  const map = m.map || null, rc = m.userData.recolor;
  f = new THREE.ShaderMaterial({
    name: 'portrait', vertexShader: VERT, fragmentShader: FRAG, side: m.side, transparent: m.transparent, depthWrite: m.depthWrite, toneMapped: false,
    uniforms: {
      uMap: { value: map }, uHasMap: { value: map ? 1 : 0 }, uCut: { value: m.alphaTest || (m.transparent ? 0.01 : 0) }, uKind: { value: ink ? 9 : kindOf(m.name || '') }, uClear: { value: m.transparent ? 1 : 0 },
      uCol: { value: m.color || WHITE }, uShade: { value: m.shadeColorFactor || m.color || WHITE }, uUv: { value: map?.matrix || I3 },
      uAmt: rc?.amt || { value: 0 }, uMode: rc?.mode || { value: 0 }, uTint: rc?.tint || { value: WHITE }, uRef: rc?.ref || { value: WHITE },
      uHead: HEAD, uPush: ink ? PUSH : NONE, uRim: { value: new THREE.Color('#ff8a4a') },
    },
  });
  FLAT.set(m, f);
  return f;
}

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _c = new THREE.Color();
const wait = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

class Studio {
  constructor() { this.app = null; this.cam = new THREE.PerspectiveCamera(20, 1, 0.05, 20); this.pics = new Map(); this.line = Promise.resolve(); this.rts = {}; this.sitting = 0; }
  use(app) { this.app = app; }
  get small() { return this.app?.quality === 'mobile' || this.app?.quality === 'low'; }

  cast(id, mood = 'calm') { return mine.find(id)?.pic || `${import.meta.env.BASE_URL}characters/busts/${id}-${mood}.webp`; }

  // a member of the squad, by the look they have on; Remi's pictures always have her in her hoodie
  face(m, mood = 'calm', hide = []) {
    const remi = /^remi:(?!hoodie)|:remi\/(?!hoodie)/.test(m.key || '');
    const p = !m.ch || remi ? Promise.resolve(this.cast(m.def.id, mood)) : this.bust(m.ch, mood, hide);
    return p.then((u) => ((m.faces ||= {})[mood] = u), () => this.cast(m.def.id, mood));
  }
  gash(m, hide = []) { return this.eyes(m.ch, hide).then((u) => (m.eyes = u), () => null); }
  // whoever says a line: you, as you look now, or one of the cast
  speaker(who, mood) {
    const W = this.app?.earthView?.walk, me = W?.member, S = W?.sword, name = String(who || '').split(' · ')[0];
    if (name === 'You') return me ? this.face(me, mood, S ? [S.mount, S.katana, S.gun] : []) : Promise.resolve(this.cast('emo', mood));
    const c = CAST[name];
    return Promise.resolve(c ? this.cast(c[0] === me?.def.id ? c[1] : c[0], mood) : null);
  }

  // one at a time, each between two frames; asked for twice, made once
  ask(key, make) {
    let p = this.pics.get(key);
    if (!p) {
      this.sitting++; // (how many are still to be taken: the loading picture waits for them, dropLoader.js)
      p = this.line = this.line.catch(() => {}).then(async () => { await wait(); return make(); }).finally(() => { this.sitting--; });
      p.catch((e) => { console.warn('portrait failed', key, e); this.pics.delete(key); });
      this.pics.set(key, p);
    }
    return p;
  }
  // (hide: what he carries that is not part of him, the sword and the pistol)
  bust(ch, mood = 'calm', hide = []) { return this.ask(`${ch.key || ch.def.id}|${mood}`, () => this.shoot(ch, mood, this.small ? 320 : 640, hide)); }
  eyes(ch, hide = []) { return this.ask(`${ch.key || ch.def.id}|eyes`, () => this.shootEyes(ch, this.small ? 640 : 1280, hide)); }

  // the body as it will be drawn, then fn, then all of it back as it was
  borrow(ch, shot, hide, fn) {
    const vrm = ch.vrm, H = vrm.humanoid, em = vrm.expressionManager, R = ch.root, back = [];
    const sign = vrm.meta?.metaVersion === '0' ? 1 : -1; // (the poses are written for the older format's rig, whose x and z run the other way)
    const p = R.position.clone(), q = R.quaternion.clone(), s = R.scale.clone(), vis = R.visible;
    back.push(() => { R.position.copy(p); R.quaternion.copy(q); R.scale.copy(s); R.visible = vis; });
    R.position.set(0, 0, 0); R.quaternion.identity(); R.scale.setScalar(1); R.visible = true;
    const models = [vrm, ...ch.grafts.map((g) => g.vrm)];
    for (const name of Object.keys(H.humanBones)) {
      const n = H.getNormalizedBoneNode(name);
      if (!n) continue;
      const q0 = n.quaternion.clone(), p0 = n.position.clone();
      back.push(() => { n.quaternion.copy(q0); n.position.copy(p0); });
      n.quaternion.identity();
    }
    const bone = (n, r) => { const o = H.getNormalizedBoneNode(n); if (o) o.rotation.set(r[0] * sign, r[1], r[2] * sign); };
    for (const [n, r] of Object.entries({ ...ARMS, ...shot.bones })) bone(n, r);
    const az = shot.az * D, hr = shot.bones.head || [0, 0, 0], nr = shot.bones.neck || [0, 0, 0];
    bone('head', [hr[0], az * shot.turn * 0.6, hr[2]]); bone('neck', [nr[0], az * shot.turn * 0.4, nr[2]]);
    for (const e of ['leftEye', 'rightEye']) bone(e, [0, az * (1 - shot.turn) * 0.45, 0]);
    // hair and cloth hang as they were modelled, not as the last stride threw them
    for (const m of models) for (const j of m.springBoneManager?.joints || []) if (j._initialLocalRotation) { const b = j.bone, q0 = b.quaternion.clone(); back.push(() => b.quaternion.copy(q0)); b.quaternion.copy(j._initialLocalRotation); }
    // the face
    const ems = models.map((m) => m.expressionManager).filter(Boolean), faces = [];
    for (const e of ems) {
      const was = e.expressions.map((x) => [x, x.weight]);
      faces.push(() => { for (const [x, w] of was) x.weight = w; e.update(); });
      for (const [x] of was) x.weight = 0;
      for (const [k, v] of Object.entries(shot.face)) {
        const x = e.getExpression(k) || e.getExpression(k[0].toUpperCase() + k.slice(1));
        if (x) x.weight = v; else if (k === 'surprised') { const o = e.getExpression('oh'); if (o) o.weight = 0.45; }
      }
      e.update();
    }
    H.update();
    const put = [], skel = new Set();
    for (const o of hide) if (o?.visible) { o.visible = false; back.push(() => { o.visible = true; }); }
    R.updateMatrixWorld(true);
    if (ch.grafts.length) ch.syncGrafts(0);
    R.traverse((o) => {
      if (!o.isMesh) return;
      const m = o.material; put.push(() => { o.material = m; });
      o.material = Array.isArray(m) ? m.map((x) => flatOf(x, o.userData.ink)) : flatOf(m, o.userData.ink);
      if (o.isSkinnedMesh) skel.add(o.skeleton);
    });
    for (const k of skel) k.update();
    try { return fn(); } finally {
      for (const f of put) f();
      for (const f of back.reverse()) f();
      for (const f of faces) f();
      H.update(); R.updateMatrixWorld(true);
      if (ch.grafts.length) ch.syncGrafts(0);
      for (const k of skel) k.update();
    }
  }

  target(w, h) { return (this.rts[`${w}x${h}`] ||= new THREE.WebGLRenderTarget(w, h, { samples: 4, type: THREE.UnsignedByteType, generateMipmaps: false })); }
  // aim at the head: frame `high` metres of it, the pivot of the head at `down` of the height
  aim(ch, shot, w, h, high, dy) {
    const cam = this.cam, k = this.size(ch), head = ch.vrm.humanoid.getRawBoneNode('head');
    head.getWorldPosition(_v);
    const far = (high * k) / 2 / Math.tan(cam.fov * D / 2), az = shot.az * D, up = shot.up * D;
    _w.copy(_v); _w.y += dy * k;
    cam.position.set(_w.x + Math.sin(az) * Math.cos(up) * far, _w.y + Math.sin(up) * far, _w.z + Math.cos(az) * Math.cos(up) * far);
    cam.aspect = w / h; cam.lookAt(_w); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    _v.y += 0.075 * k; HEAD.value.copy(_v).applyMatrix4(cam.matrixWorldInverse);
    PUSH.value = 0.0016 * k * (high / 0.5);
  }
  size(ch) { return THREE.MathUtils.clamp((ch.vrm.rest?.size || 0.2) / 0.2, 0.7, 1.5) * (ch.vrm.scene.scale.x || 1); }
  render(ch, rt) {
    const r = this.app.renderer, was = r.getRenderTarget(), a = r.getClearAlpha(), auto = r.autoClear;
    r.getClearColor(_c); const c0 = _c.getHex();
    try { r.setRenderTarget(rt); r.setClearColor(0, 0); r.autoClear = true; r.clear(); r.render(ch.root, this.cam); } finally { r.setRenderTarget(was); r.setClearColor(c0, a); r.autoClear = auto; }
  }
  // the shaders, made in the background the first time a body sits for its picture
  async warm(ch, shot, rt, hide) {
    if (ch.sat) return;
    const r = this.app.renderer;
    let done = null;
    this.borrow(ch, shot, hide, () => { const was = r.getRenderTarget(); r.setRenderTarget(rt); done = r.compileAsync(ch.root, this.cam); r.setRenderTarget(was); });
    await done; ch.sat = true;
    if (!this.app.earthView?.loading) await new Promise((ok) => setTimeout(ok, RIPE)); // (there, but not finished: patient.js. Used at once, they stopped a fight for six seconds)
    await wait();
  }
  async read(rt, w, h) {
    const px = new Uint8Array(w * h * 4);
    await this.app.renderer.readRenderTargetPixelsAsync(rt, 0, 0, w, h, px);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true }), im = g.createImageData(w, h), o = im.data;
    for (let y = 0; y < h; y++) for (let x = 0, i = (h - 1 - y) * w * 4, j = y * w * 4; x < w; x++, i += 4, j += 4) {
      const a = px[i + 3]; if (!a) continue;
      const k = a < 255 ? 255 / a : 1; // (the edge pixels come mixed with nothing)
      o[j] = px[i] * k; o[j + 1] = px[i + 1] * k; o[j + 2] = px[i + 2] * k; o[j + 3] = a;
    }
    g.putImageData(im, 0, 0);
    return c;
  }
  async url(c, type = 'image/webp') { return URL.createObjectURL(await new Promise((r) => c.toBlob(r, type, 0.92))); }

  async shootTo(ch, mood, S, hide = []) {
    const shot = SHOTS[mood], rt = this.target(S, S);
    await this.warm(ch, shot, rt, hide);
    this.borrow(ch, shot, hide, () => { this.aim(ch, shot, S, S, 0.6, 0.05); this.render(ch, rt); });
    return sticker(await this.read(rt, S, S), S);
  }
  async shoot(ch, mood, S, hide) { return this.url(await this.shootTo(ch, mood, S, hide)); }

  // the eyes, wide: the same face three times over
  async shootEyes(ch, W, hide = []) {
    const h = Math.round(W * 0.28), out = document.createElement('canvas'); out.width = W; out.height = h * 3;
    const g = out.getContext('2d'), rt = this.target(W, h);
    const y = ch.vrm.rest?.eyeY ?? 0.07;
    for (const [i, [face, high]] of [[{ angry: 0.5, blink: 1 }, 0.106], [{ angry: 0.7, blink: 0.45 }, 0.1], [{ angry: 0.9 }, 0.092]].entries()) {
      const shot = { az: 16, up: -4, turn: 0.6, face, bones: { head: [-0.1, 0, 0.03] } };
      if (!i) await this.warm(ch, shot, rt, hide);
      this.borrow(ch, shot, hide, () => { this.aim(ch, shot, W, h, high, y / this.size(ch) + 0.01); this.render(ch, rt); });
      g.drawImage(await this.read(rt, W, h), 0, h * i);
      await wait();
    }
    return this.url(out);
  }
}

// cut out like a sticker: a heavy ink line round the whole figure, paper round that
function sticker(src, S) {
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), k = document.createElement('canvas'); k.width = k.height = S;
  const q = k.getContext('2d');
  const ring = (col, r) => {
    q.globalCompositeOperation = 'source-over'; q.clearRect(0, 0, S, S); q.drawImage(src, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = col; q.fillRect(0, 0, S, S);
    for (let i = 0; i < 28; i++) g.drawImage(k, Math.cos((i / 28) * 6.2832) * r, Math.sin((i / 28) * 6.2832) * r);
  };
  ring('#f4efe2', S * 0.0165); ring('#121016', S * 0.0065);
  g.drawImage(src, 0, 0);
  return c;
}

export const studio = new Studio();

// making the busts that ship (public/characters/busts): the page is asked for each of them by a script. Dev builds only
if (import.meta.env.DEV) window.__studio = Object.assign(studio, { bake: async (id, S = 512) => {
  const { VrmChar, CHARACTERS } = await import('../chars/vrmChar.js');
  const ch = await VrmChar.load(CHARACTERS.find((c) => c.id === id)), out = {};
  for (const m of MOODS) out[m] = (await studio.shootTo(ch, m, S)).toDataURL('image/webp', 0.86);
  ch.dispose();
  return out;
} });
