import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import { retargetKatanaVrm } from './katana.js';
import { Hand } from './handIK.js';
import { mergeByMaterial } from './npcVrm.js';

// Playable VRM characters (VRoid Hub models, see public/characters/CREDITS.txt) animated with Mixamo clips retargeted
// at load time onto the VRM humanoid. The retarget follows three-vrm's Mixamo example: every Mixamo bone's rotation
// is re-expressed relative to its rest pose and applied to the matching normalized VRM bone, and the hips translation
// is rescaled to the model's leg length. Root motion is stripped (the controller moves the character), keeping only the
// clip's own bob so loops stay seamless.

// Each character has one or more outfits: separate VRM models of the same character published by its creator
// (every outfit's file and licence is listed in public/characters/CREDITS.txt). The first outfit is the default.
export const CHARACTERS = [
  { id: 'rachael', name: 'Rachael', thumb: 'rachael.png', blurb: 'Goth vampire · agile', by: 'Banjo Boi',
    outfits: [
      { id: 'goth', name: 'Goth', file: 'rachael.vrm', thumb: 'rachael.png' },
      { id: 'vampire', name: 'Vampire Dress', file: 'outfits/rachael_vampire.vrm', thumb: 'outfits/rachael_vampire.jpg' },
      { id: 'dream', name: 'Dream', file: 'outfits/rachael_dream.vrm', thumb: 'outfits/rachael_dream.jpg' },
      { id: 'xmas', name: 'Christmas', file: 'outfits/rachael_xmas.vrm', thumb: 'outfits/rachael_xmas.jpg' },
    ] },
  { id: 'remi', name: 'Ayame Remi', thumb: 'remi.jpg', blurb: 'Light on her feet', by: 'ゔぁんそこ',
    outfits: [
      { id: 'swim', name: 'Summer Swimsuit', file: 'remi.vrm', thumb: 'remi.jpg' },
      { id: 'rider', name: 'Rider Suit', file: 'outfits/remi_rider.vrm', thumb: 'outfits/remi_rider.jpg' },
      { id: 'ninja', name: 'Ninja', file: 'outfits/remi_ninja.vrm', thumb: 'outfits/remi_ninja.jpg' },
      { id: 'coat', name: 'Long Coat', file: 'outfits/remi_coat.vrm', thumb: 'outfits/remi_coat.jpg' },
      { id: 'cat', name: 'Black Cat', file: 'outfits/remi_cat.vrm', thumb: 'outfits/remi_cat.jpg' },
      { id: 'dress', name: 'Black Dress', file: 'outfits/remi_dress.vrm', thumb: 'outfits/remi_dress.jpg' },
      { id: 'hoodie', name: 'Hoodie', file: 'outfits/remi_hoodie.vrm', thumb: 'outfits/remi_hoodie.jpg' },
      { id: 'yukata', name: 'Yukata', file: 'outfits/remi_yukata.vrm', thumb: 'outfits/remi_yukata.jpg' },
    ] },
  { id: 'emo', name: 'Kuro', thumb: 'emo.png', blurb: 'Hoodie runner · steady', by: 'Em0 MFXXX',
    outfits: [{ id: 'hoodie', name: 'Hoodie', file: 'emo.vrm', thumb: 'emo.png' }] },
];

// Colourways: a true recolour (not a multiply) of a model's clothing or hair. VRoid exports name their materials
// *_CLOTH and *_HAIR; those get a small patch at the end of the MToon shader that maps the shaded colour's
// brightness onto the chosen colour, so even black clothes can turn red and green hair can go silver.
export const SWATCHES = [
  null, '#1e1e24', '#f2f2f4', '#c41e3a', '#ff7ec4', '#8a5cff', '#3a78ff', '#22c7b8', '#e6b24a', '#b8c0cc',
];
export function applyColours(vrm, { cloth = null, hair = null } = {}) {
  vrm.scene.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      const kind = /_CLOTH/.test(m.name) ? 'cloth' : /_HAIR/.test(m.name) ? 'hair' : null;
      if (!kind || !m.isShaderMaterial) continue;
      if (!m.userData.recolor) patchRecolor(m);
      const hex = kind === 'cloth' ? cloth : hair;
      m.userData.recolor.amt.value = hex ? 1 : 0;
      if (hex) m.userData.recolor.tint.value.set(hex);
    }
  });
}
export function patchRecolor(m) {
  const u = (m.userData.recolor = { tint: { value: new THREE.Color() }, amt: { value: 0 } });
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    sh.uniforms.uRecolorTint = u.tint; sh.uniforms.uRecolorAmt = u.amt;
    sh.fragmentShader = 'uniform vec3 uRecolorTint;\nuniform float uRecolorAmt;\n' + sh.fragmentShader.replace('#include <tonemapping_fragment>', `
      if (uRecolorAmt > 0.0) {
        float lum = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114));
        vec3 rc = uRecolorTint * (0.12 + lum * 1.15) + max(vec3(0.0), vec3(lum - 0.85)) * 0.6;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, rc, uRecolorAmt);
      }
      #include <tonemapping_fragment>`);
  };
  m.customProgramCacheKey = () => (prevKey ? prevKey.call(m) : '') + '|recolor';
  m.needsUpdate = true;
}

// clip name -> [file, root mode]: 'loop' strips all drift, 'xz' keeps the vertical motion (jumps, landings)
const CLIPS = {
  idle: ['idle', 'loop'], run: ['run', 'loop'], sprint: ['sprint', 'loop'], jump: ['jump', 'xz'], fall: ['fall', 'loop'],
  land: ['land', 'xz'], climb_up: ['climb_up', 'loop'], climb_down: ['climb_down', 'loop'], wallrun: ['wallrun', 'loop'],
  wall_start: ['wall_start', 'curve'],
};
const ONCE = new Set(['jump', 'land', 'wall_start']);

// The clips ship baked (scripts/build-vrm-clips.mjs): rotations already re-expressed relative to the Mixamo rest
// pose and keyed by VRM humanoid bone, so only the per-model part of the retarget happens here.
export const BASE = '/characters/';
let packPromise = null;
export const loadVrmPack = () => (packPromise ||= Promise.all([
  fetch(`${BASE}anims/vrm.json`).then((r) => { if (!r.ok) throw new Error(`vrm.json ${r.status}`); return r.json(); }),
  fetch(`${BASE}anims/vrm.bin`).then((r) => { if (!r.ok) throw new Error(`vrm.bin ${r.status}`); return r.arrayBuffer(); }),
]).then(([meta, bin]) => ({ meta, bin })).catch((e) => { packPromise = null; throw e; }));

const _v = new THREE.Vector3();

export function retarget(pack, vrm, name, mode, file = name) {
  let curve = null;
  const src = pack.meta.clips[file];
  const tracks = [];
  const vrmHips = vrm.humanoid.getNormalizedBoneNode('hips').getWorldPosition(_v).y - vrm.scene.getWorldPosition(new THREE.Vector3()).y;
  const scale = Math.abs(vrmHips) / src.hips;
  const v0 = vrm.meta?.metaVersion === '0';
  for (const track of src.tracks) {
    const { bone, prop } = track;
    const node = vrm.humanoid.getNormalizedBoneNode(bone);
    if (!node) continue;
    const n = track.n, times = new Float32Array(pack.bin, track.t, n).slice();
    if (prop === 'quaternion') {
      const vals = new Float32Array(pack.bin, track.v, n * 4).slice();
      if (v0) for (let i = 0; i < vals.length; i += 4) { vals[i] = -vals[i]; vals[i + 2] = -vals[i + 2]; }
      tracks.push(new THREE.QuaternionKeyframeTrack(`${node.name}.${prop}`, times, vals));
    } else if (bone === 'hips' && prop === 'position') {
      const raw = new Float32Array(pack.bin, track.v, n * 3), vals = new Float32Array(raw.length);
      for (let i = 0; i < vals.length; i++) vals[i] = (v0 && i % 3 !== 1 ? -raw[i] : raw[i]) * scale;
      // root motion: the controller owns translation. Remove the clip's drift so it plays in place
      const x0 = vals[0], y0 = vals[1], z0 = vals[2];
      const dx = vals[(n - 1) * 3] - x0, dy = vals[(n - 1) * 3 + 1] - y0, dz = vals[(n - 1) * 3 + 2] - z0;
      // 'curve': keep the clip's rise and forward travel as data (the controller moves the body along it) and play
      // the clip itself fully in place
      if (mode === 'curve') {
        curve = { times: Array.from(times), rise: [], fwd: [] };
        for (let k = 0; k < n; k++) { curve.rise.push(vals[k * 3 + 1] - y0); curve.fwd.push(Math.hypot(vals[k * 3] - x0, vals[k * 3 + 2] - z0)); }
      }
      for (let k = 0; k < n; k++) {
        const f = n > 1 ? k / (n - 1) : 0;
        if (mode === 'curve') { vals[k * 3] = x0; vals[k * 3 + 1] = y0; vals[k * 3 + 2] = z0; continue; }
        if (mode === 'xz') { vals[k * 3] = x0; vals[k * 3 + 2] = z0; }
        else { vals[k * 3] -= dx * f; vals[k * 3 + 2] -= dz * f; }
        if (mode === 'loop') vals[k * 3 + 1] -= dy * f;
      }
      tracks.push(new THREE.VectorKeyframeTrack(`${node.name}.${prop}`, times, vals));
    }
  }
  const clip = new THREE.AnimationClip(name, src.dur, tracks);
  if (curve) clip.rootCurve = curve;
  return clip;
}

// mirror a clip left <-> right on the normalized humanoid (the wall run clip has the wall on one side only)
function mirrorClip(clip, vrm, name) {
  const H = vrm.humanoid, byNode = {};
  for (const b of Object.keys(H.humanBones)) { const n = H.getNormalizedBoneNode(b); if (n) byNode[n.name] = b; }
  const swap = (b) => (b.startsWith('left') ? 'right' + b.slice(4) : b.startsWith('right') ? 'left' + b.slice(5) : b);
  const tracks = [];
  for (const t of clip.tracks) {
    const [node, prop] = t.name.split('.');
    const b = byNode[node];
    const m = b && H.getNormalizedBoneNode(swap(b));
    if (!m) continue;
    const vals = Float32Array.from(t.values);
    if (prop === 'quaternion') for (let i = 0; i < vals.length; i += 4) { vals[i + 1] = -vals[i + 1]; vals[i + 2] = -vals[i + 2]; }
    else if (prop === 'position') for (let i = 0; i < vals.length; i += 3) vals[i] = -vals[i];
    tracks.push(new t.constructor(`${m.name}.${prop}`, t.times, vals));
  }
  return new THREE.AnimationClip(name, clip.duration, tracks);
}

// THE INK LINE. VRoid exports often ship with MToon's own outline switched off (width 0), which left the player
// as the one thing in the street without the cel outline every pedestrian has. So each skinned mesh gets a twin
// that shares its geometry, skeleton and morphs: a back-face shell pushed out along the skinned normals (thin up
// close, a little thicker further off so it still reads), in the outline colour the model's own materials name.
// The eyes, brows, lashes and mouth get none (they're decals on the face), and neither do double-sided or cut-out
// cards such as hair strands.
const NO_INK = /EYE|Eyeline|Eyelash|Brow|Mouth|FaceEye/i;
function inkMaterial(col) {
  const m = new THREE.MeshBasicMaterial({ color: col, side: THREE.BackSide });
  m.name = 'vrm-ink';
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <skinning_vertex>', `#include <skinning_vertex>
      {
        vec4 vpI = modelViewMatrix * vec4(transformed, 1.0);
        float nl = length(objectNormal);
        if (nl > 1e-4) transformed += objectNormal / nl * clamp(0.0016 + 0.0007 * length(vpI.xyz), 0.0, 0.012);
      }`);
  };
  m.customProgramCacheKey = () => 'vrm-ink';
  return m;
}
export function inkOutline(vrm) {
  const meshes = [];
  vrm.scene.traverse((o) => { if (o.isSkinnedMesh && !o.userData.ink) meshes.push(o); });
  const cache = new Map();
  const ink = (src) => {
    // single-sided, opaque surfaces only: a shell round a double-sided or cut-out card (hair strands, lace) shows as a solid dark sheet
    if (!src || src.isOutline || NO_INK.test(src.name || '') || src.transparent || src.alphaTest > 0 || src.side !== THREE.FrontSide) return null;
    const c = src.outlineColorFactor ? src.outlineColorFactor.clone() : new THREE.Color(0x2a1a22);
    // a very dark, slightly warm line (the model's own colour if it names one)
    c.lerp(new THREE.Color(0x0c080b), 0.7); // (unlit, so kept very dark: it mustn't glow round the figure at night)
    const key = c.getHexString();
    if (!cache.has(key)) cache.set(key, inkMaterial(c));
    return cache.get(key);
  };
  const hidden = new THREE.MeshBasicMaterial({ visible: false });
  for (const o of meshes) {
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const out = mats.map((m) => ink(m) || hidden);
    if (out.every((m) => m === hidden)) continue;
    const l = new THREE.SkinnedMesh(o.geometry, Array.isArray(o.material) ? out : out[0]);
    l.name = `${o.name}_ink`;
    l.userData.ink = true;
    l.bind(o.skeleton, o.bindMatrix);
    l.bindMode = o.bindMode;
    l.position.copy(o.position); l.quaternion.copy(o.quaternion); l.scale.copy(o.scale);
    if (o.morphTargetInfluences) { l.morphTargetInfluences = o.morphTargetInfluences; l.morphTargetDictionary = o.morphTargetDictionary; }
    l.castShadow = false; l.receiveShadow = false; l.frustumCulled = false;
    l.renderOrder = o.renderOrder;
    o.parent.add(l);
  }
}

export class VrmChar {
  // def: a CHARACTERS entry; outfit: one of its outfits (default: the first)
  static async load(def, outfit, onProgress) {
    outfit = outfit || def.outfits[0];
    const loader = new GLTFLoader();
    loader.register((p) => new VRMLoaderPlugin(p));
    const packP = loadVrmPack();
    const gltf = await loader.loadAsync(BASE + outfit.file, (e) => onProgress?.(e.total ? e.loaded / e.total : 0));
    const vrm = gltf.userData.vrm;
    VRMUtils.removeUnnecessaryVertices(gltf.scene);
    VRMUtils.combineSkeletons?.(gltf.scene);
    VRMUtils.rotateVRM0(vrm);             // VRM 0.x faces -Z; face +Z like everything else
    vrm.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    // one draw per material, not one per piece (a VRoid head of hair is ~100 pieces of one material on one
    // skeleton); the face keeps its own meshes for the expressions
    vrm.scene.updateMatrixWorld(true);
    try { mergeByMaterial(vrm.scene, true); } catch (e) { console.warn('vrm merge failed', e); }
    try { inkOutline(vrm); } catch (e) { console.warn('vrm outline failed', e); }
    vrm.scene.updateMatrixWorld(true);
    const pack = await packP;
    const c = new VrmChar(def, vrm);
    c.outfit = outfit;
    for (const [name, [file, mode]] of Object.entries(CLIPS)) c.addClip(name, retarget(pack, vrm, name, mode, file));
    c.addClip('wallrun_m', mirrorClip(c.actions.wallrun.getClip(), vrm, 'wallrun_m'));
    // hands, measured on the rest pose: finger grips and where a handle sits in the fist
    const nb = (b) => vrm.humanoid.getNormalizedBoneNode(b);
    c.hands = { left: new Hand(nb, vrm.scene, 'left'), right: new Hand(nb, vrm.scene, 'right') };
    // the anime katana pack, retargeted onto this body (needs the rest pose, so before anything plays)
    try {
      const kat = await retargetKatanaVrm(vrm);
      if (kat) { c.katana = kat; for (const clip of kat.clips) c.addClip(clip.name, clip); }
      if (kat?.walk) { c.addClip('walk', kat.walk); c.walkSpeed = kat.walk.speed; }
    } catch (e) { console.warn('katana retarget failed', e); }
    c.play('idle', { fade: 0 });
    c.mixer.update(0);
    return c;
  }

  constructor(def, vrm) {
    this.def = def;
    this.vrm = vrm;
    this.root = new THREE.Group();
    this.root.add(vrm.scene);
    this.mixer = new THREE.AnimationMixer(vrm.scene);
    this.actions = {};
    this.current = null; this.currentName = '';
    const box = new THREE.Box3().setFromObject(vrm.scene);
    this.height = box.max.y - box.min.y;
  }

  addClip(name, clip) {
    const a = this.mixer.clipAction(clip);
    if (ONCE.has(name)) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
    this.actions[name] = a;
  }

  // crossfade to a clip; restart replays a one-shot from `time`
  play(name, { fade = 0.2, speed = 1, time = 0, restart = false } = {}) {
    const a = this.actions[name];
    if (!a) return;
    if (this.current === a && !restart) { a.timeScale = speed; return; }
    a.reset(); a.time = time; a.timeScale = speed; a.setEffectiveWeight(1); a.play();
    if (this.current && this.current !== a) this.current.crossFadeTo(a, fade, false);
    else if (fade > 0 && this.current !== a) a.fadeIn(fade);
    this.current = a; this.currentName = name;
  }
  // drive the playing clip by time (sword moves follow a time-warp curve)
  scrub(t) { const a = this.current; if (!a) return; a.timeScale = 0; a.paused = false; a.time = t; }
  done() { const a = this.current; return !a || (a.loop === THREE.LoopOnce && a.time >= a.getClip().duration - 1e-3); }

  update(dt) {
    this.mixer.update(dt);
    this.onPose?.(dt);                // overrides on the normalized bones (sword grip) before they reach the mesh
    this.vrm.update(dt);              // humanoid -> raw bones, spring-bone hair and cloth, expressions
  }

  dispose() {
    this.root.removeFromParent();
    VRMUtils.deepDispose(this.vrm.scene);
  }
}
