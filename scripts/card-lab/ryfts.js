// THE RYFTS for their cards: the game's own (src/render/mission/ryftModels.js), stood in a pose and handed to Blender facet by facet
// (blender/ryft.py). take() gives every one: where its corners are, how near each is to a burning point, and which of it is core
import * as THREE from 'three';
import { makeRyft } from '/src/render/mission/ryftModels.js'; import { RYFTS } from '/src/data/ryfts.js';
const POSES = {
  shadling: [['', (P) => { P.legs0.rotation.y = 0.3; P.legs1.rotation.y = -0.28; P.legs0.position.y = 0.06; }], ['-b', (P) => { P.legs0.rotation.y = -0.3; P.legs1.rotation.y = 0.3; }]],
  stalker: [['', (P) => { P.armL.rotation.set(-1.05, 0.95, 0.35); P.armR.rotation.set(-1.75, -0.75, -0.35); P.tail.rotation.set(-0.12, 0.25, 0); }]],
  ravager: [['', (P) => { P.armR.rotation.set(-2.55, 0, -0.35); P.armL.rotation.set(-0.55, 0, 0.12); P.legL.rotation.x = -0.35; P.legR.rotation.x = 0.3; P.plateL.rotation.y = 0.5; P.plateR.rotation.y = -0.5; }]],
  riftborn: [['', (P) => { P.hand1.rotation.z = 0.62; P.hand2.rotation.z = -0.95; P.ring.rotation.z = 0.12; P.orbit.rotation.y = 0.3; }]],
};
window.take = () => { const out = {}; for (const k in POSES) for (const [n, pose] of POSES[k]) { const m = makeRyft(k, RYFTS[k]); pose(m.P); m.root.updateMatrixWorld(true); const pos = [], tip = [], core = []; m.root.traverse((o) => { if (!o.isMesh) return; const g = o.geometry, p = g.attributes.position, b = g.attributes.aB, v = new THREE.Vector3(), c = o.material !== m.dark ? 1 : 0; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); pos.push(+v.x.toFixed(4), +(-v.z).toFixed(4), +v.y.toFixed(4)); tip.push(+b.getW(i).toFixed(3)); core.push(c); } }); out[k + n] = { pos, tip, core, color: RYFTS[k].color }; } return JSON.stringify(out); };
window.ready = true;
