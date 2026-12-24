import * as THREE from 'three';
import { joinCells } from './meshCells.js';

// STATION HALLS: the map's buildings stand on their outlines from the street up, and a station's is laid right over
// its platforms: walls ran across them, and you stood in the middle of a shop. Here a tile's buildings are cut open
// along every surface platform and the tracks beside it, exactly, up to TOP over the platform; where a building goes
// on above it gets a ceiling, and where it goes on beside, a side wall. (What you bump into goes by the same shapes:
// Railways.hallAt.)
//
// A hall: { P: [{x, z}], N: [[nx, nz]], y: [], lo, hi, b: [x0, x1, z0, z1] } in tile metres: along P, from lo to hi
// across, y the platform's height.
export const TOP = 4.6, DOWN = 1.5;
const G = 24; // the lookup grid's cells (m)
const ROOF = (f) => f > 19.5 && f < 21.5; // (the worker's pitched and flat roofs)

export function hall(P, N, y, lo, hi) {
  const b = [Infinity, -Infinity, Infinity, -Infinity];
  P.forEach((q, i) => { for (const o of [lo, hi]) { const x = q.x + N[i][0] * o, z = q.z + N[i][1] * o; b[0] = Math.min(b[0], x); b[1] = Math.max(b[1], x); b[2] = Math.min(b[2], z); b[3] = Math.max(b[3], z); } });
  return { P, N, y, lo, hi, b };
}
export const moved = (H, dx, dz) => ({ ...H, P: H.P.map((q) => ({ x: q.x + dx, z: q.z + dz })), b: [H.b[0] + dx, H.b[1] + dx, H.b[2] + dz, H.b[3] + dz] });

// its stretches, each a box with straight sides: { q: its corners in plan, planes: [a, b, c, d] with ax + by + cz + d
// >= 0 inside (four sides, then its floor and its top), h0.. }
function boxes(halls) {
  const out = [];
  halls.forEach((H, hi) => {
    for (let i = 0; i + 1 < H.P.length; i++) {
      const at = (k, o) => [H.P[k].x + H.N[k][0] * o, H.P[k].z + H.N[k][1] * o];
      const q = [at(i, H.lo), at(i + 1, H.lo), at(i + 1, H.hi), at(i, H.hi)], mx = (q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4, mz = (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4;
      const ex = H.P[i + 1].x - H.P[i].x, ez = H.P[i + 1].z - H.P[i].z, l2 = ex * ex + ez * ez;
      if (l2 < 0.01) continue;
      const planes = [];
      for (let k = 0; k < 4; k++) {
        const [ax, az] = q[k], [bx, bz] = q[(k + 1) % 4], l = Math.hypot(bx - ax, bz - az);
        if (l < 0.01) continue;
        let nx = -(bz - az) / l, nz = (bx - ax) / l;
        if ((mx - ax) * nx + (mz - az) * nz < 0) { nx = -nx; nz = -nz; }
        planes.push([nx, 0, nz, -(ax * nx + az * nz)]);
      }
      // (the platform's height along the stretch: y = g0 + gx x + gz z)
      const s = (H.y[i + 1] - H.y[i]) / l2, gx = s * ex, gz = s * ez, g0 = H.y[i] - gx * H.P[i].x - gz * H.P[i].z;
      const xs = q.map((p) => p[0]), zs = q.map((p) => p[1]);
      out.push({ hi, i, q, side: planes, floor: [-gx, 1, -gz, DOWN - g0], top: [gx, -1, gz, g0 + TOP], y: (x, z) => g0 + gx * x + gz * z,
        x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs), y0: Math.min(H.y[i], H.y[i + 1]) - DOWN, y1: Math.max(H.y[i], H.y[i + 1]) + TOP });
    }
  });
  return out;
}
const val = (p, v) => p[0] * v[0] + p[1] * v[1] + p[2] * v[2] + p[3];
// a convex polygon (each corner all its numbers, position first) by a plane: [the part inside, the part outside]
function split(poly, p) {
  const d = poly.map((v) => val(p, v)), eps = 1e-3;
  if (d.every((v) => v > -eps)) return [poly, null];
  if (d.every((v) => v < eps)) return [null, poly];
  const a = [], b = [];
  for (let i = 0; i < poly.length; i++) {
    const j = (i + 1) % poly.length, u = poly[i], w = poly[j];
    if (d[i] >= 0) a.push(u);
    if (d[i] <= 0) b.push(u);
    if ((d[i] > 0 && d[j] < 0) || (d[i] < 0 && d[j] > 0)) { const k = d[i] / (d[i] - d[j]), m = u.map((q, e) => q + (w[e] - q) * k); a.push(m); b.push(m); }
  }
  return [a.length > 2 ? a : null, b.length > 2 ? b : null];
}
function inRing(P, o, e, x, z) {
  let c = false;
  for (let i = o, j = e - 2; i < e; j = i, i += 2) if ((P[i + 1] > z) !== (P[j + 1] > z) && x < ((P[j] - P[i]) * (z - P[i + 1])) / (P[j + 1] - P[i + 1]) + P[i]) c = !c;
  return c;
}

// the buildings of tile data b (each on its base[]) that halls reach into: Set of their numbers
export function reached(b, base, halls) {
  const out = new Set();
  if (!b?.fpOff || !base) return out;
  for (let i = 0; i < b.fpH.length; i++) {
    const o = b.fpOff[i], e = b.fpOff[i + 1];
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let k = o; k < e; k += 2) { const x = b.fpXZ[k], z = b.fpXZ[k + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    if (halls.some((H) => x0 < H.b[1] && x1 > H.b[0] && z0 < H.b[3] && z1 > H.b[2])) out.add(i);
  }
  return out;
}

// open the tile's building meshes (cells over one shared set of vertices), in steps. mats: { wall, ceil, side }
export function* cutHalls(g, b, base, halls, mats) {
  const cells = g.children.filter((o) => o.material === mats.wall && !o.userData.hallCut);
  if (!cells.length || !halls.length) return;
  const bids = reached(b, base, halls), B = boxes(halls), grid = new Map();
  if (!bids.size) return;
  B.forEach((q, n) => { for (let i = Math.floor(q.x0 / G); i <= Math.floor(q.x1 / G); i++) for (let j = Math.floor(q.z0 / G); j <= Math.floor(q.z1 / G); j++) { const k = i * 65536 + j, l = grid.get(k); if (l) l.push(n); else grid.set(k, [n]); } });
  const near = (x0, x1, z0, z1) => {
    const s = new Set();
    for (let i = Math.floor(x0 / G); i <= Math.floor(x1 / G); i++) for (let j = Math.floor(z0 / G); j <= Math.floor(z1 / G); j++) for (const n of grid.get(i * 65536 + j) || []) { const q = B[n]; if (q.x0 < x1 && q.x1 > x0 && q.z0 < z1 && q.z1 > z0) s.add(n); }
    return s;
  };
  const A = Object.entries(cells[0].geometry.attributes).sort(([k]) => (k === 'position' ? -1 : 1)), size = A.reduce((n, [, a]) => n + a.itemSize, 0);
  const P = A[0][1].array, fac = cells[0].geometry.attributes.aFac;
  const corner = (v) => { const o = new Array(size); let n = 0; for (const [, a] of A) for (let k = 0; k < a.itemSize; k++) o[n++] = a.array[v * a.itemSize + k]; return o; };
  const kept = [], ceil = { p: [], n: [], i: [] }, side = { p: [], n: [], i: [] };
  const face = (M, poly, n) => { const s = M.p.length / 3; for (const v of poly) { M.p.push(v[0], v[1], v[2]); M.n.push(...n); } for (let k = 1; k + 1 < poly.length; k++) M.i.push(s, s + k, s + k + 1); };
  let work = 0;
  for (const m of cells) {
    const index = m.geometry.index, I = index.array;
    if (!I) continue;
    const J = new I.constructor(I.length);
    let w = 0;
    for (let t = 0; t < I.length; t += 3) {
      if ((++work & 4095) === 0) yield;
      const v = [I[t], I[t + 1], I[t + 2]], bi = b.bid[v[0]];
      let hit = null;
      if (bids.has(bi)) {
        const x = v.map((k) => P[k * 3]), y = v.map((k) => P[k * 3 + 1]), z = v.map((k) => P[k * 3 + 2]);
        const x0 = Math.min(...x), x1 = Math.max(...x), z0 = Math.min(...z), z1 = Math.max(...z), y0 = Math.min(...y), y1 = Math.max(...y), roof = ROOF(fac.array[v[0] * 4]), low = base[bi] + (b.fpMin[bi] || 0);
        const N = near(x0 - 0.01, x1 + 0.01, z0 - 0.01, z1 + 0.01);
        if (N.size) {
          let parts = [v.map(corner)], cut = false;
          for (const n of N) {
            if ((++work & 63) === 0) yield;
            const q = B[n];
            // the ceiling: the roof's own piece over the hall, brought down to its top
            if (roof && y1 > q.y0 + DOWN + TOP && low < q.y1) {
              let c = v.map((k) => [P[k * 3], P[k * 3 + 1], P[k * 3 + 2]]);
              for (const p of [...q.side, q.top.map((e) => -e)]) { c = split(c, p)[0]; if (!c) break; }
              if (c) face(ceil, c.map((e) => [e[0], q.y(e[0], e[2]) + TOP, e[2]]), [0, -1, 0]);
            }
            if (y1 < q.y0 || y0 > q.y1) continue;
            const next = [];
            for (const poly of parts) {
              let c = poly; const out = [];
              for (const p of [...q.side, q.floor, q.top]) { const [i, o] = split(c, p); if (o) out.push(o); c = i; if (!c) break; }
              if (c) { cut = true; next.push(...out); } else next.push(poly);
            }
            parts = next;
          }
          if (cut) hit = parts;
        }
      }
      if (hit) kept.push(...hit); else { J[w++] = v[0]; J[w++] = v[1]; J[w++] = v[2]; }
    }
    if (w < I.length) { index.array.set(J); m.geometry.setDrawRange(0, w); index.needsUpdate = true; }
    yield;
  }
  // the side walls, wherever a hall's side runs inside a building and no other hall lies beyond it
  const over = (x, z, y, not) => { for (const n of near(x - 0.01, x + 0.01, z - 0.01, z + 0.01)) { const q = B[n]; if (q.hi !== not && Math.abs(q.y(x, z) - y) < 3 && q.side.every((p) => val(p, [x, 0, z]) > -0.05)) return true; } return false; };
  const list = [...bids];
  for (const q of B) {
    yield;
    const H = halls[q.hi];
    for (const o of [H.lo, H.hi]) {
      const s = o === H.lo ? -1 : 1, a = H.P[q.i], c = H.P[q.i + 1], na = H.N[q.i], nc = H.N[q.i + 1], n = Math.max(1, Math.ceil(Math.hypot(c.x - a.x, c.z - a.z) / 1.5));
      const at = (u) => [a.x + (c.x - a.x) * u + (na[0] + (nc[0] - na[0]) * u) * o, a.z + (c.z - a.z) * u + (na[1] + (nc[1] - na[1]) * u) * o];
      const mine = list.filter((i) => { for (let k = b.fpOff[i]; k < b.fpOff[i + 1]; k += 2) if (b.fpXZ[k] > q.x0 - 400) return true; return false; });
      for (let k = 0; k < n; k++) {
        const [x, z] = at((k + 0.5) / n), h = q.y(x, z), bx = x + na[0] * s * 0.4, bz = z + na[1] * s * 0.4;
        if (over(bx, bz, h, q.hi)) continue;
        let top = -Infinity;
        for (const i of mine) if (base[i] + (b.fpMin[i] || 0) < h + 1 && base[i] + b.fpH[i] > h + 0.5 && inRing(b.fpXZ, b.fpOff[i], b.fpOff[i + 1], bx, bz)) top = Math.max(top, base[i] + b.fpH[i]);
        if (top === -Infinity) continue;
        const e = at(k / n), f = at((k + 1) / n), he = q.y(...e), hf = q.y(...f); // (along a stair, sloping with it)
        face(side, [[e[0], he - DOWN, e[1]], [f[0], hf - DOWN, f[1]], [f[0], Math.min(top, hf + TOP), f[1]], [e[0], Math.min(top, he + TOP), e[1]]], [-na[0] * s, 0, -na[1] * s]);
      }
    }
  }
  yield;
  const add = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.name = 'station-hall'; m.userData.hallCut = true; m.userData.cellOf = cells[0]; m.castShadow = m.receiveShadow = true; g.add(m); };
  if (kept.length) {
    const nv = kept.reduce((n, p) => n + p.length, 0), geo = new THREE.BufferGeometry(), idx = [];
    let o = 0;
    for (const [name, a] of A) {
      const arr = new a.array.constructor(nv * a.itemSize);
      let n = 0;
      for (const p of kept) for (const v of p) for (let k = 0; k < a.itemSize; k++) arr[n++] = v[o + k];
      o += a.itemSize;
      geo.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize, a.normalized));
    }
    let s = 0;
    for (const p of kept) { for (let k = 1; k + 1 < p.length; k++) idx.push(s, s + k, s + k + 1); s += p.length; }
    geo.setIndex(idx);
    add(geo, mats.wall);
  }
  for (const [M, mat] of [[ceil, mats.ceil], [side, mats.side]]) {
    if (!M.i.length) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(M.p, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(M.n, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((M.p.length / 3) * 2), 2));
    geo.setIndex(M.i);
    add(geo, mat);
  }
}
// the buildings' squares, kept apart until the halls were cut, joined for when they are far away (and their indices let go)
export function letGo(g, wall) {
  const cells = g.children.filter((o) => o.material === wall && o.userData.cell && !o.userData.joined);
  if (cells.length) g.add(joinCells(cells));
}
