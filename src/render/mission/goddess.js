import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import { fitTextures, lean } from '../lean.js';
import { U_TIME } from './ryftMesh.js';
import { place } from './goddess/cloth.js';
import { carve, measure, stature } from './goddess/face.js';
import { C, lookOf } from './goddess/shade.js';

// THE GREAT ONES WHO ARE NOT SCULPTED: each is one of the game's own VRoid people (public/ryfts/<type>.vrm, made by scripts/mission-lab/goddess-base.mjs
// out of the character creator), its face, its hair and its hands, and everything it wears made here over it. What is its own is in its design,
// goddess/<type>.js, which comes only with the mission that has it; what they share is here and in the other files of that folder.
//   isGoddess(type)                     there is such a design (if not, or if it does not come, the Ryft is as it was sculpted: ryftMesh.js)
//   await loadGoddess(type, color)      as the mission begins: it is made then, and waits to be asked for
//   const g = takeGoddess(type)         or null if it is not there yet (await loadGoddess(type, color), then)    dropGoddess(): none was needed
//                                       g: g.root, g.big, g.design, g.uniforms (as a sculpted Ryft's), g.pose(s, go), g.dispose()
// Inside g.root it is as tall as a person, in metres, and looks along +z; g.big is how many times that it is in the street.
// A design's default export: {
//   vrm: the file's name, big, glow: what it burns away in, when it is none of the Ryft's own colour
//   carve: carving({ … }) or any (point, iris) => point; stature: { head, neck, … }   (face.js)
//   glsl: { face, iris, skin, robe }, tone: { … }   (shade.js), eyes: { white, line, lash } their colours, wide: how far its top stands off it, in metres
//   part: (material's name) => how it is drawn, null: not at all, undefined: as always    paint(size) → the picture what it wears is cut from
//   dress({ vrm, body, rest, at, U, map, look }) → { update(s, go, P), dispose() }   (parts.js, drape.js)    pose: poser({ … })   (pose.js)
//   lights: [[radius, '', x, y, z, strength], …], lightColor; motes, pool: as LOOK's in ryftPose.js; each instead of LOOK's own
//   measure: true: g.measured, where things are on its face; twice: the Empress's only (below) }
const DESIGNS = {
  empress: () => import('./goddess/empress.js'),
  riftborn: () => import('./goddess/riftborn.js'),
  chronarch: () => import('./goddess/chronarch.js'),
  seraph: () => import('./goddess/seraph.js'),
};
export const isGoddess = (type) => type in DESIGNS;
const base = () => import.meta.env?.BASE_URL || './', file = (k) => fetch(`${base()}ryfts/${k}.vrm`).then((r) => { if (!r.ok) throw new Error(`${k}: ${r.status}`); return r.arrayBuffer(); });
const kept = new Map(), of = (type) => kept.get(type) || kept.set(type, { coming: null, spare: null, want: true }).get(type);
export function loadGoddess(type, color = 0xff8cc0) { const k = of(type); k.want = true; if (k.spare) return Promise.resolve(k.spare); return (k.coming ||= makeGoddess(type, color).then((g) => { k.coming = null; if (k.want) k.spare = g; else g.dispose(); return g; }, (e) => { k.coming = null; throw e; })); }
export function takeGoddess(type) { const k = of(type), g = k.spare; k.spare = null; return g; }
export function keepGoddess(type, g) { const k = of(type); if (!k.want || k.spare || k.coming) return false; g.root.removeFromParent(); k.spare = g; return true; } // (shown behind the loading picture, so that her shaders are made: the same one comes out to fight. Made anew she cost a quarter of a second, then)
export function dropGoddess() { for (const [type, k] of kept) { k.want = false; takeGoddess(type)?.dispose(); } }

const white = () => { const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.needsUpdate = true; return t; };
// what each of the VRoid's materials is to us, by VRoid's own names (a man's are the same)
const parts = ({ eyes: { white: w = 0xb8a4a8, line: l = 0x3a1018, lash = 0x2a0a10 } = {}, wide = 0.012 }) => [[/FaceMouth/, { kind: 5 }], [/EyeWhite/, { kind: 5, tint: w }], [/Eyeline/, { kind: 5, see: 1, tint: l }], [/Eyelash/, { kind: 5, see: 1, tint: lash }], [/Brow/, null], [/EyeIris/, { kind: 9, see: 2 }], [/EyeHighlight/, null], [/EyeExtra/, null], [/Face_\d+_SKIN/, { kind: 8, line: 1 }], [/SKIN/, { kind: 1, line: 1 }], [/HAIR/i, null], [/Shoes/, null], [/CLOTH/, { kind: 0, line: 1, robe: 1, wide }]];

export async function makeGoddess(type, color, design = null) {
  const X = design || (await DESIGNS[type]()).default, look = lookOf(X), PART = parts(X), tell = X.measure ? {} : null;
  const loader = new GLTFLoader(); loader.register((p) => new VRMLoaderPlugin(p)); const gltf = await loader.parseAsync(await file(X.vrm), ''), vrm = gltf.userData.vrm;
  VRMUtils.rotateVRM0(vrm); const none = []; vrm.scene.traverse((o) => { if (o.isMesh && o.geometry.index?.count === 0) none.push(o); }); for (const o of none) o.removeFromParent(); await fitTextures(vrm.scene); const root = new THREE.Group(), body = new THREE.Group(), bin = []; root.add(body); body.add(vrm.scene); body.updateMatrixWorld(true); root.name = 'goddess';
  const U = { uT: U_TIME, uCol: { value: C(X.glow ?? color) }, uBone: { value: new THREE.Vector3() }, uCrack: { value: 0 }, uFrown: { value: 0 }, uWild: { value: 0 }, uPh: { value: 0 }, uFlash: { value: 0 }, uIce: { value: 0 }, uMark: { value: 0 }, uGone: { value: 0 }, uHeat: { value: 0 }, uHead: { value: new THREE.Vector3() }, uAt: { value: new THREE.Vector4() } }, blank = white(); bin.push(blank);
  { const b = vrm.humanoid.getRawBoneNode('head'); vrm.scene.traverse((o) => { const i = o.isSkinnedMesh && /Face/.test(o.name) ? o.skeleton.bones.indexOf(b) : -1; if (i >= 0) U.uBone.value.setFromMatrixPosition(o.skeleton.boneInverses[i].clone().invert()); }); } const high = vrm.humanoid.getRawBoneNode('neck').getWorldPosition(new THREE.Vector3()).y, mid = vrm.humanoid.getRawBoneNode('spine').getWorldPosition(new THREE.Vector3()).y; if (tell) Object.assign(tell, measure(vrm, U.uBone.value)); if (X.carve) carve(vrm, U.uBone.value, X.carve); stature(vrm, X.stature);
  const H = vrm.humanoid, at = (n) => H.getRawBoneNode(n).getWorldPosition(new THREE.Vector3()), rest = place(vrm, at); U.uAt.value.set(high - 0.005, mid, 0, 0);
  // her own body, in our light
  const meshes = []; vrm.scene.traverse((o) => { if (o.isMesh) meshes.push(o); }); const made = new Map();
  for (const o of meshes) {
    { const q = o.geometry.groups; if (!X.twice && Array.isArray(o.material) && q.length > 1 && /SKIN|CLOTH/.test(o.material[0].name) && q.every((r) => r.start === q[0].start && r.count === q[0].count)) o.material = o.material[0]; } // (VRoid's own outline is the same triangles over again: ours is another mesh. twice: the Empress was approved with them drawn over again, and is kept so to the pixel)
    o.frustumCulled = false; const L = [].concat(o.material), out = L.map((m) => { if (made.has(m)) return made.get(m); const e = PART.find(([r]) => r.test(m.name)), own = X.part?.(m.name), p = own === undefined ? e && e[1] : own; let q = null; if (p) { q = look(U, { ...p, map: m.map || blank, cut: p.see ? 0.02 : m.alphaTest || 0, tint: p.tint ?? 0xffffff, both: m.side !== THREE.FrontSide || p.kind === 2, lift: p.see ? 1 : 0 }); q.line = p.line; if (m.normalMap) m.normalMap.dispose(); } made.set(m, q); return q; }), none = (blank.none ||= new THREE.MeshBasicMaterial({ visible: false }));
    if (out.every((q) => !q)) { o.visible = false; continue; } o.material = Array.isArray(o.material) ? out.map((q) => q?.m || none) : out[0].m; o.castShadow = out.some((q) => q?.line); o.renderOrder = out[0]?.m.transparent ? (/Iris/.test(L[0].name) ? 2 : /Highlight/.test(L[0].name) ? 4 : 3) : 0;
    if (out.some((q) => q?.line)) { const l = new THREE.SkinnedMesh(o.geometry, Array.isArray(o.material) ? out.map((q) => (q?.line ? q.ink : none)) : out[0].ink); l.bind(o.skeleton, o.bindMatrix); l.frustumCulled = false; l.morphTargetInfluences = o.morphTargetInfluences; l.morphTargetDictionary = o.morphTargetDictionary; l.name = 'goddess-line'; o.parent.add(l); l.position.copy(o.position); l.quaternion.copy(o.quaternion); l.scale.copy(o.scale); }
  }
  // her hair's own springs, in her own small space: however big she is, and wherever she flies, they are no stiffer for it
  // (those of the hair it came with are let go: that hair is not drawn, and nearly all the springs were its)
  const S = vrm.springBoneManager, hang = []; if (S) for (const j of [...S.joints]) { if (/_Hair/.test(j.bone.name)) { S.deleteJoint(j); continue; } j.center = body; hang.push({ j, p: j.settings.gravityPower, d: j.settings.gravityDir.clone() }); } S?.setInitState?.(); S?.reset();
  const map = X.paint(lean() ? 1024 : 2048); bin.push(map); const W = X.dress({ vrm, body, rest, at, U, map, look }), P = {}, mem = { blink: 2 + Math.random() * 2 }, EVERY = lean() ? 1 / 32 : 1 / 76, late = { d: 0, x: 0, y: 0, z: 0, turn: 0 }; let was = null;
  const g = {
    root, vrm, uniforms: U, wear: W, design: X, big: X.big, type, places: rest, measured: tell, held: mem,
    // s: what it is at. t: seconds, d: since the last picture, v: how fast it goes, W: 0 to 1 as it winds up, A: 1 as it strikes and back to 0 after, p: how far through the
    // strike it is (a beam's is seconds long), daz, reel: 0 to 1, kind and id: of the attack ('' when there is none), ph: its phase, shield: 1 behind its wards, st: the state by name.
    // go: how it moved since the last picture, in its own metres { x, y, z, turn } and, smoothed, sx, sz
    // All of it, every fold, is worked out anew each time: on a phone 30 times a second at most, and on a screen that shows 144 pictures a second every other one. What went by between is made up for; a new attack never waits
    pose(s, go) {
      late.d += s.d; for (const k of ['x', 'y', 'z', 'turn']) late[k] += go[k] || 0; if (s.d > 0 && late.d < EVERY && was === s.st + s.id) return; was = s.st + s.id; s = { ...s, d: late.d }; go = { ...go, x: late.x, y: late.y, z: late.z, turn: late.turn }; late.d = late.x = late.y = late.z = late.turn = 0;
      X.pose(vrm, P, s, mem, rest); const g = 0.25 + Math.min(0.5, s.v * 0.05);
      for (const { j, p, d } of hang) { const q = Math.sin(s.t * 1.7 + j.bone.position.x * 30) * 0.05; j.settings.gravityPower = p + g * 0.35; j.settings.gravityDir.copy(d).multiplyScalar(0.4).add({ x: q * 4, y: 0.35, z: -0.5 - s.v * 0.12 }).normalize(); }
      vrm.update(Math.min(0.05, s.d)); root.updateWorldMatrix(true, true); H.getRawBoneNode('head').getWorldPosition(U.uHead.value); U.uHead.value.y += 0.07 * root.getWorldScale(mem.sc ||= new THREE.Vector3()).y; W.update(s, go, P); const e = 1 - Math.exp(-Math.min(0.05, s.d) * 6); U.uWild.value += (P.wild - U.uWild.value) * (P.wild > U.uWild.value ? e * 2.5 : e); U.uFrown.value = P.angry; U.uPh.value += (s.ph - U.uPh.value) * e * 0.3; U.uCrack.value += ((s.ph ? 1 : s.daz * 0.6) - U.uCrack.value) * e * 0.3;
    },
    dispose() { root.removeFromParent(); for (const q of made.values()) if (q) { q.m.dispose(); q.ink.dispose(); } for (const x of bin) { x.none?.dispose(); x.dispose(); } W.dispose(); VRMUtils.deepDispose(vrm.scene); },
  };
  g.pose({ t: 0, d: 0.05, v: 0, W: 0, A: 0, daz: 0, reel: 0, kind: '', id: '', st: '', p: 0, ph: 0, shield: 0 }, { x: 0, y: 0, z: 0, turn: 0, sx: 0, sz: 0 }); return g; // (never seen as she was made, with her arms out)
}
