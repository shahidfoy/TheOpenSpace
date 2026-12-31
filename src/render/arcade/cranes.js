// THE CRANE MACHINES' INSIDES, for a whole room at once: every toy and every part of the ten claws is one of a few meshes
// drawn many times over. The game in a machine is sim/clawGame.js; this shows it, and has the one you play run.
//   new Cranes(list, { rich }): .group; .machines[i] (a Claw); .play(i) / .stop(); .step(dt, x, y) -> what happened; .tick(dt)
import * as THREE from 'three';
import { Claw, IN, CHUTE, stock } from '../../sim/clawGame.js';
import { Model, ball, box, cyl, detail, tube, toon } from './toon.js';
import { plush } from './plush.js';
import { WHITE } from './attract.js';

const _m = new THREE.Matrix4(), _l = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _z = new THREE.Matrix4().makeScale(0, 0, 0), UP = new THREE.Vector3(0, 1, 0);
const PARTS = ['rail', 'trolley', 'cable', 'hub'];
export class Cranes {
  constructor(list, { rich = true, seed = 1, stagger = 0 } = {}) {
    this.list = list; this.group = new THREE.Group(); this.group.name = 'arcade-cranes'; this.at = list.map((m) => new THREE.Matrix4().makeRotationY(m.yaw).setPosition(m.x, 0, m.z)); this.on = -1; this.leaving = new Set(); this.t = 0; this.prize = null;
    this.machines = list.map((_, i) => new Claw(seed * 31 + i + 1, stock(i + stagger, rich ? 26 : 16))); const mat = toon(), n = list.length, line = rich ? 0.0022 : 0;
    const add = (M, count, name) => { const a = M.mesh({ count, mat, line, name }); this.group.add(...a); return a; }; this.add = add;
    // the toys: one mesh for each kind; every toy keeps its place in it
    this.kinds = {}; for (const m of this.machines) for (const t of m.toys) t.slot = (this.kinds[t.kind] = (this.kinds[t.kind] || 0) + 1) - 1; this.toys = {}; detail(rich ? 0.5 : 1); for (const id in this.kinds) this.toys[id] = add(plush(id, rich), this.kinds[id], `arcade-toy-${id}`); detail(1);
    this.fine = {}; this.near = -1; // (rounder ones, for the machine you stand at)
    // the claw
    const steel = '#c9d2e6', dark = '#59607c', S = { shine: 1.4 }, P = {}; P.rail = new Model().add(box(1.08, 0.028, 0.05, 0.008), dark, [0, 1.775, 0], S); P.trolley = new Model().add(box(0.15, 0.06, 0.13, 0.015), steel, [0, 1.735, 0], S).add(box(0.1, 0.02, 0.135, 0.005), '#ff4d6a', [0, 1.735, 0]);
    P.cable = new Model().add(cyl(0.008, 0.008, 1, 8), '#e9ecf5', [0, 0.5, 0]); P.hub = new Model().add(cyl(0.05, 0.062, 0.05, 18), steel, [0, 0.03, 0], S).add(cyl(0.028, 0.05, 0.03, 18), '#ffcf2e', [0, 0.07, 0], S).add(ball(0.024, 12), '#ff4d6a', [0, 0.0, 0], { glow: 0.6 });
    const F = new Model().add(tube([[0, 0, 0.045], [0, -0.03, 0.1], [0, -0.1, 0.122], [0, -0.165, 0.085], [0, -0.182, 0.045]], 0.0095, 14, false, 6), steel, [0, 0, 0], S).add(ball(0.013, 8), '#ff4d6a', [0, -0.182, 0.045]);
    this.parts = PARTS.map((k) => add(P[k], n, `arcade-claw-${k}`)); this.fingers = add(F, n * 3, 'arcade-claw-finger');
    // where the claw will come down: a light on the toys under it
    { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.strokeStyle = '#fff'; g.lineWidth = 6; g.beginPath(); g.arc(32, 32, 24, 0, 7); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(32, 32, 6, 0, 7); g.fill(); const o = { transparent: true, depthWrite: false, depthTest: false };
      this.mark = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.17), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: 0xff2f5e, ...o })); this.mark.renderOrder = 6; this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 1, 6).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ map: WHITE, color: 0xff2f5e, opacity: 0.6, ...o, depthTest: true })); this.beam.renderOrder = 5; this.mark.visible = this.beam.visible = false; this.mark.name = this.beam.name = 'arcade-aim'; this.group.add(this.mark, this.beam); }
    // what bursts out when you win
    { const N = rich ? 90 : 40, g = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.028, 0.018), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), N), C = ['#ff4d6a', '#ffd23e', '#38d0ff', '#7be04a', '#c78bff', '#ffffff'], c = new THREE.Color(); for (let i = 0; i < N; i++) g.setColorAt(i, c.set(C[i % 6])); g.frustumCulled = false; g.name = 'arcade-confetti'; g.count = N; g.visible = false; this.bits = Array.from({ length: N }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: Math.random() * 9 })); this.confetti = g; this.group.add(g); }
    list.forEach((_, i) => this.draw(i));
  }
  // where a toy is: in the machine you play it is one of the rounder ones
  put(i, t, m) { const a = this.toys[t.kind][0], b = this.fine[t.kind]?.[0]; if (i !== this.near || !b) { a.setMatrixAt(t.slot, m); return; } a.setMatrixAt(t.slot, _z); b.setMatrixAt(t.i, m); b.instanceMatrix.needsUpdate = true; }
  close(i) {
    if (this.near === i) return; const was = this.near; this.near = i; const have = new Set(this.machines[i].toys.map((t) => t.kind)); for (const id of have) this.fine[id] ||= this.add(plush(id, true), 26, `arcade-toy-near-${id}`);
    for (const id in this.fine) { const [m] = this.fine[id]; for (const o of this.fine[id]) o.visible = have.has(id); for (let k = 0; k < 26; k++) m.setMatrixAt(k, _z); } if (was >= 0) this.draw(was);
  }
  touch(ms) { for (const m of ms) m.instanceMatrix.needsUpdate = true; }
  draw(i) {
    const c = this.machines[i], A = this.at[i], set = (ms, k, ...l) => { _l.compose(...l); _m.multiplyMatrices(A, _l); ms[0].setMatrixAt(k, _m); }; _q.identity(); _s.set(1, 1, 1); const [rail, trolley, cable, hub] = this.parts;
    set(rail, i, _p.set(0, 0, c.z), _q, _s); set(trolley, i, _p.set(c.x, 0, c.z), _q, _s); set(cable, i, _p.set(c.x, c.y + 0.06, c.z), _q, _s.set(1, 1.72 - c.y - 0.06, 1)); _s.set(1, 1, 1);
    const sway = c.phase === 'aim' ? [c.vz * 0.25, -c.vx * 0.25] : [0, 0]; set(hub, i, _p.set(c.x, c.y, c.z), _q.setFromEuler(_e.set(sway[0], 0, sway[1])), _s);
    const h = new THREE.Quaternion().copy(_q); for (let k = 0; k < 3; k++) { _q.setFromAxisAngle(UP, k * Math.PI * 2 / 3 + Math.PI / 6 + Math.PI).premultiply(h).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -c.open * 0.52 + 0.04)); set(this.fingers, i * 3 + k, _p.set(c.x, c.y + 0.012, c.z), _q, _s); }
    for (const t of c.toys) { if (this.prize?.toy === t) continue; if (t.out) this.put(i, t, _z); else { _l.compose(_p.set(t.x, t.y, t.z), _q.setFromEuler(_e.set(t.rx, t.yaw, t.rz)), _s); this.put(i, t, _m.multiplyMatrices(A, _l)); } }
    this.touch([rail[0], trolley[0], cable[0], hub[0], this.fingers[0], ...Object.values(this.toys).map((m) => m[0])]);
  }
  // false: it is not done with the last go yet
  play(i) { this.close(i); this.on = i; this.leaving.delete(i); const c = this.machines[i]; if (c.phase !== 'rest' || this.prize) return false; c.start(); return true; }
  stop() { if (this.on < 0) return; this.machines[this.on].stop(); this.leaving.add(this.on); this.on = -1; this.mark.visible = this.beam.visible = false; }
  step(dt, x, z) {
    const i = this.on, c = this.machines[i], ev = c.step(dt, x, z); this.draw(i); const u = c.under(0.2), y = u && u.off < 0.1 ? u.toy.y + 0.08 : IN.floor + 0.012, aim = c.phase === 'aim' || c.phase === 'down', A = this.at[i], over = c.x > CHUTE.x && c.z > CHUTE.z;
    this.mark.visible = this.beam.visible = aim; if (aim) { const good = u && u.off < 0.036; this.mark.material.color.set(over ? 0xffffff : good ? 0x3dff7a : u && u.off < 0.088 ? 0xffc21f : 0xff2f5e); this.beam.material.color.copy(this.mark.material.color); this.mark.position.set(c.x, y, c.z).applyMatrix4(A); this.mark.rotation.set(-Math.PI / 2, 0, 0); this.beam.position.set(c.x, y, c.z).applyMatrix4(A); this.beam.scale.y = Math.max(0.01, c.y - 0.03 - y); }
    return ev;
  }
  // the toy you won: out of the machine and up before you, turning, while bits of paper fly. eye: where you look from
  show(i, toy) { this.prize = { i, toy, t: 0 }; this.confetti.visible = true; const m = this.list[i]; for (const b of this.bits) { b.p.set(m.x + Math.sin(m.yaw) * 0.75, 1.15, m.z + Math.cos(m.yaw) * 0.75); const a = Math.random() * 6.3, s = 0.4 + Math.random() * 0.9; b.v.set(Math.cos(a) * s * 0.8, 1.2 + Math.random() * 1.8, Math.sin(a) * s * 0.8); } }
  tick(dt, cam) {
    this.t += dt; for (const i of this.leaving) { const c = this.machines[i], ev = c.step(dt); this.draw(i); if (ev.includes('win')) this.late?.(i, c.won); if (c.phase === 'rest' && !c.toys.some((t) => !t.out && Math.abs(t.vy) > 0.05)) this.leaving.delete(i); }
    const w = this.prize; if (!w) return; w.t += dt; const k = Math.min(1, w.t / 0.55), b = 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2, m = this.list[w.i], end = w.t > 2.7;
    _p.set(m.x + Math.sin(m.yaw) * (0.55 + 0.17 * k), 0.45 + 0.78 * b, m.z + Math.cos(m.yaw) * (0.55 + 0.17 * k)); if (cam) _p.lerp(new THREE.Vector3(0, -0.015, -0.62).applyMatrix4(cam.matrixWorld), k); _q.setFromAxisAngle(UP, m.yaw + Math.sin(w.t * 2.2) * 0.55 * k + (1 - k) * 7); _m.compose(_p, _q, _s.setScalar(0.7 + 0.45 * k)); _s.set(1, 1, 1);
    this.put(w.i, w.toy, end ? _z : _m); this.touch([this.toys[w.toy.kind][0]]);
    this.bits.forEach((q, i) => { q.v.y -= 3.2 * dt; q.v.multiplyScalar(Math.exp(-dt * 1.1)); q.p.addScaledVector(q.v, dt); q.r += dt * 9; _m.compose(q.p, _q.setFromEuler(_e.set(q.r, q.r * 0.7, i)), _s.setScalar(q.p.y < 0.03 ? 0 : 1)); this.confetti.setMatrixAt(i, _m); }); _s.set(1, 1, 1); this.confetti.instanceMatrix.needsUpdate = true;
    if (end) { this.prize = null; this.confetti.visible = false; this.machines[w.i].refill(); this.draw(w.i); }
  }
}
