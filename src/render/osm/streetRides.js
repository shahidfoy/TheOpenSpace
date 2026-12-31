import * as THREE from 'three';
import { insidePoly } from './ledge.js';

// WHAT STANDS PARKED IN THE STREET CAN BE RIDDEN. The bicycles along the walls, the scooters, the racks of bikes: thousands
// of them, drawn many at a time (kitTiers.js) in the plain shape of the very model you ride (streetKit.js). Those next to
// you are the real thing: a Car (drive/earthDrive.js) put on the spot while the drawn one is taken off it, so what you get
// on is what stood there. The cars in the open lots and the taxis and buses at the station (`standing`) are real already.
//
//   update(p)  every frame with where you are;   near(p)  what stands within reach: { type, take() → its Car }, or null
const KIT = { bicycle: 'bicycle', bicycle_b: 'bicycle', scooter: 'moped' }; // the street kit's pieces → what they are
const REACH = 2.2, LEVEL = 1.8; // m: how near you stand; how far above or below
const WAKE = 13, SLEEP = 17, MOST = 6, WAKE_S = 7, SLEEP_S = 10, MOST_S = 2; // m: from where they are real, till where, and how many (_S: on a phone)

// A set of bikes in one shape (the rack, the dock, the hoops): its stand alone. The bikes come apart from it by the points
// they share; each stands somewhere along it (`at`, m), and what belongs to the stand is known by its box
const hoop = (b, d) => Math.abs(d - 0.17) < 0.03 && b.max.x - b.min.x < 0.09 && b.max.y > 0.6;
export const SETS = {
  bike_rack: { at: [-0.96, -0.32, 0.96], stays: hoop },
  share_bikes: { at: [-0.7, -0.02, 0.66], stays: (b) => b.min.z > 0.64 && b.max.y < 0.7 },
  bikes: { at: [-0.62, 0.42], stays: hoop },
};
const bare = new WeakMap();
export function standOnly(geo, kind) {
  const set = SETS[kind], P = geo.attributes.position, I = geo.index; if (!set) return I.array;
  if (bare.has(geo)) return bare.get(geo);
  const n = P.count, up = Int32Array.from({ length: n }, (_, i) => i), at = new Map(), root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let i = 0; i < n; i++) { const k = `${Math.round(P.getX(i) * 2e3)},${Math.round(P.getY(i) * 2e3)},${Math.round(P.getZ(i) * 2e3)}`, j = at.get(k); if (j == null) at.set(k, i); else up[root(i)] = root(j); }
  for (let i = 0; i < I.count; i += 3) for (const q of [1, 2]) up[root(I.getX(i + q))] = root(I.getX(i));
  const box = new Map(), v = new THREE.Vector3(), out = [];
  for (let i = 0; i < n; i++) { const r = root(i); let b = box.get(r); if (!b) box.set(r, (b = new THREE.Box3())); b.expandByPoint(v.fromBufferAttribute(P, i)); }
  for (const b of box.values()) { const x = (b.min.x + b.max.x) / 2; b.bike = set.at.some((c) => b.min.x > c - 0.37 && b.max.x < c + 0.37 && !set.stays(b, x - c)); }
  for (let i = 0; i < I.count; i += 3) if (!box.get(root(I.getX(i))).bike) out.push(I.getX(i), I.getX(i + 1), I.getX(i + 2));
  bare.set(geo, out); return out;
}
// … and its bikes as pieces of the street kit: [type, x, z, turn, lift, seed] (streetProps.js), for the set p { t, x, z, a }
export function bikesOf(p, lift) {
  return (SETS[p.t]?.at || []).flatMap((a, k) => [k % 2 ? 37 : 6, p.x + Math.cos(p.a) * a, p.z - Math.sin(p.a) * a, p.a, lift, p.t === 'share_bikes' ? 0.99 : (Math.abs(p.x * 3.7 + k * 0.37) % 1) * 0.99]);
}

const _p = new THREE.Vector3(), _q = new THREE.Vector3(), _d = new THREE.Vector3(), _inv = new THREE.Matrix4();
export class StreetRides {
  // make(type, { paint, model }) → a Car
  constructor(view, make, small) { this.view = view; this.make = make; this.small = small; this.t = 0; this.stood = []; this.spare = []; this.gone = []; this.seen = new WeakMap(); }
  shift(dx, dz) { for (const g of this.gone) { g.x -= dx; g.z -= dz; } for (const s of this.stood) { s.car.pos.x -= dx; s.car.pos.z -= dz; s.car.sync(); } }

  update(p, still) {
    for (const s of this.stood) {
      if (s.on || !s.car.loaded) continue;
      // (not before the graphics card has all of it: its seat and panels came seconds after the rest, on what had stood there whole)
      if (!s.asked) { s.asked = true; const ok = () => { s.ready = true; }; s.car.group.visible = true; const made = this.view.madeReady?.(s.car.group); s.car.group.visible = false; if (made) made.then(ok, ok); else ok(); }
      if (s.ready) { s.on = true; s.car.group.visible = true; s.hide(); }
    }
    if (this.t-- > 0) return;
    this.t = 10;
    const small = this.small(), far = small ? SLEEP_S : SLEEP, most = small ? MOST_S : MOST;
    for (const s of [...this.stood]) if (!s.g.parent || s.car.pos.distanceTo(p) > far) this.sleep(s);
    if (!still) return; // (rushing past, nobody gets on one)
    const L = this.found(p, small ? WAKE_S : WAKE).sort((a, b) => a.d - b.d).slice(0, most);
    // (one at a time, the nearest first; the farthest gives way)
    const next = L.find((c) => !this.stood.some((s) => s.m === c.m && s.i === c.i)); if (!next) return;
    if (this.stood.length >= most) { let f = null, fd = next.d + 1; for (const s of this.stood) { const d = s.car.pos.distanceTo(p); if (d > fd) { fd = d; f = s; } } if (!f) return; this.sleep(f); }
    this.wake(next);
  }
  // the drawn ones within r of p
  found(p, r) {
    const out = [], L = this.view.osm;
    for (const t of L.tiles.values()) if (t.props?.visible) this.kit(t.props, p, r, out);
    for (const z of L.plateau.zones) if (z.shopG && z.state === 'ready' && z.group.visible) this.kit(z.shopG, p, r, out);
    return out;
  }
  kit(g, p, r, out) {
    const T = g.userData.tiers; if (!T) return;
    let S = this.seen.get(g);
    if (!S) {
      S = []; for (const P of T.pools.values()) { const type = KIT[P.name.split(':')[0]]; if (type && P.name.endsWith(':all')) for (const m of P.src) S.push({ m, type }); }
      this.seen.set(g, S);
      // (a tile built anew has them all back: those you took stay away)
      if (S.length && this.gone.length) { g.updateMatrixWorld(true); _inv.copy(g.matrixWorld).invert(); for (const q of this.gone) { _p.set(q.x, q.y, q.z).applyMatrix4(_inv); for (const { m } of S) { const M = m.instanceMatrix.array; for (let i = 0, o = 0; i < m.count; i++, o += 16) if (Math.abs(M[o + 12] - _p.x) < 0.3 && Math.abs(M[o + 14] - _p.z) < 0.3) { M.fill(0, o, o + 12); T.changed(); } } } }
    }
    if (!S.length) return;
    _p.copy(p).applyMatrix4(_inv.copy(g.matrixWorld).invert());
    for (const { m, type } of S) {
      const M = m.instanceMatrix.array;
      for (let i = 0, o = 0; i < m.count; i++, o += 16) {
        const dx = M[o + 12] - _p.x, dz = M[o + 14] - _p.z, d = dx * dx + dz * dz;
        if (d < r * r && Math.abs(M[o + 13] - _p.y) < 6 && (M[o] || M[o + 2])) out.push({ g, T, m, i, type, d: Math.sqrt(d) });
      }
    }
  }
  wake({ g, T, m, i, type }) {
    const o = i * 16, M = m.instanceMatrix.array, was = M.slice(o, o + 12), C = m.instanceColor?.array, paint = C ? new THREE.Color(C[i * 3], C[i * 3 + 1], C[i * 3 + 2]).getHex() : null;
    const k = this.spare.findIndex((c) => c.type === type), car = k < 0 ? this.make(type, { paint }) : this.spare.splice(k, 1)[0];
    if (k >= 0 && paint != null) { car.paint = paint; car.rig?.paint?.color.setHex(paint); }
    _q.set(M[o + 12], M[o + 13], M[o + 14]).applyMatrix4(g.matrixWorld); _d.set(M[o + 8], 0, M[o + 10]).transformDirection(g.matrixWorld);
    const y = _q.y; car.place(_q.x, _q.z, Math.atan2(_d.x, -_d.z), () => y);
    car.group.visible = false; this.view.scene.add(car.group);
    this.stood.push({ g, m, i, car, type, on: false, hide: () => { M.fill(0, o, o + 12); T.changed(); }, back: () => { M.set(was, o); T.changed(); } });
  }
  sleep(s) {
    this.stood.splice(this.stood.indexOf(s), 1); s.car.group.removeFromParent();
    if (s.on) s.back();
    if (this.spare.length < 4 && s.car.loaded) this.spare.push(s.car);
  }

  near(p) {
    let best = null, bd = REACH;
    for (const s of this.stood) { if (!s.on || Math.abs(s.car.pos.y - p.y) > LEVEL) continue; const d = Math.hypot(s.car.pos.x - p.x, s.car.pos.z - p.z); if (d < bd) { bd = d; best = s; } }
    if (best) { const s = best; return { type: s.type, take: () => { this.stood.splice(this.stood.indexOf(s), 1); this.gone.push(s.car.pos.clone()); if (this.gone.length > 60) this.gone.shift(); const at = p.clone(); return { car: s.car, at, free: true }; } }; }
    // the ones that stand there whole: { g, type, model, paint, hw, hl, off() } (bareGround.js, westExit.js)
    for (const z of this.view.osm.plateau.zones) {
      if (z.state !== 'ready' || !z.group?.visible) continue;
      for (const c of [...(z.bare?.standing || []), ...(z.west?.standing || [])]) {
        _q.copy(p).applyMatrix4(_inv.copy(z.group.matrixWorld).invert()).applyMatrix4(_inv.copy(c.g.matrix).invert());
        const d = Math.hypot(Math.max(0, Math.abs(_q.x) - c.hw), Math.max(0, Math.abs(_q.z) - c.hl)); if (d > bd || Math.abs(_q.y) > LEVEL) continue;
        bd = d; best = c;
      }
      if (best) { const c = best, zone = z; return { type: c.type, take: () => { const at = c.g.position.clone().applyMatrix4(zone.group.matrixWorld); _d.set(0, 0, -1).applyQuaternion(c.g.quaternion).transformDirection(zone.group.matrixWorld); c.off(); if (c.solid) { zone.solids = zone.solids.filter((s) => s !== c.solid); zone.cols = null; } return { car: this.make(c.type, c), at, yaw: Math.atan2(_d.x, -_d.z) }; } }; }
    }
    return null;
  }

  // the cars that stand there whole within 9 m of p, as bodies in the scene (chars/tumble.js)
  *whole(p) {
    for (const z of this.view.osm.plateau.zones) {
      if (z.state !== 'ready' || !z.group?.visible) continue;
      for (const c of [...(z.bare?.standing || []), ...(z.west?.standing || [])]) {
        const at = c.g.position.clone().applyMatrix4(z.group.matrixWorld); if (Math.abs(at.x - p.x) > 9 || Math.abs(at.z - p.z) > 9) continue;
        _d.set(0, 0, -1).applyQuaternion(c.g.quaternion).transformDirection(z.group.matrixWorld); yield { type: c.type, pos: at, yaw: Math.atan2(_d.x, -_d.z), len: c.hl * 2, wid: c.hw * 2, speed: 0 };
      }
    }
  }

  // which way to set off from p: as you face, or the nearest to it with the street open before you
  facing(p, yaw) {
    const cols = this.view.osm.collidersNear(p.x, p.z, 5);
    const open = (a) => [0.7, 1.4, 2.1, 2.8].every((d) => { const x = p.x + Math.sin(a) * d, z = p.z - Math.cos(a) * d; return !cols.some((b) => { if (b.min.y > p.y + 1.5 || b.max.y < p.y + 0.3 || !insidePoly(b.poly, x, z)) return false; const o = b.open?.(x, z, p.y); return o == null || o < p.y + 1.8; }); });
    for (const t of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.2, -2.2, Math.PI]) if (open(yaw + t)) return yaw + t;
    return yaw;
  }
}
