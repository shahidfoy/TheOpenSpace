import * as THREE from 'three';
import { StructMesh } from '../structMesh.js';
import { onKeio, TRACKS } from '../../../data/shibuyaKeio.js';
import { C } from './rooms.js';

// THE PLATFORM DOORS of Keio's island: a wall chest high along both its edges, steel housings and glass, with a pair of purple
// leaves wherever a train's doors come to stand. They slide open when the train's own do, and stop you while they are shut.
const FIRST = 4, EVERY = 5, CARS = 20;       // m along the track from the buffers: a train's first doorway, from one to the next; how many
const HIGH = 1.3, IN = 0.36, OPEN = 1;         // how high; how far in from the edge; half a doorway
const PURPLE = 0x6a3f86, STEEL = 0xc3c7ca;

// where along island I (its edge sg: -1 by the first track, +1 by the other) the doorways are
export function doorways(I, sg) {
  const T = TRACKS[sg < 0 ? 0 : 1], out = []; let want = FIRST, run = 0;
  for (let i = 1; i < T.length && out.length < CARS; i++) {
    const [p, q] = [T[i - 1], T[i]], L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    for (; want <= run + L && out.length < CARS; want += EVERY) {
      const f = (want - run) / L, x = p[0] + (q[0] - p[0]) * f, z = p[1] + (q[1] - p[1]) * f; let best = 0, d = Infinity;
      for (let s = I.from - 4; s < I.to + 1; s += 0.1) { const e = I.at(s, sg * I.half(s)), g = Math.hypot(e[0] - x, e[1] - z); if (g < d) { d = g; best = s; } }
      if (d < 3) out.push(best);
    }
    run += L;
  }
  return out;
}
const offLine = (T, x, z) => { let d = Infinity; for (let i = 1; i < T.length; i++) { const a = T[i - 1], b = T[i], ex = b[0] - a[0], ez = b[1] - a[1], u = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez))); d = Math.min(d, Math.hypot(x - a[0] - ex * u, z - a[1] - ez * u)); } return d; };

export class PlatformDoors {
  // B: where the fixed parts are drawn; st: the station (its plan, its solids)
  constructor(B, st, mat) {
    const I = st.plan.isles.k; this.sides = [];
    for (const sg of [-1, 1]) {
      const D = doorways(I, sg).filter((s) => s - OPEN > I.from + 0.3), M = new StructMesh(), slide = [], solids = [], at = (s) => I.at(s, sg * (I.half(s) - IN));
      const bar = (a, b, h, w, kind, col, more) => { const p = at(a), q = at(b), L = Math.hypot(q[0] - p[0], q[1] - p[1]), t = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], y = I.y((a + b) / 2); (more?.to || B).box(kind, col, [m[0], y + (more?.y || 0), m[1]], t, L / 2, w, h, more); return { p, q, t, m, y }; };
      const stop = (a, b) => { const p = at(a), q = at(b), L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = [(-(q[1] - p[1]) / L) * 0.16, ((q[0] - p[0]) / L) * 0.16], y = I.y(a); st.solid([p[0] + n[0], p[1] + n[1], q[0] + n[0], q[1] + n[1], q[0] - n[0], q[1] - n[1], p[0] - n[0], p[1] - n[1]], y - 0.2, y + HIGH); return st.solids.at(-1); };
      const housing = (a, b) => { bar(a, b, HIGH, 0.15, 79, STEEL); bar(a + 0.06, b - 0.06, 0.1, 0.156, 79, 0xe8632c, { y: HIGH - 0.24 }); bar(a + 0.06, b - 0.06, 0.05, 0.157, 79, 0xf2c230, { y: HIGH - 0.31 }); };
      const pane = (a, b) => { for (let s = a; s < b - 0.05; s += 2.5) { const e = Math.min(b, s + 2.5); bar(s, e, 0.5, 0.07, 79, STEEL); bar(s, e, HIGH - 0.62, 0.02, 81, C.glass, { y: 0.5 }); bar(s, e, 0.12, 0.07, 79, STEEL, { y: HIGH - 0.12 }); } };
      let s = I.from + 0.3;
      for (const d of [...D, null]) {
        const a = s, b = d == null ? I.to - 0.2 : d - OPEN; s = d == null ? b : d + OPEN;
        if (b - a > 0.1) { // what stands between two doorways: a housing for each leaf, glass in the middle
          const l = a > I.from + 1 ? Math.min(0.98, (b - a) / 2) : 0, r = d == null ? 0 : Math.min(0.98, (b - a) / 2);
          if (l) housing(a, a + l); if (r) housing(b - r, b); if (b - r - a - l > 0.06) pane(a + l, b - r);
          for (let k = a; k < b - 0.01; k += 6) stop(k, Math.min(b, k + 6));
        }
        if (d == null) break;
        for (const u of [-1, 1]) { // a leaf: purple, with a window; it runs back into its housing
          const from = M.P.length, x0 = u < 0 ? d - OPEN : d + 0.01, x1 = u < 0 ? d - 0.01 : d + OPEN, { t } = bar(x0, x1, HIGH - 0.1, 0.035, 79, PURPLE, { to: M, y: 0.05 });
          bar(x0 + 0.2, x1 - 0.2, 0.5, 0.04, 81, C.glass, { to: M, y: 0.62 });
          slide.push([from, M.P.length, t[0] * u * 0.95, t[1] * u * 0.95]);
        }
        const S = stop(d - OPEN, d + OPEN); S.open = false; solids.push(S);
      }
      const mesh = M.mesh(mat, 'keio-platform-doors', false); mesh.geometry.attributes.position.setUsage(THREE.DynamicDrawUsage); mesh.userData.moves = true;
      this.sides.push({ T: TRACKS[sg < 0 ? 0 : 1], mesh, slide, solids, shut: Float32Array.from(M.P), now: 0, doors: D });
    }
    this.meshes = this.sides.map((q) => q.mesh);
  }
  // trains: the running ones (trains.js); o: where the square stands in the scene
  update(trains, o) {
    const want = [0, 0];
    for (const R of trains || []) {
      if (!(R.doors > 0)) continue;
      for (const m of [R.g.children[0], R.g.children.at(-1)]) {
        const x = m.position.x - o.x, z = m.position.z - o.z; if (!onKeio(x, z)) continue;
        const d = this.sides.map((q) => offLine(q.T, x, z)), k = d[0] < d[1] ? 0 : 1; if (d[k] < 2) want[k] = Math.max(want[k], R.doors);
      }
    }
    this.sides.forEach((q, k) => {
      if (Math.abs(q.now - want[k]) < 0.004) return;
      q.now = want[k]; for (const S of q.solids) S.open = q.now > 0.5;
      const A = q.mesh.geometry.attributes.position, P = A.array, f = q.now * q.now * (3 - 2 * q.now);
      for (const [a, b, dx, dz] of q.slide) for (let i = a; i < b; i += 3) { P[i] = q.shut[i] + dx * f; P[i + 2] = q.shut[i + 2] + dz * f; }
      A.needsUpdate = true;
    });
  }
}
