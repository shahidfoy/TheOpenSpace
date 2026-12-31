import * as THREE from 'three';
import { carShape } from '../osm/carBodies.js';

// YOU, THROWN OFF YOUR BOARD: the fall of whoever a car knocks down (ragdoll.js), for the character you play. It works on a
// plain copy of their skeleton, whose bones are laid over the clip's for as long as it lasts (VrmChar.limp).

const HARD = 3.5; // m/s into a car: less than that only stops the board
// the car that p, going v, has just run into (or been run into by), hard enough to fall: { car, into, vx, vz: the car's own speed } or null
export function ranAtCar(p, v, cars, pad = 0.42) {
  for (const t of cars) {
    if (Math.abs(t.pos.x - p.x) > 9 || Math.abs(t.pos.z - p.z) > 9) continue;
    const S = carShape(t); if (p.y < t.pos.y - 1.2 || p.y > t.pos.y + S.hood * 0.9) continue; // (over it: an ollie high enough)
    const fx = Math.sin(t.yaw), fz = -Math.cos(t.yaw), dx = p.x - t.pos.x, dz = p.z - t.pos.z, on = dx * fx + dz * fz, sd = -dx * fz + dz * fx;
    const ox = on - THREE.MathUtils.clamp(on, -S.L, S.L), os = sd - THREE.MathUtils.clamp(sd, -S.w, S.w), d = Math.hypot(ox, os); if (d > pad) continue;
    const vx = t.vel ? t.vel.x : fx * (t.speed || 0), vz = t.vel ? t.vel.z : fz * (t.speed || 0), rx = v.x - vx, rz = v.z - vz;
    // (along it is no hit: only what goes into it counts)
    const into = d > 1e-3 ? -((rx * fx + rz * fz) * ox + (-rx * fz + rz * fx) * os) / d : Math.hypot(rx, rz);
    if (into > HARD) return { car: t, into, vx, vz };
  }
  return null;
}

export class Tumble {
  // at: where their root is; face: the way they face (0: -z, as the people in the street); push: { x, z, up } m/s
  constructor(view, ch, at, face, push) {
    this.ch = ch; this.over = false; this.s = { pos: at.clone(), yaw: face, gait: 0, rag: null };
    const H = ch.vrm.humanoid, rig = new THREE.Object3D(), bones = [], byName = {}, put = new Map(); this.pairs = [];
    for (const name of Object.keys(H.normalizedHumanBones)) { const real = H.getNormalizedBoneNode(name); if (!real) continue; const n = new THREE.Object3D(); n.name = `limp ${name}`; n.position.copy(real.position); n.quaternion.copy(real.quaternion); put.set(real, n); bones.push({ name, norm: n.name }); byName[name] = { normN: n }; this.pairs.push({ real, n, was: real.quaternion.clone(), put: null }); }
    for (const [real, n] of put) { let o = real.parent; while (o && !put.has(o)) o = o.parent; (put.get(o) || rig).add(n); }
    this.hips = H.getNormalizedBoneNode('hips'); this.hipsN = byName.hips.normN; this.hipsWas = this.hips.position.clone(); this.hipsPut = null;
    const toe = H.getNormalizedBoneNode('leftToes')?.position.z ?? 0.1, k = H.normalizedHumanBonesRoot.getWorldScale(new THREE.Vector3()).x;
    this.fig = { rig, byName, k, tpl: { v1: toe > 0, bones } }; // (a VRM 0.x skeleton faces the other way)
    this.dolls = view.life?.dolls; this.body = this.dolls?.startOn(this.s, this.fig, push) || null;
    if (!this.body) { this.over = true; return; }
    this.body.wait = 0.55; ch.limp = () => this.lay();
  }
  // true while it lasts
  step(dt) {
    const b = this.body; if (this.over) return false;
    if (this.s.rag !== b || !b.step(b.state === 'rise' ? dt * 1.35 : dt) || b.gone) { this.end(); return false; }
    const R = this.ch.root; R.position.copy(this.s.pos); R.rotation.set(0, Math.PI - this.s.yaw, 0); return true;
  }
  // the clip has posed them as they would stand; now the body's pose instead. (The mixer leaves a bone alone while its clip holds
  // still: then what is there is what was put there last time, not the clip's)
  lay() {
    if (this.over) return;
    for (const p of this.pairs) { if (p.put && p.real.quaternion.equals(p.put)) p.real.quaternion.copy(p.was); p.was.copy(p.real.quaternion); p.n.quaternion.copy(p.was); }
    if (this.hipsPut && this.hips.position.equals(this.hipsPut)) this.hips.position.copy(this.hipsWas); this.hipsWas.copy(this.hips.position); this.hipsN.position.copy(this.hipsWas);
    this.body.apply(this.fig, this.s);
    for (const p of this.pairs) { p.real.quaternion.copy(p.n.quaternion); (p.put ||= new THREE.Quaternion()).copy(p.n.quaternion); }
    this.hips.position.copy(this.hipsN.position); (this.hipsPut ||= new THREE.Vector3()).copy(this.hipsN.position);
  }
  shift(dx, dz) { this.s.pos.x -= dx; this.s.pos.z -= dz; }
  end() {
    if (this.over) return; this.over = true; this.ch.limp = null; if (this.s.rag === this.body) this.dolls.end(this.body);
    for (const p of this.pairs) if (p.put && p.real.quaternion.equals(p.put)) p.real.quaternion.copy(p.was); if (this.hipsPut && this.hips.position.equals(this.hipsPut)) this.hips.position.copy(this.hipsWas);
  }
}
