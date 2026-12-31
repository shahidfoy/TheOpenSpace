import * as THREE from 'three';
import { Body } from './ragdoll.js';
import { insidePoly, nearestEdge } from '../osm/ledge.js';

// YOU, KNOCKED DOWN: the falling body of ragdoll.js on the character you play. That one works on a pedestrian's figure, a bare
// tree of joints that stands in nobody's scene (npcVrm.js); so your character lends it a copy of its own, posed as it is, and
// takes the pose back from it each frame, between its clips and its mesh (VrmChar.limp). Hair, clothes and scabbard follow as they do.
// You are up again sooner than they are, and sooner still if you want to be.
const LIE = 0.8, HURRY = 0.15, QUICK = 1.4; // s on the ground; s once a key is down; how much faster you get to your feet
const LONG = 5; // s: whatever they are still sliding off by then, they get up from
const rigs = new WeakMap();

// a character as the ragdoll wants its figures: { rig, byName, tpl, k }
function figureOf(ch) {
  const H = ch.vrm.humanoid, root = H.normalizedHumanBonesRoot; if (!root) return null;
  let f = rigs.get(ch);
  if (!f) {
    const rig = root.clone(true); rig.position.set(0, 0, 0); rig.quaternion.identity(); rig.scale.setScalar(1);
    const pairs = [], bones = [], byName = {};
    for (const name of Object.keys(H.humanBones)) { const real = H.getNormalizedBoneNode(name), copy = real && rig.getObjectByName(real.name); if (!copy) continue; pairs.push([real, copy, new THREE.Quaternion()]); bones.push({ name, norm: real.name }); byName[name] = { normN: copy }; }
    f = { rig, pairs, byName, tpl: { v1: ch.vrm.meta?.metaVersion !== '0', bones }, hips: H.getNormalizedBoneNode('hips'), at: new THREE.Vector3() }; rigs.set(ch, f);
  }
  f.k = root.getWorldScale(new THREE.Vector3()).y; return f;
}

export class PlayerDoll {
  // P: your controller; car: what hit you (a car, or a car of a train); walls: only these are in the way (down in a station), or null: the street's;
  // push: { x, z, up } m/s, thrown off a board instead
  static start(view, ch, P, car, walls = null, push = null) {
    const fig = figureOf(ch); if (!fig) return null; const D = new PlayerDoll(); D.ch = ch; D.fig = fig; D.posed = false;
    const V = Object.create(view); // (the street as the body asks about it)
    // (down in a tunnel, where there is no floor, the street answers with the height it is asked about: asked again from there, they
    // rose through the rock to the pavement. The last floor there was goes on, then)
    let floor = P.pos.y; if (walls) V.standAtXZ = (x, z, h) => { const y = view.standAtXZ(x, z, h); return h != null && y === h ? Math.min(y, floor) : (floor = y); };
    if (walls) V.life = Object.create(view.life, {
      cars: { value: [] }, wallsAt: { value: () => walls },
      wallIn: { value: (x, z, y, r = 0) => walls.find((b) => y + 1.6 >= b.min.y && y <= b.max.y - 0.5 && (insidePoly(b.poly, x, z) || (r && nearestEdge(b.poly, x, z).d < r))) || null },
    });
    const hs = Math.hypot(P.vel.x, P.vel.z), s = (D.s = { pos: P.pos.clone(), yaw: Math.PI - P.yaw, gait: hs / 1.35, rag: null });
    D.take(); D.body = new Body({ view: V, tick: 0, ms: 0, steps: 0 }); if (!D.body.begin(s, fig, car, push)) return null;
    s.rag = D.body; ch.play('idle', { fade: 0.1 }); ch.limp = () => D.pose(); return D;
  }
  take() { const F = this.fig; for (const q of F.pairs) { q[2].copy(q[0].quaternion); q[1].quaternion.copy(q[0].quaternion); } F.at.copy(F.hips.position); F.byName.hips.normN.position.copy(F.hips.position); this.posed = true; }
  // the clips' own pose back, before they are asked for the next: a bone a clip holds still is not written again
  back() { if (!this.posed) return; for (const [real, , was] of this.fig.pairs) real.quaternion.copy(was); this.fig.hips.position.copy(this.fig.at); this.posed = false; }
  pose() { this.take(); this.body.apply(this.fig, this.s); for (const [real, copy] of this.fig.pairs) real.quaternion.copy(copy.quaternion); this.fig.hips.position.copy(this.fig.byName.hips.normN.position); }
  // how far down they are: 1 lying, 0 on their feet
  get low() { const b = this.body; return b.state === 'rise' ? Math.max(0, 1 - b.t / 1.9) : Math.min(1, b.t * 2.2 + (b.state === 'rest' ? 1 : 0)); }
  // → false once they stand (or are in the water: gone). want: a key is down
  update(dt, want) {
    const b = this.body, r = this.ch.root; if (b.state !== 'rise') b.wait = want ? HURRY : LIE;
    const on = b.step(b.state === 'rise' ? dt * QUICK : dt), more = on && !b.gone && !(b.state === 'fall' && (this.fell = (this.fell || 0) + dt) > LONG);
    r.position.copy(this.s.pos); r.rotation.set(0, Math.PI - this.s.yaw, 0);
    if (!more) { this.end(); return false; }
    this.back(); this.ch.update(dt); return true;
  }
  shift(dx, dz) { this.body.shift(dx, dz); this.s.pos.x -= dx; this.s.pos.z -= dz; }
  end() { this.back(); this.ch.limp = null; }
}
