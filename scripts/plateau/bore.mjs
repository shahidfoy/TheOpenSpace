// CARS FIRST, CUT CLEAN: where the survey has a carriageway, the railway or a way on foot under a building, the building
// is opened over it. This was done by lifting whatever points stood in the way up to the clearance (carve.mjs, which
// still does it for the bridges): the walls between a lifted point and one beside it hung down as rows of teeth. Here
// the opening is a solid of its own, an even outline with upright sides and a flat top, and is taken out of the
// building exactly: what is left of the walls ends at its edge, and its sides and ceiling, wherever the building was
// solid there, are handed on as the lining of a tunnel (tunnels.json; src/render/osm/passages.js dresses it).
import earcut from 'earcut';

const STEP = 0.5, IN = 0.7, R = 3; // the plan's grid (m); how much of the disc round a point has to be road (0.7: some 0.6 m inside the kerb); its radius in cells
const cross = (ax, az, bx, bz) => ax * bz - az * bx;

// ---------------------------------------------------------------- the openings in plan
// a region: { id, kind, clear, loops: [[[x, z], ...]] (outside, then holes), tris: [[[x, y, z] x 3]] (y: its top), x0, x1, z0, z1 }
function region(id, kind, clear, loops, tris) {
  const X = loops[0].map((p) => p[0]), Z = loops[0].map((p) => p[1]);
  const Q = tris.map((t) => (cross(t[1][0] - t[0][0], t[1][2] - t[0][2], t[2][0] - t[0][0], t[2][2] - t[0][2]) < 0 ? [t[0], t[2], t[1]] : t));
  const plane = (t) => { const [a, b, c] = t, d = cross(b[0] - a[0], b[2] - a[2], c[0] - a[0], c[2] - a[2]); const gx = ((b[1] - a[1]) * (c[2] - a[2]) - (c[1] - a[1]) * (b[2] - a[2])) / d, gz = ((c[1] - a[1]) * (b[0] - a[0]) - (b[1] - a[1]) * (c[0] - a[0])) / d; return [gx, gz, a[1] - gx * a[0] - gz * a[2]]; };
  const area = (t) => cross(t[1][0] - t[0][0], t[1][2] - t[0][2], t[2][0] - t[0][0], t[2][2] - t[0][2]) / 2;
  return { id, kind, clear, loops, tris: Q.filter((t) => area(t) > 1e-3).map((t) => ({ t, p: plane(t), x0: Math.min(t[0][0], t[1][0], t[2][0]), x1: Math.max(t[0][0], t[1][0], t[2][0]), z0: Math.min(t[0][2], t[1][2], t[2][2]), z1: Math.max(t[0][2], t[1][2], t[2][2]) })),
    x0: Math.min(...X), x1: Math.max(...X), z0: Math.min(...Z), z1: Math.max(...Z) };
}
// the top of the opening at (x, z), or null outside it
export function topAt(G, x, z, eps = 1e-6) {
  for (const { t, p, x0, x1, z0, z1 } of G.tris) {
    if (x < x0 - eps || x > x1 + eps || z < z0 - eps || z > z1 + eps) continue;
    if ([0, 1, 2].every((k) => { const a = t[k], b = t[(k + 1) % 3]; return cross(b[0] - a[0], b[2] - a[2], x - a[0], z - a[2]) >= -eps * Math.hypot(b[0] - a[0], b[2] - a[2]); })) return p[0] * x + p[1] * z + p[2];
  }
  return null;
}
// a line with the points left out that lie within tol of it
function simpler(P, tol) {
  if (P.length < 3) return P;
  const [a, b] = [P[0], P[P.length - 1]], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
  let k = 0, m = 0;
  for (let i = 1; i < P.length - 1; i++) { const d = l > 1e-6 ? Math.abs(cross(dx, dz, P[i][0] - a[0], P[i][1] - a[1])) / l : Math.hypot(P[i][0] - a[0], P[i][1] - a[1]); if (d > m) { m = d; k = i; } }
  return m <= tol ? [a, b] : [...simpler(P.slice(0, k + 1), tol).slice(0, -1), ...simpler(P.slice(k), tol)];
}
const ringArea = (L) => { let A = 0; for (let i = 0; i < L.length; i++) { const a = L[i], b = L[(i + 1) % L.length]; A += cross(a[0], a[1], b[0], b[1]); } return A / 2; };
// the openings over the carriageways: levels(x, z) → their heights there; under: a Map (or Set) by the 1 m cells ('i * 65536 + j')
// with a building over them
export function roadOpenings(levels, under, clear) {
  const near = new Set(), memo = new Map(), K = (i, j) => i * 1e5 + j;
  const at = (i, j) => { const k = K(i, j); let v = memo.get(k); if (v === undefined) memo.set(k, (v = levels(i * STEP, j * STEP))); return v; };
  for (const c of under.keys()) { // (the grid's points round every road under a building)
    const i = Math.round(c / 65536), j = c - i * 65536; if (!levels(i + 0.5, j + 0.5).length) continue;
    for (let a = -12; a <= 14; a++) for (let b = -12; b <= 14; b++) near.add(K(i * 2 + a, j * 2 + b));
  }
  const out = [], seen = new Map(); // (which of a point's heights has been taken)
  const pick = (i, j, y, d) => { let b = null; for (const h of at(i, j)) if (Math.abs(h - y) < d && (b == null || Math.abs(h - y) < Math.abs(b - y))) b = h; return b; };
  for (const k0 of near) {
    const i0 = Math.round(k0 / 1e5), j0 = k0 - i0 * 1e5;
    for (const y0 of at(i0, j0)) {
      if (seen.get(k0)?.some((h) => Math.abs(h - y0) < 0.8)) continue;
      const node = new Map(), q = [[i0, j0, y0]]; node.set(k0, y0);
      while (q.length) {
        const [i, j, y] = q.pop();
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = K(i + a, j + b); if (node.has(k) || !near.has(k)) continue; const h = pick(i + a, j + b, y, 0.5); if (h != null) { node.set(k, h); q.push([i + a, j + b, h]); } }
      }
      for (const [k, y] of node) { const s = seen.get(k); if (s) s.push(y); else seen.set(k, [y]); }
      if (node.size < 12) continue;
      // how much of the disc round each point is road: even along a ragged edge
      const F = new Map();
      for (const [k, y] of node) { const i = Math.round(k / 1e5), j = k - i * 1e5; let n = 0, m = 0; for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) { if (a * a + b * b > R * R + 1) continue; m++; if (pick(i + a, j + b, y, 1) != null) n++; } F.set(k, n / m); }
      const f = (i, j) => F.get(K(i, j)) ?? 0, seg = new Map(), key = (p) => `${p[0].toFixed(3)},${p[1].toFixed(3)}`;
      const cells = new Set(); for (const k of node.keys()) { const i = Math.round(k / 1e5), j = k - i * 1e5; for (const [a, b] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) cells.add(K(i + a, j + b)); }
      for (const k of cells) {
        const i = Math.round(k / 1e5), j = k - i * 1e5, V = [f(i, j), f(i + 1, j), f(i + 1, j + 1), f(i, j + 1)], C = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
        const cut = []; // (its edges crossed: in → out, out → in)
        for (let e = 0; e < 4; e++) { const n = (e + 1) % 4, u = V[e] >= IN, w = V[n] >= IN; if (u !== w) { const s = Math.min(0.98, Math.max(0.02, (IN - V[e]) / (V[n] - V[e]))); cut.push([u, [(C[e][0] + (C[n][0] - C[e][0]) * s) * STEP, (C[e][1] + (C[n][1] - C[e][1]) * s) * STEP]]); } }
        for (let e = 0; e < cut.length; e++) if (cut[e][0]) { const b = cut[(e + 1) % cut.length]; seg.set(key(cut[e][1]), [cut[e][1], b[1]]); } // (the inside on its left)
      }
      const loops = [];
      while (seg.size) { const [k1, s] = seg.entries().next().value, L = []; let k = k1, c = s; while (c) { seg.delete(k); L.push(c[0]); k = key(c[1]); c = seg.get(k); } if (L.length > 6) loops.push(L); }
      const even = loops.map((L) => {
        let far = 0, d = 0; L.forEach((p, i) => { const e = Math.hypot(p[0] - L[0][0], p[1] - L[0][1]); if (e > d) { d = e; far = i; } });
        let far0 = 0; d = 0; L.forEach((p, i) => { const e = Math.hypot(p[0] - L[far][0], p[1] - L[far][1]); if (e > d) { d = e; far0 = i; } });
        const T = [...L.slice(far0), ...L.slice(0, far0)], m = (far - far0 + L.length) % L.length;
        return [...simpler(T.slice(0, m + 1), 0.22).slice(0, -1), ...simpler([...T.slice(m), T[0]], 0.22).slice(0, -1)];
      }).filter((L) => L.length > 2 && Math.abs(ringArea(L)) > 2);
      const outer = even.filter((L) => ringArea(L) > 0), holes = even.filter((L) => ringArea(L) < 0);
      const inside = (L, p) => { let c = false; for (let i = 0, j = L.length - 1; i < L.length; j = i++) if ((L[i][1] > p[1]) !== (L[j][1] > p[1]) && p[0] < ((L[j][0] - L[i][0]) * (p[1] - L[i][1])) / (L[j][1] - L[i][1]) + L[i][0]) c = !c; return c; };
      for (const L of outer) {
        const H = holes.filter((h) => inside(L, h[0])), all = [L, ...H], flat = all.flat();
        // its top: one even plane over the road, or where the road bends too much for that, over its own mean height near each corner
        const N = [...node].map(([k, y]) => { const i = Math.round(k / 1e5); return [i * STEP, (k - i * 1e5) * STEP, y]; }).filter((p) => inside(L, p));
        const mx = N.reduce((s, p) => s + p[0], 0) / N.length, mz = N.reduce((s, p) => s + p[1], 0) / N.length, my = N.reduce((s, p) => s + p[2], 0) / N.length;
        let xx = 0, xz = 0, zz = 0, xy = 0, zy = 0; for (const [x, z, y] of N) { const a = x - mx, b = z - mz; xx += a * a; xz += a * b; zz += b * b; xy += a * (y - my); zy += b * (y - my); }
        const D = xx * zz - xz * xz || 1, gx = (xy * zz - zy * xz) / D, gz = (zy * xx - xy * xz) / D, plane = (x, z) => my + gx * (x - mx) + gz * (z - mz);
        const off = N.reduce((m, [x, z, y]) => Math.max(m, y - plane(x, z)), 0);
        const lift = off < 0.5 ? off * 0.6 : 0, top = off < 0.5 ? (x, z) => plane(x, z) + lift : (x, z) => { let w = 0, s = 0; for (const p of N) { const d = Math.hypot(p[0] - x, p[1] - z), g = Math.exp(-(d * d) / 18); w += g; s += g * p[2]; } return w > 1e-9 ? s / w : plane(x, z); };
        let pts = flat.map(([x, z]) => [x, top(x, z) + clear, z]), idx;
        const starts = []; let n = 0; for (const h of all) { if (n) starts.push(n); n += h.length; }
        idx = earcut(flat.flat(), starts);
        let tris = []; for (let t = 0; t < idx.length; t += 3) tris.push([pts[idx[t]], pts[idx[t + 1]], pts[idx[t + 2]]]);
        if (off >= 0.5) for (let pass = 0; pass < 10; pass++) { // (then in pieces small enough to follow it)
          let again = false;
          tris = tris.flatMap((t) => { const e = [0, 1, 2].map((k) => [Math.hypot(t[k][0] - t[(k + 1) % 3][0], t[k][2] - t[(k + 1) % 3][2]), k]).sort((a, b) => b[0] - a[0])[0]; if (e[0] < 7) return [t]; again = true; const a = t[e[1]], b = t[(e[1] + 1) % 3], c = t[(e[1] + 2) % 3], x = (a[0] + b[0]) / 2, z = (a[2] + b[2]) / 2, m = [x, top(x, z) + clear, z]; return [[a, m, c], [m, b, c]]; });
          if (!again) break;
        }
        out.push(Object.assign(region(out.length, 'road', clear, all, tris), { bend: +off.toFixed(2), n: N.length }));
      }
    }
  }
  return out;
}
// an opening along a strip: rows [x, z, y, x2, z2, y2] of its two edges
export function stripOpening(rows, kind, clear) {
  const loop = [...rows.map((r) => [r[0], r[1]]), ...rows.map((r) => [r[3], r[4]]).reverse()], tris = [];
  for (let i = 0; i + 1 < rows.length; i++) { const [a, b, c, d] = [[rows[i], 0], [rows[i], 3], [rows[i + 1], 0], [rows[i + 1], 3]].map(([r, o]) => [r[o], r[o + 2] + clear, r[o + 1]]); tris.push([a, b, c], [b, d, c]); }
  return region(0, kind, clear, [ringArea(loop) < 0 ? loop.reverse() : loop], tris);
}

// ---------------------------------------------------------------- taking them out of a building
// a corner is all its numbers in a row, position first; a face { v: [three corners], tag: null (the building's own) or [region, 'wall' | 'ceil'] }
const val = (p, v) => p[0] * v[0] + p[1] * v[1] + p[2] * v[2] + p[3];
function split(poly, p) {
  const d = poly.map((v) => val(p, v)), eps = 1e-4;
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
const sidesOf = (t) => [0, 1, 2].map((k) => { const a = t[k], b = t[(k + 1) % 3], l = Math.hypot(b[0] - a[0], b[2] - a[2]), nx = -(b[2] - a[2]) / l, nz = (b[0] - a[0]) / l; return [nx, 0, nz, -(nx * a[0] + nz * a[2])]; });
const upOf = ([a, b, c]) => (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]); // (twice its area in plan; over 0: it faces up)
const slope = ([a, b, c]) => { const u = [0, 1, 2].map((e) => b[e] - a[e]), w = [0, 1, 2].map((e) => c[e] - a[e]); return Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]); };
const fan = (poly) => { const out = []; for (let k = 1; k + 1 < poly.length; k++) out.push([poly[0], poly[k], poly[k + 1]]); return out; };

// where an upright line through (x, z) passes the building's faces: [height, 1 up-facing | -1 down], highest first
function plumb(flat, x, z) {
  const out = [];
  for (const { v: [a, b, c], up, x0, x1, z0, z1 } of flat) {
    if (x < x0 || x > x1 || z < z0 || z > z1) continue;
    const D = cross(b[0] - a[0], b[2] - a[2], c[0] - a[0], c[2] - a[2]), u = cross(x - a[0], z - a[2], c[0] - a[0], c[2] - a[2]) / D, w = cross(b[0] - a[0], b[2] - a[2], x - a[0], z - a[2]) / D;
    if (u < 0 || w < 0 || u + w > 1) continue;
    out.push([a[1] + u * (b[1] - a[1]) + w * (c[1] - a[1]), up]);
  }
  return out.sort((p, q) => q[0] - p[0]);
}
// → the stretches of it that are solid: [bottom, top], highest first
function solid(flat, x, z) {
  const S = [], Y = plumb(flat, x, z); let n = 0, top = 0;
  for (const [y, s] of Y) { if (s > 0) { if (n === 0) top = y; n++; } else if (n > 0) { n--; if (n === 0 && top - y > 0.02) S.push([y, top]); } }
  if (n > 0) S.push([-1e3, top]); // (a floor left out of the survey)
  return S;
}
const boxed = (v) => ({ v, x0: Math.min(v[0][0], v[1][0], v[2][0]), x1: Math.max(v[0][0], v[1][0], v[2][0]), z0: Math.min(v[0][2], v[1][2], v[2][2]), z1: Math.max(v[0][2], v[1][2], v[2][2]) });

// faces less the opening G → the faces left, with its sides and ceiling, or null where it doesn't reach them
export function bore(faces, G) {
  const wide = faces.map(({ v }) => boxed(v)), over = (b, q, e = 0.01) => b.x0 < q.x1 + e && b.x1 > q.x0 - e && b.z0 < q.z1 + e && b.z1 > q.z0 - e;
  if (!wide.some((b) => over(b, G))) return null;
  const size = faces[0].v[0].length, blank = (x, y, z, n) => [x, y, z, ...n, ...new Array(size - 6).fill(0)];
  const planes = G.tris.map(({ t, p }) => [...sidesOf(t), [p[0], -1, p[1], p[2]]]);
  const out = []; let hit = 0;
  faces.forEach((F, i) => {
    const b = wide[i]; if (!over(b, G)) { out.push(F); return; }
    let parts = [F.v], cut = false;
    G.tris.forEach((q, k) => {
      if (!over(b, q)) return;
      const next = [];
      for (const poly of parts) {
        let c = poly; const o = [];
        for (const p of planes[k]) { const [a, z] = split(c, p); if (z) o.push(z); c = a; if (!c) break; }
        if (c) { cut = true; next.push(...o); } else next.push(poly);
      }
      parts = next;
    });
    if (!cut) { out.push(F); return; }
    hit++; if (F.q) F.q.cut = true; // (another opening's side: no longer whole)
    for (const p of parts) for (const v of fan(p)) out.push({ v, tag: F.tag });
  });
  if (!hit) return null;
  const flat = faces.map(({ v }) => ({ ...boxed(v), up: Math.sign(upOf(v)), a: Math.abs(upOf(v)) })).filter((f) => f.a > 1e-4 && f.a > slope(f.v) * 0.02); // (a wall a hair off upright is no floor)
  // (a front that only stands a hand's breadth over the kerb line is cut back like any other, the road comes first, but is
  // marked: it is a ground floor set back under the one over it, not a tunnel's side)
  let slim = false;
  if (G.kind === 'road') {
    const x0 = Math.max(G.x0, Math.min(...wide.map((b) => b.x0))), x1 = Math.min(G.x1, Math.max(...wide.map((b) => b.x1))), z0 = Math.max(G.z0, Math.min(...wide.map((b) => b.z0))), z1 = Math.min(G.z1, Math.max(...wide.map((b) => b.z1)));
    const at = new Set(), D = 0.25; for (let i = Math.floor(x0 / D); i <= x1 / D; i++) for (let j = Math.floor(z0 / D); j <= z1 / D; j++) { const t = topAt(G, i * D, j * D); if (t != null && solid(flat, i * D, j * D).some(([lo, hi]) => lo < t && hi > t - G.clear + 0.5)) at.add(i * 1e5 + j); }
    let deep = false; for (const k of at) { let all = true; for (let a = -2; a <= 2 && all; a++) for (let b = -2; b <= 2 && all; b++) if (!at.has(k + a * 1e5 + b)) all = false; if (all) { deep = true; break; } } // (somewhere a square over a metre across)
    slim = !deep;
  }
  // the ceiling: the opening's top wherever the building is solid at that height. It is cut in plan along the outlines of
  // the building's floors and roofs, so that within a piece it is all one or the other
  {
    const pt = (p) => `${Math.round(p[0] * 200)},${Math.round(p[2] * 200)},${Math.round(p[1] * 20)}`, edges = new Map();
    for (const f of flat) if (over(f, G)) for (let e = 0; e < 3; e++) {
      const [p, q] = f.up > 0 ? [f.v[e], f.v[(e + 1) % 3]] : [f.v[(e + 1) % 3], f.v[e]], k = pt(p) + ':' + pt(q), back = pt(q) + ':' + pt(p);
      if (pt(p) === pt(q)) continue;
      const u = f.up + '|'; if (edges.get(u + back)?.n) { edges.get(u + back).n--; continue; } // (a seam within one floor)
      const o = edges.get(u + k); if (o) o.n++; else edges.set(u + k, { n: 1, p, q });
    }
    const E = [...edges.values()].filter((e) => e.n);
    G.tris.forEach((q) => {
      let cells = [q.t];
      for (const { p, q: r } of E) {
        if (Math.max(p[0], r[0]) < q.x0 || Math.min(p[0], r[0]) > q.x1 || Math.max(p[2], r[2]) < q.z0 || Math.min(p[2], r[2]) > q.z1) continue;
        const l = Math.hypot(r[0] - p[0], r[2] - p[2]), nx = -(r[2] - p[2]) / l, nz = (r[0] - p[0]) / l, line = [nx, 0, nz, -(nx * p[0] + nz * p[2])];
        cells = cells.flatMap((c) => {
          // (how much of the edge lies in this piece?)
          let t0 = 0, t1 = 1; const w = Math.sign(c.reduce((s, a, i) => { const b = c[(i + 1) % c.length]; return s + cross(a[0], a[2], b[0], b[2]); }, 0)) || 1;
          for (let i = 0; i < c.length && t0 < t1; i++) { const a = c[i], b = c[(i + 1) % c.length], m = Math.hypot(b[0] - a[0], b[2] - a[2]); if (m < 1e-6) continue; const d = (v) => (w * cross(b[0] - a[0], b[2] - a[2], v[0] - a[0], v[2] - a[2])) / m, d0 = d(p), d1 = d(r); if (d0 < 1e-3 && d1 < 1e-3) { t1 = -1; break; } if (d0 < 0) t0 = Math.max(t0, d0 / (d0 - d1)); else if (d1 < 0) t1 = Math.min(t1, d0 / (d0 - d1)); }
          return (t1 - t0) * l < 0.01 ? [c] : split(c, line).filter(Boolean);
        });
      }
      for (const c of cells) {
        let A = 0; for (let k = 1; k + 1 < c.length; k++) A += Math.abs(upOf([c[0], c[k], c[k + 1]])); if (A < 2e-3) continue;
        const x = c.reduce((s, p) => s + p[0], 0) / c.length, z = c.reduce((s, p) => s + p[2], 0) / c.length;
        let n = 0; // (three looks, two to agree: its middle can lie right on a seam of the roof)
        for (let k = 0; k < 3; k++) { const o = c[Math.floor((k * c.length) / 3)], f = 0.07 + k * 0.05, X = x + (o[0] - x) * f, Z = z + (o[2] - z) * f, y = q.p[0] * X + q.p[1] * Z + q.p[2]; if (solid(flat, X, Z).some(([lo, hi]) => lo < y + 0.01 && hi > y + 0.05)) n++; }
        if (n < 2) continue;
        for (const v of fan(c.map((p) => blank(p[0], q.p[0] * p[0] + q.p[1] * p[2] + q.p[2], p[2], [0, -1, 0])))) if (Math.abs(upOf(v)) > 1e-4) out.push({ v: upOf(v) > 0 ? [v[0], v[2], v[1]] : v, tag: [G.id, 'ceil'] });
      }
    });
  }
  // its sides: along each edge of it, from one of the building's walls to the next
  G.loops.forEach((L, li) => L.forEach((a, i) => {
    const b = L[(i + 1) % L.length], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); if (l < 0.02) return;
    const nx = -dz / l, nz = dx / l, T = [0, 1], E = { x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), z0: Math.min(a[1], b[1]), z1: Math.max(a[1], b[1]) }; // (n: into the opening, on the edge's left)
    const O = [a[0] - nx * 0.03, a[1] - nz * 0.03];
    for (const { v, x0, x1, z0, z1 } of wide) {
      if (!over({ x0, x1, z0, z1 }, E, 0.05)) continue;
      for (let e = 0; e < 3; e++) { const p = v[e], q = v[(e + 1) % 3], ex = q[0] - p[0], ez = q[2] - p[2], D = cross(dx, dz, ex, ez); if (Math.abs(D) < 1e-9) continue; const t = cross(p[0] - O[0], p[2] - O[1], ex, ez) / D, u = cross(p[0] - O[0], p[2] - O[1], dx, dz) / D; if (t > 0 && t < 1 && u >= -1e-6 && u <= 1 + 1e-6) T.push(t); }
    }
    // (and where its top bends)
    if (G.bend >= 0.5) for (let t = 2 / l; t < 1; t += 2 / l) T.push(t);
    T.sort((p, q) => p - q);
    const U = T.filter((t, k) => !k || t - T[k - 1] > 0.01 / l); U[U.length - 1] = 1;
    for (let k = 0; k + 1 < U.length; k++) {
      const [t0, t1] = [U[k], U[k + 1]], e = Math.min(0.02 / l, (t1 - t0) / 4), at = (t) => [O[0] + dx * t, O[1] + dz * t], top = (t) => { const x = a[0] + dx * t + nx * 0.01, z = a[1] + dz * t + nz * 0.01; return topAt(G, x, z, 0.02) ?? topAt(G, x + nx * 0.05, z + nz * 0.05, 0.1); };
      const [A, B] = [t0 + e, t1 - e].map((t) => solid(flat, ...at(t))), c0 = top(t0 + e), c1 = top(t1 - e); if (c0 == null || c1 == null) continue;
      const sA = A.filter(([lo]) => lo < c0 - 0.05), sB = B.filter(([lo]) => lo < c1 - 0.05), M = solid(flat, ...at((t0 + t1) / 2)).filter(([lo]) => lo < (c0 + c1) / 2 - 0.05);
      for (let m = 0; m < Math.max(sA.length, sB.length, M.length); m++) {
        const p = sA[m] || M[m], q = sB[m] || M[m]; if (!p && !q) continue;
        const [u, w] = [p || q, q || p], g0 = c0 - G.clear, g1 = c1 - G.clear, h0 = Math.min(u[1], c0), h1 = Math.min(w[1], c1), down = (lo, g) => (lo < g + 3 ? Math.min(g - 0.6, Math.max(lo, g - 12)) : lo), l0 = down(u[0], g0), l1 = down(w[0], g1);
        if (h0 - l0 < 0.05 && h1 - l1 < 0.05) continue;
        const n = [nx, 0, nz], q0 = { loop: li, edge: i, t: [t0, t1], lo: [l0, l1], hi: [Math.max(h0, l0), Math.max(h1, l1)], a, b }, P = (t, y) => blank(a[0] + dx * t, y, a[1] + dz * t, n), Q = [P(t0, l0), P(t1, l1), P(t1, Math.max(h1, l1)), P(t0, Math.max(h0, l0))];
        for (const v of fan(Q)) { const [r, s, y] = v, ux = s[0] - r[0], uy = s[1] - r[1], uz = s[2] - r[2], vx = y[0] - r[0], vy = y[1] - r[1], vz = y[2] - r[2]; if ((uy * vz - uz * vy) * nx + (ux * vy - uy * vx) * nz < 0) v.reverse(); out.push({ v, tag: [G.id, 'wall'], q: q0 }); }
      }
    }
  }));
  if (slim) for (const f of out) if (f.tag?.[0] === G.id) f.tag[2] = 1;
  return out;
}

// ---------------------------------------------------------------- a whole zone's
// every opening, and what taking them out of the buildings has left to be lined
export class Bores {
  constructor(regions) { this.G = regions.map((g, id) => Object.assign(g, { id })); this.walls = []; this.rest = []; this.ceil = []; this.of = []; this.used = new Set(); }
  // a building, its name: { P, N, tri, C } (C: five numbers a corner) → the same with the openings out of it, or null
  building(P, N, tri, C, name) {
    let F = [], was = null;
    for (let t = 0; t < tri.length; t += 3) F.push({ v: [0, 1, 2].map((e) => { const v = tri[t + e]; return [P[v * 3], P[v * 3 + 1], P[v * 3 + 2], N[v * 3], N[v * 3 + 1], N[v * 3 + 2], ...C.slice(v * 5, v * 5 + 5)]; }), tag: null });
    for (const g of this.G) { const r = bore(F, g); if (r) { F = r; (was ||= []).push(g.id); this.used.add(g.id); } }
    if (!was) return null;
    // (it stood wholly in the road or on the railway: what is left is a roof in the air, and it goes)
    let lo = Infinity, foot = false, all = 0, off = 0;
    for (const v of tri) lo = Math.min(lo, P[v * 3 + 1]);
    for (const { v, tag } of F) if (!tag && v.some((c) => c[1] < lo + 1)) foot = true;
    for (let t = 0; t < tri.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map((e) => tri[t + e] * 3), A = cross(P[b] - P[a], P[b + 2] - P[a + 2], P[c] - P[a], P[c + 2] - P[a + 2]); if (A > -0.01) continue; // (its faces that look up: by plan)
      const n = Math.min(24, Math.ceil(Math.sqrt(-A)));
      for (let i = 0; i < n; i++) for (let j = 0; i + j < n; j++) { const u = (i + 1 / 3) / n, w = (j + 1 / 3) / n, x = P[a] + (P[b] - P[a]) * u + (P[c] - P[a]) * w, z = P[a + 2] + (P[b + 2] - P[a + 2]) * u + (P[c + 2] - P[a + 2]) * w, m = -A / (n * n); all += m; if (!was.some((g) => topAt(this.G[g], x, z) != null)) off += m; }
    }
    if (!foot && off < all * 0.1) { console.log('left out, wholly in the road or on the railway:', name); return { P: [], N: [], tri: [], C: [], by: was }; }
    const of = this.of.push(name) - 1, out = { P: [], N: [], tri: [], C: [], by: was }, seen = new Map();
    for (const { v, tag, q } of F) {
      if (!tag) { for (const c of v) { const k = c.join(); let i = seen.get(k); if (i == null) { seen.set(k, (i = out.P.length / 3)); out.P.push(c[0], c[1], c[2]); out.N.push(c[3], c[4], c[5]); out.C.push(...c.slice(6)); } out.tri.push(i); } continue; }
      if (tag[1] === 'ceil') this.ceil.push([tag[0], ...v.flatMap((c) => c.slice(0, 3)), of, tag[2] || 0]);
      else if (!q || q.cut) this.rest.push([tag[0], ...v.flatMap((c) => c.slice(0, 3)), of]); // (what another opening left of a side)
      else if (!q.out) { // (two faces to a stretch: once)
        q.out = true;
        const L = this.G[tag[0]].loops[q.loop], l = Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1]), at = (t) => [q.a[0] + (q.b[0] - q.a[0]) * t, q.a[1] + (q.b[1] - q.a[1]) * t];
        let s = 0; for (let i = 0; i < q.edge; i++) s += Math.hypot(L[i + 1][0] - L[i][0], L[i + 1][1] - L[i][1]);
        const [A, B] = q.t.map(at), top = (p) => topAt(this.G[tag[0]], p[0], p[1], 0.05) ?? q.hi[0];
        this.walls.push([tag[0], ...A, ...B, q.lo[0], q.lo[1], q.hi[0], q.hi[1], top(A) - this.G[tag[0]].clear, top(B) - this.G[tag[0]].clear, s + l * q.t[0], of, tag[2] || 0]);
      }
    }
    return out;
  }
  // is (x, y, z) in one of the openings?
  inside(x, y, z, by = 0) { return this.G.some((g) => this.used.has(g.id) && x > g.x0 && x < g.x1 && z > g.z0 && z < g.z1 && [[0, 0], [by, 0], [-by, 0], [0, by], [0, -by]].every(([a, b]) => { const t = topAt(g, x + a, z + b); return t != null && y < t; })); }
  // the 1 m squares they take up, [i, j, top], for the colliders: a little over their edges, where the lining stops you
  cells(kind) {
    const out = new Map();
    for (const g of this.G) if (kind(g.kind) && this.used.has(g.id)) for (let i = Math.floor(g.x0) - 1; i <= g.x1 + 1; i++) for (let j = Math.floor(g.z0) - 1; j <= g.z1 + 1; j++) {
      let y = null;
      for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) { const t = topAt(g, i + 0.5 + a, j + 0.5 + b); if (t != null && (y == null || t > y)) y = t; }
      if (y != null) { const k = i + ',' + j, o = out.get(k); if (o == null || y > o[2]) out.set(k, [i, j, Math.round(y * 10) / 10]); }
    }
    return [...out.values()];
  }
  // where a ceiling ends at the open air, over the way in: [region, x, z, x2, z2, y, y2, outwards x, z]
  mouths() {
    const out = [], by = new Map();
    for (const c of this.ceil) { let a = by.get(c[0]); if (!a) by.set(c[0], (a = [])); a.push({ x0: Math.min(c[1], c[4], c[7]), x1: Math.max(c[1], c[4], c[7]), z0: Math.min(c[3], c[6], c[9]), z1: Math.max(c[3], c[6], c[9]), c }); }
    const on = (L, x, z) => L.some(({ x0, x1, z0, z1, c }) => { if (x < x0 || x > x1 || z < z0 || z > z1) return false; const s = [0, 1, 2].map((k) => { const a = 1 + k * 3, b = 1 + ((k + 1) % 3) * 3; return cross(c[b] - c[a], c[b + 2] - c[a + 2], x - c[a], z - c[a + 2]); }); return s.every((v) => v >= -1e-3) || s.every((v) => v <= 1e-3); });
    const all = [...by.values()].flat();
    for (const [id, L] of by) {
      const g = this.G[id], lines = new Map(); // (by the line they lie on, their stretches joined)
      for (const { c } of L) if (!c[11]) for (let k = 0; k < 3; k++) { // (a set-back front has none)
        const a = [c[1 + k * 3], c[2 + k * 3], c[3 + k * 3]], m = (k + 1) % 3, b = [c[1 + m * 3], c[2 + m * 3], c[3 + m * 3]], o = (k + 2) % 3, l = Math.hypot(b[0] - a[0], b[2] - a[2]); if (l < 0.05) continue;
        let nx = -(b[2] - a[2]) / l, nz = (b[0] - a[0]) / l; if (nx * (c[1 + o * 3] - a[0]) + nz * (c[3 + o * 3] - a[2]) > 0) { nx = -nx; nz = -nz; }
        const n = Math.max(1, Math.round(l / 0.5));
        for (let e = 0; e < n; e++) {
          const t = (e + 0.5) / n, x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t;
          if (on(all, x + nx * 0.06, z + nz * 0.06) || topAt(g, x + nx * 0.12, z + nz * 0.12) == null || !on(all, x - nx * 1.2, z - nz * 1.2)) continue; // (nor where a wall stands right behind it)
          const tx = -nz, tz = nx, s = [e / n, (e + 1) / n].map((q) => [a[0] + (b[0] - a[0]) * q, a[2] + (b[2] - a[2]) * q, a[1] + (b[1] - a[1]) * q]).map(([x, z, y]) => [x * tx + z * tz, y]).sort((p, q) => p[0] - q[0]);
          const ang = Math.round(Math.atan2(nz, nx) * 30), d = x * nx + z * nz, key = ang + ',' + Math.round(d * 5); let w = lines.get(key); if (!w) lines.set(key, (w = { nx, nz, d, S: [] })); w.S.push(s);
        }
      }
      for (const { nx, nz, d, S } of lines.values()) {
        S.sort((p, q) => p[0][0] - q[0][0]); let cur = null;
        const put = () => { if (cur && cur[1][0] - cur[0][0] > 0.6) { const [[s0, y0], [s1, y1]] = cur, P = (s) => [nx * d - nz * s, nz * d + nx * s]; out.push([id, ...P(s0), ...P(s1), y0, y1, nx, nz]); } };
        for (const s of S) { if (cur && s[0][0] < cur[1][0] + 0.3) { if (s[1][0] > cur[1][0]) cur[1] = s[1]; } else { put(); cur = [s[0], s[1]]; } } put();
      }
    }
    return out;
  }
  // what src/render/osm/passages.js builds from
  json() {
    const r = (a) => a.map((v) => Math.round(v * 100) / 100);
    return { regions: this.G.map((g) => ({ kind: g.kind, clear: g.clear })), of: this.of, walls: this.walls.map(r), rest: this.rest.map(r), ceil: this.ceil.map(r), mouths: this.mouths().map(r) };
  }
}
