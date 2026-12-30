import * as THREE from 'three';

// THE LAMPS OF EDEN. Every point light in a scene is worked out for every pixel of it, near or not, and the wings have
// a dozen between them. So the wings' lights are only plans here (a builder adds them as ever, and may go on changing
// their colour and strength): a few real lamps are lent to the ones that matter most from where you stand, the wing
// you're in first. A lamp fades out before it is lent to another, and fades in again there.

// which plans get a lamp, most needed first: pure, for the tests. here: the wing you're in
export function choosePlans(plans, p, here, n) {
  return plans.map((q, i) => [i, Math.hypot(q.x - p.x, q.z - p.z) * (q.room === here ? 0.3 : 1)]).sort((a, b) => a[1] - b[1]).slice(0, n).map((q) => q[0]);
}

export class Lamps {
  constructor(scene, n) {
    this.plans = [];
    scene.updateMatrixWorld(true);
    const L = [];
    scene.traverse((o) => { if (o.isPointLight) L.push(o); });
    for (const o of L) {
      const p = o.getWorldPosition(new THREE.Vector3());
      if (o.intensity > 0) this.plans.push({ of: o, x: p.x, y: p.y, z: p.z, room: o.userData.room });
      o.removeFromParent();
    }
    this.n = Math.min(n, this.plans.length);
    this.lamps = Array.from({ length: this.n }, () => { const l = new THREE.PointLight(0xffffff, 0, 24, 1.5); scene.add(l); return { l, at: -1, k: 0 }; });
    this.first = true;
  }
  update(dt, p, here) {
    const want = choosePlans(this.plans, p, here, this.n), step = this.first ? 1 : dt * 3;
    this.first = false;
    const free = want.filter((i) => !this.lamps.some((q) => q.at === i));
    for (const q of this.lamps) {
      const keep = q.at >= 0 && want.includes(q.at);
      q.k = Math.max(0, Math.min(1, q.k + (keep ? step : -step)));
      if (!keep && q.k === 0 && free.length) { q.at = free.shift(); if (step === 1) q.k = 1; }
      const P = this.plans[q.at];
      if (!P) { q.l.intensity = 0; continue; }
      q.l.position.set(P.x, P.y, P.z); q.l.color.copy(P.of.color); q.l.distance = P.of.distance; q.l.decay = P.of.decay;
      q.l.intensity = P.of.intensity * q.k;
    }
  }
}
