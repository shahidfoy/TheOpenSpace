// THE LITTLE DRONE a made character may have (creator, drones.js): not a badge on the shoulder but company. It hovers beside you, looks about, flies a
// round about you, changes shoulders over your head, comes to look you in the face, turns a somersault, and is pleased with itself. While you
// run it keeps close behind your shoulder and leans into it. DroneMind says where it is and what it does; DronePet moves its bones.
// All places are in the character's own space: metres at the usual height, +x their left, +z the way they face, y from the ground
import * as THREE from 'three';

const TAU = Math.PI * 2, { sin, cos, min, max, abs, exp, hypot, atan2 } = Math;
const clamp = (x, a, b) => min(b, max(a, x)), ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, bump = (t, a = .2) => ease(t / a) * ease((1 - t) / a);
const PLAY = ['round', 'round', 'peek', 'peek', 'over', 'over', 'flip', 'nuzzle', 'look', 'dance', 'nap'], LONG = { round: 4.6, peek: 4.4, over: 2.2, flip: 1.5, nuzzle: 3.4, look: 3.2, dance: 3.6, nap: 6 };
// nothing of it may come nearer to the middle of the head than this, or lower than its shoulder beside the neck
const NEAR = .27;
export class DroneMind {
  // home: where it was put, beside the shoulder. head: the middle of the head. seed: two drones side by side do not do the same
  constructor(home, head, seed = Math.random()) {
    Object.assign(this, { home: [...home], head: [...head], side: Math.sign(home[0]) || -1, t: seed * 60, p: [...home], v: [0, 0, 0], act: null, k: 0, idle: 0, next: 1.6 + seed * 2, last: '', s: Math.floor(seed * 1e6) + 7 });
    this.face = [0, 0]; this.roll = 0; this.joy = 0; this.heart = 0; this.lid = 1; this.blink = 2; this.flap = 0; this.pitch = 0; this.fast = 0; this.spin = 0; this.glance = [0, 0]; this.at = [0, 0]; this.then = 1;
  }
  rnd() { return (this.s = this.s * 16807 % 2147483647) / 2147483647; }
  begin(act) { this.act = act; this.k = 0; this.last = act; this.way = this.rnd() < .5 ? 1 : -1; this.from = atan2(this.p[0], this.p[2]); }
  // speed: how fast they go, m/s. calm: no tricks (they are busy)
  step(dt, { speed = 0, calm = false } = {}) {
    dt = min(dt, .05); this.t += dt; const t = this.t, H = this.head, h = this.home, run = ease((speed - 1.2) / 2.6), quiet = calm || speed > 1.2;
    this.idle = quiet ? 0 : this.idle + dt; if (quiet && this.act && this.act !== 'over') this.act = null;
    if (!this.act && (quiet ? !calm && speed > 1.2 && (this.next -= dt * .35) < 0 : this.idle > .8 && (this.next -= dt) < 0)) { let a; do a = quiet ? 'over' : PLAY[Math.floor(this.rnd() * PLAY.length)]; while (a === this.last && !quiet); this.begin(a); }
    // where it wants to be: hovering by the shoulder, unless it is up to something. to: where it looks
    const s = this.side; let x = s * abs(h[0]) + .018 * sin(t * .9), y = h[1] + .022 * sin(t * 1.7) + .010 * sin(t * 2.9), z = h[2] + .016 * sin(t * 1.15 + 1), to = [x * 1.2 + .5 * sin(t * .43), y + .14 * sin(t * .31), z + 1.2], joy = 0, heart = 0, roll = 0, pitch = 0, lid = 1, stiff = 5.2;
    if (run) { x += s * .03 * run + .05 * run * sin(t * 2.1); y += (.05 + .035 * sin(t * 3.3)) * run; z -= .13 * run; pitch += .34 * run; to = [x, y, z + 1]; }
    const L = LONG[this.act]; if (L) {
      const k = (this.k += dt / L), on = bump(k, .16); if (k >= 1) { if (this.act === 'over') this.side = -s; this.act = null; this.next = 1.6 + this.rnd() * 3.4; } else switch (this.act) {
        case 'round': { const turns = 1, a = atan2(x, z) + this.way * TAU * turns * ease(k), r = max(hypot(x, z), .34) + .16 * on; x = r * sin(a); z = r * cos(a); y += .13 * sin(k * TAU * 1.5) * on; const b = a + this.way * .5; to = k < .12 || k > .9 ? to : [x + sin(b + this.way * 1.1) * .6, y, z + cos(b + this.way * 1.1) * .6]; roll = -this.way * .42 * on; joy = k > .35 && k < .8 ? 1 : 0; stiff = 9; break; }
        case 'peek': { const e = bump(k, .22); x += (s * .07 - x) * e; y += (H[1] - .02 - y) * e; z += (.47 - z) * e; to = [0, H[1], .05]; roll = .30 * sin(max(0, k - .25) * 15) * ease((k - .25) / .1) * ease((.8 - k) / .1); joy = k > .46 && k < .86 ? 1 : 0; heart = k > .5 && k < .82 ? 1 : 0; break; }
        case 'over': { const e = ease(k), a = Math.PI * e; x = s * abs(h[0]) * cos(a) + .018 * sin(t * .9); y += .37 * sin(a); z += .02 * sin(a); to = [x - s * .8, y - .3 * cos(a), z + 1.1]; roll = s * .5 * sin(a); stiff = 11; break; }
        case 'flip': { y += .10 * on; pitch = -TAU * ease((k - .15) / .6); joy = k > .62 ? 1 : 0; break; }
        case 'nuzzle': { x += (s * .225 - x) * on; y += (H[1] - .055 + .012 * sin(t * 9) - y) * on; z += (.13 - z) * on; to = [0, H[1] - .02, .06]; roll = .16 * sin(t * 4.5) * on; joy = on > .8 ? 1 : 0; heart = k > .45 && k < .8 ? 1 : 0; break; }
        case 'look': { x += s * .09 * on; to = [s * 1.2 * sin(k * TAU), y + .5 * sin(k * TAU * 2), .9]; z += .05 * on; break; }
        case 'dance': { x += .05 * sin(k * TAU * 4) * on; y += .05 * abs(sin(k * TAU * 4)) * on; roll = .45 * sin(k * TAU * 4) * on; to = [x * .4, H[1], .9]; joy = on > .7 ? 1 : 0; break; }
        case 'nap': { y -= .075 * on; roll = s * .20 * on + .03 * sin(t * 1.4); pitch = .30 * on; lid = 1 - .93 * ease(on * 1.6 - .3); break; }
      }
    }
    // it is pulled there, as something light with a motor of its own
    const w = [x, y, z], n = 4, g = dt / n; for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) { this.v[c] += (stiff * stiff * (w[c] - this.p[c]) * 1.6 - 2.3 * stiff * this.v[c]) * g; this.p[c] += this.v[c] * g; }
    { const d = [this.p[0], this.p[1] - H[1], this.p[2] - H[2]], far = hypot(...d), least = this.act === 'nuzzle' ? NEAR - .055 : NEAR; if (far < least) for (let c = 0; c < 3; c++) this.p[c] = H[c] + d[c] / (far || 1) * least; }
    const e = (a) => 1 - exp(-dt * a), D = [to[0] - this.p[0], to[1] - this.p[1], to[2] - this.p[2]], yaw = atan2(D[0], D[2]), up = atan2(D[1], hypot(D[0], D[2])); this.face[0] += atan2(sin(yaw - this.face[0]), cos(yaw - this.face[0])) * e(7); this.face[1] += (up - this.face[1]) * e(7);
    this.roll += (roll - clamp(this.v[0] * cos(this.face[0]) - this.v[2] * sin(this.face[0]), -1, 1) * .35 - this.roll) * e(10); this.pitch = this.act === 'flip' ? pitch : this.pitch % TAU + (pitch - this.pitch % TAU) * (this.last === 'flip' && !this.act && abs(this.pitch) > 3 ? 1 : e(8));
    if ((this.blink -= dt) < -.13) this.blink = this.rnd() < .2 ? .12 : 1.6 + this.rnd() * 3.5; this.lid = max(.07, min(lid, this.blink < 0 ? abs(this.blink + .065) / .065 : 1)); this.joy += (joy - this.joy) * e(16); this.heart += (heart - this.heart) * e(8);
    this.flap += dt * (9 + 14 * run + 16 * min(1, hypot(...this.v)) + (joy ? 10 : 0)) * (this.act === 'nap' ? .4 : 1);
    // the motor: how hard it works, and how far the rotors have turned. the eyes: a small quick glance now and then, still when it is pleased or asleep
    this.fast += ((this.act === 'nap' ? -.35 : max(run, min(1, hypot(this.v[0], this.v[1], this.v[2]) * .7))) - this.fast) * e(6); this.spin = (this.spin + dt * (24 + 20 * this.fast)) % TAU;
    if ((this.then -= dt) < 0) { const a = t * 7.3 % 1, b = t * 3.1 % 1; this.then = .5 + 2.2 * a; this.at[0] = b < .35 ? 0 : .0026 * (a - .5); this.at[1] = b < .35 ? 0 : .0016 * (b - .67); } const g2 = joy || lid < .9 ? 0 : 1; for (let c = 0; c < 2; c++) this.glance[c] += (this.at[c] * g2 - this.glance[c]) * e(26); return this;
  }
}

const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _r = new THREE.Quaternion(), _p = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
export class DronePet {
  // → one for this character, or null if they have none. root: what the character is moved by
  static of(vrm, root) { const bone = vrm.scene.getObjectByName('J_Sec_Drone'), head = vrm.humanoid.getRawBoneNode('head'); return bone && head ? new DronePet(bone, head, root) : null; }
  constructor(bone, head, root) {
    this.bone = bone; this.root = root; root.updateWorldMatrix(true, true); const at = (o) => root.worldToLocal(o.getWorldPosition(new THREE.Vector3())), part = (n) => bone.children.find((c) => c.name === 'J_Sec_Drone' + n);
    this.rest = root.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(bone.getWorldQuaternion(new THREE.Quaternion())); const h = at(head); this.mind = new DroneMind(at(bone).toArray(), [h.x, h.y + .085, h.z + .01]);
    this.wings = [part('WingL'), part('WingR')]; this.moves = bone.children.map((c) => [/Drone(Flame|Spin|Turn|Sway|Tail)/.exec(c.name)?.[1], c]).filter((x) => x[0]); this.eye = part('Eye'); this.joy = part('Joy'); this.heart = part('Heart'); for (const o of [bone, ...this.wings, ...this.moves.map((x) => x[1]), this.eye, this.joy, this.heart]) if (o) o.matrixAutoUpdate = true; this.heartY = this.heart?.position.y || 0; this.joyAt = this.joy?.position.clone(); this.eyeAt = this.eye?.position.clone();
  }
  // after the body has been posed for this frame
  update(dt, opt) {
    const m = this.mind.step(dt, opt), b = this.bone; if (!b.parent) return; b.parent.updateWorldMatrix(true, false);
    b.position.copy(b.parent.worldToLocal(this.root.localToWorld(_v.fromArray(m.p)))); this.root.getWorldQuaternion(_r); b.parent.getWorldQuaternion(_p).invert();
    _q.setFromEuler(_e.set(-m.face[1] + m.pitch, m.face[0], m.roll)); b.quaternion.copy(_p).multiply(_r).multiply(_q).multiply(this.rest);
    const f = .30 + .42 * sin(m.flap); this.wings.forEach((w, i) => { if (w) w.rotation.z = (i ? 1 : -1) * -f; }); { const open = m.lid * (1 - m.joy), w = open < .05 ? .001 : 1; if (this.eye) { this.eye.scale.set(w, open + .001, w); this.eye.position.copy(this.eyeAt).multiplyScalar(w < 1 ? .3 : 1); this.eye.position.x += m.glance[0]; this.eye.position.y += m.glance[1]; } } // (shut for a smile: gone, or its edge shows as a line)
    if (this.joy) { this.joy.scale.setScalar(m.joy + .001); this.joy.position.copy(this.joyAt).multiplyScalar(m.joy < .02 ? .3 : 1); } // (put away inside, or it shows as a speck)
    // (what only some kinds have: a flame, rotors, what goes round, what dangles, a tail)
    for (let i = 0; i < this.moves.length; i++) { const k = this.moves[i][0], o = this.moves[i][1], r = o.rotation; if (k === 'Spin') r.y = i % 2 ? m.spin : -m.spin; else if (k === 'Flame') o.scale.y = 1 + .75 * m.fast + .10 * sin(m.t * 23) + .07 * sin(m.t * 37 + 1); else if (k === 'Turn') r.y = m.t * 1.3 % TAU; else if (k === 'Tail') { r.y = .38 * sin(m.flap * .45); r.x = .12 * sin(m.t * 1.9); } else { r.x = .20 * sin(m.t * 2.3 + i * 1.1); r.z = .16 * sin(m.t * 1.8 + i * 1.7); } }
    if (this.heart) { this.heart.scale.setScalar(m.heart * (1 + .14 * sin(m.t * 9)) + .001); this.heart.position.y = this.heartY + .018 * m.heart + .004 * sin(m.t * 5); }
    b.updateWorldMatrix(false, true);
  }
}
