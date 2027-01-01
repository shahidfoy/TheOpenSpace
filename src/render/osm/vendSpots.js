import { latOfRow, lonOfCol } from './osmLayer.js';
import { machineAt } from '../../data/vending.js';
import { HALF, HALL, MACHINES, at as along, along as way, floorY } from '../../data/shinagawa.js';

// WHERE THE VENDING MACHINES ARE: every one you see can be used. The map's shops put them out (osmWorker.js), the surveyed
// streets of Shibuya have theirs (plateau.js), the passages under the ground (under/concourse.js) and Shinagawa station.
const ITEM = new Set([5, 36]); // (streetProps.js ITEM: the two drinks machines)
export class VendSpots {
  constructor(view) { this.view = view; this.list = []; this.of = new WeakMap(); }
  gather(P, r = 5) {
    const V = this.view, O = V.osm, L = (this.list = []), close = (x, z) => Math.abs(x - P.x) < r && Math.abs(z - P.z) < r;
    for (const t of O.tiles.values()) {
      const B = t.box, m = t.mesh; if (!m || !B || P.x < B[0] - r || P.x > B[1] + r || P.z < B[2] - r || P.z > B[3] + r) continue;
      const a = m.rotation.y, c = Math.cos(a), s = Math.sin(a), at = (x, z) => [x * c + z * s + m.position.x, -x * s + z * c + m.position.z], I = t.data?.rd?.items;
      if (I) {
        let Q = this.of.get(I); if (!Q) { Q = []; for (let i = 0; i + 5 < I.length; i += 6) if (ITEM.has(I[i])) Q.push(i); this.of.set(I, Q); }
        for (const i of Q) {
          const [x, z] = at(I[i + 1], I[i + 2]); if (!close(x, z)) continue;
          const S = t.S || O.tileSize(t.y), la = latOfRow(t.y + I[i + 2] / S), lo = lonOfCol(t.x + I[i + 1] / S); if (O.plateau?.surveyed(la, lo) || O.plateau?.openCut(la, lo)) continue; // (not drawn there)
          L.push({ x, y: V.standAtXZ(x, z, P.y + 0.3), z, ry: I[i + 3] + a, kind: 'drinks' });
        }
      }
      for (const [x, y, z, ry] of t.rail?.under?.vends || []) { const [X, Z] = at(x, z); if (close(X, Z)) L.push({ x: X, y: y + m.position.y, z: Z, ry: ry + a, kind: 'drinks' }); }
    }
    for (const Z of O.plateau?.zones || []) {
      if (Z.state !== 'ready' || Z.off == null || !Z.group.visible) continue; const g = Z.group.position, S = Z.meta?.shops || [];
      for (let i = 0; i < S.length; i += 6) if (ITEM.has(S[i]) && close(S[i + 1] + g.x, S[i + 2] + g.z)) L.push({ x: S[i + 1] + g.x, y: S[i + 4] + Z.off, z: S[i + 2] + g.z, ry: S[i + 3], kind: 'drinks' });
    }
    const it = O.landmarks?.items.find((q) => q.L.id === 'shinagawa'), g = it?.g?.visible && it.built ? it.g.position : null;
    if (g && Math.hypot(P.x - g.x, P.z - g.z) < 220) for (const [s, side, kind] of MACHINES) { const [e, n] = along(s, side < 0 ? 0.45 - HALF : HALL.o - 0.5), d = way(s), q = side < 0 ? 1 : -1; if (close(g.x + e, g.z - n)) L.push({ x: g.x + e, y: g.y + floorY(s), z: g.z - n, ry: Math.atan2(d[1] * q, d[0] * q), kind }); }
    return L;
  }
  // the one you stand before, or null (looked for a few times a second)
  near(P, now = performance.now()) { if (!(now - (this.at || 0) < 250)) { this.at = now; this.gather(P); } return machineAt(this.list, P); }
}
