import * as THREE from 'three';

// CARS ARE SOLID TO SOMEONE ON FOOT. Every vehicle near you (traffic, patrol cars, the ones you left parked) as the kind of
// box the street controller walks round, climbs on and jumps off (osm/streetParkour.js): a saloon is its body with a
// lower bonnet and boot, a van or a bus one tall block.
const TALL = { bus: 3.1, truck: 3.1, van: 2.1, minivan: 1.85, ambulance: 2.4, jpambulance: 2.4, suv: 1.75, pickup: 1.8, londoncab: 1.75, kei: 1.6, supercar: 1.15, sports: 1.3 };
const pool = [];

function box(i, c, wid, from, to, h) {
  const b = (pool[i] ||= { kind: 'solid', car: null, poly: new Float32Array(8), min: new THREE.Vector3(), max: new THREE.Vector3(), top: 0, roof: null });
  b.roof ||= () => b.top;
  const fx = Math.sin(c.yaw), fz = -Math.cos(c.yaw), w = wid / 2;
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  [[from, -w], [to, -w], [to, w], [from, w]].forEach(([a, s], k) => {
    const x = c.pos.x + fx * a - fz * s, z = c.pos.z + fz * a + fx * s;
    b.poly[k * 2] = x; b.poly[k * 2 + 1] = z;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
  });
  b.car = c; b.top = c.pos.y + h;
  b.min.set(x0, c.pos.y - 0.3, z0); b.max.set(x1, b.top, z1);
  return b;
}

// a vehicle's body seen as a box with a lower bonnet and boot: half its length and width, its height, its bonnet's
const _s = { L: 0, w: 0, h: 0, hood: 0 };
export function carShape(c) {
  const type = c.type, h = c.tall || (c.spec?.bike ? 0.95 : TALL[type] || 1.45);
  _s.L = (c.len || 4.2) / 2 - 0.05; _s.w = c.spec?.bike ? 0.3 : (c.wid || (c.heavy ? 2.45 : type === 'kei' ? 1.5 : 1.8)) / 2; _s.h = h;
  _s.hood = h > 1.8 || c.spec?.bike ? h : h * 0.64;
  return _s;
}
// is p (feet) within pad of it?
export function ranInto(c, p, pad) {
  const S = carShape(c), fx = Math.sin(c.yaw), fz = -Math.cos(c.yaw), dx = p.x - c.pos.x, dz = p.z - c.pos.z;
  return Math.abs(dx * fx + dz * fz) < S.L + pad && Math.abs(dz * fx - dx * fz) < S.w + pad;
}

// the boxes of the vehicles within r of (x, z), into out (used up within the frame: the boxes are lent)
export function carBodies(view, x, z, r, out) {
  out.length = 0;
  const add = (c) => {
    if (!c || c.spec?.boat || c.flood != null || Math.abs(c.pos.x - x) > r + 6 || Math.abs(c.pos.z - z) > r + 6) return;
    const { L, w, h, hood } = carShape(c), wid = w * 2;
    if (hood === h) out.push(box(out.length, c, wid, -L, L, h));
    else { out.push(box(out.length, c, wid, -L, L, hood)); out.push(box(out.length, c, wid * 0.86, -L * 0.72, L * 0.38, h)); }
  };
  for (const c of view.life?.cars || []) if (c.live) add(c);
  for (const c of view.police?.cops || []) add(c);
  for (const c of view.drive?.parked || []) add(c);
  return out;
}

// run into by a moving one: carried along and thrown clear (the walker's own collision has already set you beside it)
export function carHit(boxes, P) {
  for (const b of boxes) {
    const c = b.car, sp = Math.abs(c.vel ? Math.hypot(c.vel.x, c.vel.z) : c.speed || 0);
    if (sp < 2.5 || P.pos.y > b.top - 0.1 || P.pos.y + 1.5 < b.min.y /* (it goes by overhead, on a bridge or in the street over a station) */ || P.pos.x < b.min.x - 0.45 || P.pos.x > b.max.x + 0.45 || P.pos.z < b.min.z - 0.45 || P.pos.z > b.max.z + 0.45) continue;
    const fx = Math.sin(c.yaw), fz = -Math.cos(c.yaw), dx = P.pos.x - c.pos.x, dz = P.pos.z - c.pos.z, on = dx * fx + dz * fz, side = -dx * fz + dz * fx;
    if (on < (c.len || 4.2) * 0.3) continue; // (its flank slides past you: only its front hits)
    const s = Math.sign(side) || 1;
    P.vel.x = fx * sp * 0.8 - fz * s * 2; P.vel.z = fz * sp * 0.8 + fx * s * 2; P.vel.y = Math.min(6, 2 + sp * 0.25);
    P.grounded = false; P.state = 'air';
    return c;
  }
  return null;
}
