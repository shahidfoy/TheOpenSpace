import * as THREE from 'three';

// OLLIES AND GRINDS (the skateboard, earthDrive.js Car). Space pops the board off the ground, higher than a guard rail; come
// down on one, going more or less its way, and the trucks lock on and you slide along it, round its bends and over the
// joints, till it ends, you run out of speed, or you pop off with Space (A or D: to that side).
//
//   tricks(car, dt, I, env) → true while on a rail (it has moved the board itself).  I.jump: Space;  env.rails: [{ a, b }]
const G = 9.81, POP = 5.1, OFF = 3.6, SIT = 0.017; // m/s: an ollie (1.3 m), a pop off a rail; m: the axles' height over the wheels' foot
const REACH = 0.6, LOW = 0.35, HIGH = 0.3;       // m: how far beside a rail, under and over its top, the board still finds it
// A rail gives you speed: it builds over the first moments of a grind, then the pipe slowly takes it back
const RUSH = 0.7, GAIN = 7, MOST = 18, DRAG = 0.9; // s; m/s²; m/s: no faster than this by grinding; m/s²
export function catchRail(L, p, v) {
  const sp = Math.hypot(v.x, v.z); if (sp < 1.2 || v.y > 1.2) return null;
  let best = null, bd = REACH;
  for (const s of L) {
    const ex = s.b.x - s.a.x, ez = s.b.z - s.a.z, l = Math.hypot(ex, ez); if (l < 0.3) continue;
    const u = ((p.x - s.a.x) * ex + (p.z - s.a.z) * ez) / (l * l); if (u < 0 || u > 1) continue;
    const y = s.a.y + (s.b.y - s.a.y) * u; if (p.y < y - LOW || p.y > y + HIGH) continue;
    const d = Math.abs((p.x - s.a.x) * ez - (p.z - s.a.z) * ex) / l, along = (v.x * ex + v.z * ez) / (l * sp); if (d > bd || Math.abs(along) < 0.6) continue;
    bd = d; best = { s, way: Math.sign(along), u };
  }
  return best;
}
// the rail that goes on where this one ends (its way there: ux, uz)
export function nextRail(L, from, end, ux, uz) {
  let best = null, bd = 0.6;
  for (const s of L) { if (s === from) continue; for (const [p, q, way] of [[s.a, s.b, 1], [s.b, s.a, -1]]) { const l = Math.hypot(q.x - p.x, q.z - p.z); if (l < 0.05 || ((q.x - p.x) * ux + (q.z - p.z) * uz) / l < 0.7) continue; const d = Math.hypot(p.x - end.x, p.z - end.z) + Math.abs(p.y - end.y); if (d < bd) { bd = d; best = { s, way }; } } }
  return best;
}

export function tricks(car, dt, I, env) {
  const T = (car.trick ||= { held: true, pop: 9, wait: 0 }), press = !!I.jump && !T.held; T.held = !!I.jump; T.pop += dt; T.wait -= dt;
  // the nose comes up with the tail's snap, then the board levels out under the feet
  const want = car.air && T.pop < 0.5 ? 0.62 * Math.sin(Math.PI * Math.min(1, T.pop / 0.42)) : 0; T.nose = (T.nose || 0) + (want - (T.nose || 0)) * Math.min(1, dt * 18);
  let R = car.grind;
  if (!R) {
    if (press && !car.air && car.flood == null) { car.vel.y = POP; car.pos.y += 0.02; car.air = true; T.pop = 0; T.wait = 0.1; car.popped = 1; return false; }
    const c = car.air && T.wait <= 0 && env.rails?.length ? catchRail(env.rails, car.pos, car.vel) : null; if (!c) return false;
    const l = c.s.a.distanceTo(c.s.b); R = car.grind = { s: c.s, way: c.way, d: (c.way > 0 ? c.u : 1 - c.u) * l, v: Math.max(2.2, Math.hypot(car.vel.x, car.vel.z)), ease: 1, from: car.pos.clone(), len: 0, t: 0 }; car.locked = 1;
  }
  // along it: downhill it runs faster
  let p = R.way > 0 ? R.s.a : R.s.b, q = R.way > 0 ? R.s.b : R.s.a, l = p.distanceTo(q); const fall = (p.y - q.y) / (l || 1);
  R.t += dt; const rush = R.t < RUSH && R.v < MOST ? GAIN : -DRAG; R.v += (G * fall + rush) * dt; R.d += R.v * dt; R.len += R.v * dt;
  let off = press || R.v < 0.8;
  for (let n = 0; R.d > l && !off && n < 8; n++) { const h = Math.hypot(q.x - p.x, q.z - p.z) || 1, x = env.rails && nextRail(env.rails, R.s, q, (q.x - p.x) / h, (q.z - p.z) / h); if (!x) { off = true; break; } R.d -= l; R.s = x.s; R.way = x.way; p = R.way > 0 ? R.s.a : R.s.b; q = R.way > 0 ? R.s.b : R.s.a; l = p.distanceTo(q); }
  const k = Math.min(1, R.d / (l || 1)), h = Math.hypot(q.x - p.x, q.z - p.z) || 1, ux = (q.x - p.x) / h, uz = (q.z - p.z) / h;
  R.ease = Math.max(0, R.ease - dt / 0.12); const y = p.y + (q.y - p.y) * k - SIT;
  car.pos.set(p.x + (q.x - p.x) * k, y, p.z + (q.z - p.z) * k); if (R.ease > 0) { R.from.x += ux * R.v * dt; R.from.z += uz * R.v * dt; car.pos.lerp(R.from, R.ease * R.ease); }
  const yaw = Math.atan2(ux, -uz); car.yaw += Math.atan2(Math.sin(yaw - car.yaw), Math.cos(yaw - car.yaw)) * Math.min(1, dt * 16);
  car.vel.set(ux * R.v, 0, uz * R.v); car.pitch += (Math.atan2(q.y - p.y, h) - car.pitch) * Math.min(1, dt * 12); car.roll *= Math.exp(-10 * dt); car.steer *= Math.exp(-8 * dt);
  car.air = false; car.slip = 0; car.skid = 0; car.braking = false; car.hF = null; car.vPrev = R.v; car.inThrottle = 0; car.inSteer = I.steer;
  if (R.v > 1.5) car.scrape = { x: car.pos.x, y: y + 0.02, z: car.pos.z, k: Math.min(0.6, R.v / 14), nx: -uz, nz: ux };
  if (off) { // off it: with a pop, or over its end, a little to the side you lean so that you land beside it
    const side = press ? THREE.MathUtils.clamp(I.steer, -1, 1) * 2 : 0; car.vel.set(ux * R.v - uz * side, press ? OFF : 0.6, uz * R.v + ux * side); car.air = true; car.grind = null; T.wait = 0.35; if (press) { T.pop = 0; car.popped = 1; }
  }
  return true;
}
