// The ready-made characters (src/creator/looks.js), one picture each, for looks.mjs
import * as THREE from 'three';
import { VrmChar } from '../../src/render/chars/vrmChar.js';
import { defOf } from '../../src/creator/mine.js';
import { clean, settle } from '../../src/creator/recipe.js';
import { LOOKS } from '../../src/creator/looks.js';
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(1); document.body.appendChild(r.domElement);
const scene = new THREE.Scene(), key = new THREE.DirectionalLight(0xffffff, Math.PI * .8), cam = new THREE.PerspectiveCamera(14, 1, .1, 60), v = new THREE.Vector3(); scene.background = new THREE.Color('#d6dbe5'); scene.add(key, key.target, new THREE.AmbientLight(0xffffff, .3));
window.IDS = LOOKS.map((x) => x.id);
// what is lost of a look when it is made safe (a piece that cannot be worn with the rest), or nothing
window.lost = () => LOOKS.map((x) => { const q = clean(x.r), l = settle(JSON.parse(JSON.stringify(x.r))); for (const p in x.r.gear) if (q.gear[p] !== x.r.gear[p]) l.push(p); for (const k in x.r.dye) for (const n in x.r.dye[k]) if (q.dye[k]?.[n] !== x.r.dye[k][n]) l.push(k + '.' + n); return l.length ? x.id + ': ' + l.join(', ') : ''; }).filter(Boolean);
window.take = async (n, w = 448, h = 896, yaw = .25, tall = 1.9, cy = .9) => { r.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); const c = await VrmChar.load(defOf(LOOKS[n].r), null, null, ['idle']); c.root.traverse((m) => { m.frustumCulled = false; }); c.applyLook({}); for (let k = 0; k < 40; k++) c.update(1 / 60); scene.add(c.root); c.root.updateWorldMatrix(true, true);
  const k = c.vrm.humanoid.getRawBoneNode('head').getWorldPosition(v).y / 1.4, d = tall * k / 2 / Math.tan(7 * Math.PI / 180); cam.position.set(Math.sin(yaw) * d, cy * k + d * .04, Math.cos(yaw) * d); cam.lookAt(0, cy * k, 0); key.position.set(Math.sin(yaw - .5), 1, Math.cos(yaw - .5)); r.render(scene, cam); const o = r.domElement.toDataURL('image/png').slice(22); c.dispose(); return o; };
// any recipe from several sides, close: for looking at one piece. views: [yaw, tall, middle height]
window.sides = async (q, views, w = 420, h = 520) => { r.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); const c = await VrmChar.load(defOf(clean(q)), null, null, ['idle', 'run']); c.root.traverse((m) => { m.frustumCulled = false; }); c.applyLook({}); for (let k = 0; k < 40; k++) c.update(1 / 60); scene.add(c.root); c.root.updateWorldMatrix(true, true); const k = c.vrm.humanoid.getRawBoneNode('head').getWorldPosition(v).y / 1.4, out = [];
  for (const [yaw, tall, cy] of views) { const d = tall * k / 2 / Math.tan(7 * Math.PI / 180); cam.position.set(Math.sin(yaw) * d, cy * k + d * .10, Math.cos(yaw) * d); cam.lookAt(0, cy * k, 0); key.position.set(Math.sin(yaw - .5), 1, Math.cos(yaw - .5)); r.render(scene, cam); out.push(r.domElement.toDataURL('image/jpeg', .92).slice(23)); } c.dispose(); return out; };
// both packs worn across, on every hoodie and one shirt: for straps.mjs
let worn = []; window.strapped = (male) => { worn = (male ? ['Hoodie', 'Sleeveless hoodie', 'Big hoodie', 'V-neck shirt'] : ['Hoodie', 'Cropped hoodie', 'Sleeveless hoodie', 'Big hoodie', 'V-neck shirt']).flatMap((top) => [34, 35].map((n) => ({ male, cup: 'C', skin: '#a8714e', hair: 'short', hue: 'black', top, bottom: 'Cargo trousers', shoes: 'Trainers', gear: { waist: n }, dye: { top: { col: '#f0762a', alt: '#f0f0f4' }, waist: { col: '#2c2d38', glow: '#c8ff3a', alt: '#c8ff3a' } } }))); return worn.length; };
window.strap = (k) => { const s = worn[k].gear.waist === 34 ? 1 : -1; return sides(worn[k], [[.3, .8, 1.2], [-.9 * s, .42, 1.3], [2.6 * s, .8, 1.15], [1.9 * s, .8, 1.15]]); };
document.title = 'ready';
