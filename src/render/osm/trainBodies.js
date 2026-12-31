import * as THREE from 'three';

// TRAINS ARE SOLID TO SOMEONE ON FOOT. Each of their cars as the kind of vehicle osm/carBodies.js and chars/ragdoll.js know (pos,
// yaw, vel, len, wid, how tall), and as a box the street controller walks along, stands on and cannot walk through.
const cars = new WeakMap(), pool = [];

// which way car i of the train goes along its own length: 1 or -1. (C: its cars; rev: the last is the first)
export function wayOf(C, i, rev) {
  const m = C[i].position, a = C[i].rotation.y, on = (q) => (q.x - m.x) * Math.sin(a) + (q.z - m.z) * Math.cos(a), step = rev ? 1 : -1, ahead = C[i + step], behind = C[i - step];
  return (ahead ? on(ahead.position) : behind ? -on(behind.position) : 1) < 0 ? -1 : 1;
}
// the cars within r of (x, z), added to out
export function trainCars(view, x, z, r, out = []) {
  for (const R of view.osm?.rail?.trains?.list || []) {
    const C = R.g.children, half = R.look.len / 2;
    for (let i = 0; i < C.length; i++) {
      const m = C[i], p = m.position; if (Math.abs(p.x - x) > r + half || Math.abs(p.z - z) > r + half) continue;
      let c = cars.get(m); if (!c) cars.set(m, (c = { type: 'train', rail: true, spec: {}, pos: p, vel: new THREE.Vector3(), yaw: 0, speed: 0 }));
      c.len = R.look.len + 0.1; c.wid = R.look.w; c.tall = R.look.h || 3.7; c.yaw = Math.PI - m.rotation.y; c.speed = (R.dwell > 0 ? 0 : R.v || 0) * wayOf(C, i, R.rev);
      c.vel.set(Math.sin(c.yaw) * c.speed, 0, -Math.cos(c.yaw) * c.speed); out.push(c);
    }
  }
  return out;
}
// their boxes, added to out (lent, for the frame)
export function trainBoxes(list, out) {
  list.forEach((c, i) => {
    const b = (pool[i] ||= { kind: 'solid', smooth: true, car: null, poly: new Float32Array(8), min: new THREE.Vector3(), max: new THREE.Vector3(), top: 0, roof: null }), fx = Math.sin(c.yaw), fz = -Math.cos(c.yaw), w = c.wid / 2, l = c.len / 2; b.roof ||= () => b.top;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    [[-l, -w], [l, -w], [l, w], [-l, w]].forEach(([a, s], k) => { const x = c.pos.x + fx * a - fz * s, z = c.pos.z + fz * a + fx * s; b.poly[k * 2] = x; b.poly[k * 2 + 1] = z; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); });
    b.car = c; b.top = c.pos.y + c.tall; b.min.set(x0, c.pos.y - 0.2, z0); b.max.set(x1, b.top, z1); out.push(b);
  });
  return out;
}
// the one that runs into someone standing at p, or null: they are in front of it, or already under its nose. (Its flank only holds them off)
export function trainHit(list, p, fast = 2) {
  for (const c of list) {
    const v = Math.abs(c.speed); if (v < fast || p.y > c.pos.y + c.tall - 0.3 || p.y + 1.2 < c.pos.y) continue;
    const s = Math.sign(c.speed), fx = Math.sin(c.yaw) * s, fz = -Math.cos(c.yaw) * s, dx = p.x - c.pos.x, dz = p.z - c.pos.z, on = dx * fx + dz * fz, side = dz * fx - dx * fz;
    if (Math.abs(side) < c.wid / 2 + 0.05 && on < c.len / 2 + 0.4 && on > -c.len / 2) return c;
  }
  return null;
}
