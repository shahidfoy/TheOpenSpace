import * as THREE from 'three';
import { KIT } from './palettes.js';
import { railLines } from './grindRails.js';

// THE KERB KIT ON THE MAP'S STREETS: the kerb stones, gutter strips, drain grates and guard-pipe rails along every
// kerbed city street, the same pieces in the same colours as Shibuya's survey streets (scripts/plateau/streetDetail.mjs).
// osmWorker.js sends one record per stretch of kerb (its road and pavement vertices); here they are built into
// geometry, set on the road as the layer placed it (so every piece follows the street's slope, its dropped kerbs and
// the ground under it), CELL x CELL metres at a time, only around you: over a city's tiles there would be millions of
// triangles of it.
export const CELL = 200;
const COL = {};
for (const [k, h] of Object.entries({ kerb: KIT.kerb, gutter: KIT.gutter, grate: KIT.grate, rail: KIT.rail })) COL[k] = new THREE.Color(h); // (sRGB hex in, linear out)

// how much of the kerb from a to b (x, z) lies on a tile S across: [from, to] of its length, or null. Past the tile's edge the
// street is the next tile's, kerbs and all (as osmLayer.js trimEdges has it for the road): both tiles built that
// stretch, and where they set the street a little differently a second kerb ran along the first
export function onTile(ax, az, bx, bz, S) {
  let t0 = 0, t1 = 1;
  for (const [a, d] of [[ax, bx - ax], [az, bz - az]]) {
    if (Math.abs(d) < 1e-6) { if (a < 0 || a > S) return null; continue; }
    const p = -a / d, q = (S - a) / d;
    t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q));
  }
  return t1 - t0 > 1e-4 ? [t0, t1] : null;
}

// the stretches and grates of a tile's kit by cell (of the stretch's road edge midpoint): [{ ix, iz, segs, grates }]
export function kitCells(kit, Y, size = Infinity) { // size: the tile's, in metres
  const cells = new Map(), S = kit.s;
  const cellOf = (seg) => {
    const a = S[seg * 8], b = S[seg * 8 + 1];
    const ix = Math.floor((Y[a * 3] + Y[b * 3]) / 2 / CELL), iz = Math.floor((Y[a * 3 + 2] + Y[b * 3 + 2]) / 2 / CELL), k = ix + ',' + iz;
    let c = cells.get(k);
    if (!c) cells.set(k, (c = { ix, iz, x: (ix + 0.5) * CELL, z: (iz + 0.5) * CELL, size, segs: [], grates: [], mesh: null }));
    return c;
  };
  const of = [];
  for (let seg = 0; seg < S.length / 8; seg++) {
    const a = S[seg * 8] * 3, b = S[seg * 8 + 1] * 3; if (!onTile(Y[a], Y[a + 2], Y[b], Y[b + 2], size)) { of.push(null); continue; }
    const c = cellOf(seg); c.segs.push(seg); of.push(c); }
  for (let k = 0; k < kit.g.length; k += 2) of[kit.g[k]]?.grates.push(kit.g[k], kit.g[k + 1]);
  return [...cells.values()];
}

const RAIL = [[0, 0, 3], [0, 0, 3], [0, 0, 3], [0, 0, 3]];
// a cell's geometry: the kerb kit along its stretches. Y: the tile's road positions as placed; drop(x, z): where a
// piece must go (a PLATEAU zone draws its own)
export function kitCell(kit, Y, cell, mat, drop = null) {
  const P = [], N = [], C = [], K = [], I = [];
  // pts: 4 corners [x, y, z]; wound to face n. kb: what the shader draws on it (ground.js kerbMaterial): each corner's
  // metres along the stretch and across the piece, and the kind of piece
  const quad = (pts, n, col, kb = RAIL) => {
    const b = P.length / 3;
    pts.forEach((p, i) => { P.push(p[0], p[1], p[2]); N.push(n[0], n[1], n[2]); C.push(col.r, col.g, col.b); K.push(...kb[i]); });
    const ux = pts[1][0] - pts[0][0], uy = pts[1][1] - pts[0][1], uz = pts[1][2] - pts[0][2];
    const vx = pts[2][0] - pts[0][0], vy = pts[2][1] - pts[0][1], vz = pts[2][2] - pts[0][2];
    if ((uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2] >= 0) I.push(b, b + 1, b + 2, b, b + 2, b + 3);
    else I.push(b, b + 2, b + 1, b, b + 3, b + 2);
  };
  const S = kit.s, v = (i) => [Y[i * 3], Y[i * 3 + 1], Y[i * 3 + 2]];
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  // a box: base points a, b (each [x, y, z]: y its foot), w across, h tall; ends: close its ends (a post) or not (a rail)
  const box = (a, b, w, h, col, ends) => {
    const dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz) || 1, ox = (-dz / L) * w / 2, oz = (dx / L) * w / 2;
    const c = [[a[0] - ox, a[1], a[2] - oz], [a[0] + ox, a[1], a[2] + oz], [b[0] + ox, b[1], b[2] + oz], [b[0] - ox, b[1], b[2] - oz]];
    const up = (p) => [p[0], p[1] + h, p[2]];
    quad(c.map(up), [0, 1, 0], col);
    for (let k = 0; k < 4; k++) {
      if (!ends && (k === 0 || k === 2)) continue;
      const p = c[k], q = c[(k + 1) % 4], ex = q[0] - p[0], ez = q[2] - p[2], el = Math.hypot(ex, ez) || 1;
      quad([p, q, up(q), up(p)], [ez / el, 0, -ex / el], col);
    }
  };
  for (const seg of cell.segs) {
    const o = seg * 8, V = [0, 1, 2, 3, 4, 5].map((q) => v(S[o + q])), cut = onTile(V[0][0], V[0][2], V[1][0], V[1][2], cell.size); if (!cut) continue;
    const far = [0, 1].map((e) => v(S[o + e] + (S[o + 6] & 8 ? -1 : 1)));
    if (cut[0] > 0 || cut[1] < 1) for (const w of [V, far]) for (let q = 0; q < w.length; q += 2) { const a = w[q], b = w[q + 1]; w[q] = lerp(a, b, cut[0]); w[q + 1] = lerp(a, b, cut[1]); }
    const [R0, R1, P0, P1, O0, O1] = V, fl = S[o + 6], sw = S[o + 7] / 100;
    if (drop && drop(R0[0], R0[2]) && drop(R1[0], R1[2])) continue;
    // the road's far edge at either end: it tilts across on a hillside, and what lies on it tilts with it
    const E = [0, 1].map((e) => { const F = far[e], R = e ? R1 : R0; return (F[1] - R[1]) / (Math.hypot(F[0] - R[0], F[2] - R[2]) || 1); });
    // a point w metres out from the kerb's edge (negative: into the road) at either end, at height dy over the
    // pavement there (the road, w < 0)
    const at = (end, w, dy) => {
      const R = end ? R1 : R0, Pp = end ? P1 : P0, O = end ? O1 : O0, f = w / sw;
      return [Pp[0] + (O[0] - Pp[0]) * f, (w < 0 ? R[1] - w * E[end] : Pp[1] + (O[1] - Pp[1]) * f) + dy, Pp[2] + (O[2] - Pp[2]) * f];
    };
    const out = [(O0[0] - P0[0] + O1[0] - P1[0]) / 2, 0, (O0[2] - P0[2] + O1[2] - P1[2]) / 2], ol = Math.hypot(out[0], out[2]) || 1;
    out[0] /= ol; out[2] /= ol;
    const into = [-out[0], 0, -out[2]];
    // (the corners of a strip run end to end, then back: along, and across from a to b)
    const len = Math.hypot(R1[0] - R0[0], R1[2] - R0[2]), lay = (k, a, b) => [[0, a, k], [len, a, k], [len, b, k], [0, b, k]];
    // the kerb stone: from under the road up to 4 cm over the pavement, 0.18 m deep
    const roadFoot = (end) => { const p = at(end, -0.03, 0); p[1] = (end ? R1 : R0)[1] - 0.05; return p; };
    // (its front edge as high as its back one: at the road's height there, the pavement's own dark edge showed over it)
    const kTop = (end, w) => { const p = at(end, w, 0.04); if (w < 0) p[1] = at(end, 0, 0.04)[1]; p[1] = Math.max(p[1], (end ? R1 : R0)[1] - 0.05); return p; };
    quad([roadFoot(0), roadFoot(1), kTop(1, -0.03), kTop(0, -0.03)], into, COL.kerb, lay(0, -0.15, -0.03));
    quad([kTop(0, -0.03), kTop(1, -0.03), kTop(1, 0.15), kTop(0, 0.15)], [0, 1, 0], COL.kerb, lay(0, 0.01, 0.15));
    quad([at(0, 0.15, -0.03), at(1, 0.15, -0.03), kTop(1, 0.15), kTop(0, 0.15)], out, COL.kerb, lay(0, 0.22, 0.15));
    // the gutter: 0.4 m of pale concrete on the road
    if (fl & 1) quad([at(0, -0.03, 0.008), at(1, -0.03, 0.008), at(1, -0.43, 0.008), at(0, -0.43, 0.008)], [0, 1, 0], COL.gutter, lay(1, 0, 0.4));
    // the guard-pipe rail: posts every ~2 m (and one where the run starts), two rails
    if (fl & 2) {
      const a = at(0, 0.35, 0), b = at(1, 0.35, 0), L = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, n = Math.max(1, Math.round(L / 2));
      const tx = (b[0] - a[0]) / L * 0.035, tz = (b[2] - a[2]) / L * 0.035;
      for (let q = fl & 4 ? 0 : 1; q <= n; q++) {
        const c = lerp(a, b, q / n);
        box([c[0] - tx, c[1] - 0.05, c[2] - tz], [c[0] + tx, c[1] - 0.05, c[2] + tz], 0.07, 0.9, COL.rail, true);
      }
      for (const hh of [0.42, 0.8]) box([a[0], a[1] + hh, a[2]], [b[0], b[1] + hh, b[2]], 0.05, 0.05, COL.rail, false);
    }
  }
  // the drain grates, in the gutter
  for (let k = 0; k < cell.grates.length; k += 2) {
    const o = cell.grates[k] * 8, t = cell.grates[k + 1];
    const R0 = v(S[o]), R1 = v(S[o + 1]), P0 = v(S[o + 2]), P1 = v(S[o + 3]), O0 = v(S[o + 4]), O1 = v(S[o + 5]);
    const ex = R1[0] - R0[0], ez = R1[2] - R0[2], L = Math.hypot(ex, ez) || 1, tx = ex / L, tz = ez / L;
    const P = [P0[0] + (P1[0] - P0[0]) * t, 0, P0[2] + (P1[2] - P0[2]) * t], O = [O0[0] + (O1[0] - O0[0]) * t, 0, O0[2] + (O1[2] - O0[2]) * t];
    const nl = Math.hypot(O[0] - P[0], O[2] - P[2]) || 1, nx = (O[0] - P[0]) / nl, nz = (O[2] - P[2]) / nl;
    const y = R0[1] + (R1[1] - R0[1]) * t + 0.014, cx = P[0] - nx * 0.23, cz = P[2] - nz * 0.23;
    // (lying in the gutter: along the street's slope and across its tilt. Level, it stuck out of a hill as a black sliver)
    const F = v(S[o] + (S[o + 6] & 8 ? -1 : 1)), al = (R1[1] - R0[1]) / L, ac = (R0[1] - F[1]) / (Math.hypot(F[0] - R0[0], F[2] - R0[2]) || 1);
    if ((drop && drop(cx, cz)) || cx < 0 || cz < 0 || cx > cell.size || cz > cell.size) continue;
    quad([[-0.3, -0.18], [0.3, -0.18], [0.3, 0.18], [-0.3, 0.18]].map(([u, w]) => [cx + tx * u + nx * w, y + al * u + ac * (w - 0.23), cz + tz * u + nz * w]), [0, 1, 0], COL.grate, [[-0.3, -0.18, 2], [0.3, -0.18, 2], [0.3, 0.18, 2], [-0.3, 0.18, 2]]);
  }
  if (!I.length) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  geo.setAttribute('aKb', new THREE.Float32BufferAttribute(K, 3));
  geo.setIndex(I);
  const m = new THREE.Mesh(geo, mat);
  m.name = 'kerb-kit';
  m.userData.rails = railLines(P, I, (i) => K[i * 3 + 2] === 3); // (what a skateboard grinds on)
  m.frustumCulled = false; // (the curvature bend moves it off its bounding sphere, like the roads)
  m.castShadow = m.receiveShadow = true;
  m.renderOrder = 1;
  return m;
}
