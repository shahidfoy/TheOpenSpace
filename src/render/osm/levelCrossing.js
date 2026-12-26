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
        // (along its track, bends and all; still shut while it brakes for a station behind the crossing)
        const reach = Math.min(260, Math.max(X.on ? 130 : 0, R.v * 11 + 25)); if (R.v < 0.3 || least > reach + 5) continue;
        if (this.ahead(R, trains).some((q) => q[3] < reach && Math.abs(q[1] - X.y0 - X.y) < 4 && Math.hypot(q[0] - X.sx, q[2] - X.sz) < X.r)) { on = true; break; }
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
  // the way in front of train R: [x, y, z, how far on] every 8 m, over the next pieces of track too (looked up 4 times a second)
  ahead(R, trains) {
    if (R.way && this.t - R.wayT < 0.25) return R.way;
    const W = R.way = [], C = this._v ||= new THREE.Vector3(); R.wayT = this.t;
    let L = { t: R.t, T: R.T, dir: R.dir, ramp: null }, s = R.s, d = 0;
    for (let i = 0; i < 12 && d < 270; i++) {
      const end = L.dir > 0 ? L.T.P[L.T.P.length - 1].s : 0;
      for (; (end - s) * L.dir > 0 && d < 270; s += 8 * L.dir, d += 8) { trains.at(L.t, L.T, s, C); W.push([C.x, C.y, C.z, d]); }
      if (d >= 270) break;
      const nx = trains.nextOf(L, R.info); if (!nx || !nx.t.mesh) break;
      L = { t: nx.t, T: nx.T, dir: nx.dir, ramp: null }; s = nx.s;
    }
    return W;
  }
  // how far on is the line where a car at (x, z), heading yaw, waits: Infinity, none. (Past the line it clears the rails)
  // (y: how high it is; a road's bridge over the crossing is not held by it)
  stopAhead(x, z, yaw, len, y) {
    const fx = Math.sin(yaw), fz = -Math.cos(yaw); let best = Infinity;
    for (const X of this.near) {
      if ((!X.on && X.k < 0.25) || Math.abs(X.y0 + X.y - y) > 3) continue;
      const rx = X.sx - x, rz = X.sz - z, al = rx * fx + rz * fz; if (al < 0 || al > 90 || Math.abs(rz * fx - rx * fz) > X.hw + 4) continue;
      for (const q of X.posts) { if (q.TX * fx + q.TZ * fz > -0.7) continue; const d = (q.X - x) * fx + (q.Z - z) * fz - len / 2 - 1.2; if (d > -1.5 && d < best) best = Math.max(0, d); }
    }
    return best;
  }
  // the same line for car c while the crossing is open but there is no room for it on the far side: cars standing there, or
  // a red light's line (light: how far on). Nobody waits on the rails
  noRoom(c, cars, light) {
    const { x, y, z } = c.pos, fx = Math.sin(c.yaw), fz = -Math.cos(c.yaw); let best = Infinity;
    for (const X of this.near) {
      if (Math.abs(X.y0 + X.y - y) > 3) continue;
      const al = (X.sx - x) * fx + (X.sz - z) * fz; if (al < 0 || al > 45 || Math.abs((X.sz - z) * fx - (X.sx - x) * fz) > X.hw + 4) continue;
      let d = Infinity; for (const q of X.posts) if (q.TX * fx + q.TZ * fz < -0.7) d = Math.min(d, (q.X - x) * fx + (q.Z - z) * fz - c.len / 2 - 1.2);
      if (d < -1.5 || d === Infinity) continue;
      const far = al + X.r + c.len + 2; // (to the back of whatever stands beyond)
      if ((light > d + 3 && light < al + X.r + c.len / 2 + 2) || cars.some((o) => { if (o === c || o.speed > 2 || Math.abs(o.pos.y - y) > 3) return false; const ox = o.pos.x - x, oz = o.pos.z - z, a = ox * fx + oz * fz; return a > al - X.r && a - o.len / 2 < far && Math.abs(oz * fx - ox * fz) < 2.6 && Math.sin(o.yaw) * fx - Math.cos(o.yaw) * fz > 0.3; })) best = Math.min(best, Math.max(0, d));
    }
    return best;
  }
  // is (x, z) between the barriers? (nobody stands about there)
  onRails(x, z) {
    for (const X of this.near) { const q = X.posts[0], rx = x - X.sx, rz = z - X.sz; if (Math.abs(rx * q.TX + rz * q.TZ) < X.r + 0.5 && Math.abs(rx * q.NX + rz * q.NZ) < X.hw + 5) return true; }
    return false;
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
