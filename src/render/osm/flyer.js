import * as THREE from 'three';
import { isTouch } from '../../ui/tutorial.js';
import { MARINA_BAY } from '../../data/marinaBay.js';
import { inside } from '../../data/landmarksSingapore.js';
import { glowMaterial, glassMaterial, wireMaterial } from './osmShaders.js';
import { quietLook, randomLook } from './streetPeople.js';
import { audio } from '../../audio/audio.js';
import { emit } from '../../sim/state.js';

// THE SINGAPORE FLYER. The wheel goes round all day by the clock, the same for everyone: 28 capsules on a 150 m wheel, each
// of them always level (they turn in their rings as the wheel does). The real one takes half an hour to go round; this one
// takes four minutes. Go up to its terminal and press E: you step into the capsule at the platform, walk about in it or sit
// down, and the bay goes by 165 m below. You are back at the platform after one turn, and can stay on for another.
//
//   WASD walks about the capsule, the mouse looks round, Space sits down or stands up, the wheel (of the mouse) goes outside
//   to look at it, E gets off: at the platform, or from anywhere else straight to the ground.
const { hub: HUB, ring: RING, cabs: CABS, turn: TURN, heading: HEADING, terminal: TERMINAL, gate: GATE, cap: TOP } = MARINA_BAY.flyer;
const TAU = Math.PI * 2, LOW = -Math.PI / 2; // (an angle of a capsule: 0 level with the hub, LOW at the platform)
const now = () => (performance.timeOrigin + performance.now()) / 1000;
const wrap = (a) => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };
export const wheelAngle = (t = now()) => ((t % TURN) / TURN) * TAU;
export const cabAngle = (i, t) => wheelAngle(t) + (i / CABS) * TAU;
const SIZE = new THREE.Vector2(), SIZE2 = new THREE.Vector3(1, 1, 1);

// what turns, in the landmark's own group (the terminal, the columns and the stays are the landmark itself)
export class FlyerWheel {
  constructor(landmarks, it, K) {
    const lm = landmarks;
    this.lm = lm; this.it = it; this.K = K;
    this.group = new THREE.Group(); this.group.name = 'flyer-wheel'; this.group.position.y = HUB;
    this.rotor = new THREE.Group(); this.group.add(this.rotor);
    const add = (parent, geo, mat, cast) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.castShadow = cast; m.receiveShadow = cast; parent.add(m); return m; };
    const W = K.flyer_wheel, C = K.flyer_cab;
    this.steel = glowMaterial(lm.U, lm.ramp); // (its own: at night the whole rim takes the colour of its lights)
    add(this.rotor, W.base, this.steel, true);
    this.wire = wireMaterial(lm.U, lm.ramp);
    add(this.rotor, K.flyer_cables.base, this.wire, false).onBeforeRender = (r) => { this.wire.px.value = 1 / r.getDrawingBufferSize(SIZE).y; };
    // the lights on its rim: each bay its own colour, run round it by paint()
    this.lights = W.glow.clone();
    this.lightMat = glowMaterial(lm.U, lm.ramp);
    add(this.rotor, this.lights, this.lightMat, false);
    { const p = this.lights.attributes.position; this.bay = Float32Array.from({ length: p.count }, (_, i) => Math.atan2(p.getY(i), p.getZ(i)) / TAU + 0.5); for (let i = 0; i < p.count; i += 6) this.bay.fill(this.bay[i], i, i + 6); }
    lm.glass ||= glassMaterial(lm.U, lm.ramp);
    this.cabs = [['base', it.mat], ['glow', lm.glow], ['glass', lm.glass]].map(([k, mat]) => {
      const m = new THREE.InstancedMesh(C[k], mat, CABS);
      m.frustumCulled = false; m.castShadow = k === 'base'; if (k === 'glass') m.renderOrder = 6;
      this.group.add(m);
      return m;
    });
    for (const m of this.cabs) m.instanceMatrix = this.cabs[0].instanceMatrix;
    this.cabs[0].instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mine = -1; // the capsule you are in (flyer's own inside is drawn for it)
    this.t = 0; this.M = new THREE.Matrix4(); this.Q = new THREE.Quaternion(); this.P = new THREE.Vector3();
  }
  // where capsule i's middle is, in the group
  cabAt(i, out) { const a = cabAngle(i); return out.set(0, Math.sin(a) * RING, -Math.cos(a) * RING); }
  update(dt, night, d) {
    this.rotor.rotation.x = wheelAngle();
    const { M, Q, P } = this;
    for (let i = 0; i < CABS; i++) this.cabs[0].setMatrixAt(i, M.compose(this.cabAt(i, P), Q, i === this.mine ? SIZE2.setScalar(0) : SIZE2.setScalar(1)));
    this.cabs[0].instanceMatrix.needsUpdate = true;
    this.cabs[2].visible = this.cabs[1].visible = d < 2500;
    const hue = 0.72 + 0.16 * Math.sin(performance.now() / 9000);
    this.steel.emissive.setHSL(hue, 0.85, 0.6); this.steel.emissiveIntensity = 0.55 * night;
    this.wire.emissive.copy(this.steel.emissive); this.wire.emissiveIntensity = 0.4 * night;
    this.lightMat.emissiveIntensity = 0.05 + 2.1 * night;
    this.t += dt;
    if (this.t > 0.08 && d < 12000) { this.t = 0; this.paint(night); }
  }
  // violet, rose, cyan and gold in long sweeps that chase one another round the rim; by day the strips are plain white
  paint(night) {
    const c = this.lights.attributes.color, s = performance.now() / 1000, S = [[0.5, 0.2, 1], [1, 0.16, 0.5], [1, 0.62, 0.16], [0.1, 0.75, 1]];
    for (let i = 0; i < c.count; i += 6) {
      const u = this.bay[i], q = (((u * 4 + s * 0.05) % 4) + 4) % 4, k = Math.floor(q), f = Math.min(1, Math.max(0, (q - k - 0.35) / 0.3)), a = S[k], b = S[(k + 1) % 4];
      const w = (0.45 + 0.55 * Math.max(0, Math.sin((u * 7 - s * 0.16) * TAU))) * night;
      for (let j = i; j < i + 6; j++) c.setXYZ(j, 0.8 * (1 - night) + (a[0] + (b[0] - a[0]) * f) * w, 0.8 * (1 - night) + (a[1] + (b[1] - a[1]) * f) * w, 0.8 * (1 - night) + (a[2] + (b[2] - a[2]) * f) * w);
    }
    c.needsUpdate = true;
  }
}

// ---- and you in it. The same form as TrainRide (trainRide.js), which the view, the HUD and the crowd already know
const FLOOR = -1.3, STAND = 1.6, SIT = 1.12, LONG = 3.1, WIDE = 1.05, BENCH = [1.62, 0.62]; // the capsule's floor and eyes (m from its middle); how far you can go in it; its bench
const SEATS = [-1, 1].flatMap((s) => [-1, 0, 1].map((x) => ({ x: x * 0.85, z: s * 0.2, fz: s })));
// what there is to see, by how far round you are
const SIGHTS = [
  [0.06, 'The Flyer turns toward the city as it lifts you: Marina Bay is below'],
  [0.26, '90 m up · the Supertrees and the two glass domes of Gardens by the Bay, across the water'],
  [0.49, '165 m, the top · on a clear day you can see Malaysia and Indonesia from here'],
  [0.72, 'On the way down · the Helix Bridge, the lotus of the ArtScience Museum, and Marina Bay Sands'],
];
const _v = new THREE.Vector3(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _q = new THREE.Quaternion();

export class FlyerRide {
  constructor(view) {
    this.view = view; this.active = false; this.info = null; this.people = []; this.eye = new THREE.Vector3();
    this.kind = 'wheel';
  }
  get wheel() { const w = this.view.osm.landmarks?.wheel; return w?.it.wheel === w && w.it.g?.visible ? w : null; }
  // at the terminal: under its roof, or within a few steps of it
  near(P) {
    const w = this.wheel; if (!w || w.it.d > 200) return null;
    const p = w.it.g.worldToLocal(_v.copy(P)), x = p.x, y = -p.z;
    if (p.y < -7 || p.y > 11) return null;
    if (Math.hypot(x - GATE[0], y - GATE[1]) < 12) return w; // (where you get off, and arrive)
    const c = [9, 2], k = 0.86; // (drawn in a little toward its middle: so much beyond the wall counts too)
    return inside(TERMINAL, c[0] + (x - c[0]) * k, c[1] + (y - c[1]) * k) ? w : null;
  }

  board(w) {
    this.w = w; this.active = true;
    // the capsule nearest the platform
    let best = 0, bd = 9; for (let i = 0; i < CABS; i++) { const d = Math.abs(wrap(cabAngle(i) - LOW)); if (d < bd) { bd = d; best = i; } }
    this.i = w.mine = best; this.a = cabAngle(best); this.gone = 0; this.told = 0; this.v = 0;
    const { lm, K } = w, C = K.flyer_cab, g = this.cab = new THREE.Group();
    this.mats ||= { base: glowMaterial(lm.U, lm.ramp, { solid: true }), glow: lm.glow, glass: glassMaterial(lm.U, lm.ramp, 0.05) };
    for (const k of ['base', 'glow', 'glass']) { const m = new THREE.Mesh(C[k], k === 'glow' ? (this.mats.lamp ||= glowMaterial(lm.U, lm.ramp, { solid: true })) : this.mats[k]); m.frustumCulled = false; m.receiveShadow = false; if (k === 'glass') m.renderOrder = 7; g.add(m); }
    w.group.add(g); this.place();
    this.x = 2.4; this.z = -0.75; this.seat = null; this.yaw = -2.5; this.pitch = -0.08; // (looking over the bay)
    this.outside = false; this.camDist = 26; this.oyaw = 2.2; this.opitch = 0.2;
    this.fill();
    audio.chime('door');
    emit('toast', { text: `🎡 Singapore Flyer · once round in ${TURN / 60} minutes · ${isTouch() ? 'stick to walk · SIT and OUTSIDE below' : 'WASD walk · Space sit · wheel: outside view · E get off'}` });
  }
  place() { this.w.cabAt(this.i, this.cab.position); }
  // the others in it: at the glass mostly, a few on the bench; more of them in the evening
  fill() {
    const h = this.view.localHour ?? 12, n = h > 16 && h < 22 ? 9 : h < 9 || h >= 23 ? 3 : 6, seats = [...SEATS].sort(() => Math.random() - 0.5);
    for (const s of SEATS) s.taken = null;
    this.people = Array.from({ length: n }, (_, i) => {
      const seat = i < n * 0.3 ? seats[i] : null, s = Math.random() < 0.5 ? -1 : 1;
      const p = { look: quietLook(randomLook(this.view.life?.wardrobe || {})), x: seat ? seat.x : -2.7 + ((i * 1.37) % 5.4), z: seat ? seat.z : s * (0.86 + Math.random() * 0.1), turn: seat ? 0 : (Math.random() - 0.5) * 1.2, fz: seat ? seat.fz : s, seat, phone: Math.random() < 0.35, phase: Math.random() * 10,
        s: { pos: new THREE.Vector3(), yaw: 0, scale: 0.94 + Math.random() * 0.1, gait: 0, phase: 0, sit: seat ? 1 : 0 } };
      if (seat) seat.taken = p;
      return p;
    }).filter((p, i, L) => p.seat || (Math.hypot(p.x - this.x, p.z - this.z) > 1 && !L.slice(0, i).some((q) => !q.seat && Math.hypot(p.x - q.x, p.z - q.z) < 0.6)));
  }
  crowd() {
    if (!this.active) return [];
    this.cab.updateWorldMatrix(true, false);
    const M = this.cab.matrixWorld, h = -HEADING * Math.PI / 180, c = Math.cos(h), s = Math.sin(h), out = [];
    for (const p of this.people) {
      if (!this.outside && !p.seat && Math.hypot(p.x - this.x, p.z - this.z) < 0.45) continue;
      const S = p.s, ax = Math.sin(p.turn), az = Math.cos(p.turn) * p.fz;
      S.pos.set(p.x, FLOOR, p.z).applyMatrix4(M);
      S.yaw = Math.atan2(ax * c + az * s, -(-ax * s + az * c)); S.look = p.look; S.phase = p.phase;
      S.act = p.seat ? (p.phone ? 'sitText' : 'lap') : p.phone ? 'text' : null;
      out.push(S);
    }
    return out;
  }
  toggleSeat() {
    if (!this.active) return;
    if (this.seat) { this.seat.taken = null; this.z = this.seat.fz * 0.78; this.seat = null; return; }
    let best = null, bd = Infinity; for (const s of SEATS) { const d = Math.hypot(s.x - this.x, s.z - this.z) + (Math.sign(this.z || 1) === s.fz ? 0 : 0.8); if (!s.taken && d < bd) { bd = d; best = s; } }
    if (best) { this.seat = best; best.taken = this; this.x = best.x; this.z = best.z; }
  }
  toggleOutside() { if (this.active) this.outside = !this.outside; }

  update(dt, I, camera) {
    if (!this.wheel || !this.cab.parent) return this.lost();
    const a = cabAngle(this.i), step = wrap(a - this.a);
    this.a = a; this.gone += step; this.v = (TAU * RING) / TURN;
    if (I.jump && !this.jumpWas) this.toggleSeat();
    this.jumpWas = I.jump;
    if (I.zoom && I.zoom !== 1) {
      if (!this.outside && I.zoom > 1.01) { this.outside = true; this.camDist = 26; }
      else if (this.outside) { this.camDist = THREE.MathUtils.clamp(this.camDist * I.zoom, 8, 260); if (this.camDist < 10 && I.zoom < 1) this.outside = false; }
    }
    if (this.outside) { this.oyaw -= I.lookX * 0.005; this.opitch = THREE.MathUtils.clamp(this.opitch + I.lookY * 0.004, -0.5, 1.3); }
    else { this.yaw -= I.lookX * 0.005; this.pitch = THREE.MathUtils.clamp(this.pitch + I.lookY * 0.004, -1.25, 1.2); }
    if (!this.seat && !this.outside && (I.move.x || I.move.y)) {
      const sp = 1.4 * dt, fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
      let x = THREE.MathUtils.clamp(this.x + (fx * I.move.y - fz * I.move.x) * sp, -LONG, LONG), z = THREE.MathUtils.clamp(this.z + (fz * I.move.y + fx * I.move.x) * sp, -WIDE, WIDE);
      if (Math.abs(x) < BENCH[0] && Math.abs(z) < BENCH[1]) { if (Math.abs(this.x) >= BENCH[0]) x = Math.sign(this.x) * BENCH[0]; else z = Math.sign(this.z || 1) * BENCH[1]; }
      this.x = x; this.z = z;
    }
    this.place();
    this.cab.updateWorldMatrix(true, false);
    for (const p of this.people) p.phase += dt * 0.4;
    // ---- what there is to see, and the platform again
    const u = this.gone / TAU, low = Math.abs(wrap(a - LOW)) < 0.24;
    while (this.told < SIGHTS.length && u > SIGHTS[this.told][0]) emit('toast', { text: `🎡 ${SIGHTS[this.told++][1]}` });
    if (low && !this.low && u > 0.5) { audio.chime('door'); emit('toast', { text: `🎡 The platform · ${isTouch() ? 'GET OFF below' : 'E to get off'}, or stay on for another turn` }); this.told = 0; this.gone -= TAU; }
    this.low = low;
    // ---- the camera
    this.eye.set(this.x, FLOOR + (this.seat ? SIT : STAND), this.z).applyMatrix4(this.cab.matrixWorld);
    if (this.outside) {
      const c = _v.setFromMatrixPosition(this.cab.matrixWorld), d = this.camDist, k = Math.cos(this.opitch);
      camera.position.set(c.x + Math.sin(this.oyaw) * k * d, c.y + Math.sin(this.opitch) * d, c.z + Math.cos(this.oyaw) * k * d);
      const gh = this.view.groundAtXZ?.(camera.position.x, camera.position.z);
      if (gh != null && camera.position.y < gh + 2) camera.position.y = gh + 2;
      camera.lookAt(c);
    } else {
      camera.position.copy(this.eye);
      camera.quaternion.copy(this.cab.getWorldQuaternion(_q)).multiply(new THREE.Quaternion().setFromEuler(_e.set(this.pitch, this.yaw, 0, 'YXZ')));
    }
    this.mats.base.emissiveIntensity = 0.06 + 0.3 * this.view.osm.U.uNight.value;
    this.mats.lamp.emissiveIntensity = 0.3 + 0.7 * this.view.osm.U.uNight.value;
    const left = TURN * (1 - (((u % 1) + 1) % 1));
    this.info = { wheel: true, line: 'Singapore Flyer', up: HUB + Math.sin(a) * RING + FLOOR, top: TOP, left, speed: this.v, doors: low, seated: !!this.seat, outside: this.outside };
  }

  get R() { return this.active ? { v: this.v } : null; }
  // off: to the terminal's door, whichever part of the way round you are
  alightAt() {
    if (!this.active) return null;
    const g = this.w.it.g, P = g.localToWorld(new THREE.Vector3(GATE[0], 0, -GATE[1])), A = g.localToWorld(new THREE.Vector3(GATE[2], 0, -GATE[3]));
    P.y = (this.view.groundAtXZ(P.x, P.z) ?? g.position.y) + 0.1;
    return { pos: P, yaw: Math.atan2(A.x - P.x, A.z - P.z) };
  }
  stop() {
    this.cab?.removeFromParent(); this.cab = null;
    if (this.w) this.w.mine = -1;
    for (const s of SEATS) s.taken = null;
    this.active = false; this.w = null; this.people = []; this.info = null; this.seat = null;
  }
  // the wheel went from under you (somewhere else was loaded): out where you were
  lost() {
    const at = this.eye.clone(); at.y = (this.view.groundAtXZ(at.x, at.z) ?? at.y) + 0.1;
    this.stop();
    this.view.walk.start(at, 0);
  }
}
