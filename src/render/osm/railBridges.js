import * as THREE from 'three';
import { Bin } from './overRoad.js';

// A RAILWAY'S BRIDGE OVER A STREET, as it stands over Yasukuni-dori north of Shinjuku (the Ogado) and over most streets of
// Japan's cities: steel plate girders down either side of the tracks, stiffened every couple of metres, on steel piers in
// the middle of a wide road and concrete abutments behind its pavements. The deck between them is the worker's.
const C = { green: [0.085, 0.17, 0.125], dark: [0.055, 0.115, 0.085], pier: [0.30, 0.30, 0.285], yellow: [0.62, 0.42, 0.03], black: [0.03, 0.03, 0.035] };
const UP = 0.95, DOWN = 1.15; // the girder over and under the rails (m)
const CAR = /^(motorway|trunk|primary|secondary|tertiary|minor|service|busway)$/;

// each railway bridge's spans over the tile's streets: [{ L, a, b (m along), roads: [{ s, w, L }] }]
function spans(lines) {
  const out = [], Q = 40, g = new Map();
  for (const L of lines) if (CAR.test(L.cls) && !L.bridge) for (let i = 0; i + 3 < L.pts.length; i += 2) {
    const P = L.pts;
    for (let p = Math.floor(Math.min(P[i], P[i + 2]) / Q); p <= Math.floor(Math.max(P[i], P[i + 2]) / Q); p++) for (let q = Math.floor(Math.min(P[i + 1], P[i + 3]) / Q); q <= Math.floor(Math.max(P[i + 1], P[i + 3]) / Q); q++) { const k = p + ',' + q, l = g.get(k); if (l) l.push([L, i]); else g.set(k, [[L, i]]); }
  }
  for (const L of lines) {
    if (!L.own || !L.bridge || !L.riseY) continue;
    const P = L.pts, X = []; let d = 0;
    for (let i = 0; i + 3 < P.length; i += 2) {
      const ex = P[i + 2] - P[i], ez = P[i + 3] - P[i + 1], l = Math.hypot(ex, ez), seen = new Set();
      for (let p = Math.floor(Math.min(P[i], P[i + 2]) / Q); p <= Math.floor(Math.max(P[i], P[i + 2]) / Q); p++) for (let q = Math.floor(Math.min(P[i + 1], P[i + 3]) / Q); q <= Math.floor(Math.max(P[i + 1], P[i + 3]) / Q); q++) for (const e of g.get(p + ',' + q) || []) {
        if (seen.has(e)) continue; seen.add(e);
        const [R, j] = e, fx = R.pts[j + 2] - R.pts[j], fz = R.pts[j + 3] - R.pts[j + 1], den = ex * fz - ez * fx, sin = Math.abs(den) / (l * Math.hypot(fx, fz) || 1);
        if (sin < 0.25) continue;
        const t = ((R.pts[j] - P[i]) * fz - (R.pts[j + 1] - P[i + 1]) * fx) / den, u = ((R.pts[j] - P[i]) * ez - (R.pts[j + 1] - P[i + 1]) * ex) / den;
        if (t >= 0 && t <= 1 && u >= 0 && u <= 1) X.push({ s: d + t * l, w: (R.hw + (R.sw || 0) + 1.5) / sin, L: R });
      }
      d += l;
    }
    X.sort((a, b) => a.s - b.s);
    let last = null;
    for (const x of X) { const a = Math.max(0, x.s - x.w), b = Math.min(d, x.s + x.w); if (last && a < last.b + 8) { last.b = Math.max(last.b, b); last.roads.push(x); } else out.push((last = { L, a, b, roads: [x] })); }
  }
  return out;
}

// lines: the tile's roads and railways as they were settled; ground(u, v) → a geometry for landmarks.plain, or null
export function railBridges(lines, ground, S) {
  const B = new Bin();
  for (const { L, a, b, roads } of spans(lines)) {
    const P = L.pts, m = P.length / 2, run = [0]; for (let i = 1; i < m; i++) run.push(run[i - 1] + Math.hypot(P[i * 2] - P[i * 2 - 2], P[i * 2 + 1] - P[i * 2 - 1]));
    const at = (s) => { // [x, z, height, along x, along z, the nearest point]
      let i = 1; while (i < m - 1 && run[i] < s) i++;
      const l = Math.max(1e-3, run[i] - run[i - 1]), t = Math.max(0, Math.min(1, (s - run[i - 1]) / l)), x = P[i * 2 - 2] + (P[i * 2] - P[i * 2 - 2]) * t, z = P[i * 2 - 1] + (P[i * 2 + 1] - P[i * 2 - 1]) * t;
      return [x, z, ground(x / S, z / S) + L.riseY[i - 1] + (L.riseY[i] - L.riseY[i - 1]) * t, (P[i * 2] - P[i * 2 - 2]) / l, (P[i * 2 + 1] - P[i * 2 - 1]) / l, t < 0.5 ? i - 1 : i];
    };
    const mid = at((a + b) / 2);
    if (mid[0] < 0 || mid[1] < 0 || mid[0] > S || mid[1] > S || mid[2] - ground(mid[0] / S, mid[1] / S) < 4) continue; // (the tile next door has it; or it lies too low for a girder)
    const n = Math.max(1, Math.round((b - a) / 2.4)), K = Array.from({ length: n + 1 }, (_, i) => at(a + ((b - a) * i) / n));
    const box = (q, r, o0, o1, lo, hi, col) => { // between two places along the track, from offset o0 to o1, lo and hi over the rails
      const c = (w, o) => [w[0] - w[4] * o, w[1] + w[3] * o], Q = [c(q, o0), c(q, o1), c(r, o1), c(r, o0)], y = [q[2], q[2], r[2], r[2]];
      B.prism(Q, (v) => y[Q.indexOf(v)] + lo, (v) => y[Q.indexOf(v)] + hi, col);
    };
    for (const sd of [1, -1]) {
      const open = (q) => L.wall?.[q[5] * 2 + (sd > 0 ? 0 : 1)] && !(L.gap?.[q[5] * 2 + (sd > 0 ? 0 : 1)] > 0), e = L.hw + 0.36;
      for (let i = 0; i < n; i++) {
        const q = K[i], r = K[i + 1]; if (!open(q) && !open(r)) continue;
        const s0 = Math.min(sd * e, sd * (e + 0.08)), s1 = Math.max(sd * e, sd * (e + 0.08)), f0 = Math.min(sd * (e - 0.1), sd * (e + 0.3)), f1 = Math.max(sd * (e - 0.1), sd * (e + 0.3));
        box(q, r, s0, s1, -DOWN, UP, C.green);
        box(q, r, f0, f1, UP, UP + 0.07, C.green); box(q, r, f0, f1, -DOWN - 0.07, -DOWN, C.dark);
        const h = 0.05 / Math.max(0.1, Math.hypot(r[0] - q[0], r[1] - q[1])), v = [q[0] + (r[0] - q[0]) * h * 2, q[1] + (r[1] - q[1]) * h * 2, q[2] + (r[2] - q[2]) * h * 2, q[3], q[4]];
        box(q, v, Math.min(sd * (e + 0.08), sd * (e + 0.27)), Math.max(sd * (e + 0.08), sd * (e + 0.27)), -DOWN, UP, C.dark);
      }
    }
    // a girder under either rail, from one abutment to the other
    for (const o of [0.72, -0.72]) for (let i = 0; i < n; i++) { box(K[i], K[i + 1], o - 0.05, o + 0.05, -DOWN + 0.05, -0.85, C.green); box(K[i], K[i + 1], o - 0.2, o + 0.2, -DOWN - 0.02, -DOWN + 0.05, C.dark); }
    // the piers in the middle of the road, between two carriageways that lie apart
    const W = roads.filter((r) => /^(trunk|primary|secondary)$/.test(r.L.cls));
    for (let i = 1; i < W.length; i++) {
      const gap = W[i].s - W[i].w + 1.5 - (W[i - 1].s + W[i - 1].w - 1.5); if (gap < 0.5 || gap > 14) continue;
      const q = at((W[i].s - W[i].w + W[i - 1].s + W[i - 1].w) / 2), foot = ground(q[0] / S, q[1] / S), r = 0.32;
      const ring = (R) => Array.from({ length: 10 }, (_, j) => [q[0] + Math.sin((j / 10) * Math.PI * 2) * R, q[1] + Math.cos((j / 10) * Math.PI * 2) * R]);
      B.prism(ring(r), foot - 0.3, q[2] - DOWN, C.green);
      for (let j = 0; j < 4; j++) B.prism(ring(r + 0.04), foot + 0.1 + j * 0.3, foot + 0.4 + j * 0.3, j % 2 ? C.black : C.yellow);
      B.prism(ring(r + 0.35), foot - 0.3, foot + 0.1, C.pier);
    }
  }
  return B.p.length ? B.geometry() : null;
}

const onLine = (D, x, z) => { const P = D.pts; for (let i = 0; i + 3 < P.length; i += 2) { const ex = P[i + 2] - P[i], ez = P[i + 3] - P[i + 1], u = Math.max(0, Math.min(1, ((x - P[i]) * ex + (z - P[i + 1]) * ez) / (ex * ex + ez * ez || 1))); if (Math.hypot(P[i] + ex * u - x, P[i + 1] + ez * u - z) < D.hw + 0.5) return true; } return false; };
// A STREET'S BRIDGE OVER A RAILWAY: between its parapets a kerbed pavement either side, and over the tracks the tall fence
// that stands on every such bridge in Japan (and most elsewhere): posts, rails, and close bars
export function streetBridges(lines, ground, S) {
  const B = new Bin(), K = { kerb: [0.36, 0.35, 0.33], walk: [0.27, 0.26, 0.255], post: [0.30, 0.34, 0.33], bar: [0.36, 0.41, 0.40] };
  const rails = lines.filter((L) => L.own);
  if (!rails.length) return null;
  for (const L of lines) {
    if (!L.bridge || !/^(primary|secondary|tertiary|minor)$/.test(L.cls)) continue;
    const P = L.pts, X = []; let d = 0;
    for (let i = 0; i + 3 < P.length; i += 2) {
      const ex = P[i + 2] - P[i], ez = P[i + 3] - P[i + 1], l = Math.hypot(ex, ez);
      for (const R of rails) if ((R.layer || 0) <= (L.layer || 1) && !(R.bridge && (R.layer || 1) >= (L.layer || 1))) for (let j = 0; j + 3 < R.pts.length; j += 2) {
        const Q = R.pts, fx = Q[j + 2] - Q[j], fz = Q[j + 3] - Q[j + 1], den = ex * fz - ez * fx; if (Math.abs(den) < 1e-6) continue;
        const t = ((Q[j] - P[i]) * fz - (Q[j + 1] - P[i + 1]) * fx) / den, u = ((Q[j] - P[i]) * ez - (Q[j + 1] - P[i + 1]) * ex) / den;
        if (t >= 0 && t <= 1 && u >= 0 && u <= 1) X.push(d + t * l);
      }
      d += l;
    }
    if (!X.length) continue;
    const a = Math.max(0, Math.min(...X) - 6), b = Math.min(d, Math.max(...X) + 6), m = P.length / 2, run = [0]; for (let i = 1; i < m; i++) run.push(run[i - 1] + Math.hypot(P[i * 2] - P[i * 2 - 2], P[i * 2 + 1] - P[i * 2 - 1]));
    const at = (s) => { let i = 1; while (i < m - 1 && run[i] < s) i++; const l = Math.max(1e-3, run[i] - run[i - 1]), t = Math.max(0, Math.min(1, (s - run[i - 1]) / l)), x = P[i * 2 - 2] + (P[i * 2] - P[i * 2 - 2]) * t, z = P[i * 2 - 1] + (P[i * 2 + 1] - P[i * 2 - 1]) * t, R = L.riseY; return [x, z, ground(x / S, z / S) + 0.12 + (R ? R[i - 1] + (R[i] - R[i - 1]) * t : 0), (P[i * 2] - P[i * 2 - 2]) / l, (P[i * 2 + 1] - P[i * 2 - 1]) / l, t < 0.5 ? i - 1 : i]; };
    const c = at((a + b) / 2); if (c[0] < 0 || c[1] < 0 || c[0] > S || c[1] > S) continue;
    const box = (q, r, o0, o1, lo, hi, col, top) => { const k = (w, o) => [w[0] - w[4] * o, w[1] + w[3] * o], Q = [k(q, o0), k(q, o1), k(r, o1), k(r, o0)], y = [q[2], q[2], r[2], r[2]]; B.prism(Q, (v) => y[Q.indexOf(v)] + lo, (v) => y[Q.indexOf(v)] + hi, col, top); };
    for (const sd of [1, -1]) {
      const wall = (q) => L.wall?.[q[5] * 2 + (sd > 0 ? 0 : 1)] , lone = (q) => !lines.some((D) => D !== L && D.bridge && !D.own && [2, 5, 8].some((e) => onLine(D, q[0] - q[4] * sd * (L.hw + e), q[1] + q[3] * sd * (L.hw + e)))), span = (o0, o1) => [Math.min(sd * o0, sd * o1), Math.max(sd * o0, sd * o1)];
      if (!L.oneway || L.hw > 4.5) for (let s = 0, n = Math.max(1, Math.ceil(d / 6)); s < n; s++) { // (the pavement, over the whole bridge)
        const q = at((d * s) / n), r = at((d * (s + 1)) / n); if (!wall(q) || !wall(r)) continue;
        box(q, r, ...span(L.hw - 1.1, L.hw), -0.1, 0.14, K.walk); box(q, r, ...span(L.hw - 1.25, L.hw - 1.1), -0.1, 0.15, K.kerb);
      }
      for (let s = 0, n = Math.max(1, Math.round((b - a) / 2)); s < n; s++) { // the fence, on the parapet
        const q = at(a + ((b - a) * s) / n), r = at(a + ((b - a) * (s + 1)) / n), l = Math.hypot(r[0] - q[0], r[1] - q[1]) || 1; if ((!wall(q) && !wall(r)) || !lone(q)) continue; // (none between the two halves of one road)
        const e = L.hw + 0.17, mix = (t) => q.map((v, i) => (i < 3 ? v + (r[i] - v) * t : v));
        box(q, mix(0.07 / l), ...span(e - 0.04, e + 0.04), 0.95, 2.75, K.post);
        for (const h of [1.12, 1.9, 2.68]) box(q, r, ...span(e - 0.02, e + 0.02), h, h + 0.045, K.post);
        for (let k = 1, w = Math.round(l / 0.16); k < w; k++) { const p = mix(k / w), t = mix(k / w + 0.022 / l), o = sd * e; B.leaf([p[0] - p[4] * o, p[2] + 1.12, p[1] + p[3] * o], [t[0] - t[4] * o, t[2] + 1.12, t[1] + t[3] * o], [t[0] - t[4] * o, t[2] + 2.7, t[1] + t[3] * o], [p[0] - p[4] * o, p[2] + 2.7, p[1] + p[3] * o], K.bar); }
      }
    }
  }
  return B.p.length ? B.geometry() : null;
}

// A LEVEL CROSSING, where a street really crosses the tracks: on either side of them a striped post with its crossed boards,
// two lamps and the barrier's arm, up
export function levelCrossings(lines, ground, S) {
  const B = new Bin(), K = { yellow: [0.66, 0.46, 0.03], black: [0.03, 0.03, 0.035], red: [0.42, 0.03, 0.03], box: [0.2, 0.2, 0.2], white: [0.6, 0.59, 0.56] };
  const rails = lines.filter((L) => L.own && !L.bridge && !L.paved), flat = (L, i, u) => !L.riseY || Math.abs(L.riseY[i / 2] + (L.riseY[i / 2 + 1] - L.riseY[i / 2]) * u) < 0.7;
  if (!rails.length) return null;
  for (const L of lines) {
    if (L.bridge || !/^(primary|secondary|tertiary|minor)$/.test(L.cls)) continue;
    const P = L.pts, X = []; let d = 0;
    for (let i = 0; i + 3 < P.length; i += 2) {
      const ex = P[i + 2] - P[i], ez = P[i + 3] - P[i + 1], l = Math.hypot(ex, ez) || 1e-6;
      for (const R of rails) for (let j = 0; j + 3 < R.pts.length; j += 2) {
        const Q = R.pts; if (Math.min(Q[j], Q[j + 2]) > Math.max(P[i], P[i + 2]) || Math.max(Q[j], Q[j + 2]) < Math.min(P[i], P[i + 2]) || Math.min(Q[j + 1], Q[j + 3]) > Math.max(P[i + 1], P[i + 3]) || Math.max(Q[j + 1], Q[j + 3]) < Math.min(P[i + 1], P[i + 3])) continue;
        const fx = Q[j + 2] - Q[j], fz = Q[j + 3] - Q[j + 1], den = ex * fz - ez * fx, sin = Math.abs(den) / (l * Math.hypot(fx, fz) || 1); if (sin < 0.35) continue;
        const t = ((Q[j] - P[i]) * fz - (Q[j + 1] - P[i + 1]) * fx) / den, u = ((Q[j] - P[i]) * ez - (Q[j + 1] - P[i + 1]) * ex) / den;
        if (t >= 0 && t < 1 && u >= 0 && u < 1 && flat(R, j, u)) X.push([d + t * l, (2.6 + L.hw * Math.sqrt(1 - sin * sin)) / sin]);
      }
      d += l;
    }
    X.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < X.length;) {
      let j = i; while (j + 1 < X.length && X[j + 1][0] - X[j][0] < 16) j++;
      for (const [s, dir] of [[X[i][0] - X[i][1], -1], [X[j][0] + X[j][1], 1]]) {
        if (s < 0 || s > d) continue;
        let k = 0, a = 0; for (; k + 3 < P.length; k += 2) { const l = Math.hypot(P[k + 2] - P[k], P[k + 3] - P[k + 1]); if (a + l >= s || k + 5 >= P.length) break; a += l; }
        const l = Math.hypot(P[k + 2] - P[k], P[k + 3] - P[k + 1]) || 1, tx = (P[k + 2] - P[k]) / l, tz = (P[k + 3] - P[k + 1]) / l, x = P[k] + tx * (s - a), z = P[k + 1] + tz * (s - a); if (x < 0 || z < 0 || x > S || z > S) continue;
        const y = ground(x / S, z / S), at = (o, f) => [x - tz * o + tx * f, z + tx * o + tz * f], box = (o0, o1, f0, f1, lo, hi, col) => B.prism([at(o0, f0), at(o1, f0), at(o1, f1), at(o0, f1)], y + lo, y + hi, col);
        for (const sd of [1, -1]) {
          const o = sd * (L.hw + 0.45), w = 0.07;
          for (let q = 0; q < 8; q++) box(o - w, o + w, -w, w, q * 0.4 - (q ? 0 : 0.2), (q + 1) * 0.4, q % 2 ? K.black : K.yellow);
          for (const e of [1, -1]) for (let q = 0; q < 4; q++) { // the crossed boards
            const p = (u, v) => { const m = at(o + (u - 0.5) * 1.0, dir * 0.1); return [m[0], y + 2.85 + e * (u - 0.5) * 0.62 + v, m[1]]; }, u0 = q / 4, u1 = (q + 1) / 4;
            B.leaf(p(u0, -0.09), p(u1, -0.09), p(u1, 0.09), p(u0, 0.09), q % 2 ? K.black : K.yellow);
          }
          for (const e of [1, -1]) box(o + e * 0.32 - 0.13, o + e * 0.32 + 0.13, -0.08 + dir * 0.06, 0.08 + dir * 0.06, 2.1, 2.36, K.red);
          box(o - 0.42, o + 0.42, -0.03, 0.03, 2.2, 2.26, K.box);
          const g = o + sd * 0.45; box(g - 0.2, g + 0.2, -0.2, 0.2, -0.2, 1.05, K.box); // the barrier: its machine, its arm
          for (let q = 0, n = 7; q < n; q++) box(g - 0.035, g + 0.035, -0.035, 0.035, 1.05 + q * 0.62, 1.05 + (q + 1) * 0.62, q % 2 ? K.black : K.yellow);
        }
      }
      i = j + 1;
    }
  }
  return B.p.length ? B.geometry() : null;
}
