// (vrm.mjs) the game's own model, sized as the game sizes it, against the file: how far apart the same point is, standing and in a pose
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { VRMLoaderPlugin } from '@pixiv/three-vrm';
const load = async (b) => { const l = new GLTFLoader(); l.register((p) => new VRMLoaderPlugin(p)); return (await l.parseAsync(b.buffer ? b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) : b.slice(0), '')).userData.vrm; };
export async function open(base, file, r) {
  const a = await load(base), b = await load(file), raw = (v, n) => v.humanoid.getRawBoneNode(n), chest = raw(a, 'chest') || raw(a, 'spine'); a.scene.scale.setScalar(r.height); chest.scale.setScalar(r.build); raw(a, 'neck').scale.setScalar(1 / r.build); for (const s of ['left', 'right']) (raw(a, s + 'Shoulder') || raw(a, s + 'UpperArm')).scale.setScalar(1 / r.build);
  const off = []; let points = 0; for (const pose of [0, 1]) { for (const v of [a, b]) { if (pose) { raw(v, 'leftUpperArm').rotation.set(.3, .4, 1); raw(v, 'rightUpperLeg').rotation.set(.9, 0, .1); raw(v, 'neck').rotation.set(.2, .5, 0); raw(v, 'spine').rotation.set(.2, .2, 0); v.expressionManager?.setValue('happy', 1); v.expressionManager?.update(); } v.scene.updateMatrixWorld(true); }
    const list = (v) => { const o = []; v.scene.traverse((m) => { if (m.isMesh) o.push(m); }); return o; }, A = list(a), B = list(b); if (A.length !== B.length) return { off: [9], points: 0, why: [A.length, B.length] }; let far = 0; const p = new THREE.Vector3(), q = new THREE.Vector3(); A.forEach((m, i) => { const n = m.geometry.attributes.position.count; for (let k = 0; k < n; k += 7) { m.getVertexPosition(k, p); m.localToWorld(p); B[i].getVertexPosition(k, q); B[i].localToWorld(q); const d = p.distanceTo(q); if (!(d <= far)) far = d; points++; } }); off.push(far); }
  const box = new THREE.Box3().setFromObject(b.scene, true); return { off: off.map((x) => +x.toFixed(6)), points, tall: +(box.max.y - box.min.y).toFixed(3), springs: b.springBoneManager?.joints.size, faces: b.expressionManager?.expressions.length };
}
