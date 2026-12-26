import * as THREE from 'three';
import { audio } from '../../audio/audio.js';

// LEVEL CROSSINGS AT WORK (railBridges.js levelCrossings stands their posts): a train coming, the lamps blink in turn, the
// barriers come down, cars and people wait; once the last car is through they go up again
const FAR = 420, DOWN = 3.5, UP = 2.5, MAX = 64; // (m; seconds down, up; barriers drawn at once)

export class LevelCrossings {
  constructor(layer) {
    this.layer = layer; this.near = []; this.t = 0; this.look = 0;
    const seg = [], n = 9; // the arm, 1 long, striped, with its weight behind the pivot
    for (let i = -1; i < n; i++) { const a = i < 0 ? -0.12 : i / n, b = i < 0 ? 0 : (i + 1) / n, g = new THREE.BoxGeometry(b - a, i < 0 ? 0.22 : 0.075, i < 0 ? 0.16 : 0.05).toNonIndexed(); g.translate((a + b) / 2, 0, 0); seg.push([g, i < 0 ? [0.05, 0.05, 0.055] : i % 2 ? [0.03, 0.03, 0.035] : [0.72, 0.5, 0.03]]); }
    const P = [], N = [], C = []; for (const [g, c] of seg) { P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); for (let i = 0; i < g.attributes.position.count; i++) C.push(...c); }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    this.arms = new THREE.InstancedMesh(G, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), MAX);
    this.lamps = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.125, 0.125, 0.16, 14).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff }), MAX * 2);
    this.lamps.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 6), 3);
    for (const m of [this.arms, this.lamps]) { m.frustumCulled = false; m.count = 0; }
    this.arms.castShadow = true; this.arms.name = this.lamps.name = 'level-crossings';
  }
  // the ones round you, in the scene's own metres (a tile moves with the origin: so looked up afresh every time)
  gather(cam) {
    const out = [];
    for (const t of this.layer.tiles.values()) {
      if (!t.mesh || !t.xings?.length) continue;
      const p = t.mesh.position, c = Math.cos(t.mesh.rotation.y), s = Math.sin(t.mesh.rotation.y);
      for (const X of t.xings) {
        const w = (x, z) => [x * c + z * s + p.x, -x * s + z * c + p.z], v = (x, z) => [x * c + z * s, -x * s + z * c], [x, z] = w(X.x, X.z);
        if (Math.hypot(x - cam.x, z - cam.z) > FAR) continue;
        X.k ??= 0; X.sx = x; X.sz = z; X.y0 = p.y;
        for (const q of X.posts) { [q.X, q.Z] = w(q.x, q.z); [q.PX, q.PZ] = w(q.px, q.pz); [q.NX, q.NZ] = v(q.nx, q.nz); [q.TX, q.TZ] = v(q.tx, q.tz); }
        out.push(X);
      }
    }
    return out;
  }
  update(dt, cam, trains) {
    const L = this.near = this.gather(cam);
    if (!this.arms.parent && L.length) this.layer.group.add(this.arms, this.lamps);
    this.t += dt;
    const M = this._m ||= new THREE.Matrix4(), X3 = this._x ||= new THREE.Vector3(), Y3 = this._y ||= new THREE.Vector3(), Z3 = this._z ||= new THREE.Vector3(), col = this._c ||= new THREE.Color();
    let a = 0, b = 0, ring = Infinity;
    for (const X of L) {
      let on = false; X.on ??= false;
      for (const R of trains.list) {
        if (R.T.tunnel) continue;
        const K = R.g.children, n = K.length; let least = Infinity;
        for (const m of K) { const d = Math.hypot(m.position.x - X.sx, m.position.z - X.sz); if (d < least) least = d; }
        if (least < X.r + R.look.len / 2 + 3) { on = true; break; }
        const h = K[R.rev ? n - 1 : 0].position, hx = X.sx - h.x, hz = X.sz - h.z, d = Math.hypot(hx, hz); // (the leading car)
        if (R.v < 0.3 || d > Math.min(260, Math.max(X.on ? 130 : 0, R.v * 11 + 25)) || n < 2) continue; // (still shut while it brakes for a station behind it)
        const q = K[R.rev ? n - 2 : 1].position, fx = h.x - q.x, fz = h.z - q.z, l = Math.hypot(fx, fz) || 1;
        if ((fx * hx + fz * hz) / (l * d) > 0.93) { on = true; break; }
      }
      X.on = on; X.lit = on ? (X.lit || 0) + dt : 0;
      X.k = on ? (X.lit > 1.2 ? Math.min(1, X.k + dt / DOWN) : X.k) : Math.max(0, X.k - dt / UP);
      if (on) ring = Math.min(ring, Math.hypot(X.sx - cam.x, X.sz - cam.z));
      const e = X.k * X.k * (3 - 2 * X.k), up = (1 - e) * 1.48, blink = on && Math.floor(this.t * 1.7) % 2;
      for (const q of X.posts) {
        if (a >= MAX) break;
        X3.set(q.NX * Math.cos(up), Math.sin(up), q.NZ * Math.cos(up)); Z3.set(q.TX, 0, q.TZ); Y3.crossVectors(Z3, X3).normalize();
        M.makeBasis(X3.clone().multiplyScalar(q.arm), Y3, Z3).setPosition(q.X + q.TX * 0.14, X.y0 + q.y, q.Z + q.TZ * 0.14); this.arms.setMatrixAt(a++, M);
        for (const i of [0, 1]) {
          const o = i ? 0.32 : -0.32; X3.set(q.NX, 0, q.NZ); Y3.set(0, 1, 0);
          M.makeBasis(X3, Y3, Z3).setPosition(q.PX + q.NX * o, X.y0 + q.py, q.PZ + q.NZ * o); this.lamps.setMatrixAt(b, M);
          if (on && i === blink) col.setRGB(3.2, 0.12, 0.06); else col.setRGB(0.09, 0.008, 0.008);
          this.lamps.setColorAt(b++, col);
        }
      }
    }
    this.arms.count = a; this.lamps.count = b;
    if (b) { this.arms.instanceMatrix.needsUpdate = this.lamps.instanceMatrix.needsUpdate = this.lamps.instanceColor.needsUpdate = true; }
    if (ring < 90 && (this.bell = (this.bell || 0) - dt) <= 0) { this.bell = 0.42; this.high = !this.high; audio.bell?.(this.high, 1 - ring / 90); }
  }
  // how far on is the line where a car at (x, z), heading yaw, waits: Infinity, none. (Past the line it clears the rails)
  stopAhead(x, z, yaw, len) {
    const fx = Math.sin(yaw), fz = -Math.cos(yaw); let best = Infinity;
    for (const X of this.near) {
      if (!X.on && X.k < 0.25) continue;
      const rx = X.sx - x, rz = X.sz - z, al = rx * fx + rz * fz; if (al < 0 || al > 90 || Math.abs(rz * fx - rx * fz) > X.hw + 4) continue;
      for (const q of X.posts) { if (q.TX * fx + q.TZ * fz > -0.7) continue; const d = (q.X - x) * fx + (q.Z - z) * fz - len / 2 - 1.2; if (d > -1.5 && d < best) best = Math.max(0, d); }
    }
    return best;
  }
  // may somebody on foot at (x, z) not walk on towards (dx, dz)?
  shut(x, z, dx, dz) {
    for (const X of this.near) {
      if (!X.on && X.k < 0.25) continue;
      const rx = X.sx - x, rz = X.sz - z; if (rx * rx + rz * rz > 900) continue;
      for (const q of X.posts) { const c = q.TX * dx + q.TZ * dz; if (c > -0.7) continue; const d = (q.X - x) * dx + (q.Z - z) * dz; if (d > -0.2 && d < 1.4 && Math.abs(rz * dx - rx * dz) < X.hw + 6) return true; }
    }
    return false;
  }
}
