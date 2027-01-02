import * as THREE from 'three';
import { locker } from '../../sim/locker.js';

// WHAT YOU WEAR ROUND YOU: an aura earned in the missions (data/loot.js, slot 'aura'), on whoever you play, on Eden, in
// the streets and on a mission. One small mesh or two, no lights, and nothing at all when none is worn.
const BUILD = {
  motes(c) { const N = 14, g = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.022, 0), glow(c, 2.4), N), d = new THREE.Object3D(); return { o: g, up(t, H) { for (let i = 0; i < N; i++) { const a = t * (0.35 + (i % 4) * 0.13) + i * 2.4, r = 0.42 + 0.16 * Math.sin(i * 3.1 + t * 0.5); d.position.set(Math.sin(a) * r, H * (0.15 + ((i * 0.37 + t * 0.06) % 1) * 0.95), Math.cos(a) * r); d.scale.setScalar(0.6 + 0.5 * Math.sin(t * 3 + i * 1.7)); d.updateMatrix(); g.setMatrixAt(i, d.matrix); } g.instanceMatrix.needsUpdate = true; } }; },
  shards(c) { const N = 6, g = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.05, 0).scale(0.6, 2.3, 0.6), glow(c, 1.5), N), d = new THREE.Object3D(); return { o: g, up(t, H) { for (let i = 0; i < N; i++) { const a = t * 1.1 + (i / N) * 6.283; d.position.set(Math.sin(a) * 0.6, H * 0.6 + Math.sin(t * 1.6 + i * 2) * 0.09, Math.cos(a) * 0.6); d.rotation.set(0.35, a, Math.sin(t + i) * 0.4); d.updateMatrix(); g.setMatrixAt(i, d.matrix); } g.instanceMatrix.needsUpdate = true; } }; },
  halo(c) {
    const g = new THREE.Group(), m = glow(c, 1.7), hand = new THREE.Group(); g.add(new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.008, 5, 48), m), hand);
    for (let i = 0; i < 12; i++) { const k = new THREE.Mesh(new THREE.BoxGeometry(0.01, i % 3 ? 0.026 : 0.05, 0.01).translate(0, 0.18, 0), m); k.rotation.z = (i / 12) * 6.283; g.add(k); }
    hand.add(new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.16, 0.01).translate(0, 0.07, 0), m));
    return { o: g, up(t, H) { g.position.set(0, H * 1.0, -0.2); hand.rotation.z = -Math.floor(t) * 0.5236 - Math.min(1, (t % 1) * 9) * 0.5236; } };
  },
  crown(c) { const N = 9, g = new THREE.InstancedMesh(new THREE.ConeGeometry(0.02, 0.17, 4).translate(0, 0.085, 0), glow(c, 1.9), N), d = new THREE.Object3D(); return { o: g, up(t, H) { for (let i = 0; i < N; i++) { const a = (i / N) * 6.283 - t * 0.35, h = i % 3 ? 0.7 : 1.25; d.position.set(Math.sin(a) * 0.17, H * 0.97 + Math.sin(t * 2 + i) * 0.012, Math.cos(a) * 0.17); d.rotation.set(Math.cos(a) * 0.3, 0, -Math.sin(a) * 0.3); d.scale.set(1, h, 1); d.updateMatrix(); g.setMatrixAt(i, d.matrix); } g.instanceMatrix.needsUpdate = true; } }; },
  // a small one of the eight, wound round you from the knee to the shoulder, its head looking where you look
  coil(c) {
    const N = 84, g = new THREE.Group(), m = glow(c, 1.25), dark = glow(c, 0.3), body = new THREE.InstancedMesh(new THREE.ConeGeometry(0.038, 0.1, 5).rotateX(Math.PI / 2), m, N), back = new THREE.InstancedMesh(new THREE.ConeGeometry(0.014, 0.05, 4).translate(0, 0.045, 0), dark, N), head = new THREE.Group(), d = new THREE.Object3D(), to = new THREE.Vector3();
    head.add(new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.15, 5).rotateX(Math.PI / 2).scale(1, 0.7, 1).translate(0, 0, 0.05), m)); for (const s of [1, -1]) { head.add(new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.11, 4).rotateX(-1.2).translate(s * 0.026, 0.045, -0.04), dark)); head.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.012).translate(s * 0.03, 0.022, 0.05), glow(0xffe9a0, 2.6))); } g.add(body, back, head);
    const at = (k, t, H, o) => { const a = k * 11.5 - t * 0.9, r = 0.4 + 0.07 * Math.sin(k * 9 + t * 1.3); return o.set(Math.sin(a) * r, H * (0.2 + k * 0.62) + 0.03 * Math.sin(k * 14 + t * 2), Math.cos(a) * r); };
    return { o: g, up(t, H) { for (let i = 0; i < N; i++) { const k = i / N; at(k, t, H, d.position); d.lookAt(at(k + 0.012, t, H, to)); d.scale.setScalar(0.35 + 0.75 * Math.min(1, k * 3.2)); d.updateMatrix(); body.setMatrixAt(i, d.matrix); back.setMatrixAt(i, d.matrix); } body.instanceMatrix.needsUpdate = back.instanceMatrix.needsUpdate = true; at(1, t, H, head.position); head.lookAt(at(1.03, t, H, to)); } };
  },
  // three pairs of feathers of light behind the shoulders, opening and closing like a breath
  wings(c) {
    const F = 7, N = 6 * F, g = new THREE.Group(), blade = new THREE.ConeGeometry(0.05, 1, 4).scale(1, 1, 0.14).translate(0, 0.5, 0), o = new THREE.InstancedMesh(blade, glow(c, 0.72), N), d = new THREE.Object3D(), tip = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.018), glow(0xffffff, 2), 6); g.add(o, tip);
    return { o: g, up(t, H) { const q = 0.5 + 0.5 * Math.sin(t * 1.1); let n = 0; for (let w = 0; w < 6; w++) { const s = w % 2 ? 1 : -1, row = w >> 1, base = [1.02, 1.62, 2.3][row], long = [0.6, 0.5, 0.36][row]; for (let i = 0; i < F; i++) { const k = i / (F - 1), a = base - 0.16 + k * (0.42 + 0.16 * q) + 0.03 * Math.sin(t * 2 + i); d.position.set(s * (0.05 + k * 0.03), H * (0.8 - row * 0.05), -0.17 - i * 0.006); d.rotation.set(-0.32 - 0.1 * q, 0, -s * a, 'YXZ'); d.scale.set(1 - k * 0.35, long * (1 - k * 0.52), 1); d.updateMatrix(); o.setMatrixAt(n++, d.matrix); } d.translateY(long * 1.05); d.scale.setScalar(1); d.updateMatrix(); tip.setMatrixAt(w, d.matrix); } o.instanceMatrix.needsUpdate = tip.instanceMatrix.needsUpdate = true; } };
  },
};
function glow(c, k) { return new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) }); }

export class Aura {
  constructor(scene) { this.scene = scene; this.key = null; this.t = 0; }
  // root: the character's (null or hidden: nothing to go round); height: theirs
  // look: somebody else's, or your own
  update(dt, root, height, L = locker.look('aura')) {
    const key = L ? `${L.kind}${L.color}` : null;
    if (key !== this.key) { this.clear(); this.key = key; if (L && BUILD[L.kind]) { this.it = BUILD[L.kind](L.color); this.group = new THREE.Group(); this.group.name = 'aura'; this.group.add(this.it.o); this.it.o.traverse((m) => { m.frustumCulled = false; m.castShadow = false; }); this.scene.add(this.group); } }
    if (!this.it) return;
    this.group.visible = !!root?.visible; if (!this.group.visible) return;
    this.t += dt; if (root.parent?.isScene) { this.group.position.copy(root.position); this.group.rotation.y = root.rotation.y; } else root.getWorldPosition(this.group.position); /* (on a bike: they are part of it) */ this.it.up(this.t, height || 1.6);
  }
  clear() { this.group?.removeFromParent(); this.group?.traverse((m) => { if (m.isMesh) { m.geometry.dispose(); m.material.dispose(); m.dispose?.(); } }); this.group = this.it = null; }
}
