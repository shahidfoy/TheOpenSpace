import * as THREE from 'three';
import { UNLOCK } from '../../data/loot.js';
import { locker } from '../../sim/locker.js';
import { arc } from '../mission/shards.js';
import { box, post, hull, part, join, paint, cut, kept, DARK, BRASS } from '../mission/relic.js';

// WHAT THE EXTRACTION MISSIONS PUT ON YOUR VEHICLES (data/loot.js: engine, plating, ram, mount): on every one of yours that
// has an engine, in the city as on a mission. They change how it drives, and you can see them on it. The gun fires on
// missions only (render/mission/wheels.js).
const SLOTS = ['engine', 'plating', 'ram', 'mount'], two = (f) => [1, -1].map(f);
export const partsWorn = () => SLOTS.map((s) => UNLOCK[locker.worn(s)]).filter(Boolean);
export const fits = (spec) => !spec.boat && !spec.pedal;

// (each made for a car 2 m wide and 4.4 long, and stretched to the one it is on. Forward is -z)
const SHAPE = {
  wind: () => join([two((s) => [part(post(0.07, 0.085, 0.4, 8).rotateX(1.5708).translate(s * 0.55, 0.3, 2.05), DARK, { ink: 0.014 }), part(post(0.055, 0.03, 0.02, 8).rotateX(1.5708).translate(s * 0.55, 0.3, 2.46), 0, { glow: 2 })]), part(box(0.5, 0.1, 0.5, 0.04).translate(0, 0.98, -1.3), DARK, { ink: 0.014 }), part(box(0.38, 0.03, 0.06, 0.01).translate(0, 1.07, -1.56), 0, { glow: 1.4 })]),
  hour: () => join([two((s) => [0, 1].map((i) => [part(post(0.075, 0.1, 0.5, 8).rotateX(1.5708).translate(s * (0.48 + i * 0.2), 0.32, 2.0), BRASS, { ink: 0.014 }), part(post(0.07, 0.03, 0.02, 8).rotateX(1.5708).translate(s * (0.48 + i * 0.2), 0.32, 2.51), 0, { glow: 2.4 })])), part(arc(0.3, 0, 6.283, 0.045, 0.06, 14).rotateX(-1.5708).translate(0, 1.0, -1.3), BRASS, { ink: 0.01 }), part(cut(0.14, 0.2, 8).translate(0, 1.04, -1.3), 0, { gem: 1 })]),
  hide: () => join(two((s) => [-1.1, -0.35, 0.4, 1.15].map((z, i) => part(hull([[s * 0.98, 0.3, z - 0.34], [s * 0.98, 0.3, z + 0.34], [s * 1.0, 0.72, z - 0.3], [s * 1.0, 0.72, z + 0.36], [s * 1.1, 0.48, z - 0.1], [s * 1.06, 0.66, z + 0.3], [s * 1.2, 0.8, z + 0.5]]), i % 2 ? 0x2a1f1c : 0x3a2a22, { ink: 0.016 }))).concat(two((s) => part(box(0.02, 0.05, 2.6, 0.006).translate(s * 1.02, 0.26, 0), 0, { glow: 1.1 })))),
  plough: () => join([part(hull([[-1.0, 0.1, -2.15], [1.0, 0.1, -2.15], [-0.85, 0.62, -2.15], [0.85, 0.62, -2.15], [0, 0.08, -2.75], [0, 0.5, -2.5]]), 0x4a4f5c, { ink: 0.02 }), [-2, -1, 0, 1, 2].map((i) => part(hull([[i * 0.34 - 0.05, 0.6, -2.2], [i * 0.34 + 0.05, 0.6, -2.2], [i * 0.34, 0.1, -2.2], [i * 0.16, 0.1, -2.86 + Math.abs(i) * 0.1], [i * 0.24, 0.55, -2.55 + Math.abs(i) * 0.1]]), 0xe0a23a, { ink: 0.012 }))]),
  express: () => join([part(hull([[-1.08, 0.1, -2.1], [1.08, 0.1, -2.1], [-0.95, 0.9, -2.1], [0.95, 0.9, -2.1], [0, 0.06, -3.05], [0, 0.72, -2.65]]), 0x2a1a14, { ink: 0.022 }), two((s) => part(hull([[s * 0.95, 0.15, -2.15], [s * 1.25, 0.1, -2.0], [s * 1.02, 0.95, -2.15], [s * 0.4, 0.3, -2.95], [s * 1.2, 1.15, -1.9]]), 0xc98a2a, { ink: 0.016 })), part(post(0.2, 0.2, 0.1, 12).rotateX(-1.5708).translate(0, 0.66, -2.62), BRASS, { ink: 0.012 }), part(cut(0.16, 0.16, 10).rotateX(-1.5708).translate(0, 0.66, -2.72), 0, { gem: 1 }), two((s) => part(box(0.05, 0.05, 0.9, 0.01).rotateY(s * 0.75).translate(s * 0.55, 0.2, -2.6), 0, { glow: 1.6 }))]),
  base: () => join([part(post(0.3, 0.24, 0.12, 8), DARK, { ink: 0.014 })]),
  choir: () => join([part(hull([[-0.16, 0.05, 0.3], [0.16, 0.05, 0.3], [-0.14, 0.34, 0.25], [0.14, 0.34, 0.25], [-0.1, 0.1, -0.3], [0.1, 0.1, -0.3], [0, 0.3, -0.3]]), DARK, { ink: 0.014 }), two((s) => part(post(0.045, 0.035, 0.75, 6).rotateX(-1.5708).translate(s * 0.09, 0.2, -0.2), 0x6a7290, { ink: 0.01 })), part(cut(0.1, 0.16, 8).translate(0, 0.44, 0.05), 0, { gem: 1 }), part(arc(0.24, 0, 6.283, 0.018, 0.018, 16).translate(0, 0.24, 0.1), 0, { glow: 1.6 })]),
  hydra: () => join([part(hull([[-0.22, 0.02, 0.32], [0.22, 0.02, 0.32], [-0.18, 0.32, 0.3], [0.18, 0.32, 0.3], [-0.14, 0.1, -0.2], [0.14, 0.1, -0.2], [0, 0.36, -0.1]]), 0x3a0a14, { ink: 0.014 }), [-1, 0, 1].map((i) => [part(hull([[i * 0.2 - 0.09, 0.2 + (i ? 0 : 0.2), -0.1], [i * 0.2 + 0.09, 0.2 + (i ? 0 : 0.2), -0.1], [i * 0.24, 0.34 + (i ? 0 : 0.2), 0.02], [i * 0.24 - 0.04, 0.2 + (i ? 0 : 0.2), -0.68], [i * 0.24 + 0.04, 0.2 + (i ? 0 : 0.2), -0.68], [i * 0.24, 0.28 + (i ? 0 : 0.2), -0.5]]), 0x8a1a2a, { ink: 0.012 }), two((s) => part(hull([[i * 0.22 + s * 0.05, 0.3 + (i ? 0 : 0.2), -0.1], [i * 0.22 + s * 0.02, 0.32 + (i ? 0 : 0.2), -0.05], [i * 0.24 + s * 0.16, 0.52 + (i ? 0 : 0.2), 0.16]]), 0xe9d9b0, { ink: 0.006 })), part(cut(0.045, 0.06, 6).translate(i * 0.24, 0.2 + (i ? 0 : 0.2), -0.7), 0, { gem: 1 })])]),
};
const shape = (k) => kept(`part-${k}`, SHAPE[k]);
// one of them alone, for its picture
export function partModel(u) { const g = new THREE.Group(), m = paint(u.look.color), L = u.slot === 'mount' ? ['base', u.look.kind] : [u.look.kind]; for (const k of L) { const q = new THREE.Mesh(shape(k), m); q.position.y = k === 'base' ? 0 : u.slot === 'mount' ? 0.1 : 0; g.add(q); } return g; }

// yours: how it drives with them, and the parts themselves (once its model is there). L: the unlocks on it
export function fit(car, L = partsWorn()) {
  const s0 = (car.stock ||= car.spec); L = fits(s0) ? L : []; const part = {}; for (const u of L) for (const [k, v] of Object.entries(u.part)) part[k] = k === 'shot' || k === 'every' ? v : (part[k] || 1) * v;
  car.spec = part.accel || part.top ? { ...s0, accel: s0.accel * (part.accel || 1), vmax: s0.vmax * (part.top || 1) } : s0; car.hurt = part.hurt || 1; car.ram = part.ram || 1; car.gun = part.shot ? { shot: part.shot, every: part.every } : null;
  car.outfit = () => {
    car.parts?.removeFromParent(); car.turret = null; if (!L.length || s0.bike && !s0.siren) { if (!L.some((u) => u.slot === 'engine' || u.slot === 'mount')) return; }
    const G = (car.parts = new THREE.Group()), kx = s0.bike ? 0.34 : car.wid / 1.9, kz = s0.bike ? 0.5 : car.len / 4.4; G.name = 'parts';
    for (const u of L) {
      const mat = paint(u.look.color), put = (k, to = G) => { const m = new THREE.Mesh(shape(k), mat); m.frustumCulled = false; m.castShadow = true; to.add(m); return m; };
      if (u.slot === 'mount') { const at = new THREE.Group(); at.position.set(0, s0.bike ? 0.62 : (car.hgt || 1.45) - 0.03, s0.bike ? -0.85 : 0.1); at.scale.setScalar(s0.bike ? 0.5 : 1); G.add(at); put('base', at); car.turret = new THREE.Group(); car.turret.position.y = 0.1; at.add(car.turret); put(u.look.kind, car.turret); } else if (!s0.bike || u.slot === 'engine') put(u.look.kind).scale.set(kx, 1, kz);
    }
    car.group.add(G);
  };
  if (car.loaded) car.outfit();
  return car;
}
