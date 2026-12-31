import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { phoneGrip, handFor, PHONE } from '../src/render/chars/phoneGrip.js';
import { MENU_POSES, PHOTO_POSES } from '../src/render/chars/photoPoses.js';

// a right hand at rest: fingers along +X, palm down, thumb toward +Z's other side as in a T-pose (forward is -Z)
function hand(size, sg = 1) {
  const by = {}, side = sg > 0 ? 'right' : 'left', root = new THREE.Object3D(), bone = (n, p, x, y, z) => { const o = new THREE.Object3D(); o.position.set(x * sg * size, y * size, z * size); p.add(o); return (by[side + n] = o); };
  ['Index', 'Middle', 'Ring', 'Little'].forEach((f, i) => { const l = [0.036, 0.039, 0.036, 0.029][i]; let p = bone(f + 'Proximal', root, 0.075, 0, -0.03 + i * 0.02); p = bone(f + 'Intermediate', p, l, 0, 0); bone(f + 'Distal', p, l * 0.62, 0, 0); });
  let p = bone('ThumbMetacarpal', root, 0.015, -0.008, -0.02); p = bone('ThumbProximal', p, 0.028, 0, -0.028); bone('ThumbDistal', p, 0.02, 0, -0.02);
  return { root, by, side, node: (n) => by[n], dirs: { dir: new THREE.Vector3(sg, 0, 0), palm: new THREE.Vector3(0, -1, 0), axis: new THREE.Vector3(0, 0, -1) } };
}

test('a phone lies in the hand: fingers behind it and round its far edge, thumb on the glass, nothing through it', () => {
  for (const size of [0.85, 1, 1.15]) for (const sg of [1, -1]) {
    const h = hand(size, sg), G = phoneGrip(h.node, h.side, h.dirs); G.set(1); h.root.updateMatrixWorld(true);
    const inv = G.at.clone().invert(), on = (n) => new THREE.Vector3().setFromMatrixPosition(h.by[h.side + n].matrixWorld).applyMatrix4(inv);
    for (const f of ['Index', 'Middle', 'Ring', 'Little']) for (const j of ['Proximal', 'Intermediate']) assert.ok(on(f + j).z < 0, `${h.side} ${size} ${f}${j} is behind the phone`);
    assert.ok(on('ThumbDistal').z > 0, `${h.side} ${size}: the thumb is before it`);
    for (const n in h.by) { const p = on(n.slice(h.side.length)), w = (PHONE.w * G.k) / 2, t = PHONE.d / 2; assert.ok(!(Math.abs(p.x) < w - 0.001 && Math.abs(p.y) < (PHONE.h * G.k) / 2 && Math.abs(p.z) < t), `${n} is not in the phone`); }
    // the screen is the right way up for the reader: its x runs to their right
    const q = new THREE.Quaternion(), w = new THREE.Vector3(), n = new THREE.Vector3(0, 0.6, 0.8), C = new THREE.Vector3(0.1, 1.2, -0.3); handFor(G, C, n, new THREE.Vector3(0, 1, 0), q, w);
    const at = new THREE.Matrix4().compose(w, q, new THREE.Vector3(1, 1, 1)).multiply(G.at), P = new THREE.Vector3().setFromMatrixPosition(at), Z = new THREE.Vector3().setFromMatrixColumn(at, 2);
    assert.ok(P.distanceTo(C) < 1e-6 && Z.dot(n) > 0.9999);
  }
});

test('in every pose the fingers close toward the palm, never over the back of the hand', () => {
  for (const [set, poses] of [['menu', MENU_POSES], ['photo', PHOTO_POSES]]) for (const [k, P] of Object.entries(poses)) for (const [b, r] of Object.entries(P.bones || {})) {
    const m = b.match(/^(left|right)(Index|Middle|Ring|Little)(Proximal|Intermediate|Distal)$/);
    if (m) assert.ok(r[2] * (m[1] === 'left' ? 1 : -1) >= 0, `${set} ${k}: ${b}`);
  }
});
