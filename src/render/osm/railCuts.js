import * as THREE from 'three';
import { inCut } from '../../data/cuts.js';
import { CUTTING, cutLine, ginzaRail } from '../../data/shibuyaRail.js';

// WHERE A RAILWAY LIES IN A CUTTING under the streets that bridge it (railGrade.js says where, the worker draws its floor
// and walls): the terrain is left out there. The cuttings round you are painted from above into one texture, which the
// terrain's shader looks up; and feet that get in there stand on the cutting's floor.
const N = 2 ** 14, W = 1024, CELL = 1.5, SHOULDER = 1.0, UP = 0.1;

export class RailCuts {
  constructor(layer) {
    this.layer = layer; this.key = '';
    const tex = (this.tex = new THREE.DataTexture(new Uint8Array(W * W), W, W, THREE.RedFormat));
    tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.unpackAlignment = 1; tex.needsUpdate = true;
    this.U = { uRailCut: { value: tex }, uRailCutR: { value: new THREE.Vector4(0, 0, 1, 0) } }; // (the painted square's corner in the scene, its size, on)
    this.tiles = new Map(); // tile → its cuttings' pieces [ax, az, bx, bz, ya, yb, one side, the other, only under the ground, and the sides at its far end], in the tile's metres
  }
  pieces(t) {
    const F = this.layer.zoneFrame?.(t, t.S) || null, had = this.tiles.get(t.key); if (had && had.rd === t.data.rd && had.mesh === t.mesh && had.zone === !!F) return had;
    const S = t.S, H = this.layer.cuts?.of(t, S), out = Object.assign([], { rd: t.data.rd, mesh: t.mesh, S, zone: !!F });
    for (const L of t.data.rd.lines) {
      if (!L.own || !L.riseY) continue;
      const R = L.riseY, P = L.pts;
      for (let i = 0; i + 1 < R.length; i++) {
        if (R[i] > -0.05 && R[i + 1] > -0.05) continue;
        if (H && inCut(H.C, ...H.at((P[i * 2] + P[i * 2 + 2]) / 2, (P[i * 2 + 1] + P[i * 2 + 3]) / 2))) continue; // (a highway's cut is there: roadCut.js)
        // (as wide at either end as its floor is there, and no farther than where the track comes up to the street: cut at its
        // widest all the way, the ground was gone beside a floor that narrows)
        const side = (j, c) => L.gap?.[j * 2 + c] || L.hw + ((L.rise || R)[j] < -0.05 ? SHOULDER : 0);
        const g = (j) => this.layer.ground(t.x, t.y, P[j * 2] / S, P[j * 2 + 1] / S), to = (u) => [P[i * 2] + (P[i * 2 + 2] - P[i * 2]) * u, P[i * 2 + 1] + (P[i * 2 + 3] - P[i * 2 + 1]) * u], mix = (p, q, u) => p + (q - p) * u;
        const up = (UP - R[i]) / (R[i + 1] - R[i] || 1), a = R[i] > UP ? up : 0, b = R[i + 1] > UP ? up : 1, ya = g(i) + R[i], yb = g(i + 1) + R[i + 1], w = [0, 1].map((c) => [side(i, c), side(i + 1, c)]);
        out.push([...to(a), ...to(b), mix(ya, yb, a), mix(ya, yb, b), mix(...w[0], a), mix(...w[1], a), 0, mix(...w[0], b), mix(...w[1], b)]);
      }
    }
    // (and the Ginza line's, in the surveyed square of Shibuya: the same floor for feet, though the ground there is not the terrain's)
    if (F) { const kx = F.x(1) - F.x(0), ks = F.s(1) - F.s(0), at = (x) => [(x - F.x(0)) / kx, (cutLine(x) - F.s(0)) / ks], y = (x) => ginzaRail(x) - CUTTING.bed + F.off;
      for (let x = CUTTING.from; x < CUTTING.to - 1; x += 10) { const e = Math.min(CUTTING.to, x + 10), a = at(x), b = at(e); if (Math.max(a[0], b[0]) < 0 || Math.min(a[0], b[0]) > S || a[1] < 0 || a[1] > S) continue; out.push([...a, ...b, y(x), y(e), CUTTING.s, CUTTING.n, 0, CUTTING.s, CUTTING.n]); } }
    for (const q of this.layer.roadTunnels?.pieces(t) || []) out.push(q); // (and where a road goes down into its tunnel)
    this.tiles.set(t.key, out);
    return out;
  }
  // every frame: painted again when you have gone some way, or a tile near you has come
  update(cam) {
    const T = [...this.layer.tiles.values()].filter((t) => t.mesh && t.data?.rd?.placed && t.S);
    const at = (t) => t.mesh.position;
    const near = T.filter((t) => Math.abs(at(t).x + t.S / 2 - cam.x) < t.S / 2 + 800 && Math.abs(at(t).z + t.S / 2 - cam.z) < t.S / 2 + 800);
    const ref = near.find((t) => t.mesh.rotation.y === 0) || near[0], R = this.U.uRailCutR.value;
    if (!ref) { R.w = 0; return; }
    // (kept to a tile, as the scene's origin moves with you)
    const o = this.at, home = o && near.find((t) => t.key === o.key), x = home && at(home).x + o.x, z = home && at(home).z + o.z;
    const key = near.map((t) => t.key + t.mesh.id).sort().join() + !!this.layer.zoneFrame?.(near[0], near[0].S);
    if (!home || key !== this.key || Math.hypot(x + (W * CELL) / 2 - cam.x, z + (W * CELL) / 2 - cam.z) > 250) {
      this.key = key; this.at = { key: ref.key, x: cam.x - (W * CELL) / 2 - at(ref).x, z: cam.z - (W * CELL) / 2 - at(ref).z };
      this.paint(near, cam.x - (W * CELL) / 2, cam.z - (W * CELL) / 2);
      R.set(cam.x - (W * CELL) / 2, cam.z - (W * CELL) / 2, W * CELL, this.any ? 1 : 0);
    } else { R.x = x; R.y = z; }
    for (const k of this.tiles.keys()) if (!this.layer.tiles.has(k)) this.tiles.delete(k);
  }
  paint(near, x0, z0) {
    const D = this.tex.image.data; D.fill(0); this.any = false;
    for (const t of near) {
      const p = t.mesh.position, c = Math.cos(t.mesh.rotation.y), s = Math.sin(t.mesh.rotation.y);
      for (const [ax, az, bx, bz,,, w0, w1, under, v0 = w0, v1 = w1] of this.pieces(t)) {
        const X = (x, z) => [(p.x + x * c + z * s - x0) / CELL, (p.z - x * s + z * c - z0) / CELL], [px, pz] = X(ax, az), [qx, qz] = X(bx, bz);
        const ex = qx - px, ez = qz - pz, l = Math.hypot(ex, ez), m = Math.max(w0, w1, v0, v1) / CELL + 1; if (l < 1e-3) continue;
        for (let j = Math.max(0, Math.floor(Math.min(pz, qz) - m)); j <= Math.min(W - 1, Math.ceil(Math.max(pz, qz) + m)); j++) for (let i = Math.max(0, Math.floor(Math.min(px, qx) - m)); i <= Math.min(W - 1, Math.ceil(Math.max(px, qx) + m)); i++) {
          const dx = i + 0.5 - px, dz = j + 0.5 - pz, u = (dx * ex + dz * ez) / l, v = (-dx * ez + dz * ex) / l; // (v: to its first side)
          const f = Math.max(0, Math.min(1, u / l)), e = Math.min((v > 0 ? w0 + (v0 - w0) * f : w1 + (v1 - w1) * f) / CELL - Math.abs(v), u + 0.35, l - u + 0.35), k = Math.max(0, Math.min(under ? 80 : 255, 127 + e * 127)) | 0; // (under: the ground stays, a tunnel runs below it)
          if (k > D[j * W + i]) D[j * W + i] = k;
        }
        this.any = true;
      }
    }
    this.tex.needsUpdate = true;
  }
  // the cutting's floor at a place in the scene, or null outside one
  floorAt(x, z) {
    const R = this.U.uRailCutR.value; if (!R.w) return null;
    const i = Math.floor((x - R.x) / CELL), j = Math.floor((z - R.y) / CELL);
    if (i < 0 || j < 0 || i >= W || j >= W || this.tex.image.data[j * W + i] < 100) return null;
    let best = null, bd = 1e9;
    for (const t of this.layer.tiles.values()) {
      const L = this.tiles.get(t.key); if (!L?.length || !t.mesh) continue;
      const p = t.mesh.position, c = Math.cos(t.mesh.rotation.y), s = Math.sin(t.mesh.rotation.y), X = (x - p.x) * c - (z - p.z) * s, Z = (x - p.x) * s + (z - p.z) * c;
      if (X < -30 || Z < -30 || X > t.S + 30 || Z > t.S + 30) continue;
      for (const [ax, az, bx, bz, ya, yb, w0, w1, under, v0 = w0, v1 = w1] of L) {
        if (under) continue;
        const ex = bx - ax, ez = bz - az, u = Math.max(0, Math.min(1, ((X - ax) * ex + (Z - az) * ez) / (ex * ex + ez * ez || 1))), d = Math.hypot(ax + ex * u - X, az + ez * u - Z);
        if (d < bd && d < Math.max(w0 + (v0 - w0) * u, w1 + (v1 - w1) * u) + 0.4) { bd = d; best = ya + (yb - ya) * u; }
      }
    }
    return best;
  }
}
