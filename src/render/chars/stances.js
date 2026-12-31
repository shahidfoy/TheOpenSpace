import * as THREE from 'three';
import { makePhone } from './accessories.js';
import { phoneGrip, handFor } from './phoneGrip.js';

// HOW THEY STAND. The idle clip has everyone upright, feet together, arms out and fingers spread. This lays a stance over it
// while nothing is happening: the weight on one leg, the hips and shoulders tipped against each other, a hand in a pocket or
// on the sword, the fingers at rest; every so often something small (a hand to the neck, a look at the phone, a stretch), and
// the head and eyes on whoever is nearest. The clip's own breathing stays underneath.
//
// Everything is said in the body's own terms, whatever the model's bones do: x to its LEFT, y up, z forward, in metres of a
// body 1.65 m tall. A lean is [forward, turn to its left, tip to its left] in radians. The feet and the hands are given as
// places, and the legs and arms are bent to reach them, so the feet stay flat on the ground and a hand lands on the sword
// on every body.

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const { clamp, smoothstep } = THREE.MathUtils;
const ease = (k) => k * k * (3 - 2 * k);
const glide = (k) => k * k * k * (10 - 15 * k + 6 * k * k); // (how a hand really travels: gently off, gently there)

// Where a hand can be, for a left hand (the right one mirrored). on: the bone it goes with; p: the wrist from that bone at
// rest (w: that share of the hips' own half width added outward; b, f: of their back and front); fingers: the way the
// fingers point; palm: the way the palm faces; elbow: where the elbow goes; curl: how closed; lift: how far the shoulder
// comes up; via: a place it passes on its way up there and down again (the hand goes round the shoulder, before the body);
// rub: how far it slides up and down once it is there
const HANDS = {
  // by the thigh, a little ahead of it, the elbow just off the body
  hang: { on: 'hips', p: [0.045, -0.06, 0.045], w: 1, fingers: [-0.06, -1, 0.16], palm: [-1, 0, -0.28], elbow: [0.45, 0, -1], curl: 0.16 },
  // thumb in the pocket's edge, the hand out of sight in it
  pocket: { on: 'hips', p: [-0.022, 0.02, 0.012], w: 1, fingers: [-0.3, -1, 0.12], palm: [-1, 0.3, 0], elbow: [1, 0, -0.42], curl: 0.75 },
  // on the sword, as they are worn: the hand round the handle, well up from the guard, the back of it outward, thumb to the end of it,
  // the forearm straight on into it (`holds`, below; p, fingers and palm are for a hand without fingers to close)
  hilt: { on: 'hilt', p: [0.012, 0.05, -0.03], fingers: [-0.08, -0.62, 0.78], palm: [-0.35, -0.8, -0.5], elbow: [0.55, 0, -1], curl: 0.8 },
  // on the hip bone, fingers forward
  hip: { on: 'hips', p: [0.045, 0.095, -0.035], w: 1, fingers: [-0.5, -0.45, 0.74], palm: [-0.86, -0.1, -0.5], elbow: [1, 0, -0.3], curl: 0.22 },
  // behind the back, one hand in the other
  back: { on: 'hips', p: [0.055, 0.03, -0.045], b: -1, fingers: [-1, -0.42, -0.05], palm: [0, 0.1, -1], elbow: [1, 0, -0.55], curl: 0.3 },
  // the back of the neck
  neck: { on: 'head', p: [0.115, -0.03, -0.05], fingers: [-0.88, 0.2, -0.44], palm: [-0.42, 0, 0.9], elbow: [1, -0.42, 0.5], curl: 0.34, lift: 0.14, via: 'rise', rub: 0.017 },
  // (on the way up: the hand loose before the shoulder, the forearm folded, the elbow down and ahead)
  rise: { on: 'chest', p: [0.215, 0.05, 0.2], fingers: [-0.34, 0.9, 0.1], palm: [-0.62, 0, -0.78], elbow: [0.62, -1, 0.3], curl: 0.42, lift: 0.05 },
  // up by the ear, and out from it: the hair pushed back
  ear: { on: 'head', p: [0.15, 0.03, 0.035], fingers: [-0.45, 0.75, -0.45], palm: [-0.85, -0.1, -0.35], elbow: [0.8, -0.8, 0.35], curl: 0.3, lift: 0.1, via: 'rise' },
  flick: { on: 'head', p: [0.27, -0.05, -0.04], fingers: [0.35, 0.8, -0.5], palm: [-0.3, 0.35, -0.9], elbow: [0.6, -1, 0.1], curl: 0.1, lift: 0.1 },
  // the phone, held at the chest
  phone: { on: 'chest', p: [0.045, -0.02, 0.24], fingers: [-0.3, 0.8, 0.45], palm: [-0.25, 0.42, -0.87], elbow: [0.6, -1, -0.3], curl: 0.34 },
  // the nails, looked over
  nails: { on: 'chest', p: [0.085, -0.075, 0.265], fingers: [-0.35, 0.85, 0.25], palm: [-0.15, 0.2, -1], elbow: [0.7, -1, -0.2], curl: 0.36 },
  // shading the eyes
  shade: { on: 'head', p: [0.135, 0.125, 0.135], fingers: [-0.95, 0.12, 0.08], palm: [0, -0.86, -0.4], elbow: [1, -0.15, 0.45], curl: 0.04, lift: 0.16, via: 'rise' },
  // arms up, a good stretch
  up: { on: 'head', p: [0.045, 0.4, -0.02], fingers: [-0.3, 0.9, 0], palm: [0.2, 0.3, 1], elbow: [1, 0, -0.1], curl: 0.1, lift: 0.34 },
};

// The stances. hips: how far the weight goes over [left, down, forward] and its lean; spine, chest, neck, head: leans on top;
// feet: [out from the middle, forward, toes turned out, heel up]; L, R: the hands
const S = (o) => ({ hips: [0, 0, 0], lean: [0, 0, 0], spine: [0, 0, 0], chest: [0, 0, 0], neck: [0, 0, 0], head: [0, 0, 0], fL: [0.09, 0, 0.18, 0], fR: [0.09, 0, 0.18, 0], L: 'hang', R: 'hang', ...o });
// (weight on the left leg: the hips go left and tip up there, the shoulders tip back down to that side)
const ON_LEFT = { hips: [0.05, 0.012, 0], lean: [0.0, -0.1, -0.085], spine: [0, 0.05, 0.07], chest: [0, 0.05, 0.075], neck: [0, 0, -0.03], fL: [0.065, -0.03, 0.14, 0], fR: [0.215, 0.11, 0.62, 0] };
const ON_RIGHT = { hips: [-0.05, 0.012, 0], lean: [0.0, 0.1, 0.085], spine: [0, -0.05, -0.07], chest: [0, -0.05, -0.075], neck: [0, 0, 0.03], fL: [0.215, 0.11, 0.62, 0], fR: [0.065, -0.03, 0.14, 0] };

const STANCES = {
  // Kuro: slouched over one leg, a hand in his pocket, the other wrist hung on the sword
  emo: {
    base: S({ ...ON_LEFT, hips: [0.062, 0.022, 0.012], lean: [0, -0.16, -0.115], spine: [0.07, 0.04, 0.06], chest: [0.08, 0.05, 0.07], neck: [0.05, 0, -0.02], head: [0.03, 0, -0.05], L: 'hilt', R: 'pocket' }),
    breaks: ['neckrub', 'lookup', 'phone', 'shift'],
  },
  // Rachael: a hip out, a fist on it, the other hand on the grip; nothing here impresses her
  rachael: {
    base: S({ ...ON_LEFT, hips: [0.062, 0.014, 0.01], lean: [-0.03, -0.14, -0.12], spine: [-0.04, 0.06, 0.09], chest: [-0.05, 0.08, 0.1], head: [-0.05, 0.02, 0.06], fL: [0.03, -0.02, 0.1, 0], fR: [0.15, 0.13, 0.42, 0], L: 'hilt', R: 'hip' }),
    breaks: ['hair', 'nails', 'shift', 'lookup'],
  },
  // Remi: on the balls of her feet, hands behind her back, her head on one side
  remi: {
    base: S({ ...ON_RIGHT, spine: [0.02, -0.05, -0.05], chest: [-0.05, -0.06, -0.06], neck: [0, 0, 0.05], head: [-0.02, 0, 0.13], fL: [0.1, 0.12, 0.3, 0.5], fR: [0.05, -0.02, 0.08, 0], L: 'back', R: 'back' }),
    breaks: ['stretch', 'shade', 'phone', 'shift'],
  },
};
const ANYONE = {
  base: S({ ...ON_LEFT, L: 'hilt', R: 'hang' }),
  breaks: ['phone', 'lookup', 'neckrub', 'shift'],
};

// What they do now and then: over the base, for so many seconds. own: the head is busy with it, no looking round
const BREAKS = {
  neckrub: { t: 4, own: true, o: { R: 'neck', neck: [0.12, 0, 0.05], head: [0.12, -0.1, 0.12], chest: [0.08, -0.06, -0.02] } },
  lookup: { t: 3.4, own: true, o: { neck: [-0.16, 0.1, 0], head: [-0.24, 0.16, -0.04], chest: [-0.09, 0.03, 0.05] } },
  phone: { t: 4.2, own: true, phone: true, o: { R: 'phone', neck: [0.16, 0, 0], head: [0.24, -0.06, 0.03], chest: [0.07, 0, 0.03] } },
  hair: { t: 3, own: true, o: { R: 'ear', neck: [0, 0, -0.06], head: [-0.05, -0.1, -0.16] }, then: { R: 'flick', neck: [-0.05, 0, 0], head: [-0.13, 0.16, 0.05] } },
  nails: { t: 3.2, own: true, o: { R: 'nails', neck: [0.1, -0.04, 0], head: [0.13, -0.14, -0.1] } },
  shade: { t: 3.6, own: true, o: { R: 'shade', L: 'hip', neck: [-0.06, -0.1, 0], head: [-0.12, -0.16, 0.05], chest: [-0.06, -0.08, -0.04], fL: [0.12, 0.1, 0.35, 0] } },
  stretch: { t: 2.9, own: true, o: { L: 'up', R: 'up', hips: [0, -0.004, 0], lean: [0, 0, 0], spine: [-0.08, 0, 0.03], chest: [-0.13, 0, 0.06], neck: [-0.05, 0, 0.03], head: [-0.13, 0, 0.1], fL: [0.09, 0.02, 0.15, 0], fR: [0.08, 0, 0.15, 0] } },
  shift: { t: 5.5, flip: true },
};
// the weight on the other leg (the hands stay where they are: the sword does not change sides)
const flip = (p) => {
  const n = ([a, b, c]) => [a, -b, -c];
  return { ...p, hips: [-p.hips[0], p.hips[1], p.hips[2]], lean: n(p.lean), spine: n(p.spine), chest: n(p.chest), neck: n(p.neck), head: n(p.head), fL: p.fR, fR: p.fL };
};
// in the rain: shoulders up, chin down
const HUNCH = { spine: 0.05, chest: 0.09, neck: 0.1, head: 0.05, lift: 0.14 };

const FADE = 0.4, REACH = [0.42, 0.95]; // s: into the stance; and for a hand to get somewhere else, by how far that is (m)
const FIRST = 5.4, GAP = [6, 10];     // s: before the first break, and between them
const LOOK_FAR = { person: 9, car: 16 }, LOOK_MAX = 60 * Math.PI / 180, LOOK_TURN = 3.2; // m, rad, and how briskly the head follows (1/s)

const LEAN = ['hips', 'spine', 'chest', 'neck', 'head'];
const _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _t = V(), _x = V(), _y = V(), _z = V(), _s = V();
const _p1 = V(), _p2 = V(), _p3 = V(), _q4 = new THREE.Quaternion(), _q5 = new THREE.Quaternion();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _qh = new THREE.Quaternion(), _qe = new THREE.Quaternion();
const _m = new THREE.Matrix4(), _eu = new THREE.Euler();
// the turn that takes the directions (a0, b0) to (a, b); each pair square to each other and of length one
const frame = (a, b, out) => out.setFromRotationMatrix(_m.makeBasis(a, b, _z.crossVectors(a, b)));
const turnTo = (a, b, rest, out) => frame(a, b, out).multiply(rest);
// b made square to a
const square = (b, a) => { b.addScaledVector(a, -b.dot(a)); if (b.lengthSq() < 1e-8) b.set(a.y, a.z, a.x).addScaledVector(a, -(a.y * a.x + a.z * a.y + a.x * a.z)); return b.normalize(); };
const worldQ = (o, out) => { o.matrixWorld.decompose(_s, out, _z); return out; };

const HOLD = 0.165; // how far up from the guard, by the length of the blade (the handle is 0.3 long)

export class Stances {
  // ch: VrmChar; view: the Earth view (who is near, the weather)
  constructor(ch, view = null) {
    this.ch = ch; this.view = view;
    const H = ch.vrm.humanoid, nb = (b) => H.getNormalizedBoneNode(b);
    this.G = ch.vrm.scene.quaternion.clone(); this.Gi = this.G.clone().invert(); // (a VRM 0 model stands turned half round in its scene)
    this.set = STANCES[ch.def?.id] || ANYONE;
    this.n = { hips: nb('hips'), spine: nb('spine'), chest: nb('upperChest') || nb('chest') || nb('spine'), neck: nb('neck'), head: nb('head') };
    // the T-pose's joints, in the body's terms, from the middle of the hips
    const rest = (b) => { const p = V(); for (let o = nb(b); o && o !== this.n.hips; o = o.parent) p.add(o.position); return p.applyQuaternion(this.G); };
    this.u = ch.baseHeight / 1.65;
    this.limbs = {};
    for (const [k, side, s] of [['L', 'left', 1], ['R', 'right', -1]]) {
      const arm = ['Shoulder', 'UpperArm', 'LowerArm', 'Hand'].map((b) => nb(side + b)), leg = ['UpperLeg', 'LowerLeg', 'Foot', 'Toes'].map((b) => nb(side + b));
      const out = V(s, 0, 0);
      this.limbs[k] = {
        s, arm, leg, ok: arm.slice(1).every(Boolean) && leg.slice(0, 3).every(Boolean),
        // rest frames, undone: the arm runs out along x and its elbow bends forward; the leg runs down, its knee bends forward;
        // the hand's fingers run out, its palm faces down
        armR: frame(out, V(0, 0, 1), new THREE.Quaternion()).invert(), legR: frame(V(0, -1, 0), V(0, 0, 1), new THREE.Quaternion()).invert(),
        handR: frame(out, V(0, -1, 0), new THREE.Quaternion()).invert(),
        a1: rest(side + 'UpperArm').distanceTo(rest(side + 'LowerArm')), a2: rest(side + 'LowerArm').distanceTo(rest(side + 'Hand')),
        l1: rest(side + 'UpperLeg').distanceTo(rest(side + 'LowerLeg')), l2: rest(side + 'LowerLeg').distanceTo(rest(side + 'Foot')),
        foot: rest(side + 'Foot'), hand: ch.hands?.[side], was: null, from: null, pos: V(), quat: new THREE.Quaternion(), pole: V(), curl: 0.2, lift: 0,
      };
    }
    this.hipsY = H.normalizedRestPose?.hips?.position?.[1] ?? this.n.hips.position.y;
    this.hip = ch.vrm.rest?.hip || { w: 0.15, front: 0.1, back: 0.1 };
    this.w = 0; this.idleT = 0; this.t = 0; this.next = FIRST; this.turn = 0; this.brk = null; this.brkT = 0;
    this.last = new Map();                       // node -> what was laid on it last, and what was under it
    this.look = { at: null, who: null, t: 0, yaw: 0, pitch: 0 };
    this.eyes = new THREE.Object3D(); this.blink = { t: 2, k: 0 };
    this.wet = 0; this.hinge = V();
  }
  dispose() { this.phone?.removeFromParent(); this.phone?.userData.dispose(); this.phone = null; if (this.ch.vrm.lookAt) this.ch.vrm.lookAt.target = null; }

  // The clips write a bone only when their value for it changes, so what is read back may be this stance's own of the frame
  // before: the pose underneath is remembered with it, and a stance never piles up on itself
  under(node) {
    let L = this.last.get(node);
    if (!L) this.last.set(node, (L = { base: new THREE.Quaternion(), laid: new THREE.Quaternion(9, 9, 9, 9) }));
    if (!node.quaternion.equals(L.laid)) L.base.copy(node.quaternion);
    return L;
  }
  lay(node, q, w = 1) { const L = this.under(node); node.quaternion.copy(L.base); if (w > 0) node.quaternion.slerp(q, w); L.laid.copy(node.quaternion); }

  // each frame, after the clip and before the body follows its bones. sword: the HumanSword (whether it is out, its place)
  pose(dt, sword) {
    const P = this.P, still = !!P && P.grounded && P.state === 'ground' && !P.action && !(P.landT > 0) && Math.hypot(P.vel.x, P.vel.z) < 0.35 && sword.held === '';
    this.idleT = still ? this.idleT + dt : 0;
    this.w = clamp(this.w + (still ? dt / FADE : -dt / 0.16), 0, 1);
    this.t += dt;
    // the fingers at rest whenever nothing is held (the clips leave them spread like a doll's)
    if (sword.held === '') for (const k of ['L', 'R']) { const l = this.limbs[k]; if (l.hand?.ok) { l.hand.curl(this.w > 0 ? 0.35 + (l.curl - 0.35) * ease(this.w) : 0.35); if (this.w > 0 && l.to === 'hilt') l.hand.wrap(ease(this.w) * ease(l.k ?? 1)); if (l.grip && l.to === 'phone' && this.w > 0) l.grip.set(ease(this.w) * smoothstep(l.k, 0.3, 0.75)); } }
    this.blinkEyes(dt);
    if (this.w <= 0) { this.rest(); return; }
    const goal = this.choose(dt);
    this.settle(goal, dt);
    this.lookRound(dt, goal.own);
    this.write(ease(this.w), sword);
  }
  // moving again: nothing left over for the next time
  rest() {
    this.brk = null; this.next = FIRST; this.fresh = true; this.look.at = this.look.who = null; this.look.yaw = this.look.pitch = 0;
    if (this.phone) this.phone.visible = false;
    if (this.last.size) { for (const [n, L] of this.last) if (n.quaternion.equals(L.laid)) n.quaternion.copy(L.base); this.last.clear(); }
    if (this.ch.vrm.lookAt) this.ch.vrm.lookAt.target = null;
  }

  // the stance to be in now: the base, or what they are up to
  choose(dt) {
    const base = this.set.base, wet = this.view?.wx?.mmh > 0.4 && !this.view.wx.snow;
    this.wet += ((wet ? 1 : 0) - this.wet) * Math.min(1, dt * 1.5);
    if (this.brk) { this.brkT += dt; if (this.brkT > this.brk.t) { this.brk = null; this.next = this.idleT + GAP[0] + Math.random() * (GAP[1] - GAP[0]); } }
    else if (this.idleT > this.next) {
      // (in turn, so the one that is all their own comes first)
      this.brk = BREAKS[this.set.breaks[this.turn++ % this.set.breaks.length]]; this.brkT = 0;
    }
    const B = this.brk;
    if (!B) return base;
    if (B.flip) return (B.made ||= new Map()).get(base) || (B.made.set(base, flip(base)), B.made.get(base));
    const o = B.then && this.brkT > B.t * 0.42 ? B.then : B.o;
    B.made ||= new Map();
    if (!B.made.has(base)) B.made.set(base, {});
    const M = B.made.get(base), k = o === B.then ? 'then' : 'o';
    return (M[k] ||= { ...base, ...o, own: B.own, phone: B.phone });
  }

  // the numbers of the stance ease toward the goal's; a hand that goes somewhere else travels there round the body
  settle(goal, dt) {
    const k = this.fresh || !this.now ? 1 : 1 - Math.exp(-dt * 6.5), N = (this.now ||= {});
    for (const f of ['hips', 'lean', 'spine', 'chest', 'neck', 'head', 'fL', 'fR']) {
      const a = (N[f] ||= goal[f].slice()), b = goal[f];
      for (let i = 0; i < a.length; i++) a[i] += (b[i] - a[i]) * k;
    }
    for (const key of ['L', 'R']) {
      const l = this.limbs[key], to = goal[key];
      if (this.fresh || !l.to) { l.to = to; l.from = null; l.k = 1; }
      else if (l.to !== to) { l.from = { pos: l.pos.clone(), quat: l.quat.clone(), pole: l.pole.clone(), curl: l.curl, lift: l.lift, via: HANDS[to].via || HANDS[l.to].via }; l.to = to; l.k = 0; l.took = 0; }
      l.k = Math.min(1, l.k + dt / (l.took || REACH[0]));
    }
    if (goal.phone && !this.phone) this.makePhone();
    if (this.phone) this.phone.visible = !!goal.phone && this.limbs.R.k > 0.55;
    this.fresh = false;
  }
  makePhone() {
    const h = this.limbs.R.hand;
    if (!h?.ok) return;
    const g = (this.phone = makePhone());
    const G = this.gripOf(this.limbs.R); if (!G) return;
    G.at.decompose(g.position, g.quaternion, g.scale); g.scale.set(G.k, G.k, 1); g.visible = false;
    h.hand.add(g);
  }

  // who or what to look at: the nearest person before them, else a car going by; for a few seconds, then ahead again
  lookRound(dt, own) {
    const L = this.look, V_ = this.view, me = this.ch.root, yaw = this.P.yaw;
    const off = (p) => { const a = Math.atan2(p.x - me.position.x, p.z - me.position.z) - yaw; return Math.atan2(Math.sin(a), Math.cos(a)); };
    if ((L.t -= dt) <= 0) {
      L.t = 1.8 + Math.random() * 2.2;
      const had = L.who; L.who = null;
      if (!had || Math.random() < 0.6) {
        let bd = Infinity;
        const near = (o, far, eye) => { if (!o?.pos || o === had) return; const d = Math.hypot(o.pos.x - me.position.x, o.pos.z - me.position.z); if (d < far && d > 0.8 && d < bd && Math.abs(o.pos.y - me.position.y) < 2.5 && Math.abs(off(o.pos)) < LOOK_MAX) { bd = d; L.who = o; L.eye = eye; } };
        for (const p of V_?.life?.peds || []) if (!(p.down > 0)) near(p, LOOK_FAR.person, 1.5);
        if (!L.who) for (const c of V_?.life?.cars || []) if (c.live && Math.abs(c.speed || 0) > 2) near(c, LOOK_FAR.car, 1);
      }
      L.drift = (Math.random() - 0.5) * 0.5;
    }
    let y = L.drift || 0, p = 0;
    if (L.who) {
      const a = off(L.who.pos), d = Math.hypot(L.who.pos.x - me.position.x, L.who.pos.z - me.position.z);
      if (Math.abs(a) > LOOK_MAX * 1.1) { L.who = null; L.t = Math.min(L.t, 0.5); }
      else { y = a; p = clamp(-Math.atan2(L.who.pos.y + L.eye - (me.position.y + this.ch.height * 0.92), Math.max(1, d)), -0.35, 0.35); }
    }
    if (own) y = p = 0;
    y = clamp(y, -LOOK_MAX, LOOK_MAX);
    const k = 1 - Math.exp(-dt * LOOK_TURN);
    L.yaw += (y - L.yaw) * k; L.pitch += (p - L.pitch) * k;
    // the eyes get there first
    const la = this.ch.vrm.lookAt;
    if (la) {
      la.target = L.who && !own ? this.eyes : null;
      if (la.target) this.eyes.position.set(L.who.pos.x, L.who.pos.y + L.eye, L.who.pos.z), this.eyes.updateMatrixWorld();
      else if (la.reset && L.had) la.reset();
      L.had = !!la.target;
    }
  }
  blinkEyes(dt) {
    const em = this.ch.vrm.expressionManager, B = this.blink;
    if (!em?.getExpression('blink')) return;
    if ((B.t -= dt) < 0) { B.t = Math.random() < 0.18 ? 0.24 : 2 + Math.random() * 3.6; B.k = 1; }
    if (B.k <= 0 && !B.on) return;
    B.k = Math.max(0, B.k - dt / 0.17);
    B.on = B.k > 0;
    em.setValue('blink', B.on ? Math.min(1, Math.sin(B.k * Math.PI) * 1.35) : 0);
  }

  // ---------------- onto the bones ----------------
  write(w, sword) {
    const N = this.now, n = this.n, u = this.u, W = this.wet, br = Math.sin(this.t * 1.7);
    // the trunk: leans on top of the clip's own breathing
    const L = this.look, lean = (k, v, y = 0, p = 0) => {
      const o = n[k];
      if (!o || (k === 'spine' && o === n.chest)) return;
      // (a turn in the body's own axes, put into the bone's)
      _q.setFromEuler(_eu.set(v[0] + p, v[1] + y, -v[2], 'YXZ')).premultiply(this.Gi).multiply(this.G);
      const u_ = this.under(o);
      this.lay(o, _q2.copy(_q).multiply(u_.base), w);
    };
    n.hips.position.add(_a.set(N.hips[0], -N.hips[1], N.hips[2]).multiplyScalar(u * w).applyQuaternion(this.Gi));
    lean('hips', N.lean);
    lean('spine', N.spine, 0, HUNCH.spine * W);
    lean('chest', N.chest, L.yaw * 0.14, HUNCH.chest * W + br * 0.008);
    lean('neck', N.neck, L.yaw * 0.34, L.pitch * 0.4 + HUNCH.neck * W);
    lean('head', N.head, L.yaw * 0.4, L.pitch * 0.5 + HUNCH.head * W);
    const root = this.ch.root, scene = this.ch.vrm.scene;
    root.updateWorldMatrix(true, false); scene.updateMatrix(); scene.matrixWorld.multiplyMatrices(root.matrixWorld, scene.matrix);
    n.hips.parent.updateWorldMatrix(true, true);
    worldQ(root, _qh);                                                  // the body's own way round, in the world
    this.size = scene.scale.x;
    for (const k of ['L', 'R']) if (this.limbs[k].ok) this.leg(this.limbs[k], N['f' + k], w);
    for (const k of ['L', 'R']) if (this.limbs[k].ok) this.arm(this.limbs[k], w, sword, br);
  }

  // a bone in the world turned to q (its parents' matrices are up to date), then its own matrix and those under it
  turn_(node, q, w) {
    worldQ(node.parent, _qe).invert();
    this.lay(node, _q3.copy(_qe).multiply(q).multiply(this.G), w);
    node.updateWorldMatrix(false, true);
  }

  leg(l, f, w) {
    const [up, lo, ft, toe] = l.leg, u = this.u, z = this.size, s = l.s;
    // where the ankle goes: on the ground, at its own height above it (up on the toes: higher)
    const lift = f[3], ank = this.hipsY + l.foot.y;
    _t.set(s * f[0] * u, ank + Math.sin(lift) * 0.11 * u, f[1] * u + l.foot.z + (1 - Math.cos(lift)) * 0.05 * u).multiplyScalar(z).applyQuaternion(_qh).add(_s.setFromMatrixPosition(this.ch.root.matrixWorld));
    const yaw = f[2] * s;
    _a.setFromMatrixPosition(up.matrixWorld);
    _d.set(Math.sin(yaw), 0, Math.cos(yaw)).applyQuaternion(_qh);        // the way the knee and the toes go
    this.bend(_a, _t, l.l1 * z, l.l2 * z, _d);                            // _b: the way down the thigh, _c: down the shin, _e: the knee's front
    this.turn_(up, _q.copy(turnTo(_b, _y.copy(_e), l.legR, _q2)), w);
    square(_e.copy(_d), _c);
    this.turn_(lo, _q.copy(turnTo(_c, _y.copy(_e), l.legR, _q2)), w);
    this.turn_(ft, _q.copy(_qh).multiply(_q2.setFromEuler(_eu.set(lift, yaw, 0, 'YXZ'))), w);
    if (toe) this.turn_(toe, _q.copy(_qh).multiply(_q2.setFromEuler(_eu.set(lift * 0.15, yaw, 0, 'YXZ'))), w);
  }

  // two bones of lengths a, b from A to T, the joint between them pushed toward `pole`
  bend(A, T, a, b, pole) {
    _x.subVectors(T, A);
    const d = clamp(_x.length(), Math.abs(a - b) * 1.05 + 1e-4, (a + b) * 0.9985);
    _x.normalize();
    square(_e.copy(pole), _x);
    const c = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1), h = Math.sqrt(1 - c * c);
    _b.copy(_x).multiplyScalar(c).addScaledVector(_e, h).normalize();
    _c.copy(_x).multiplyScalar(d).addScaledVector(_b, -a).normalize();
    square(_e, _b);
  }

  // the place `to` for a hand, now, in the world: where the wrist is (p), which way round the hand is (q), and where the elbow goes (e)
  spot(l, to, sword, br, p, q, e) {
    const H = HANDS[to], s = l.s, u = this.u, z = this.size;
    p.set(H.p[0] * u + (H.w || 0) * this.hip.w, H.p[1] * u, H.p[2] * u + (H.b || 0) * this.hip.back);
    p.x *= s;
    if (H.on === 'hilt') {
      // the middle of the grip, where the sword hangs now
      const g = sword.katana; g.updateWorldMatrix(true, false);
      _a.set(0, -g.userData.length * 0.17, 0).applyMatrix4(g.matrixWorld);
      _q.copy(_qh);
    } else {
      const b = this.n[H.on];
      _a.setFromMatrixPosition(b.matrixWorld);
      worldQ(b, _q).multiply(this.Gi);
    }
    p.multiplyScalar(z).applyQuaternion(_q).add(_a);
    p.y += br * 0.002;
    if (H.on === 'hilt' && l.hand?.ok) return this.holds(l, sword, H, br, p, q, e);
    if (to === 'phone' && this.gripOf(l)) return this.reads(l, H, br, p, q, e);
    const dir = (v, o) => o.set(v[0] * s, v[1], v[2]).applyQuaternion(_q);
    const F = dir(H.fingers, _b).normalize(), M = square(dir(H.palm, _c), F);
    turnTo(F, _y.copy(M), l.handR, q);
    e.set(H.elbow[0] * s, H.elbow[1], H.elbow[2]).applyQuaternion(_qh).normalize();
    return H;
  }

  // a hand round the handle, however it hangs: thumb to its end, the fingers over the outside of it and under
  holds(l, sword, H, br, p, q, e) {
    const g = sword.katana, s = l.s, h = l.hand, z = this.size, along = _a.set(0, -1, 0).transformDirection(g.matrixWorld); // (from the scabbard to the guard)
    const F = square(_b.set(-0.6 * s, -1, 0).applyQuaternion(_qh), along), M = _c.crossVectors(F, along).multiplyScalar(s).normalize();
    turnTo(F, _y.copy(M), l.handR, q);
    // (where the palm holds it: against the roots of the fingers)
    p.set(0, -g.userData.length * HOLD, 0).applyMatrix4(g.matrixWorld).sub(_s.copy(h.centre).addScaledVector(h.dir, 0.004 * h.size).addScaledVector(h.palm, 0.021 + 0.019 * h.size - h.palm.dot(h.centre)).multiplyScalar(z).applyQuaternion(_q.copy(q).multiply(this.G))); p.y += br * 0.001;
    e.set(H.elbow[0] * s, H.elbow[1], H.elbow[2]).applyQuaternion(_qh).normalize();
    return H;
  }

  // a hand with the phone in it: the phone before the chest, its glass to the eyes, and the hand where that puts it
  gripOf(l) { const h = l.hand; return (l.grip ??= h?.ok && phoneGrip((b) => this.ch.vrm.humanoid.getNormalizedBoneNode(b), l.s > 0 ? 'left' : 'right', h, { lean: 0.95 }) || false); }
  reads(l, H, br, p, q, e) {
    const C = p.set(0.035 * l.s, 0.045, 0.27).multiplyScalar(this.u * this.size).applyQuaternion(_qh).add(_a.setFromMatrixPosition(this.n.chest.matrixWorld)); p.y += br * 0.002;
    const eye = _b.setFromMatrixPosition(this.n.head.matrixWorld).add(_s.set(0, 0.06, 0.07).multiplyScalar(this.u * this.size).applyQuaternion(_qh));
    const n = _c.subVectors(eye, C).normalize(); handFor(l.grip, C.clone(), n, _y.set(0, 1, 0), q, p, this.size); q.multiply(this.Gi);
    e.set(H.elbow[0] * l.s, H.elbow[1], H.elbow[2]).applyQuaternion(_qh).normalize();
    return H;
  }

  // the place a hand is meant to be, into the limb's pos, quat, pole (all in the world)
  place(l, sword, br) {
    const s = l.s, u = this.u, z = this.size, p = _p1, H = this.spot(l, l.to, sword, br, p, _q2, _d), f = l.from, k = f ? glide(l.k) : 1;
    // (there: it does not just lie there, it rubs)
    if (H.rub) { l.there = f ? 0 : Math.min(1, (l.there || 0) + 0.03); const a = Math.sin(this.brkT * 5.6) * H.rub * u * l.there; p.y += a * z; _q2.multiply(_q4.setFromAxisAngle(_y.set(0, 0, 1), s * a * 4)); }
    if (f && f.via) {
      // up there, or down from there: one round sweep by way of `via`, the hand turning over as it goes; the elbow leads on
      // the way up and is let down first on the way back
      const v = this.spot(l, f.via, sword, br, _p2, _q4, _p3), up = !!H.via, a = 1 - k, ke = glide(clamp(l.k * 1.12, 0, 1));
      if (!l.took) l.took = clamp((f.pos.distanceTo(_p2) + _p2.distanceTo(p)) / z * REACH[1] * (up ? 1 : 1.12), REACH[0], 1.15);
      // (a curve through via itself, half way)
      _p2.multiplyScalar(2).addScaledVector(f.pos, -0.5).addScaledVector(p, -0.5);
      l.pos.copy(f.pos).multiplyScalar(a * a).addScaledVector(_p2, 2 * a * k).addScaledVector(p, k * k);
      _q5.copy(f.quat).slerp(_q4, k); _q4.slerp(_q2, k); l.quat.copy(_q5).slerp(_q4, k);
      l.pole.copy(f.pole).normalize().multiplyScalar((1 - ke) ** 2).addScaledVector(_p3, 2 * ke * (1 - ke)).addScaledVector(_d, ke * ke);
      const mix = (x, y, w) => x * a * a + y * 2 * a * k + w * k * k;
      l.curl = mix(f.curl, v.curl, H.curl); l.lift = mix(f.lift, v.lift || 0, H.lift || 0);
      if (l.k >= 1) l.from = null;
    } else if (f) {
      if (!l.took) l.took = clamp(f.pos.distanceTo(p) / z * REACH[1], REACH[0], 1);
      // on the way: out and round, not through the body
      const arc = Math.sin(k * Math.PI) * 0.09 * u;
      l.pos.lerpVectors(f.pos, p, k).add(_e.set(s * arc, 0, arc * 0.7).applyQuaternion(_qh));
      l.quat.copy(f.quat).slerp(_q2, k); l.pole.lerpVectors(f.pole, _d, k);
      l.curl = f.curl + (H.curl - f.curl) * k; l.lift = f.lift + ((H.lift || 0) - f.lift) * k;
      if (l.k >= 1) l.from = null;
    } else { l.pos.copy(p); l.quat.copy(_q2); l.pole.copy(_d); l.curl = H.curl; l.lift = H.lift || 0; }
  }

  arm(l, w, sword, br) {
    const [sh, up, lo, hd] = l.arm, s = l.s, z = this.size;
    this.place(l, sword, br);
    if (sh) {
      // the shoulder comes up with the arm (and in the rain)
      _q.setFromEuler(_eu.set(0, 0, s * (l.lift + HUNCH.lift * this.wet), 'YXZ')).premultiply(this.Gi).multiply(this.G);
      this.lay(sh, _q2.copy(_q).multiply(this.under(sh).base), w);
      sh.updateWorldMatrix(false, true);
    }
    _a.setFromMatrixPosition(up.matrixWorld);
    this.bend(_a, l.pos, l.a1 * z, l.a2 * z, l.pole);
    // (the elbow's own front is away from where it points: the forearm folds that way)
    _e.negate();
    this.hinge.crossVectors(_b, _e);
    this.turn_(up, _q.copy(turnTo(_b, _y.copy(_e), l.armR, _q2)), w);
    // the forearm takes half the hand's twist, or the wrist wrings like a cloth
    _e.crossVectors(this.hinge, _c).normalize();
    turnTo(_c, _y.copy(_e), l.armR, _q2);
    _q.copy(_q2).invert().multiply(l.quat);                                // the hand against the forearm, at rest the same
    const tw = 2 * Math.atan2(_q.x, _q.w), half = Math.atan2(Math.sin(tw), Math.cos(tw)) * 0.5;
    this.turn_(lo, _q.copy(_q2).multiply(_q3.setFromAxisAngle(_x.set(1, 0, 0), half)), w);
    this.turn_(hd, _q.copy(l.quat), w);
  }
}
