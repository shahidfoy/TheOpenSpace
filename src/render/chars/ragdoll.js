import * as THREE from 'three';
import { lean } from '../lean.js';
import { carShape, ranInto } from '../osm/carBodies.js';
import { insidePoly, nearestEdge } from '../osm/streetParkour.js';
import { trainCars } from '../osm/trainBodies.js';

// KNOCKED DOWN BY A CAR. Whoever is hit goes limp: nineteen points (hips, waist, shoulders, neck, head, elbows, wrists,
// hands, knees, ankles, toes) held at their distances from each other, starting in the pose the person was in and with
// the car's push at the height it struck (its bumper takes the legs away, so at speed the body folds over the bonnet; at
// a crawl it is shoved over). They fall, land on the street as it is drawn, lie against walls and cars, never in them,
// come to rest, and get up again: sitting up or on hands and knees by how they lie, a crouch, and on their feet where
// they came to rest.
//
// Positions only (Verlet), in fixed steps of 1/120 s; a point's velocity is how far it went last step. The joints bend
// the way joints do: planes in the frame of the hips or the chest that a limb may not pass (band), knees and elbows one
// way (hinge). The figure's bones follow the points (apply), each turned to its limb and never stretched.
// Only the near figures (npcVrm.js) can do this, so the one who is hit gets such a figure there and then
// (NearCrowd.grab). When there is none to be had, or too many are falling already, null: the plain fall of streetLife.js.

const H = 1 / 120, ITER = 6, G = 9.81, VMAX = 17;
const HL = 0, HR = 1, WA = 2, SL = 3, SR = 4, NE = 5, HE = 6, EL = 7, ER = 8, WL = 9, WR = 10, FL = 11, FR = 12, KL = 13, KR = 14, AL = 15, AR = 16, TL = 17, TR = 18, N = 19;
// each point: the bones it may sit at (the first the model has), how far from it (figure facing +z, m), how easily it is moved, how thick it is there
const POINTS = [
  [['leftUpperLeg'], 0, 0, 0, 0.4, 0.09], [['rightUpperLeg'], 0, 0, 0, 0.4, 0.09], [['chest', 'spine'], 0, 0, 0, 0.35, 0.1],
  [['leftUpperArm'], 0, 0, 0, 0.5, 0.065], [['rightUpperArm'], 0, 0, 0, 0.5, 0.065], [['neck', 'head'], 0, 0, 0, 0.5, 0.075], [['head'], 0, 0.1, 0.015, 0.7, 0.105],
  [['leftLowerArm'], 0, 0, 0, 1, 0.045], [['rightLowerArm'], 0, 0, 0, 1, 0.045], [['leftHand'], 0, 0, 0, 1.3, 0.035], [['rightHand'], 0, 0, 0, 1.3, 0.035],
  [['leftHand'], 0.1, 0, 0, 2, 0.025], [['rightHand'], -0.1, 0, 0, 2, 0.025],
  [['leftLowerLeg'], 0, 0, 0, 0.7, 0.06], [['rightLowerLeg'], 0, 0, 0, 0.7, 0.06], [['leftFoot'], 0, 0, 0, 1, 0.055], [['rightFoot'], 0, 0, 0, 1, 0.055],
  [['leftToes', 'leftFoot'], 0, 0, 0, 1.6, 0.03], [['rightToes', 'rightFoot'], 0, 0, 0, 1.6, 0.03],
];
const INV = POINTS.map((p) => p[4]);
const RODS = [HL, HR, HL, WA, HR, WA, SL, SR, SL, NE, SR, NE, WA, SL, WA, SR, WA, NE, NE, HE, SL, EL, EL, WL, WL, FL, SR, ER, ER, WR, WR, FR, HL, KL, KL, AL, AL, TL, HR, KR, KR, AR, AR, TR];
// no nearer than this (m): the body keeps out of itself, and no joint folds shut
const APART = [KL, KR, 0.13, AL, AR, 0.1, KL, AR, 0.1, KR, AL, 0.1, WL, WA, 0.17, WR, WA, 0.17, EL, WA, 0.17, ER, WA, 0.17, FL, WA, 0.15, FR, WA, 0.15, WL, NE, 0.12, WR, NE, 0.12, FL, HE, 0.14, FR, HE, 0.14, HL, AL, 0.27, HR, AR, 0.27,
  SL, WL, 0.17, SR, WR, 0.17, KL, NE, 0.3, KR, NE, 0.3, HE, SL, 0.17, HE, SR, 0.17, WL, HL, 0.13, WR, HR, 0.13, WL, HR, 0.13, WR, HL, 0.13, HE, KL, 0.2, HE, KR, 0.2];
const LIMBS = [ // upper bone, lower bone, end bone, its points, the hinge at rest (across the limb, the way it folds)
  ['leftUpperLeg', 'leftLowerLeg', 'leftFoot', HL, KL, AL, TL, new THREE.Vector3(1, 0, 0)], ['rightUpperLeg', 'rightLowerLeg', 'rightFoot', HR, KR, AR, TR, new THREE.Vector3(1, 0, 0)],
  ['leftUpperArm', 'leftLowerArm', 'leftHand', SL, EL, WL, FL, new THREE.Vector3(0, -1, 0)], ['rightUpperArm', 'rightLowerArm', 'rightHand', SR, ER, WR, FR, new THREE.Vector3(0, 1, 0)],
];
const BONES = ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head', 'leftShoulder', 'rightShoulder', ...LIMBS.flatMap((l) => l.slice(0, 3)), 'leftToes', 'rightToes'];
const PARENT = { spine: 'hips', chest: 'spine', upperChest: 'chest', neck: 'upperChest', head: 'neck', leftShoulder: 'upperChest', rightShoulder: 'upperChest', leftUpperArm: 'leftShoulder', rightUpperArm: 'rightShoulder', leftLowerArm: 'leftUpperArm', rightLowerArm: 'rightUpperArm',
  leftHand: 'leftLowerArm', rightHand: 'rightLowerArm', leftUpperLeg: 'hips', rightUpperLeg: 'hips', leftLowerLeg: 'leftUpperLeg', rightLowerLeg: 'rightUpperLeg', leftFoot: 'leftLowerLeg', rightFoot: 'rightLowerLeg', leftToes: 'leftFoot', rightToes: 'rightFoot' };

// ---------------------------------------------------------------- getting up: poses on the way, bone by bone against its parent
// (turned about x, y, z; the figure faces +z, so +x leans forward, sends a thigh back and folds a knee)
const arms = (down, fwd, elbow) => ({ leftUpperArm: [-fwd, 0, -down], rightUpperArm: [-fwd, 0, down], leftLowerArm: [0, -elbow, 0], rightLowerArm: [0, elbow, 0] });
const KEYS = {
  sit: { hips: [-0.3, 0, 0], spine: [0.25, 0, 0], chest: [0.25, 0, 0], neck: [0.15, 0, 0], leftUpperLeg: [-2.05, 0, 0.12], rightUpperLeg: [-1.75, 0, -0.12], leftLowerLeg: [1.9, 0, 0], rightLowerLeg: [1.15, 0, 0], leftFoot: [0.4, 0, 0], rightFoot: [0.7, 0, 0], ...arms(1.2, -0.5, 0.25) },
  fours: { hips: [1.2, 0, 0], spine: [0.05, 0, 0], neck: [-0.3, 0, 0], head: [-0.25, 0, 0], leftUpperLeg: [-1.45, 0, 0], rightUpperLeg: [-1.1, 0, 0], leftLowerLeg: [1.75, 0, 0], rightLowerLeg: [1.4, 0, 0], leftFoot: [0.7, 0, 0], rightFoot: [0.7, 0, 0], ...arms(1.35, 1.3, 0.25) },
  crouch: { hips: [0.55, 0, 0], spine: [0.2, 0, 0], chest: [0.15, 0, 0], neck: [-0.2, 0, 0], head: [-0.2, 0, 0], leftUpperLeg: [-2.05, 0, 0.12], rightUpperLeg: [-1.75, 0, -0.12], leftLowerLeg: [2.05, 0, 0], rightLowerLeg: [2.1, 0, 0], leftFoot: [-0.5, 0, 0], rightFoot: [-0.7, 0, 0], ...arms(1.25, 0.55, 0.5) },
};
for (const k of Object.values(KEYS)) for (const b of BONES) { const e = k[b] || [0, 0, 0]; k[b] = new THREE.Quaternion().setFromEuler(new THREE.Euler(e[0], e[1], e[2], 'XYZ')); }
const T1 = 0.85, T2 = 0.6, T3 = 0.75; // s: up off the ground, into the crouch, onto the feet

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _h = new THREE.Vector3(), _o = new THREE.Vector3();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _qy = new THREE.Quaternion(), _m = new THREE.Matrix4(), Y = new THREE.Vector3(0, 1, 0);
const _w = {}; for (const b of BONES) _w[b] = new THREE.Quaternion(); // (each bone's turn in the world)
const smooth = (t) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
// the turn that carries the axes (x, y, z) onto dir, side (squared up to it) and the third
function frame(out, dir, side) {
  _a.copy(dir).normalize(); _b.copy(side).addScaledVector(_a, -side.dot(_a));
  if (_b.lengthSq() < 1e-8) _b.set(Math.abs(_a.y) > 0.9 ? 1 : 0, Math.abs(_a.y) > 0.9 ? 0 : 1, 0).addScaledVector(_a, Math.abs(_a.y) > 0.9 ? -_a.x : -_a.y);
  _b.normalize(); _c.crossVectors(_a, _b);
  return out.setFromRotationMatrix(_m.makeBasis(_a, _b, _c));
}
// (a VRM 0.x rig faces the other way from a 1.0 one: chars/npcVrm.js toRig)
const flip = (q, v1) => (v1 ? q : q.set(-q.x, q.y, -q.z, q.w));

// a model at rest: where its joints are from the hips, the distances to hold, and its limbs' frames. Worked out once
function restOf(fig) {
  const T = fig.tpl;
  if (T.limp !== undefined) return T.limp;
  const at = {}, sg = T.v1 ? 1 : -1, hips = fig.byName.hips?.normN;
  if (!hips) return (T.limp = null);
  for (const b of T.bones) {
    const v = new THREE.Vector3(); let o = fig.rig.getObjectByName(b.norm);
    for (; o && o !== hips; o = o.parent) v.add(o.position);
    if (o) at[b.name] = v.set(v.x * sg, v.y, v.z * sg);
  }
  const x = [], bone = [], off = [];
  for (const [names, ox, oy, oz] of POINTS) {
    const n = names.find((k) => at[k]);
    if (!n) return (T.limp = null);
    const o = new THREE.Vector3(ox, oy, oz); if (/Foot$/.test(n) && names.length > 1) o.set(0, -0.05, 0.12);
    bone.push(n); off.push(o); x.push(at[n].clone().add(o));
  }
  const R = { x, bone, off, rods: [], limbs: [], hips: new THREE.Vector3() };
  for (let i = 0; i < RODS.length; i += 2) R.rods.push(x[RODS[i]].distanceTo(x[RODS[i + 1]]));
  R.knL = x[KL].distanceTo(x[TL]); R.knR = x[KR].distanceTo(x[TR]);
  const mid = new THREE.Vector3().addVectors(x[HL], x[HR]).multiplyScalar(0.5), left = new THREE.Vector3().subVectors(x[HL], x[HR]), up = new THREE.Vector3().subVectors(x[WA], mid);
  R.hips.copy(mid).negate(); // (the hips' own joint, from the middle of the thighs')
  R.pelvis = frame(new THREE.Quaternion(), up, left).invert();
  R.chest = frame(new THREE.Quaternion(), up.subVectors(x[NE], x[WA]), left.subVectors(x[SL], x[SR])).invert();
  R.neckDir = new THREE.Vector3().subVectors(x[HE], x[NE]).normalize();
  for (const [, , , a, b, c, e, h] of LIMBS) {
    const d1 = new THREE.Vector3().subVectors(x[b], x[a]).normalize(), d2 = new THREE.Vector3().subVectors(x[c], x[b]).normalize(), d3 = new THREE.Vector3().subVectors(x[e], x[c]).normalize();
    R.limbs.push({ d1, d3, h, up: frame(new THREE.Quaternion(), d1, h).invert(), lo: frame(new THREE.Quaternion(), d2, h).invert(), end: frame(new THREE.Quaternion(), d3, h).invert() });
  }
  return (T.limp = R);
}

export class Body {
  constructor(pool) {
    this.pool = pool; this.view = pool.view;
    this.x = new Float64Array(N * 3); this.p = new Float64Array(N * 3); // where each point is, and was
    this.gy = new Float64Array(N); this.gx = new Float64Array(N); this.gz = new Float64Array(N); // the ground under it, and where that was asked
    this.last = new Float64Array(N * 3); this.ok = new Float64Array(N * 2); // (where each was a moment ago, and where it last stood clear of the walls)
    this.hit = new Uint8Array(N); this.held = new Uint8Array(N); this.by = new Uint8Array(N); this.cn = new Float64Array(N * 3); this.cv = new Float64Array(N * 2); // 1 ground, 2 a car, 4 a wall
    this.from = Object.fromEntries(BONES.map((b) => [b, new THREE.Quaternion()])); this.fromP = new THREE.Vector3();
    this.walls = []; this.cars = []; this.F = new Float64Array(18);
  }
  // s: the person; fig: their near figure, posed; car: what hit them, or push: { x, z, up } m/s, they are thrown (playerDoll.js)
  begin(s, fig, car, push = null) {
    const R = restOf(fig), k = fig.k, x = this.x, p = this.p; if (!R) return null;
    this.s = s; this.fig = fig; this.R = R; this.k = k; this.state = 'fall'; this.t = 0; this.still = 0; this.low = false; this.acc = 0; this.wait = 1.4 + Math.random() * 1.6; this.gone = false;
    this.base = s.pos.y; this.seen = this.pool.tick;
    // the pose they are in
    fig.rig.updateMatrixWorld(true);
    _qy.setFromAxisAngle(Y, Math.PI - s.yaw);
    const sg = fig.tpl.v1 ? 1 : -1;
    for (let i = 0; i < N; i++) {
      const o = R.off[i], n = fig.rig.getObjectByName(fig.tpl.bones.find((b) => b.name === R.bone[i]).norm);
      _o.set(o.x * sg, o.y, o.z * sg).applyMatrix4(n.matrixWorld); _o.x *= sg; _o.z *= sg;
      _o.multiplyScalar(k).applyQuaternion(_qy);
      x[i * 3] = _o.x + s.pos.x; x[i * 3 + 1] = Math.max(_o.y + s.pos.y, s.pos.y + 0.02); x[i * 3 + 2] = _o.z + s.pos.z;
      this.gx[i] = Infinity; this.gy[i] = s.pos.y;
    }
    this.snap(fig, _qy);
    // the push. (A frame can carry the car well into them: they are met at its front, or its tail in reverse)
    const v = Math.min(1.6, (s.gait || 0) * 1.35), wx = Math.sin(s.yaw) * v, wz = -Math.cos(s.yaw) * v;
    let vx = 0, vz = 0, sp = 0, hood = 0.9, sx = 0, sz = 0;
    if (car) {
      const C = carShape(car), fx = Math.sin(car.yaw), fz = -Math.cos(car.yaw), rx = s.pos.x - car.pos.x, rz = s.pos.z - car.pos.z, on = rx * fx + rz * fz, side = -rx * fz + rz * fx;
      const cvx = car.vel ? car.vel.x : fx * car.speed, cvz = car.vel ? car.vel.z : fz * car.speed, way = cvx * fx + cvz * fz < 0 ? -1 : 1;
      sp = Math.hypot(cvx, cvz); vx = cvx; vz = cvz; hood = C.hood;
      const end = C.L + 0.12 - on * way, flank = C.w + 0.12 - Math.abs(side), S = Math.sign(side) || 1;
      let dx = 0, dz = 0;
      if (end > 0 && (end < 1.6 || (!car.rail && Math.abs(side) < C.w * 0.7))) { dx = fx * way * end; dz = fz * way * end; } // the front
      else if (flank > 0) { dx = -fz * S * flank; dz = fx * S * flank; vx *= 0.35; vz *= 0.35; sp *= 0.35; } // its side brushes them off
      if (this.view.life.wallIn(s.pos.x + dx, s.pos.z + dz, this.base, 0.1)) dx = dz = 0;
      if (dx || dz) for (let i = 0; i < N; i++) { x[i * 3] += dx; x[i * 3 + 2] += dz; }
      const off = THREE.MathUtils.clamp(side / Math.max(0.5, C.w), -1, 1) * (0.5 + sp * 0.1) + (car.rail ? S * 4.5 : 0); sx = -fz * off; sz = fx * off; // (caught by a corner: off to that side. By a train: clear of the rails)
    }
    for (let i = 0; i < N; i++) { const w = this.view.life.wallIn(x[i * 3], x[i * 3 + 2], this.base); this.ok[i * 2] = w ? s.pos.x : x[i * 3]; this.ok[i * 2 + 1] = w ? s.pos.z : x[i * 3 + 2]; }
    const lag = THREE.MathUtils.smoothstep(sp, 4.5, 9.5), lift = car ? Math.min(3.6, 0.7 + sp * 0.13) : 0;
    for (let i = 0; i < N; i++) {
      const h = x[i * 3 + 1] - s.pos.y, u = THREE.MathUtils.smoothstep(h, hood * 0.75, hood + 0.75); // 0 at the bumper .. 1 at the head
      const w = THREE.MathUtils.lerp(0.95 + 0.3 * u, 1 - 0.62 * u, lag), j = 1 + 0.06 * Math.sin(i * 2.4 + this.wait * 9); // (no two fall alike)
      p[i * 3] = x[i * 3] - (wx + vx * w * j + sx) * H; p[i * 3 + 1] = x[i * 3 + 1] - lift * (1 - 0.25 * u) * H; p[i * 3 + 2] = x[i * 3 + 2] - (wz + vz * w * j + sz) * H;
    }
    // (thrown: the feet are stopped first, the rest goes on over them)
    if (push) for (let i = 0; i < N; i++) { const u = THREE.MathUtils.smoothstep(x[i * 3 + 1] - s.pos.y, 0.1, 1.3), w = 0.45 + 0.6 * u; p[i * 3] = x[i * 3] - push.x * w * H; p[i * 3 + 1] = x[i * 3 + 1] - push.up * H; p[i * 3 + 2] = x[i * 3 + 2] - push.z * w * H; }
    this.place();
    return this;
  }
  // the bones as they stand now, to ease out of
  snap(fig, root) {
    for (const b of BONES) { const n = fig.byName[b]?.normN; if (n) flip(this.from[b].copy(n.quaternion), fig.tpl.v1); else this.from[b].identity(); }
    this.from.hips.premultiply(root);
  }
  // the person is where their hips are
  place() {
    const x = this.x, s = this.s;
    s.pos.x = (x[0] + x[3]) / 2; s.pos.z = (x[2] + x[5]) / 2;
    s.pos.y = this.gx[HL] === Infinity ? this.base : (this.base = (this.gy[HL] + this.gy[HR]) / 2);
  }

  // what is round it this frame: the ground, the walls, the vehicles
  look() {
    const x = this.x, V = this.view, s = this.s;
    for (let i = 0; i < N; i++) {
      const X = x[i * 3], Z = x[i * 3 + 2];
      this.held[i] = 0;
      if ((X - this.gx[i]) ** 2 + (Z - this.gz[i]) ** 2 < 0.0016) continue;
      const y = V.standAtXZ(X, Z, this.base + 0.3);
      // (a step too high to be thrown onto, a parapet or a stair's flank: a wall)
      if (this.gx[i] !== Infinity && y > this.gy[i] + 0.4 && y > x[i * 3 + 1]) { x[i * 3] = this.p[i * 3] = this.gx[i]; x[i * 3 + 2] = this.p[i * 3 + 2] = this.gz[i]; this.held[i] = 1; continue; }
      this.gy[i] = y; this.gx[i] = X; this.gz[i] = Z;
    }
    const W = this.walls, px = s.pos.x, pz = s.pos.z, y = this.base; W.length = 0;
    for (let c = 0; c < 4; c++) for (const b of V.life.wallsAt(px + (c & 1 ? 1.6 : -1.6), pz + (c & 2 ? 1.6 : -1.6))) {
      if (y + 1.6 < b.min.y || y > b.max.y - 0.5 || px < b.min.x - 2 || px > b.max.x + 2 || pz < b.min.z - 2 || pz > b.max.z + 2 || W.includes(b)) continue;
      if (nearestEdge(b.poly, px, pz).d > 2.4 && !insidePoly(b.poly, px, pz)) continue; // (only what they can reach)
      W.push(b); // (where a passage runs through it is asked for each point: through)
    }
    // (and which of the points could come to one this frame: the others need not ask at every step)
    if (W.length) for (let i = 0; i < N; i++) {
      const X = x[i * 3], Z = x[i * 3 + 2], r = POINTS[i][5] * this.k + 0.2 + 6 * Math.hypot(X - this.p[i * 3], Z - this.p[i * 3 + 2]);
      this.by[i] = 0;
      for (const b of W) {
        if (!this.beside(b, X, Z, r) || !(insidePoly(b.poly, X, Z) || nearestEdge(b.poly, X, Z).d < r)) continue;
        if (this.through(b, X, Z) && this.through(b, X + r, Z) && this.through(b, X - r, Z) && this.through(b, X, Z + r) && this.through(b, X, Z - r)) continue; // (well inside the passage)
        this.by[i] = 1; break;
      }
      // (knocked into one all the same, by a car: back out to where the hips are)
      if (this.by[i] && this.within(this.ok[i * 2], this.ok[i * 2 + 1]) && !this.within(px, pz)) { this.ok[i * 2] = px; this.ok[i * 2 + 1] = pz; }
    }
    this.cars.length = 0;
    if (V.drive?.active) this.meet(V.drive.car);
    for (const c of V.life.cars) if (c.live) this.meet(c);
    for (const c of V.police?.cops || []) this.meet(c);
    for (const c of V.drive?.parked || []) this.meet(c);
    for (const c of trainCars(V, px, pz, 4)) if (Math.abs(c.pos.y - y) < 4) this.cars.push(c);
  }
  meet(c) { const s = this.s.pos; if (c && !c.spec?.boat && !c.spec?.board && Math.abs(c.pos.x - s.x) < 10 && Math.abs(c.pos.z - s.z) < 10 && Math.min(Math.abs(c.pos.y - this.base), Math.abs(c.pos.y - this.x[HL * 3 + 1])) < 3) this.cars.push(c); }

  // dt on: falling, lying, getting up. True while they are at it
  step(dt) {
    this.seen = this.pool.tick;
    this.t += dt;
    if (this.state === 'rise') {
      if (this.t >= T1 + T2 + T3) { this.state = 'done'; return false; }
      const s = this.s, k = smooth(this.t / 1.6);
      s.pos.x = this.sx + (this.ex - this.sx) * k; s.pos.z = this.sz + (this.ez - this.sz) * k; s.pos.y = this.view.standAtXZ(s.pos.x, s.pos.z, this.base + 0.2);
      return true;
    }
    if (this.state === 'rest') {
      // (a car on the move over the spot: loose again. Up they get once nothing stands over them)
      this.look();
      let over = false, moves = false;
      for (const c of this.cars) if (ranInto(c, this.s.pos, Math.abs(c.speed || 0) > 0.5 ? 0.55 : 0)) { over = true; if (Math.abs(c.speed || 0) > 0.5) moves = true; if (moves && this.high()) { this.state = 'fall'; this.t = Math.min(this.t, 3); this.still = 0; } }
      if ((!over || (!moves && this.t > this.wait + 3)) && this.t > this.wait && !this.s.stay) this.rise(); // (a car left standing there: out from under it in the end)
      return true;
    }
    const t0 = performance.now();
    this.look();
    this.acc = Math.min(this.acc + dt, 6 * H);
    let n = Math.floor(this.acc / H); this.acc -= n * H;
    while (n-- > 0) this.tick1(n * H + this.acc);
    this.place();
    const S = this.s.pos, ws = this.view.water?.surfaceAt?.(S.x, S.z);
    if (ws != null && this.x[WA * 3 + 1] < ws - 0.5) this.gone = true; // (off a quay)
    // at rest: nothing has moved by more than a finger's breadth in a quarter of a second, and the hips are down
    const low = this.low = Math.min(this.x[1], this.x[4]) - this.base < 0.32;
    let calm = false;
    if ((this.still += dt) > 0.25) {
      let far = 0; const x = this.x, l = this.last;
      for (let i = 0; i < N * 3; i++) { far = Math.max(far, Math.abs(x[i] - l[i]) * (i < 21 ? 1 : 0.4)); /* (a hand or a foot may still stir) */ l[i] = x[i]; }
      calm = far < 0.018; this.still = 0;
    }
    if ((low && (calm || this.t > 7)) || (this.t > 4 && calm) || this.t > 20) { this.state = 'rest'; this.t = 0; this.p.set(this.x); } // (or left lying over a bonnet)
    this.pool.ms += performance.now() - t0; this.pool.steps++;
    return true;
  }
  // any part of them up where a car's body is (its floor passes over someone lying flat)
  high() { for (let i = 0; i < N; i++) if (this.x[i * 3 + 1] > this.gy[i] + 0.24) return true; return false; }

  // one step of 1/120 s; ahead: how long before the frame's end it falls (the vehicles are placed for that end)
  tick1(ahead) {
    const x = this.x, p = this.p, hit = this.hit, k = this.k, R = this.R;
    const loose = this.t < 1.2 || !this.low ? 0.998 : this.t < 2.2 ? 0.988 : this.t < 3.5 ? 0.96 : 0.9, vm = VMAX * H;
    for (let i = 0; i < N; i++) {
      const a = i * 3; let vx = (x[a] - p[a]) * loose, vy = (x[a + 1] - p[a + 1]) * loose, vz = (x[a + 2] - p[a + 2]) * loose;
      const v = Math.hypot(vx, vy, vz); if (v > vm) { const f = vm / v; vx *= f; vy *= f; vz *= f; } if (vy > 5.5 * H) vy = 5.5 * H;
      p[a] = x[a]; p[a + 1] = x[a + 1]; p[a + 2] = x[a + 2];
      x[a] += vx; x[a + 1] += vy - G * H * H; x[a + 2] += vz; hit[i] = 0;
    }
    this.give = this.low ? Math.min(1, Math.max(0.05, 1 - (this.t - 1.4) / 1.1)) : 1;
    this.axes();
    for (let it = 0; it < ITER; it++) {
      this.joints(k);
      for (let r = 0; r < RODS.length; r += 2) this.rod(RODS[r], RODS[r + 1], R.rods[r >> 1] * k, 0);
      for (let i = 0; i < N; i++) { const lo = this.gy[i] + POINTS[i][5] * k; if (x[i * 3 + 1] < lo) { x[i * 3 + 1] = lo; hit[i] |= 1; } if (this.held[i]) { x[i * 3] = this.gx[i]; x[i * 3 + 2] = this.gz[i]; } }
      if (this.cars.length) this.offCars(ahead);
      if (this.walls.length && it & 1) this.offWalls();
    }
    // (the bones have the last word, but for the street and the walls)
    let tight = false; for (let i = 0; i < N; i++) if (hit[i] & 6) tight = true; // (against something: more to settle)
    for (let it = tight ? 12 : 5; it > 0; it--) {
      for (let r = 0; r < RODS.length; r += 2) this.rod(RODS[r], RODS[r + 1], R.rods[r >> 1] * k, 0);
      for (let i = 0; i < N; i++) { const lo = this.gy[i] + POINTS[i][5] * k; if (x[i * 3 + 1] < lo) { x[i * 3 + 1] = lo; hit[i] |= 1; } if (this.held[i]) { x[i * 3] = this.gx[i]; x[i * 3 + 2] = this.gz[i]; } }
      if (this.walls.length && it % 4 === 0) this.offWalls();
    }
    if (this.walls.length) this.offWalls(); else for (let i = 0; i < N; i++) { this.ok[i * 2] = x[i * 3]; this.ok[i * 2 + 1] = x[i * 3 + 2]; }
    // (wedged between a wall and a car they do not climb: once the blow is over nothing in the air rises)
    if (this.t > 1) {
      let up = 0, on = 0; for (let i = 0; i < N; i++) { up += x[i * 3 + 1] - p[i * 3 + 1]; on |= hit[i] & 3; }
      if (up > 0 && !on) for (let i = 0; i < N; i++) x[i * 3 + 1] -= up / N;
    }
    // what they touch takes their speed: the street and walls hold, a car's paint is slippery
    for (let i = 0; i < N; i++) {
      const a = i * 3, c = hit[i];
      if (c & 2) {
        const nx = this.cn[a], ny = this.cn[a + 1], nz = this.cn[a + 2], ux = this.cv[i * 2] * H, uz = this.cv[i * 2 + 1] * H;
        let vx = x[a] - p[a] - ux, vy = x[a + 1] - p[a + 1], vz = x[a + 2] - p[a + 2] - uz; const vn = vx * nx + vy * ny + vz * nz;
        const out = Math.min(vn, 0.6 * H), f = 0.985; // (pushed out of it, not shot out)
        vx = (vx - nx * vn) * f + nx * out; vy = (vy - ny * vn) * f + ny * out; vz = (vz - nz * vn) * f + nz * out;
        p[a] = x[a] - vx - ux; p[a + 1] = x[a + 1] - vy; p[a + 2] = x[a + 2] - vz - uz;
      }
      if (c & 4) { p[a] = x[a] - (x[a] - p[a]) * 0.7; p[a + 2] = x[a + 2] - (x[a + 2] - p[a + 2]) * 0.7; }
      if (c & 1) {
        if (x[a + 1] - p[a + 1] > 0) p[a + 1] = x[a + 1] - Math.min(x[a + 1] - p[a + 1], 0.25 * H); // (up a kerb, not off it like a ball)
        const vx = x[a] - p[a], vz = x[a + 2] - p[a + 2], v = Math.hypot(vx, vz), f = v > 1e-9 ? Math.max(0, 1 - (0.012 + (1.1 * G * H * H) / v)) : 0;
        p[a] = x[a] - vx * f; p[a + 2] = x[a + 2] - vz * f;
      }
    }
  }
  // a joint at its limit gives way, it does not spring back: most of the step is taken out of the speed again
  // (and once they lie there, less and less: two limits at odds would keep them stirring)
  move(a, dx, dy, dz) { const x = this.x, p = this.p, g = this.give; dx *= g; dy *= g; dz *= g; x[a] += dx; x[a + 1] += dy; x[a + 2] += dz; p[a] += dx * 0.85; p[a + 1] += dy * 0.85; p[a + 2] += dz * 0.85; }
  // i and j held len apart (least: only kept from coming nearer)
  rod(i, j, len, least) {
    const x = this.x, a = i * 3, b = j * 3, dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2], d = Math.hypot(dx, dy, dz) || 1e-6;
    if (least && d >= len) return;
    const f = (d - len) / (d * (INV[i] + INV[j])), wi = INV[i] * f, wj = INV[j] * f;
    if (least) { this.move(a, dx * wi, dy * wi, dz * wi); this.move(b, -dx * wj, -dy * wj, -dz * wj); return; }
    x[a] += dx * wi; x[a + 1] += dy * wi; x[a + 2] += dz * wi; x[b] -= dx * wj; x[b + 1] -= dy * wj; x[b + 2] -= dz * wj;
  }
  // j's place from i along the axis at F[o..] stays between lo and hi
  band(i, j, o, lo, hi) {
    const x = this.x, F = this.F, a = i * 3, b = j * 3, d = (x[b] - x[a]) * F[o] + (x[b + 1] - x[a + 1]) * F[o + 1] + (x[b + 2] - x[a + 2]) * F[o + 2], e = d < lo ? d - lo : d > hi ? d - hi : 0;
    if (!e) return;
    const f = e / (INV[i] + INV[j]), wi = INV[i] * f, wj = INV[j] * f;
    this.move(a, F[o] * wi, F[o + 1] * wi, F[o + 2] * wi); this.move(b, -F[o] * wj, -F[o + 1] * wj, -F[o + 2] * wj);
  }
  // the hips' left, up and forward (F 0, 3, 6) and the chest's (9, 12, 15)
  axes() {
    const x = this.x;
    for (let c = 0; c < 2; c++) {
      const l = (c ? SL : HL) * 3, r = (c ? SR : HR) * 3, F = this.F, o = c * 9;
      _a.set(x[l] - x[r], x[l + 1] - x[r + 1], x[l + 2] - x[r + 2]).normalize();
      if (c) _b.set(x[NE * 3] - x[WA * 3], x[NE * 3 + 1] - x[WA * 3 + 1], x[NE * 3 + 2] - x[WA * 3 + 2]); else _b.set(x[WA * 3] - (x[l] + x[r]) / 2, x[WA * 3 + 1] - (x[l + 1] + x[r + 1]) / 2, x[WA * 3 + 2] - (x[l + 2] + x[r + 2]) / 2);
      _b.addScaledVector(_a, -_b.dot(_a)).normalize(); _c.crossVectors(_a, _b);
      _a.toArray(F, o); _b.toArray(F, o + 3); _c.toArray(F, o + 6);
    }
  }
  joints(k) {
    const r = this.R.rods, torso = r[8] * k, thigh = r[16] * k, neck = r[9] * k;
    // the back: bends well forward, a little back and to the sides, twists a little
    this.band(WA, NE, 6, -0.4 * torso, 0.95 * torso); this.band(WA, NE, 0, -0.5 * torso, 0.5 * torso); this.band(WA, NE, 3, 0.15 * torso, 9);
    this.band(SR, SL, 6, -0.6 * r[3] * k, 0.6 * r[3] * k); this.band(SR, SL, 0, 0.5 * r[3] * k, 9);
    this.band(NE, HE, 15, -0.45 * neck, 0.75 * neck); this.band(NE, HE, 9, -0.6 * neck, 0.6 * neck); this.band(NE, HE, 12, 0.45 * neck, 9);
    // thighs: forward up to the belly, back a little; apart, hardly across
    for (let i = 0; i < 2; i++) {
      const hp = HL + i, kn = KL + i, an = AL + i, to = TL + i, out = i ? -1 : 1;
      this.band(hp, kn, 6, -0.45 * thigh, 9); this.band(hp, kn, 3, -9, 0.45 * thigh);
      if (out > 0) this.band(hp, kn, 0, -0.3 * thigh, 0.65 * thigh); else this.band(hp, kn, 0, -0.65 * thigh, 0.3 * thigh);
      this.hinge(hp, kn, an, 0, 1, to);
      this.hinge(SL + i, EL + i, WL + i, 9, -1, -1);
      const foot = (i ? this.R.knR : this.R.knL) * k; this.rod(kn, to, foot * 0.9, 1);
      this.band(an, to, 0, -0.06 * k, 0.06 * k);
    }
    for (let i = 0; i < APART.length; i += 3) this.rod(APART[i], APART[i + 1], APART[i + 2] * k, 1);
  }
  // a knee (way 1) stays in front of the line from hip to ankle, an elbow (-1) behind its own; o: the axis it folds
  // about. toe: and the foot points forward from the shin
  hinge(i, j, l, o, way, toe) {
    const x = this.x, F = this.F, a = i * 3, b = j * 3, c = l * 3, fx = F[o], fy = F[o + 1], fz = F[o + 2];
    let lx = x[c] - x[a], ly = x[c + 1] - x[a + 1], lz = x[c + 2] - x[a + 2];
    let mx = (ly * fz - lz * fy) * way, my = (lz * fx - lx * fz) * way, mz = (lx * fy - ly * fx) * way, m = Math.hypot(mx, my, mz);
    if (m > 0.3 * Math.hypot(lx, ly, lz)) {
      const e = ((x[b] - x[a]) * mx + (x[b + 1] - x[a + 1]) * my + (x[b + 2] - x[a + 2]) * mz) / m;
      if (e < 0.004) {
        const f = (0.004 - e) / m, s = INV[j] + 0.5 * (INV[i] + INV[l]), wj = (INV[j] / s) * f, wi = (INV[i] / s) * f, wl = (INV[l] / s) * f;
        this.move(b, mx * wj, my * wj, mz * wj); this.move(a, -mx * wi, -my * wi, -mz * wi); this.move(c, -mx * wl, -my * wl, -mz * wl);
      }
    }
    if (toe < 0) return;
    const t = toe * 3; lx = x[c] - x[b]; ly = x[c + 1] - x[b + 1]; lz = x[c + 2] - x[b + 2];
    mx = ly * fz - lz * fy; my = lz * fx - lx * fz; mz = lx * fy - ly * fx; m = Math.hypot(mx, my, mz);
    if (m < 0.1) return;
    const e = ((x[t] - x[c]) * mx + (x[t + 1] - x[c + 1]) * my + (x[t + 2] - x[c + 2]) * mz) / m, want = 0.05 * this.k;
    if (e < want) { const f = (want - e) / (m * (INV[toe] + INV[l])), wt = INV[toe] * f, wl = INV[l] * f; this.move(t, mx * wt, my * wt, mz * wt); this.move(c, -mx * wl, -my * wl, -mz * wl); }
  }
  // out of the vehicles: by the front, a side or up onto the bonnet, glass and roof, whichever is nearest
  offCars(ahead) {
    const x = this.x, p = this.p;
    for (const c of this.cars) {
      const S = carShape(c), fx = Math.sin(c.yaw), fz = -Math.cos(c.yaw), vx = c.vel ? c.vel.x : fx * (c.speed || 0), vz = c.vel ? c.vel.z : fz * (c.speed || 0), cx = c.pos.x - vx * ahead, cz = c.pos.z - vz * ahead, tilt = Math.tan(c.pitch || 0), way = (x[HR * 3 + 2] - cz) * fx - (x[HR * 3] - cx) * fz > 0 ? 1 : -1;
      for (let i = 0; i < N; i++) {
        const a = i * 3, dx = x[a] - cx, dz = x[a + 2] - cz, r = POINTS[i][5] * this.k, on = dx * fx + dz * fz, sd = -dx * fz + dz * fx;
        if (on > S.L + r || on < -S.L - r || sd > S.w + r || sd < -S.w - r) continue;
        const y = x[a + 1] - c.pos.y - tilt * on;
        if (y < 0.2) continue; // (under it)
        if (y < 0.5 && Math.abs(on) < S.L - 0.25 && Math.abs(sd) < S.w - 0.1 && p[a + 1] - c.pos.y - tilt * on < 0.26) { x[a + 1] -= y - 0.2; continue; } // (and coming up under it: kept down, not out through its side)
        // its outline from the side: boot, roof, windscreen, bonnet
        let top = S.h, slope = 0;
        if (S.hood < S.h) {
          const w0 = S.L * 0.05, w1 = S.L * 0.45, b0 = -S.L * 0.55, b1 = -S.L * 0.8;
          if (on > w1) { slope = -0.09; top = S.hood + slope * (on - w1); } else if (on > w0) { slope = (S.hood - S.h) / (w1 - w0); top = S.h + slope * (on - w0); }
          else if (on < b1) top = S.hood; else if (on < b0) { slope = (S.h - S.hood) / (b0 - b1); top = S.hood + slope * (on - b1); }
        }
        const ny = 1 / Math.hypot(1, slope), up = (top - y) * ny + r;
        if (up <= 0) continue;
        const end = on > 0 ? S.L + r - on : on + S.L + r, side = S.w + r - Math.abs(sd);
        let nx, nY = 0, nz, d;
        if ((this.hit[i] & 4) && !(up <= end && up <= side)) continue; // (up against a wall: the car gives way, or they would be driven through it)
        if (up <= end && up <= side) { d = up; nY = ny; nx = -slope * ny * fx; nz = -slope * ny * fz; }
        else if (end <= side) { d = end; const g = on > 0 ? 1 : -1; nx = fx * g; nz = fz * g; } else { d = side; const g = sd > 0 ? 1 : -1; nx = -fz * g; nz = fx * g; }
        x[a] += nx * d; x[a + 1] += nY * d; x[a + 2] += nz * d;
        this.hit[i] |= 2; this.cn[a] = nx; this.cn[a + 1] = nY; this.cn[a + 2] = nz;
        // (lying on a car: slowly off it, all of them to the one side)
        const g = nY > 0.5 && this.t > 1.5 ? way * Math.min(1.2, (this.t - 1.5) * 0.6) : 0;
        this.cv[i * 2] = vx - fz * g; this.cv[i * 2 + 1] = vz + fx * g;
      }
    }
  }
  // never through a wall: held off the face it last stood clear of; in a corner, back to where that was
  offWalls() {
    const x = this.x, ok = this.ok;
    for (let i = 0; i < N; i++) {
      const a = i * 3, r = POINTS[i][5] * this.k + 0.02, px = ok[i * 2], pz = ok[i * 2 + 1];
      if (!this.by[i]) { ok[i * 2] = x[a]; ok[i * 2 + 1] = x[a + 2]; continue; }
      let met = false;
      for (const b of this.walls) {
        const X = x[a], Z = x[a + 2];
        if (!this.beside(b, X, Z, r)) continue;
        const inside = insidePoly(b.poly, X, Z);
        if (inside && insidePoly(b.poly, px, pz)) { if (!this.through(b, X, Z)) met = true; continue; } // (from a passage through it into its side: back, below)
        const e = nearestEdge(b.poly, inside ? px : X, inside ? pz : Z);
        if ((!inside && e.d >= r) || this.through(b, X, Z)) continue;
        met = true;
        if (e.d < 1e-6) continue;
        const nx = ((inside ? px : X) - e.cx) / e.d, nz = ((inside ? pz : Z) - e.cz) / e.d, d = (X - e.cx) * nx + (Z - e.cz) * nz;
        if (d < r) { x[a] += nx * (r - d); x[a + 2] += nz * (r - d); }
      }
      if (met) {
        this.hit[i] |= 4;
        // (still in one: along it one way or the other, or not at all)
        if (this.within(x[a], x[a + 2])) {
          if (!this.within(x[a], pz)) x[a + 2] = pz; else if (!this.within(px, x[a + 2])) x[a] = px; else { x[a] = px; x[a + 2] = pz; }
        }
      }
      if (met || !(this.hit[i] & 4)) { ok[i * 2] = x[a]; ok[i * 2 + 1] = x[a + 2]; }
    }
  }
  within(X, Z) { for (const b of this.walls) if (this.beside(b, X, Z, 0) && insidePoly(b.poly, X, Z) && !this.through(b, X, Z)) return true; return false; }
  // could a point at (X, Z) be in b, or within r of it, by its box? (as high as they fly: nobody lands on a low wall's top)
  beside(b, X, Z, r) { return X > b.min.x - r && X < b.max.x + r && Z > b.min.z - r && Z < b.max.z + r; }
  // does a street or a station run through b there?
  through(b, X, Z) { return !!b.open && this.base + 1.6 <= (b.open(X, Z, this.base) ?? -Infinity); }

  // up they get: from the back by sitting up, facing their feet; from the front on hands and knees, facing where the head is
  rise() {
    const x = this.x, s = this.s;
    this.axes();
    this.first = this.F[7] + this.F[16] > 0 ? KEYS.sit : KEYS.fours; // (forward of the hips and chest: up?)
    let dx = x[NE * 3] - s.pos.x, dz = x[NE * 3 + 2] - s.pos.z;
    if (this.first === KEYS.sit) { dx = -dx; dz = -dz; }
    this.solve(); // the pose they lie in, to start from
    for (const b of BONES) this.from[b].copy(_w[b]);
    this.fromP.set(this.hipP.x, this.hipP.y, this.hipP.z);
    this.state = 'rise'; this.t = 0; s.yaw = Math.atan2(dx, -dz);
    // (right by a wall or a car: a step out from it to stand)
    this.sx = this.ex = s.pos.x; this.sz = this.ez = s.pos.z;
    const L = this.view.life, clear = (X, Z) => !L.wallIn(X, Z, this.base, 0.3) && !this.cars.some((c) => ranInto(c, _o.set(X, 0, Z), 0.3)) && Math.abs(this.view.standAtXZ(X, Z, this.base + 0.2) - this.base) < 0.4;
    if (!clear(s.pos.x, s.pos.z)) find: for (let r = 0.15; r < 3; r += 0.15) for (let a = 0; a < 12; a++) {
      const X = s.pos.x + Math.cos(a * 0.5236) * r, Z = s.pos.z + Math.sin(a * 0.5236) * r;
      if (clear(X, Z)) { this.ex = X; this.ez = Z; break find; }
    }
  }

  // the bones from the points: each one's turn in the world into _w (the hips), against its parent (the others)
  solve() {
    const x = this.x, R = this.R, W = _w, v = (o, i, j) => o.set(x[j * 3] - x[i * 3], x[j * 3 + 1] - x[i * 3 + 1], x[j * 3 + 2] - x[i * 3 + 2]);
    const P = (this.hipP ||= new THREE.Vector3()).set((x[0] + x[3]) / 2, (x[1] + x[4]) / 2, (x[2] + x[5]) / 2);
    _d.set(x[WA * 3] - P.x, x[WA * 3 + 1] - P.y, x[WA * 3 + 2] - P.z);
    frame(W.hips, _d, v(_h, HR, HL)).multiply(R.pelvis);
    P.add(_o.copy(R.hips).multiplyScalar(this.k).applyQuaternion(W.hips));
    frame(W.chest, v(_d, WA, NE), v(_h, SR, SL)).multiply(R.chest);
    W.spine.copy(W.hips).slerp(W.chest, 0.35); W.upperChest.copy(W.chest); W.leftShoulder.copy(W.chest); W.rightShoulder.copy(W.chest);
    v(_d, NE, HE).normalize().applyQuaternion(_q.copy(W.chest).invert());
    W.head.copy(W.chest).multiply(_q.setFromUnitVectors(R.neckDir, _d)); W.neck.copy(W.chest).slerp(W.head, 0.55);
    for (let l = 0; l < 4; l++) {
      const [ub, lb, eb, i, j, e, t] = LIMBS[l], S = R.limbs[l], par = l < 2 ? W.hips : W.chest;
      const d1 = v(_d, i, j).normalize();
      // which way it folds: as it does, or if it is straight, as it would
      _q.copy(par).invert(); _o.copy(d1).applyQuaternion(_q); _q.setFromUnitVectors(S.d1, _o).premultiply(par); _o.copy(S.h).applyQuaternion(_q);
      v(_h, j, e).normalize(); _a.crossVectors(d1, _h); const neg = _a.dot(_o); if (neg < 0) _a.addScaledVector(_o, -neg);
      const hx = _a.x + _o.x * 0.25, hy = _a.y + _o.y * 0.25, hz = _a.z + _o.z * 0.25;
      frame(W[ub], d1, _h.set(hx, hy, hz)).multiply(S.up);
      frame(W[lb], v(_d, j, e), _h.set(hx, hy, hz)).multiply(S.lo);
      if (l < 2) frame(W[eb], v(_d, e, t), _h.set(hx, hy, hz)).multiply(S.end);
      else { v(_d, e, t).normalize().applyQuaternion(_q.copy(W[lb]).invert()); W[eb].copy(W[lb]).multiply(_q.setFromUnitVectors(S.d3, _d)); }
    }
    W.leftToes.copy(W.leftFoot); W.rightToes.copy(W.rightFoot);
    for (let i = BONES.length - 1; i > 0; i--) { const b = BONES[i]; W[b].premultiply(_q.copy(W[PARENT[b]]).invert()); } // (children come after their parents in the list)
  }
  // the figure, already posed as it would stand, into the body's pose instead
  apply(fig, s) {
    const W = _w, v1 = fig.tpl.v1, B = fig.byName, hips = B.hips.normN, k = fig.k;
    _qy.setFromAxisAngle(Y, Math.PI - s.yaw);
    if (this.state === 'done') return;
    if (this.state !== 'rise') {
      this.solve();
      if (this.state === 'fall' && this.t < 0.1) { const f = smooth(this.t / 0.1); for (const b of BONES) W[b].slerp(this.from[b], 1 - f); }
      _o.copy(this.hipP);
      for (const b of BONES) this.put(B[b]?.normN, W[b], b, v1);
    } else {
      // from how they lay, by way of sitting or kneeling and a crouch, to how they would stand
      const t = this.t, a = smooth(t / T1), b2 = smooth((t - T1 * 0.85) / T2), c = smooth((t - T1 * 0.85 - T2 * 0.85) / T3), K = this.first, stand = _d.copy(hips.position);
      for (const b of BONES) {
        const n = B[b]?.normN; if (!n) continue;
        const q = W[b].copy(this.from[b]);
        _q2.copy(K[b]); if (b === 'hips') _q2.premultiply(_qy);
        q.slerp(_q2, a);
        if (b === 'hips') q.slerp(_q2.copy(KEYS.crouch[b]).premultiply(_qy), b2); else q.slerp(KEYS.crouch[b], b2);
        if (c > 0) { flip(_q2.copy(n.quaternion), v1); if (b === 'hips') _q2.premultiply(_qy); q.slerp(_q2, c); }
        this.put(n, q, b, v1);
      }
      // the hips as high as puts the lowest of them on the ground
      const R = this.R; hips.position.set(0, 0, 0);
      fig.rig.updateMatrixWorld(true);
      let lo = Infinity;
      for (let i = 0; i < N; i++) { const n = B[R.bone[i]]?.normN; if (!n) continue; const o = R.off[i], sg = v1 ? 1 : -1; _o.set(o.x * sg, o.y, o.z * sg).applyMatrix4(n.matrixWorld); lo = Math.min(lo, _o.y - POINTS[i][5]); }
      const y = s.pos.y + (-lo) * k, e = smooth(t / 0.5);
      _o.set(this.fromP.x + (s.pos.x - this.fromP.x) * a, this.fromP.y + (y - this.fromP.y) * e, this.fromP.z + (s.pos.z - this.fromP.z) * a);
      _a.set(stand.x, stand.y, stand.z); if (!v1) { _a.x = -_a.x; _a.z = -_a.z; }
      _a.multiplyScalar(k).applyQuaternion(_qy).add(s.pos); _o.lerp(_a, c);
    }
    // the hips' place, in the rig's own frame
    _o.sub(s.pos).applyQuaternion(_q.copy(_qy).invert()).divideScalar(k);
    hips.position.set(v1 ? _o.x : -_o.x, _o.y, v1 ? _o.z : -_o.z);
  }
  put(n, q, b, v1) { if (!n) return; if (b === 'hips') _q.copy(_qy).invert().multiply(q); else _q.copy(q); n.quaternion.copy(flip(_q, v1)); }

  shift(dx, dz) {
    for (let i = 0; i < N; i++) { this.x[i * 3] -= dx; this.p[i * 3] -= dx; this.last[i * 3] -= dx; this.gx[i] -= dx; this.ok[i * 2] -= dx; this.ok[i * 2 + 1] -= dz; this.x[i * 3 + 2] -= dz; this.p[i * 3 + 2] -= dz; this.last[i * 3 + 2] -= dz; this.gz[i] -= dz; }
    this.fromP.x -= dx; this.fromP.z -= dz; this.sx -= dx; this.ex -= dx; this.sz -= dz; this.ez -= dz;
  }
}

export class Ragdolls {
  constructor(view) { this.view = view; this.free = []; this.out = []; this.tick = 0; this.ms = 0; this.steps = 0; }
  // how many may fall at once, and how many may be down altogether (each is a near figure)
  get max() { return lean() ? 3 : 6; }
  // s, just hit by car: their body, or null (no figure for them now, or too many down)
  start(s, car) {
    const near = this.view.life?.people?.near;
    let b = s.rag;
    if (!b) {
      if (!near || this.out.length >= this.max + (lean() ? 1 : 4)) return null;
      if (this.out.filter((o) => o.state === 'fall').length >= this.max) return null;
    }
    const fig = near.grab(s);
    if (!fig || !restOf(fig)) return null;
    if (!b) { b = this.free.pop() || new Body(this); this.out.push(b); }
    return (s.rag = b.begin(s, fig, car));
  }
  // done with, or nobody's any more
  end(b) { const i = this.out.indexOf(b); if (i >= 0) this.out.splice(i, 1); if (b.s?.rag === b) b.s.rag = null; b.s = b.fig = null; b.walls.length = b.cars.length = 0; this.free.push(b); }
  // once a frame: whoever has not been stepped for a while has left the street
  begin() { this.tick++; for (let i = this.out.length - 1; i >= 0; i--) if (this.tick - this.out[i].seen > 4) this.end(this.out[i]); }
  shift(dx, dz) { for (const b of this.out) b.shift(dx, dz); }
  clear() { while (this.out.length) this.end(this.out[0]); }
}
