// THE CARD STUDIO: the pictures on the Mythics cards (data/vending.js) and their packs, shot of the game's own
// characters (cast.js, made with the character creator from CC0 bodies: free to use anywhere, as the cards may be sold one day).
// node scripts/card-lab/shoot.mjs, with the dev server up
import * as THREE from 'three';
import { VrmChar } from '/src/render/chars/vrmChar.js';
import { clean } from '/src/creator/recipe.js';
import { defOf } from '/src/creator/mine.js';
import { CAST } from './cast.js';
import { CARDS } from '/src/data/vending.js';
import { SCENES } from './scenes.js';
import { PEOPLE, handOver } from './people.js';

export const R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
R.setPixelRatio(1); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; document.body.append(R.domElement);
const V = (x, y, z) => new THREE.Vector3(x, y, z), D = Math.PI / 180, kept = new Map();
export async function actor(id) {
  if (kept.has(id)) return kept.get(id);
  const ch = await VrmChar.load(defOf(clean(CAST[id]))); ch.applyLook({});
  ch.root.traverse((m) => { m.frustumCulled = false; if (m.isMesh && !m.userData.ink) m.castShadow = true; }); if (ch.pet) ch.pet.root && (ch.pet.root.visible = false);
  const v = ch.vrm.meta?.metaVersion === '0' ? -1 : 1, q = new THREE.Quaternion(), pq = new THREE.Quaternion(), A = V(), B = V(), C = V();
  const turn = (n, from, to) => { q.setFromUnitVectors(from.normalize(), to.normalize()); n.parent.getWorldQuaternion(pq); n.quaternion.premultiply(pq).premultiply(q).premultiply(pq.invert()); n.updateMatrixWorld(true); };
  const a = { ch, v,
    // limb: 'leftArm' … 'rightLeg'; its end goes to T (world), its joint toward pole
    reach(limb, T, pole) { const s = limb.startsWith('left') ? 'left' : 'right', k = limb.endsWith('Arm') ? ['UpperArm', 'LowerArm', 'Hand'] : ['UpperLeg', 'LowerLeg', 'Foot'], [n1, n2, n3] = k.map((x) => a.bone(s + x)); n1.updateWorldMatrix(true, true); n1.getWorldPosition(A); n2.getWorldPosition(B); n3.getWorldPosition(C); const l1 = A.distanceTo(B), l2 = B.distanceTo(C), d = T.clone().sub(A), L = Math.min(d.length(), (l1 + l2) * 0.998); d.normalize(); const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), y = Math.sqrt(Math.max(0, l1 * l1 - x * x)), p = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(), E = A.clone().addScaledVector(d, x).addScaledVector(p, y), end = A.clone().addScaledVector(d, L); turn(n1, B.clone().sub(A), E.clone().sub(A)); n2.getWorldPosition(B); n3.getWorldPosition(C); turn(n2, C.clone().sub(B), end.sub(B)); },
    // a hand: where its fingers point and where its palm looks
    palm(s, fingers, normal) { const n = a.bone(s + 'Hand'), X = fingers.clone().normalize().multiplyScalar((s === 'left' ? 1 : -1) * v), Y = normal.clone().multiplyScalar(-1); Y.addScaledVector(X, -Y.dot(X)).normalize(); n.parent.getWorldQuaternion(pq); n.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, X.clone().cross(Y))).premultiply(pq.invert()); n.updateMatrixWorld(true); },
    flat(s, yaw) { const n = a.bone(s + 'Foot'); n.parent.getWorldQuaternion(pq); n.quaternion.setFromAxisAngle(V(0, 1, 0), (yaw + (v < 0 ? 180 : 0)) * D).premultiply(pq.invert()); n.updateMatrixWorld(true); },
    at: (b2) => a.bone(b2).getWorldPosition(V()), H: ch.vrm.humanoid, bone: (b) => ch.vrm.humanoid.getNormalizedBoneNode(b), raw: (b, v = V()) => ch.vrm.humanoid.getRawBoneNode(b).getWorldPosition(v) };
  kept.set(id, a); return a;
}
// a: an actor; o: { clip, t, bones: { name: [x, y, z] }, face, yaw, at, settle }. The hair and the cloth come to rest in it
export function posed(a, { clip = 'idle', t = 0, bones = null, add = null, face = null, yaw = 0, at = [0, 0, 0], tip = [0, 0], settle = 90, flow = 0, rig = null, dy = 0 }) {
  const { ch } = a; ch.play(clip, { fade: 0, restart: true }); ch.mixer.update(0); const hy = a.bone('hips').position.y;
  ch.root.position.set(...at); ch.root.rotation.set(tip[0], yaw * D, tip[1], 'YXZ');
  const E = ch.vrm.expressionManager; for (const k of ['happy', 'angry', 'sad', 'relaxed', 'surprised', 'blink', 'blinkLeft', 'aa', 'ih', 'ou', 'ee', 'oh']) E?.setValue(k, face?.[k] || 0);
  const q = new THREE.Quaternion(), e = new THREE.Euler();
  ch.onPose = () => { if (bones) for (const b in bones) a.bone(b)?.rotation.set(...bones[b]); if (add) for (const b in add) a.bone(b)?.quaternion.multiply(q.setFromEuler(e.set(...add[b]))); if (dy) a.bone('hips').position.y = hy + dy; ch.root.updateMatrixWorld(true); rig?.(a); };
  for (let i = 0; i < settle; i++) { ch.scrub(Math.max(0, t - (flow ? (settle - i) / 60 * flow : 0))); ch.update(1 / 60); }
  ch.root.updateMatrixWorld(true);
}
// every clip at several moments, to choose from
window.contact = async (id, L, yaw = 20, c = 260) => { const a = await actor(id), o = document.createElement('canvas'); o.width = c * L[0][1].length; o.height = c * L.length; const g = o.getContext('2d'), S = new THREE.Scene(), k = new THREE.DirectionalLight(0xffffff, 2.4); k.position.set(1, 1.5, 2); S.background = new THREE.Color('#8d97a8'); S.add(k, new THREE.AmbientLight(0xffffff, 0.8), a.ch.root); const cam = new THREE.PerspectiveCamera(24, 1, 0.1, 50); cam.position.set(0, 1.2, 5.6); cam.lookAt(0, 0.85, 0); R.setSize(c, c, false);
  for (const [j, [clip, T]] of L.entries()) for (const [i, t] of T.entries()) { posed(a, { clip, t, yaw, settle: 12 }); const p = a.raw('hips'); cam.position.set(p.x, 1.2, 5.6 + p.z); cam.lookAt(p.x, 0.9, p.z); R.render(S, cam); g.drawImage(R.domElement, i * c, j * c); g.fillStyle = '#fff'; g.font = '16px sans-serif'; g.fillText(`${clip} ${t}`, i * c + 6, j * c + 18); } S.remove(a.ch.root); return o.toDataURL('image/jpeg', 0.9).split(',')[1]; };
// the twelve side by side
window.cast = async (ids, yaw = 20, c = 420) => { const o = document.createElement('canvas'); o.width = c * 6; o.height = c * 1.5 * Math.ceil(ids.length / 6); const g = o.getContext('2d'), S = new THREE.Scene(), k = new THREE.DirectionalLight(0xffffff, 2.4); k.position.set(1, 1.5, 2); S.background = new THREE.Color('#8d97a8'); S.add(k, new THREE.AmbientLight(0xffffff, 0.8)); const cam = new THREE.PerspectiveCamera(18, 1 / 1.5, 0.1, 50); cam.position.set(0, 1, 6.4); cam.lookAt(0, 0.86, 0); R.setSize(c, c * 1.5, false);
  for (const [i, id] of ids.entries()) { const a = await actor(id); S.add(a.ch.root); posed(a, { yaw, settle: 30 }); R.render(S, cam); S.remove(a.ch.root); g.drawImage(R.domElement, (i % 6) * c, Math.floor(i / 6) * c * 1.5); } return o.toDataURL('image/jpeg', 0.92).split(',')[1]; };
window.IDS = CARDS.map((c) => c.id);
window.shot = async (id, W = 1600, H = 1600, ss = 2, type = 'image/png') => (await SCENES[id]({ R, W, H, ss })).toDataURL(type, 0.93).split(',')[1];
window.cutOut = async (W = 2000) => (await SCENES.falls({ R, W, H: W, ss: 2, bare: true })).toDataURL('image/png').split(',')[1]; // (the dragon on nothing, for prints.js)
window.PEOPLE = Object.keys(PEOPLE); window.person = (id) => handOver(R, actor, posed, id); // (for Blender)
window.ready = true;
