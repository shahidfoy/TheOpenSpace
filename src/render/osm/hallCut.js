import * as THREE from 'three';
import { joinCells } from './meshCells.js';
import { noted } from '../uploads.js';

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
export function boxes(halls) {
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
export function split(poly, p) {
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

// A BUILDING OVER A PASSAGE: its walls go 4 m into the ground (osmWorker.js), so that they reach it on a slope, and hung
// from the ceiling of the concourse under it. There they stop over that ceiling. ceil(x, z): its height, or null where
// there is no passage; heights and points in tile metres. Before cutHalls, which copies what it cuts
const SUNK = 4, SHOW = 0.4;                      // m: how far down the walls go; what is always left of that
// (near(x0, x1, z0, z1): could anything be under there at all? A tile has some hundred thousand walls, and asking every metre of them took 100 ms)
export function* liftFeet(g, b, base, ceil, wall, near = null) {
  const cells = g.children.filter((o) => o.material === wall && o.geometry.index?.array);
  if (!cells.length || !b?.bid || !base) return 0;
  const A = cells[0].geometry.attributes, P = A.position.array, foot = (v) => Math.abs(P[v * 3 + 1] - base[b.bid[v]] + SUNK) < 0.05, up = new Map();
  let work = 0;
  for (const m of cells) {
    const I = m.geometry.index.array;
    for (let t = 0; t < I.length; t += 3) {
      if ((++work & 4095) === 0) yield;
      if (near) { const p = I[t] * 3, q = I[t + 1] * 3, r = I[t + 2] * 3; if (!near(Math.min(P[p], P[q], P[r]), Math.max(P[p], P[q], P[r]), Math.min(P[p + 2], P[q + 2], P[r + 2]), Math.max(P[p + 2], P[q + 2], P[r + 2]))) continue; }
      const F = [I[t], I[t + 1], I[t + 2]].filter(foot); if (F.length !== 2) continue; // (each wall's foot: an edge of one of its two triangles)
      const [p, q] = F, x = P[p * 3], z = P[p * 3 + 2], ex = P[q * 3] - x, ez = P[q * 3 + 2] - z, n = Math.max(1, Math.ceil(Math.hypot(ex, ez))), bi = b.bid[p];
      for (let i = 0; i <= n; i++) { const c = ceil(x + (ex * i) / n, z + (ez * i) / n); if (c != null) up.set(bi, Math.max(up.get(bi) ?? -Infinity, c)); }
    }
  }
  if (!up.size) return 0;
  // (the walls' uv is in metres up: the same again, or their windows stretched. A copy: the tile's own is built from anew)
  const uv = A.uv.clone().onUpload(noted); // (cloned with its array, but not with word of its being sent: never told that it had been, slim waited for it for good)
  for (let v = 0; v * 3 < P.length; v++) {
    if ((v & 16383) === 16383) yield;
    const c = up.get(b.bid[v]); if (c === undefined || !foot(v)) continue;
    const dy = Math.min(c + 0.1 - base[b.bid[v]], -SHOW) + SUNK; if (dy <= 0) continue;
    P[v * 3 + 1] += dy; uv.array[v * 2 + 1] += dy;
  }
  A.position.needsUpdate = uv.needsUpdate = true;
  for (const m of cells) { m.geometry.setAttribute('uv', uv); m._many?.geometry.setAttribute('uv', uv); } // (and what draws several of them at once: it kept the old ones)
  return up.size;
}

// WHAT STANDS ALL BUT WHOLLY IN A ROAD goes: opened up to the height of a lorry, the rest of it hung in the air over the
// lanes. (A small one on the tracks too; a train shed is a roof on its platforms' columns.) With it what stands on it.
// → the numbers of those buildings, kept in b.gone
export function* inTheWay(b, base, halls, bids = reached(b, base, halls)) {
  const gone = (b.gone ||= new Set()), B = boxes(halls);
  const box = (i) => { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (let k = b.fpOff[i]; k < b.fpOff[i + 1]; k += 2) { const x = b.fpXZ[k], z = b.fpXZ[k + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; } return [x0, x1, z0, z1]; };
  const share = (i, f) => { const [x0, x1, z0, z1] = box(i); let n = 0, on = 0; for (let j = 0; j < 100; j++) { const x = x0 + ((x1 - x0) * ((j % 10) + 0.5)) / 10, z = z0 + ((z1 - z0) * (Math.floor(j / 10) + 0.5)) / 10; if (!inRing(b.fpXZ, b.fpOff[i], b.fpOff[i + 1], x, z)) continue; n++; if (f(x, z)) on++; } return n ? on / n : 0; };
  const fresh = [];
  for (const i of bids) {
    if (gone.has(i)) continue;
    const [x0, x1, z0, z1] = box(i), low = base[i] + (b.fpMin[i] || 0), top = base[i] + b.fpH[i], small = (x1 - x0) * (z1 - z0) < 250;
    const N = B.filter((q) => (halls[q.hi].road || (small && !halls[q.hi].plat)) && q.x0 < x1 && q.x1 > x0 && q.z0 < z1 && q.z1 > z0 && low < q.y1 - TOP + 1 && top > q.y0 + DOWN + 0.5);
    if (N.length && share(i, (x, z) => N.some((q) => q.side.every((p) => val(p, [x, 0, z]) > -0.05))) > 0.85) fresh.push(i);
    if ((i & 63) === 0) yield;
  }
  for (let k = 0; k < fresh.length; k++) { // (and what stood on it)
    const i = fresh[k], [x0, x1, z0, z1] = box(i), top = base[i] + b.fpH[i]; gone.add(i); yield;
    for (let j = 0; j < b.fpH.length; j++) {
      if (!(b.fpMin[j] > 0) || gone.has(j) || fresh.includes(j) || Math.abs(base[j] + b.fpMin[j] - top) > 2) continue;
      const x = b.fpXZ[b.fpOff[j]], z = b.fpXZ[b.fpOff[j] + 1]; if (x < x0 - 60 || x > x1 + 60 || z < z0 - 60 || z > z1 + 60) continue;
      if (share(j, (u, v) => inRing(b.fpXZ, b.fpOff[i], b.fpOff[i + 1], u, v)) > 0.5) fresh.push(j);
    }
  }
  for (const i of fresh) b.fpH[i] = 0; // (nor in anyone's way)
  return gone;
}

// open the tile's building meshes (cells over one shared set of vertices), in steps. mats: { wall, ceil, side, trim, joint }
// → its roads' tunnels, for passages.js to line: { regions, walls, ceil, mouths }
export function* cutHalls(g, b, base, halls, mats) {
  const cells = g.children.filter((o) => o.material === mats.wall && !o.userData.hallCut);
  if (!cells.length || !halls.length) return;
  const bids = reached(b, base, halls), B = boxes(halls), grid = new Map(), T = { regions: halls.map(() => ({ kind: 'road', clear: TOP })), walls: [], ceil: [], mouths: [] };
  if (!bids.size) return;
  const gone = yield* inTheWay(b, base, halls, bids);
  B.forEach((q, n) => { for (let i = Math.floor(q.x0 / G); i <= Math.floor(q.x1 / G); i++) for (let j = Math.floor(q.z0 / G); j <= Math.floor(q.z1 / G); j++) { const k = i * 65536 + j, l = grid.get(k); if (l) l.push(n); else grid.set(k, [n]); } });
  const near = (x0, x1, z0, z1) => {
    const s = new Set();
    for (let i = Math.floor(x0 / G); i <= Math.floor(x1 / G); i++) for (let j = Math.floor(z0 / G); j <= Math.floor(z1 / G); j++) for (const n of grid.get(i * 65536 + j) || []) { const q = B[n]; if (q.x0 < x1 && q.x1 > x0 && q.z0 < z1 && q.z1 > z0) s.add(n); }
    return s;
  };
  const A = Object.entries(cells[0].geometry.attributes).sort(([k]) => (k === 'position' ? -1 : 1)), size = A.reduce((n, [, a]) => n + a.itemSize, 0);
  const P = A[0][1].array, fac = cells[0].geometry.attributes.aFac;
  const corner = (v) => { const o = new Array(size); let n = 0; for (const [, a] of A) for (let k = 0; k < a.itemSize; k++) o[n++] = a.array[v * a.itemSize + k]; return o; };
  const way = new Map(), kept = [], bin = () => ({ p: [], n: [], i: [], u: [] }), ceil = bin(), side = bin(), trim = bin(), joint = bin();
  // (a road's concrete is seen from both sides: turned to its own light, or its walls were lit from behind and came out black)
  const face = (M, poly, n) => { const s = M.p.length / 3, [p, q, r] = poly; if (M === trim || M === joint) { const a = q.map((v, k) => v - p[k]), c = r.map((v, k) => v - p[k]); if ((a[1] * c[2] - a[2] * c[1]) * n[0] + (a[2] * c[0] - a[0] * c[2]) * n[1] + (a[0] * c[1] - a[1] * c[0]) * n[2] < 0) poly = [...poly].reverse(); } for (const v of poly) { M.p.push(v[0], v[1], v[2]); M.n.push(...n); } for (let k = 1; k + 1 < poly.length; k++) M.i.push(s, s + k, s + k + 1); };
  const hair = (hi) => (hi % 5) * 0.025; // (where two streets meet under a building their ceilings lay in one another)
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
      if (gone.has(bi)) continue;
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
              let C = c ? [c] : [];
              // (not across the lanes of another road that passes over this one)
              if (c && halls[q.hi].road) for (const n2 of N) {
                const o = B[n2], d = o.hi !== q.hi && halls[o.hi].road ? o.y(c[0][0], c[0][2]) - q.y(c[0][0], c[0][2]) : 0; if (d < 1.5 || d > TOP + 1) continue;
                C = C.flatMap((e) => { const out = []; let i = e; for (const p of o.side) { const [a, b2] = split(i, p); if (b2) out.push(b2); i = a; if (!i) break; } return out; });
              }
              for (const e of C) {
                if (halls[q.hi].road) { const u = e.map((v2) => [v2[0], q.y(v2[0], v2[2]) + TOP + hair(q.hi), v2[2]]), s = halls[q.hi].edge ? 1 : 0; for (let k = 1; k + 1 < u.length; k++) T.ceil.push([q.hi, ...u[0], ...u[k], ...u[k + 1], bi, s]); continue; }
                face(ceil, e.map((v2) => [v2[0], q.y(v2[0], v2[2]) + TOP, v2[2]]), [0, -1, 0]);
                // (its panels and lamps lie one way in the whole building, along the first of its tracks: halls overlap)
                { let d = way.get(bi); if (!d) { const { P: p } = halls[q.hi], a = p[q.i], c2 = p[q.i + 1], l = Math.hypot(c2.x - a.x, c2.z - a.z); way.set(bi, d = [(c2.x - a.x) / l, (c2.z - a.z) / l, a.x, a.z]); } for (const v2 of e) { const x = v2[0] - d[2], z = v2[2] - d[3]; ceil.u.push(x * d[0] + z * d[1], z * d[0] - x * d[1]); } }
              }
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
  const over = (x, z, y, not) => { for (const n of near(x - 0.01, x + 0.01, z - 0.01, z + 0.01)) { const q = B[n]; if (q.hi !== not && Math.abs(q.y(x, z) - y) < (halls[not].road && halls[q.hi].road ? 1.5 : 3) && q.side.every((p) => val(p, [x, 0, z]) > -0.05)) return true; } return false; };
  // (how high a road's wall may stand there: another road passes over it, its lanes higher up)
  const under = (x, z, y, not) => { let m = Infinity; for (const n of near(x - 0.01, x + 0.01, z - 0.01, z + 0.01)) { const q = B[n], d = q.y(x, z) - y; if (q.hi !== not && halls[q.hi].road && d >= 1.5 && d < TOP + 1 && q.side.every((p) => val(p, [x, 0, z]) > -0.05)) m = Math.min(m, Math.max(0.3, d - 1.1)); } return m; };
  // (and how far down: only as deep as its own deck, where it passes over another road's lanes)
  const foot = (x, z, y, not) => { for (const n of near(x - 0.01, x + 0.01, z - 0.01, z + 0.01)) { const q = B[n], d = y - q.y(x, z); if (q.hi !== not && halls[q.hi].road && d >= 1.5 && d < TOP + 3 && q.side.every((p) => val(p, [x, 0, z]) > -0.05)) return Math.min(DOWN, 0.7); } return DOWN; };
  // (a side wall's own coordinates: metres along the hall, and up from the platform; 50 less beside the open track, which has no posters)
  const along = halls.map((H) => { let s = 0; return H.P.map((p, i) => (s += i ? Math.hypot(p.x - H.P[i - 1].x, p.z - H.P[i - 1].z) : 0)); });
  const list = [...bids].filter((i) => !gone.has(i)), open = new Map(), done = []; // (open: a road's cut through a building too low to roof it: [e, f, their heights, normal, how high the building stands over it] ... down each side)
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
        const room = H.road ? Math.min(...[k / n, (k + 0.5) / n, (k + 1) / n].map((u) => { const p = at(u); return under(p[0], p[1], h, q.hi); })) : Infinity;
        const deep = H.road ? Math.min(...[k / n, (k + 0.5) / n, (k + 1) / n].map((u) => { const p = at(u); return foot(p[0], p[1], h, q.hi); })) : DOWN;
        const e = at(k / n), f = at((k + 1) / n), he = q.y(...e), hf = q.y(...f); // (along a stair, sloping with it)
        if (H.road && !H.edge && top < h + TOP + 0.4) { const kk = q.hi + ',' + s + (room < TOP ? 'u' : ''), r = open.get(kk), g = [e, f, he, hf, na[0] * s, na[1] * s, top - h, room, deep]; if (r && Math.hypot(r[r.length - 1][1][0] - e[0], r[r.length - 1][1][1] - e[1]) < 0.3) r.push(g); else { const r2 = [g]; open.set(kk, r2); done.push(r2); } continue; }
        const ye = Math.min(top, he + Math.min(TOP, room)), yf = Math.min(top, hf + Math.min(TOP, room));
        if (H.road) { // (the road on its left; those that go on from one another as one)
          const up = (y, h) => (y - h > TOP - 0.01 && top > h + TOP + 0.2 ? y + hair(q.hi) : y), l0 = he - deep, l1 = hf - deep, A = along[q.hi], sa = A[q.i] + ((A[q.i + 1] - A[q.i]) * k) / n, sb = A[q.i] + ((A[q.i + 1] - A[q.i]) * (k + 1)) / n, full = ye - he > TOP - 0.01 && yf - hf > TOP - 0.01 && deep === DOWN;
          const last = T.walls[T.walls.length - 1], on = full && last?.full === q && last.o === o && Math.abs(last.end - sa) < 0.01;
          if (on) { if (s > 0) { last[1] = f[0]; last[2] = f[1]; last[5] = l1; last[7] = up(yf, hf); last[9] = hf; last[11] = -sb; } else { last[3] = f[0]; last[4] = f[1]; last[6] = l1; last[8] = up(yf, hf); last[10] = hf; } last.end = sb; continue; }
          const w = s > 0 ? [q.hi, f[0], f[1], e[0], e[1], l1, l0, up(yf, hf), up(ye, he), hf, he, -sb, 0, H.edge ? 1 : 0] : [q.hi, e[0], e[1], f[0], f[1], l0, l1, up(ye, he), up(yf, hf), he, hf, sa, 0, H.edge ? 1 : 0];
          T.walls.push(Object.assign(w, { full: full ? q : null, o, end: sb })); continue;
        }
        face(side, [[e[0], he - deep, e[1]], [f[0], hf - deep, f[1]], [f[0], yf, f[1]], [e[0], ye, e[1]]], [-na[0] * s, 0, -na[1] * s]);
        { const A = along[q.hi], se = A[q.i] + (A[q.i + 1] - A[q.i]) * (k / n), sf = A[q.i] + (A[q.i + 1] - A[q.i]) * ((k + 1) / n), z0 = H.plat ? 0 : -50; side.u.push(se, z0 - deep, sf, z0 - deep, sf, z0 + yf - hf, se, z0 + ye - he); }
      }
    }
  }
  yield;
  // (a cutting's walls: concrete in panels, a joint between each two, a coping along the top at one height over the road)
  for (const r of done) {
    const up = Math.min(TOP, Math.max(...r.map((g) => g[6])) + 0.9, Math.min(...r.map((g) => g[7]))), W = 0.35;
    let run = 0;
    r.forEach(([e, f, he, hf, nx, nz,,, deep], i) => {
      const l = Math.hypot(f[0] - e[0], f[1] - e[1]) || 1, V = (u, o, h) => [e[0] + (f[0] - e[0]) * u + nx * o, he + (hf - he) * u + h, e[1] + (f[1] - e[1]) * u + nz * o];
      const slab = (M, u0, u1, h0, h1, o) => { const p = [V(u0, o, h0), V(u1, o, h0), V(u1, o, h1), V(u0, o, h1)]; face(M, p, [-nx, 0, -nz]); }; // (its face to the road)
      slab(trim, 0, 1, -deep, up, 0); face(trim, [V(0, W, -deep), V(1, W, -deep), V(1, W, up), V(0, W, up)], [nx, 0, nz]);
      slab(trim, 0, 1, up, up + 0.32, -0.14); face(trim, [V(0, W + 0.1, up), V(1, W + 0.1, up), V(1, W + 0.1, up + 0.32), V(0, W + 0.1, up + 0.32)], [nx, 0, nz]);
      face(trim, [V(0, -0.14, up + 0.32), V(1, -0.14, up + 0.32), V(1, W + 0.1, up + 0.32), V(0, W + 0.1, up + 0.32)], [0, 1, 0]); face(trim, [V(0, -0.14, up), V(1, -0.14, up), V(1, 0, up), V(0, 0, up)], [0, -1, 0]);
      slab(joint, 0, 1, up - 0.07, up, -0.01); // (the shadow under it)
      for (let d = Math.ceil(run / 3) * 3; d < run + l; d += 3) { const u = (d - run) / l; slab(joint, u, Math.min(1, u + 0.05 / l), 0.7, up, -0.012); }
      for (const u of [i ? -1 : 0, i === r.length - 1 ? 1 : -1]) if (u >= 0) for (const [a, b, h0, h1] of [[0, W, -deep, up], [-0.14, W + 0.1, up, up + 0.32]]) face(trim, [V(u, a, h0), V(u, b, h0), V(u, b, h1), V(u, a, h1)], [((u ? 1 : -1) * (f[0] - e[0])) / l, 0, ((u ? 1 : -1) * (f[1] - e[1])) / l]);
      run += l;
    });
  }
  yield;
  // a road's tunnel: where its mouths are
  // (in a building that goes on above the tunnel, at a point)
  const roofed = (x, z, y) => list.some((i) => base[i] + (b.fpMin[i] || 0) < y + 1 && base[i] + b.fpH[i] > y + TOP + 0.4 && inRing(b.fpXZ, b.fpOff[i], b.fpOff[i + 1], x, z));
  halls.forEach((H, hi) => {
    if (!H.road || H.edge) return;
    let run = 0; const was = [null, null, null], last = [null, null, null];
    const O = [H.lo, 0, H.hi], mouths = [[], [], []];
    for (let i = 0; i + 1 < H.P.length; i++) {
      const a = H.P[i], c = H.P[i + 1], l = Math.hypot(c.x - a.x, c.z - a.z), ux = (c.x - a.x) / (l || 1), uz = (c.z - a.z) / (l || 1), n = Math.max(1, Math.ceil(l / 0.5));
      for (let k = i ? 1 : 0; k <= n; k++) {
        const u = k / n, y = H.y[i] + (H.y[i + 1] - H.y[i]) * u, nx = H.N[i][0] + (H.N[i + 1][0] - H.N[i][0]) * u, nz = H.N[i][1] + (H.N[i + 1][1] - H.N[i][1]) * u, x = a.x + (c.x - a.x) * u, z = a.z + (c.z - a.z) * u;
        O.forEach((o, e) => {
          const p = [x + nx * o, z + nz * o], is = roofed(p[0], p[1], y);
          if (was[e] !== null && is !== was[e]) { let i = is ? p : last[e], o2 = is ? last[e] : p; for (let j = 0; j < 6; j++) { const m = [(i[0] + o2[0]) / 2, (i[1] + o2[1]) / 2]; if (roofed(m[0], m[1], y)) i = m; else o2 = m; } mouths[e].push({ p: i, y, s: run + u * l, into: is, ux, uz }); } // (to the very face)
          was[e] = is; last[e] = p;
        });
      }
      run += l;
    }
    // (each mouth along the building's own face, from one side of the road to the other)
    for (const A of mouths[0]) {
      const B2 = mouths[2].filter((m) => m.into === A.into && Math.abs(m.s - A.s) < (H.hi - H.lo) * 1.3).sort((m, k) => Math.abs(m.s - A.s) - Math.abs(k.s - A.s))[0];
      if (!B2) continue;
      const dx = B2.p[0] - A.p[0], dz = B2.p[1] - A.p[1], l = Math.hypot(dx, dz) || 1, y = Math.min(A.y, B2.y);
      if (l < (H.hi - H.lo) * 0.7 || Math.abs(dx * A.ux + dz * A.uz) > l * 0.8) continue;
      const lid = [0, 0.25, 0.5, 0.75, 1].some((u) => under(A.p[0] + dx * u, A.p[1] + dz * u, y, hi) < TOP + 1); // (another road's lanes lie there: no beam across them)
      const o = A.into ? -1 : 1; let mx = -dz / l, mz = dx / l; if ((mx * A.ux + mz * A.uz) * o < 0) { mx = -mx; mz = -mz; }
      if (!lid) T.mouths.push([hi, A.p[0], A.p[1], B2.p[0], B2.p[1], A.y + TOP, B2.y + TOP, mx, mz]);
    }
  });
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
  for (const [M, mat] of [[ceil, mats.ceil], [side, mats.side], [trim, mats.trim], [joint, mats.joint]]) {
    if (!M.i.length) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(M.p, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(M.n, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(M.u.length ? M.u : new Float32Array((M.p.length / 3) * 2), 2));
    geo.setIndex(M.i);
    add(geo, mat);
  }
  T.all = T.walls;
  return T;
}
// the buildings' squares, kept apart until the halls were cut, joined for when they are far away (and their indices let go)
export function letGo(g, wall) {
  const cells = g.children.filter((o) => o.material === wall && o.userData.cell && !o.userData.joined);
  if (cells.length) g.add(joinCells(cells));
}
