import * as THREE from 'three';
import { audio } from '../../audio/audio.js';
import { inJapan } from '../../data/fleets.js';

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
    // a car still on the rails: the train brakes, and waits before the crossing (trains.js run: R.haz, how far on)
    for (const R of trains.list) R.haz = Infinity;
    for (const X of L) if (this.held(X)) for (const R of trains.list) {
      if (R.T.tunnel || R.dwell > 0) continue;
      let at = Infinity;
      for (const q of this.ahead(R, trains)) { const d = Math.hypot(q[0] - X.sx, q[2] - X.sz); if (d < 24 && Math.abs(q[1] - X.y0 - X.y) < 4) { at = q[3] + d; break; } }
      at -= R.v * (this.t - R.wayT) + X.hw * 1.5 + 5;
      if (at > -4 && at < (R.v * R.v) / 5.2 + 20) { R.haz = Math.min(R.haz, at); R.hazX = X; }
    }
    for (const X of L) {
      let on = false; X.on ??= false;
      for (const R of trains.list) {
        if (R.T.tunnel) continue;
        if (R.haz < Infinity && R.hazX === X) { on = true; break; } // (waiting for it to clear)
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
    if (ring < 90) { const I = this.layer.view?.info; audio.bell(I?.lat == null || inJapan(I.lat, I.lon), 1 - ring / 90); }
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
  // how far on car c waits at a line before a crossing: Infinity, nowhere. It stops there while the crossing is shut, and while
  // the way it is about to drive (its own plan, round the corner behind the rails too: TrafficFlow) has no room for all of it on
  // the far side: a car there, or a red light's line (light: how far on). Once in (c.onX) it drives on out, c.outX m
  gate(c, cars, light, flow) {
    c.onX = null; c.outX = 0;
    const P = c.P, n = c.n; let best = Infinity;
    if (!P || !(n >= 0)) return best;
    for (const X of this.near) {
      if (Math.abs(X.sx - c.pos.x) > 80 || Math.abs(X.sz - c.pos.z) > 80 || Math.abs(X.y0 + X.y - c.pos.y) > 3) continue;
      const q = X.posts[0], shut = X.on || X.k > 0.25;
      const deep = (i) => { // (how far its body is in past the barrier's line, < 0: outside)
        const o = i * 4, rx = P[o] - X.sx, rz = P[o + 1] - X.sz, f = Math.abs(P[o + 2] * q.TX + P[o + 3] * q.TZ);
        if (Math.abs(rx * q.NX + rz * q.NZ) > X.hw + 2.5) return -99;
        return X.r + c.hl * f + c.hw * Math.sqrt(Math.max(0, 1 - f * f)) - Math.abs(rx * q.TX + rz * q.TZ);
      };
      let i = 0, d = deep(0), e = 0;
      if (d > 0.5) {
        if (shut && d < 1.8 && c.speed < 2 && n > 0 && deep(1) > d) { best = 0; continue; } // (only its nose is past the barrier: it stays there)
        c.onX = X;
      } else {
        for (i = 1; i <= n; i++) { const g = deep(i); if (g > 0.5) { e = (i - 1 + (d > -20 ? Math.max(0, 0.5 - d) / (g - d) : 0)) * c.ds; break; } d = g; }
        if (i > n) continue;
      }
      let k = i; while (k < n && deep(k) > -0.3) k++;
      const out = k * c.ds;
      if (c.onX === X) { c.outX = out; continue; }
      const gap = Math.max(0, e - 1.7);
      if (c.speed * c.speed > 12 * (gap + 0.6)) continue; // (too late to stop: on over it, there is time)
      if (!shut && !(light > e && light - 1.2 < out) && !cars.some((o) => o !== c && o.live && !o.fresh && Math.abs(o.pos.y - c.pos.y) < 3
        && flow.reach(c, o.pos.x, o.pos.z, Math.sin(o.yaw), -Math.cos(o.yaw), o.len / 2, (o.width || 1.8) / 2, 0.1) < out + 1)) continue;
      best = Math.min(best, gap);
    }
    return best;
  }
  // is (x, z) on a crossing or within m of its barriers? (no car appears there)
  by(x, z, m) { return this.near.some((X) => Math.hypot(x - X.sx, z - X.sz) < X.r + m); }
  // a car on the rails, a car of the street's or yours?
  held(X) {
    const v = this.layer.view, D = v.drive?.active ? v.drive.car : null;
    if (v.life?.cars.some((c) => c.live && !c.fresh && c.onX === X)) return true;
    if (!D || Math.abs(D.pos.y - X.y0 - X.y) > 3) return false;
    const q = X.posts[0], rx = D.pos.x - X.sx, rz = D.pos.z - X.sz;
    return Math.abs(rx * q.TX + rz * q.TZ) < X.r && Math.abs(rx * q.NX + rz * q.NZ) < X.hw + 3;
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
