// PLAN GEOMETRY for the JR station (points [x, z]): plain functions, no drawing. Convex pieces are what everything is made of.
export function inside(x, z, R) { let c = false; for (let i = 0, j = R.length - 1; i < R.length; j = i++) if ((R[i][1] > z) !== (R[j][1] > z) && x < ((R[j][0] - R[i][0]) * (z - R[i][1])) / (R[j][1] - R[i][1]) + R[i][0]) c = !c; return c; }
export const area = (R) => { let a = 0; for (let i = 0, j = R.length - 1; i < R.length; j = i++) a += R[j][0] * R[i][1] - R[i][0] * R[j][1]; return a / 2; };
// a convex piece turned so that its inside is on one known side of each of its edges
export const facing = (R) => (area(R) < 0 ? R.slice().reverse() : R);
export const boxOf = (R) => { let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity; for (const [x, z] of R) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, z); d = Math.max(d, z); } return [a, b, c, d]; };

// convex polygon P (any number of values to a corner, x and z at ix and iz; all of them follow the cut) split by the line
// through a and b: [the part on the inner side (where facing() has the inside), the part on the outer]
export function split(P, a, b, ix = 0, iz = 1) {
  const ex = b[0] - a[0], ez = b[1] - a[1], l = Math.hypot(ex, ez) || 1, side = P.map((p) => (ex * (p[iz] - a[1]) - ez * (p[ix] - a[0])) / l), E = 1e-5;
  if (side.every((s) => s >= -E)) return [P, null]; if (side.every((s) => s <= E)) return [null, P];
  const I = [], O = [];
  for (let i = 0; i < P.length; i++) {
    const p = P[i], q = P[(i + 1) % P.length], s = side[i], t = side[(i + 1) % P.length];
    if (s >= -E) I.push(p); if (s <= E) O.push(p);
    if ((s > E && t < -E) || (s < -E && t > E)) { const f = s / (s - t), m = p.map((v, k) => v + (q[k] - v) * f); I.push(m); O.push(m); }
  }
  return [I.length > 2 ? I : null, O.length > 2 ? O : null];
}
// convex P with convex K (facing) cut out of it: what is left, in convex pieces
export function minus(P, K, ix = 0, iz = 1) {
  const out = []; let left = P;
  for (let i = 0; i < K.length && left; i++) { const [a, b] = split(left, K[i], K[(i + 1) % K.length], ix, iz); if (b) out.push(b); left = a; }
  return left ? out : [P];
}
export function common(P, K, ix = 0, iz = 1) { let left = P; for (let i = 0; i < K.length && left; i++) left = split(left, K[i], K[(i + 1) % K.length], ix, iz)[0]; return left; }

// a ring in triangles (ears off one at a time: the rings here are short)
export function triangles(ring) {
  const R = facing(ring), I = R.map((_, i) => i), out = [], cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  for (let guard = 0; I.length > 2 && guard < 9999; guard++) {
    let cut = false;
    for (let k = 0; k < I.length; k++) {
      const a = R[I[(k + I.length - 1) % I.length]], b = R[I[k]], c = R[I[(k + 1) % I.length]], w = cross(a, b, c);
      if (w <= 1e-9) { if (Math.abs(w) <= 1e-9) { I.splice(k, 1); cut = true; break; } continue; }
      if (I.some((i) => { const p = R[i]; return p !== a && p !== b && p !== c && cross(a, b, p) >= 0 && cross(b, c, p) >= 0 && cross(c, a, p) >= 0; })) continue;
      out.push([a, b, c]); I.splice(k, 1); cut = true; break;
    }
    if (!cut) break;
  }
  return out;
}
