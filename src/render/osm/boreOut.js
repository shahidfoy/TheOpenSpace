import * as THREE from 'three';
import { boxes, split } from './hallCut.js';

// A TUNNEL'S OWN ROOM. A railway tunnel close under a hill or a tall building's cellars had their walls, the plants on
// them and the bed of the ground standing across its track: what of a shape lies inside the tunnel is taken out of it,
// exactly. The tunnel's own walls, just outside this, close the hole.
// geo: with an index; halls: hallCut.hall()s along the tunnels, in the shape's own metres → how many triangles were cut
export function boreOut(geo, halls) {
  const P = geo.attributes.position.array, B = boxes(halls.filter((H) => H.P.length > 1));
  if (!B.length) return 0;
  const names = Object.keys(geo.attributes), at = names.map((n) => geo.attributes[n]), I = geo.index.array, G = 24, grid = new Map();
  for (const b of B) for (let i = Math.floor(b.x0 / G); i <= Math.floor(b.x1 / G); i++) for (let j = Math.floor(b.z0 / G); j <= Math.floor(b.z1 / G); j++) { const k = i * 65536 + j, l = grid.get(k); if (l) l.push(b); else grid.set(k, [b]); }
  const groups = geo.groups.length ? geo.groups : [{ start: 0, count: I.length, materialIndex: 0, all: true }], index = [], more = at.map(() => []), made = [], first = P.length / 3;
  let n = 0, cut = 0;
  const corner = (v) => at.flatMap((a) => Array.from(a.array.subarray(v * a.itemSize, (v + 1) * a.itemSize)));
  // (the position first, as split() wants it)
  if (names[0] !== 'position') throw new Error('position first');
  for (const g of groups) {
    const start = index.length;
    for (let t = g.start; t < g.start + g.count; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      const x0 = Math.min(P[a], P[b], P[c]), x1 = Math.max(P[a], P[b], P[c]), y0 = Math.min(P[a + 1], P[b + 1], P[c + 1]), y1 = Math.max(P[a + 1], P[b + 1], P[c + 1]), z0 = Math.min(P[a + 2], P[b + 2], P[c + 2]), z1 = Math.max(P[a + 2], P[b + 2], P[c + 2]);
      let near = null;
      for (let i = Math.floor(x0 / G); i <= Math.floor(x1 / G); i++) for (let j = Math.floor(z0 / G); j <= Math.floor(z1 / G); j++) for (const q of grid.get(i * 65536 + j) || []) if (q.x0 < x1 && q.x1 > x0 && q.y0 < y1 && q.y1 > y0 && q.z0 < z1 && q.z1 > z0) (near ||= new Set()).add(q);
      if (!near) { index.push(I[t], I[t + 1], I[t + 2]); continue; }
      let left = [[corner(I[t]), corner(I[t + 1]), corner(I[t + 2])]], hit = false;
      for (const q of near) {
        const next = [];
        for (const poly of left) {
          let rest = poly; const out = [];
          for (const p of [...q.side, q.floor, q.top]) { const [i, o] = split(rest, p); if (o) out.push(o); rest = i; if (!rest) break; }
          if (rest) { hit = true; next.push(...out); } else next.push(poly);
        }
        left = next;
      }
      if (!hit) { index.push(I[t], I[t + 1], I[t + 2]); continue; }
      cut++;
      for (const poly of left) { const s = first + n; for (const v of poly) { made.push(v); n++; } for (let k = 1; k + 1 < poly.length; k++) index.push(s, s + k, s + k + 1); }
    }
    g.start = start; g.count = index.length - start;
  }
  if (!cut) return 0;
  let o = 0;
  at.forEach((a, k) => { for (const v of made) for (let e = 0; e < a.itemSize; e++) more[k].push(a.array instanceof Float32Array ? v[o + e] : Math.round(v[o + e])); o += a.itemSize; });
  at.forEach((a, k) => { const A = new a.array.constructor(a.array.length + more[k].length); A.set(a.array); A.set(more[k], a.array.length); geo.setAttribute(names[k], new THREE.BufferAttribute(A, a.itemSize, a.normalized)); });
  geo.setIndex(new THREE.BufferAttribute(Uint32Array.from(index), 1));
  return cut;
}
