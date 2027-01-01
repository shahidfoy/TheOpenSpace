import * as THREE from 'three';
import { signTexture } from '../../lean.js';
import { Kit, K, paint } from './surfaces.js';

// THE LOOK OF SHIBUYA'S DEEP STATION (Toyoko and Fukutoshin lines), after photographs of it: dark concrete overhead, pale round
// columns, walls of grey metal with panels of coloured light that name the lines, an oval opening in the floor where the lines
// change, with the trains under it, and low doors along both islands' edges. What the surfaces themselves are made of is in
// surfaces.js (its look 1); concourse.js asks for the pieces here.
const WHITE = [1, 1, 1], BODY = paint('#d3d7da'), LEAF = paint('#c3c9ce'), PANE = paint('#20262c'), PALE = paint('#b9b9b4');

// ------------------------------------------------------------------------------------------------ an opening in a floor
// the outline of a long oval: its middle c, the way it lies u, half its length and half its width. (Fuller than an ellipse, so that there is something to look down through)
export function oval(c, u, [a, b], n = 28) {
  return Array.from({ length: n }, (_, i) => { const t = (i / n) * Math.PI * 2, p = (v) => Math.sign(v) * Math.abs(v) ** 0.8, s = p(Math.cos(t)) * a, o = p(Math.sin(t)) * b; return [c[0] + u[0] * s - u[1] * o, c[1] + u[1] * s + u[0] * o]; });
}
const area = (R) => R.reduce((s, p, i) => { const q = R[(i + 1) % R.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
// the convex polygon Q less the convex outline R, in convex pieces
export function lessRing(Q, R) {
  const lo = (A, k) => Math.min(...A.map((p) => p[k])), hi = (A, k) => Math.max(...A.map((p) => p[k])); if (lo(Q, 0) > hi(R, 0) || hi(Q, 0) < lo(R, 0) || lo(Q, 1) > hi(R, 1) || hi(Q, 1) < lo(R, 1)) return [Q];
  const out = [], w = Math.sign(area(R)) || 1; let P = Q;
  for (let i = 0; i < R.length; i++) {
    const a = R[i], b = R[(i + 1) % R.length], far = (p) => -w * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])), off = [], on = []; // (> 0: outside this side of it)
    P.forEach((p, k) => { const q = P[(k + 1) % P.length], u = far(p), v = far(q); (u > 0 ? off : on).push(p); if (u > 0 !== v > 0) { const f = u / (u - v), c = [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]; off.push(c); on.push(c); } });
    if (off.length > 2 && Math.abs(area(off)) > 1e-5) out.push(off); P = on; if (P.length < 3) return out.length ? out : [Q];
  }
  return out;
}
export function inRing(R, x, z) { let c = false; for (let i = 0, j = R.length - 1; i < R.length; j = i++) { const [ax, az] = R[i], [bx, bz] = R[j]; if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) c = !c; } return c; }

// its edge: a pale rim, the thickness of the floor with a line of light round the foot of it, and a glass rail on top that holds you.
// V: { ring, top: the floor it is in, under: the ceiling below it }; glass: where the panes go (quads of points)
export function opening(kit, V, glass, guards) {
  const R = V.ring, n = R.length, w = Math.sign(area(R)) || 1, c = [0, 1].map((k) => R.reduce((s, p) => s + p[k], 0) / n), RIM = 0.16, H = 1.1; kit.room([0, -9, 9, 3.2], [0, 0]);
  const out = R.map((p, i) => { const a = R[(i + n - 1) % n], b = R[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [p[0] + (w * (b[1] - a[1]) / l) * RIM, p[1] - (w * (b[0] - a[0]) / l) * RIM]; });
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, a = R[i], b = R[j], A = out[i], B = out[j], L = Math.hypot(b[0] - a[0], b[1] - a[1]), inn = [c[0] - (a[0] + b[0]) / 2, 0, c[1] - (a[1] + b[1]) / 2], away = inn.map((v) => -v);
    const up = (p, q, y0, y1, face, kind, col) => kit.poly(kind, [[p[0], y0, p[1], 0, 0, 1], [q[0], y0, q[1], L, 0, 1], [q[0], y1, q[1], L, y1 - y0, 1.6], [p[0], y1, p[1], 0, y1 - y0, 1.6]], face, col), flat = (y, d) => kit.poly(K.paint, [[a[0], y, a[1], 0, 0, 1], [b[0], y, b[1], L, 0, 1], [B[0], y, B[1], L, RIM, 1], [A[0], y, A[1], 0, RIM, 1]], [0, d, 0], PALE);
    const y1 = V.top + 0.09, y0 = V.under - 0.22;
    up(a, b, y0 + 0.07, y1, inn, K.paint, PALE); up(a, b, y0, y0 + 0.07, inn, K.light, WHITE); up(A, B, V.top, y1, away, K.paint, PALE); up(A, B, y0, V.under, away, K.paint, PALE); flat(y1, 1); flat(y0, -1);
    const m = [0, 1].map((k) => [(a[k] + A[k]) / 2, (b[k] + B[k]) / 2]), p = [m[0][0], m[1][0]], q = [m[0][1], m[1][1]];
    glass.push([[p[0], y1, p[1]], [q[0], y1, q[1]], [q[0], V.top + H - 0.04, q[1]], [p[0], V.top + H - 0.04, p[1]]]);
    kit.bar(K.steel, [p[0], V.top + H, p[1]], [q[0], V.top + H, q[1]], 0.06, WHITE, 1.1); if (i % 2 === 0) kit.block(K.steel, p[0], y1, p[1], [(q[0] - p[0]) / L, (q[1] - p[1]) / L], 0.035, H - 0.1, 0.05, WHITE, { h0: 0.1 });
    const G = [p[0], p[1], V.top, q[0], q[1], V.top, V.top + H + 0.06]; G.holds = true; guards.push(G);
  }
}
export function glassMesh(quads) {
  const P = [], I = []; for (const q of quads) { const s = P.length / 3; for (const p of q) P.push(...p); I.push(s, s + 1, s + 2, s, s + 2, s + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setIndex(I); g.computeBoundingSphere();
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x9fc4c6, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false }));
}

// ------------------------------------------------------------------------------------------------ the doors along a platform's edge
export const HIGH = 1.3, IN = 0.36, GAP = 1; // m: how high; how far in from the edge; half a doorway
// along one edge: at(s): [x, z] on the doors' line, y: the platform's height, S: where the doorways' middles are, from, to: where the
// doors begin and end (past the edge of the map's tile, where a doorway lies on it), open: whether they go on in the next tile there, [at from, at to]; line: its colour; rail: the track beside it. Draws what stands still into kit, and gives { rail, y, kit: the leaves, slide, guards, now }
export function lowDoors(kit, { at, y, S, from: s0, to: s1, open: on = [false, false], line, rail }, guards) {
  const leaves = new Kit(), slide = [], open = []; for (const k of [kit, leaves]) k.room([0, -9, 9, 4.1], [0, 0]);
  const bar = (to, kind, a, b, h0, h, w, col) => { const p = at(a), q = at(b), L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, t = [(q[0] - p[0]) / L, (q[1] - p[1]) / L]; to.block(kind, (p[0] + q[0]) / 2, y + h0, (p[1] + q[1]) / 2, t, L, h, w, col, { h0 }); return t; };
  const hold = (a, b) => { const p = at(a), q = at(b), G = [p[0], p[1], y, q[0], q[1], y, y + HIGH]; G.holds = true; guards.push(G); return G; };
  const housing = (a, b) => { bar(kit, K.paint, a, b, 0, HIGH, 0.26, BODY); bar(kit, K.paint, a + 0.01, b - 0.01, HIGH - 0.3, 0.16, 0.27, line); bar(kit, K.paint, a, b, 0, 0.1, 0.275, PANE); };
  const pane = (a, b) => { bar(kit, K.paint, a, b, 0, 0.5, 0.14, BODY); bar(kit, K.steel, a, b, 0.5, HIGH - 0.62, 0.06, PANE); bar(kit, K.paint, a, b, HIGH - 0.12, 0.12, 0.14, BODY); };
  const wall = (a, b) => { bar(kit, K.paint, a, b, 0, HIGH, 0.14, BODY); bar(kit, K.paint, a, b, HIGH - 0.3, 0.16, 0.15, line); bar(kit, K.paint, a, b, 0, 0.1, 0.155, PANE); }; // (past the last door, to the platform's end)
  let s = s0;
  for (const d of [...S, null]) {
    const a = s, b = d == null ? s1 : d - GAP; s = d == null ? b : d + GAP;
    if (b - a > 0.1) {
      const first = a === s0, last = d == null, l = first ? 0 : Math.min(0.98, (b - a) / 2), r = d == null ? 0 : Math.min(0.98, (b - a) / 2);
      if (l) housing(a, a + l); if (r) housing(b - r, b); for (let k = a + l; k < b - r - 0.06; k += 2.5) ((first && !on[0]) || (last && !on[1]) ? wall : pane)(k, Math.min(b - r, k + 2.5));
      for (let k = a; k < b - 0.01; k += 4) hold(k, Math.min(b, k + 4));
    }
    if (d == null) break;
    for (const u of [-1, 1]) {
      const from = leaves.p.length, a0 = u < 0 ? d - GAP : d + 0.01, b0 = u < 0 ? d - 0.01 : d + GAP, t = bar(leaves, K.paint, a0, b0, 0.04, HIGH - 0.12, 0.07, LEAF);
      bar(leaves, K.steel, a0 + 0.2, b0 - 0.2, 0.56, 0.5, 0.08, PANE); bar(leaves, K.paint, a0 + 0.02, b0 - 0.02, HIGH - 0.2, 0.05, 0.08, line);
      slide.push([from, leaves.p.length, t[0] * u * 0.95, t[1] * u * 0.95]);
    }
    open.push(hold(d - GAP, d + GAP));
  }
  return { rail, y, kit: leaves, slide, guards: open, now: 0, S, from: s0, to: s1, on };
}
// its leaves as one mesh, whose points are moved (so nothing of it is let go of once drawn)
export function* leafMesh(D, mat) {
  const [q] = yield* D.kit.squares(1e6), m = new THREE.Mesh(q.geometry, mat); D.kit = null; D.mesh = m; m.userData.moves = true; m.name = 'platform-doors';
  const A = q.geometry.attributes.position; A.setUsage(THREE.DynamicDrawUsage); D.shut = Float32Array.from(A.array); m.userData.rail = { x: q.x, z: q.z, r: q.r, under: true, low: true }; return m;
}
const offLine = (T, x, z) => { let d = Infinity; for (let i = 1; i < T.length; i++) { const a = T[i - 1], b = T[i], ex = b.x - a.x, ez = b.z - a.z, u = Math.max(0, Math.min(1, ((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez || 1))); d = Math.min(d, Math.hypot(x - a.x - ex * u, z - a.z - ez * u)); } return d; };
// the doors of all sides, as far open as the train's that stands beside them. trains: the running ones; local(p): from the scene to the tile, [x, z, height]
export function moveDoors(sides, trains, local) {
  const want = sides.map(() => 0);
  for (const R of trains || []) {
    if (!(R.doors > 0)) continue;
    let k = -1, b = 1.8; for (const c of R.g.children) { const [x, z, y] = local(c.position); if (Math.abs(y - sides[0].y) < 3) sides.forEach((q, i) => { const d = offLine(q.rail, x, z); if (d < b) { b = d; k = i; } }); } // (any of its cars: the platform may go on in the next tile)
    if (k >= 0) want[k] = Math.max(want[k], R.doors);
  }
  sides.forEach((q, k) => {
    if (!q.mesh || Math.abs(q.now - want[k]) < 0.004) return; q.now = want[k]; for (const G of q.guards) G.open = q.now > 0.5;
    const A = q.mesh.geometry.attributes.position, P = A.array, f = q.now * q.now * (3 - 2 * q.now);
    for (const [a, b, dx, dz] of q.slide) for (let i = a; i < b; i += 3) { P[i] = q.shut[i] + dx * f; P[i + 2] = q.shut[i + 2] + dz * f; }
    A.needsUpdate = true;
  });
}

// a place about f of the way along a platform, half way between two of its columns (every 6 m from the fifth: concourse.js). P: its track's points, at(i): the
// platform's middle beside the i-th; { i, s, x, z, t: the way along }
export function between(P, at, f) {
  const s = 8 + Math.round(((P[P.length - 1].s - P[0].s) * f - 8) / 6) * 6, S = P[0].s + s; let i = 0; while (i < P.length - 2 && P[i + 1].s < S) i++;
  const k = (S - P[i].s) / (P[i + 1].s - P[i].s), a = at(i), b = at(i + 1), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return { i, s, x: a[0] + (b[0] - a[0]) * k, z: a[1] + (b[1] - a[1]) * k, t: [(b[0] - a[0]) / l, (b[1] - a[1]) / l] };
}
// ------------------------------------------------------------------------------------------------ the boards over the platforms: which train goes from which side
const LED = new Map();
// halves: [left, right], each { no: the platform's number, line: { colour, ref }, rows: [[kind, where to, when], …] }
export function ledFace(halves, jp) {
  const key = JSON.stringify([halves, jp]); let t = LED.get(key); if (t) return t;
  const W = 1024, H = 224, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), F = '"Hiragino Sans", "Yu Gothic", "Noto Sans JP", "Segoe UI", sans-serif'; g.fillStyle = '#0a0b0d'; g.fillRect(0, 0, W, H); g.textBaseline = 'middle';
  halves.forEach((q, k) => { const x = k * (W / 2); g.fillStyle = q.line.colour; g.fillRect(x + 6, 8, W / 2 - 12, 62); g.fillStyle = '#fff'; g.beginPath(); g.arc(x + 44, 39, 25, 0, 7); g.fill(); g.fillStyle = '#14161a'; g.textAlign = 'center'; g.font = `800 38px ${F}`; g.fillText(q.no, x + 44, 41); g.fillStyle = '#fff'; g.textAlign = 'left'; g.font = `700 32px ${F}`; g.fillText(q.head, x + 84, 41, W / 2 - 104);
    q.rows.forEach(([a, b, w], i) => { const y = 108 + i * 72; g.font = `700 40px ${F}`; g.fillStyle = '#ff5a3c'; g.fillText(a, x + 20, y, 96); g.fillStyle = '#ffb02e'; g.fillText(b, x + 130, y, 220); g.fillStyle = '#7fe05a'; g.textAlign = 'right'; g.fillText(w, x + W / 2 - 22, y, 130); g.textAlign = 'left'; }); });
  g.fillStyle = '#2b2e33'; g.fillRect(W / 2 - 2, 0, 4, H); t = signTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; LED.set(key, t); return t;
}
