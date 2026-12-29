// CROSSINGS BY THE STATIONS. Where a station's way in comes up on to a street (a subway's stair, the foot of a raised or
// sunk station's), people have to get over it: the junction's own zebra if there is one close by, else one of its own,
// painted straight over the street within sight of the way in, on both halves of an avenue. Everything here is in a tile's
// own metres. The people who use it: stationPeople.js; the cars that wait: streetLife.js.
import { Pavements } from './pavements.js';

const LIFT = 0.133, REACH = 34, NEXT = 45, HALF = 2, CLEAR = 7.5; // m: the paint over the ground (the road itself lies 0.12 over it); from a way in to its street; between two; half a zebra; from a junction's zebra
const WHITE = [0.8, 0.8, 0.77], BLACK = [0.03, 0.03, 0.035], AMBER = [1.0, 0.5, 0.06];

const runOf = (P) => { const R = [0]; for (let i = 2; i < P.length; i += 2) R.push(R[R.length - 1] + Math.hypot(P[i] - P[i - 2], P[i + 1] - P[i - 1])); return R; };
export function along(L, s) {
  const P = L.pts, R = (L.run ||= runOf(P)); let i = 0; while (i < R.length - 2 && R[i + 1] < s) i++;
  const l = R[i + 1] - R[i] || 1, f = Math.max(0, Math.min(1, (s - R[i]) / l)), tx = (P[i * 2 + 2] - P[i * 2]) / l, tz = (P[i * 2 + 3] - P[i * 2 + 1]) / l;
  return { x: P[i * 2] + (P[i * 2 + 2] - P[i * 2]) * f, z: P[i * 2 + 1] + (P[i * 2 + 3] - P[i * 2 + 1]) * f, tx, tz, rise: L.riseY ? L.riseY[i] + (L.riseY[i + 1] - L.riseY[i]) * f : 0, s };
}
export function nearestOn(L, x, z) {
  const P = L.pts, R = (L.run ||= runOf(P)); let best = null;
  for (let i = 0; i + 3 < P.length; i += 2) {
    const ex = P[i + 2] - P[i], ez = P[i + 3] - P[i + 1], l2 = ex * ex + ez * ez || 1, f = Math.max(0, Math.min(1, ((x - P[i]) * ex + (z - P[i + 1]) * ez) / l2)), d = Math.hypot(P[i] + ex * f - x, P[i + 1] + ez * f - z);
    if (!best || d < best.d) best = { d, s: R[i / 2] + Math.sqrt(l2) * f };
  }
  return best;
}
const street = (L) => Pavements.laned(L) && L.cls !== 'motorway' && L.cls !== 'trunk' && !L.link && !L.bridge && !L.shut && !L.dead;
// how far s is from the nearest junction's zebra along L (< 0: on it), and where that zebra lies
function junction(L, s) {
  let d = Infinity, at = null; const J = L.jx || [], R = (L.run ||= runOf(L.pts)), end = R[R.length - 1];
  for (let j = 0; j + 2 < J.length; j += 3) for (const [z, on] of [[J[j] - J[j + 1] - 2.5, s < J[j]], [J[j] + J[j + 2] + 2.5, s >= J[j]]]) {
    if (on) d = Math.min(d, Math.abs(z - s) * (z < J[j] === s < z ? 1 : -1)); if (z > 1 && z < end - 1 && (at == null || Math.abs(z - s) < Math.abs(at - s))) at = z;
  }
  return { d, at };
}

// doors: [{ x, z, out: [dx, dz] }] → { zebras: [{ x, z, tx, tz, hw }], ways: [per door: [[x, z, zebra's number or -1], …] or null] }
export function stationCrossings(lines, doors, S) {
  const zebras = [], ways = [], ground = lines.filter(street), rails = lines.filter((L) => L.own && !L.bridge && !(L.riseY && L.riseY.some((v) => v > 3)));
  const cuts = (list, ax, az, bx, bz, but) => { // the lines between two points: [{ L, u, dot }]
    const out = [], ex = bx - ax, ez = bz - az, l = Math.hypot(ex, ez) || 1;
    for (const L of list) { if (but === L) continue; const P = L.pts; for (let i = 0; i + 3 < P.length; i += 2) {
      const fx = P[i + 2] - P[i], fz = P[i + 3] - P[i + 1], D = ex * fz - ez * fx; if (Math.abs(D) < 1e-6) continue;
      const u = ((P[i] - ax) * fz - (P[i + 1] - az) * fx) / D, v = ((P[i] - ax) * ez - (P[i + 1] - az) * ex) / D; if (u >= 0 && u <= 1 && v >= 0 && v <= 1) out.push({ L, u: u * l, dot: Math.abs(D) / (l * (Math.hypot(fx, fz) || 1)) });
    } }
    return out.sort((a, b) => a.u - b.u);
  };
  for (const D of doors) {
    if (!D) { ways.push(null); continue; }
    let L = null, n = null;
    for (const q of ground) { const e = nearestOn(q, D.x, D.z); if (e.d < q.hw + REACH && (!n || e.d - q.hw < n.d - L.hw)) { L = q; n = e; } }
    if (!L) { ways.push(null); continue; }
    const len = L.run[L.run.length - 1], J = junction(L, n.s), q0 = along(L, n.s), side = Math.sign((D.x - q0.x) * -q0.tz + (D.z - q0.z) * q0.tx) || 1;
    const walk = L.hw + Math.max(1.2, (L.sw || 2) * 0.55), beside = (s, o) => { const q = along(L, s); return [q.x - q.tz * o, q.z + q.tx * o]; };
    let spans = null, s = null;
    const span = (at) => { // straight over at s: the carriageways on the way, or null where something else is in it
      if (at < 4 || at > len - 4) return null;
      const q = along(L, at); if (Math.abs(q.rise) > 0.25) return null;
      const nx = -q.tz * -side, nz = q.tx * -side, out = [{ L, x: q.x, z: q.z, tx: q.tx, tz: q.tz, hw: L.hw }]; let end = L.hw;
      for (let k = 0; k < 3; k++) {
        const more = cuts(ground, q.x + nx * 0.5, q.z + nz * 0.5, q.x + nx * (end + 13), q.z + nz * (end + 13), L).filter((c) => !out.some((o) => o.L === c.L)); if (!more.length) break;
        const c = more[0]; if (c.dot < 0.96) return null;
        const x = q.x + nx * (c.u + 0.5), z = q.z + nz * (c.u + 0.5), e = nearestOn(c.L, x, z), r = along(c.L, e.s); if (Math.abs(r.rise) > 0.25 || junction(c.L, e.s).d < CLEAR) return null;
        out.push({ L: c.L, x, z, tx: r.tx, tz: r.tz, hw: c.L.hw }); end = c.u + 0.5 + c.L.hw;
      }
      if (cuts(rails, q.x - nx * (L.hw + 2), q.z - nz * (L.hw + 2), q.x + nx * (end + 2), q.z + nz * (end + 2)).length) return null;
      const far = [q.x + nx * (end + 1.4), q.z + nz * (end + 1.4)]; if (Math.min(q.x, q.z, ...far) < 3 || Math.max(q.x, q.z, ...far) > S - 3) return null;
      return Object.assign(out, { far, near: [q.x - nx * (L.hw + 1.2), q.z - nz * (L.hw + 1.2)] });
    };
    let id = -1; const own = zebras.findIndex((Z) => Z.L === L && Math.abs(Z.s - n.s) < NEXT);
    if (own >= 0) { id = own; s = zebras[own].s; spans = zebras[own].spans; }
    else if (J.at != null && Math.abs(J.at - n.s) < 28 && (spans = span2(L, J.at, side))) s = J.at;
    else for (const o of [0, 5, -5, 10, -10, 16, -16, 23, -23, 31, -31]) { const at = n.s + o; if (junction(L, at).d < CLEAR) continue; spans = span(at); if (spans) { s = at; id = zebras.length; zebras.push({ L, s, spans }); break; } }
    const a = [D.x + D.out[0] * 1.1, D.z + D.out[1] * 1.1], w = [];
    const step = (from, to, o, z = -1) => { const d = Math.sign(to - from) || 1; for (let v = from; (to - v) * d > 0; v += 5 * d) w.push([...beside(v, o), z]); w.push([...beside(to, o), z]); };
    w.push([...a, -1]);
    const s1 = Math.max(1, Math.min(len - 1, nearestOn(L, ...a).s));
    if (spans) {
      step(s1, s, walk * side); w.push([...spans.near, id]); w.push([...spans.far, id < 0 ? -2 : id]);
      const go = s + (s > len / 2 ? -1 : 1) * 24, f = Math.max(1, Math.min(len - 1, go)); // (and on along the far pavement; past an avenue's other half, beside that)
      if (spans.length === 1) step(s, f, -walk * side); else w.push([spans.far[0] + along(L, s).tx * Math.sign(go - s) * 24, spans.far[1] + along(L, s).tz * Math.sign(go - s) * 24, -1]);
    } else step(s1, Math.max(1, Math.min(len - 1, s1 + (s1 > len / 2 ? -30 : 30))), walk * side);
    ways.push(w);
  }
  return { zebras: zebras.map((Z) => ({ parts: Z.spans.map(({ L, x, z, tx, tz, hw }) => ({ x, z, tx, tz, hw, oneway: L.oneway })), near: Z.spans.near, far: Z.spans.far })), ways };
  // over a junction's own zebra: this street only
  function span2(L, at, side) { const q = along(L, at); if (Math.abs(q.rise) > 0.25) return null; const nx = q.tz * side, nz = -q.tx * side; return Object.assign([{ L, x: q.x, z: q.z, tx: q.tx, tz: q.tz, hw: L.hw }], { far: [q.x + nx * (L.hw + 1.4), q.z + nz * (L.hw + 1.4)], near: [q.x - nx * (L.hw + 1.2), q.z - nz * (L.hw + 1.2)] }); }
}

// the paint (B: a Bin): bars along the way the cars go, a stop line before them; London's beacons: a striped post with an amber globe
export function paintCrossings(B, zebras, gnd, { left = false, beacons = false } = {}) {
  for (const Z of zebras) {
    for (const { x, z, tx, tz, hw, oneway } of Z.parts) {
      const at = (u, o) => { const X = x + tx * u - tz * o, W = z + tz * u + tx * o; return [X, gnd(X, W) + LIFT, W]; };
      const patch = (u0, u1, o0, o1, c) => { const n = Math.max(1, Math.ceil((u1 - u0) / 1.4)), m = Math.max(1, Math.ceil((o1 - o0) / 1.4)); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = u0 + ((u1 - u0) * i) / n, b = u0 + ((u1 - u0) * (i + 1)) / n, d = o0 + ((o1 - o0) * j) / m, e = o0 + ((o1 - o0) * (j + 1)) / m; B.leaf(at(a, d), at(a, e), at(b, e), at(b, d), c); } };
      const k = Math.max(3, Math.round((hw * 2 - 0.5) / 0.95)), w = (hw * 2 - 0.5) / k;
      for (let i = 0; i < k; i++) { const o = -hw + 0.25 + (i + 0.5) * w; patch(-HALF, HALF, o - w * 0.25, o + w * 0.25, WHITE); }
      // (left: they drive on the left; o grows to the right of the line's own way: so the half that comes from behind u < 0)
      for (const sg of oneway ? [-1] : [-1, 1]) { const h = left ? sg : -sg, [a, b] = oneway ? [-hw + 0.25, hw - 0.25] : h > 0 ? [0.15, hw - 0.25] : [-hw + 0.25, -0.15]; patch(Math.min(sg * 3.4, sg * 3.75), Math.max(sg * 3.4, sg * 3.75), a, b, WHITE); }
    }
    if (beacons) for (const [p, q] of [[Z.near, Z.parts[0]], [Z.far, Z.parts[Z.parts.length - 1]]]) {
      const X = p[0] + q.tx * 2.5, W = p[1] + q.tz * 2.5, y = gnd(X, W), box = (h0, h1, r, c) => { for (const [dx, dz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) { const c0 = [X + (dx - dz) * r, y + h0, W + (dz + dx) * r], c1 = [X + (dx + dz) * r, y + h0, W + (dz - dx) * r]; B.leaf(c0, c1, [c1[0], y + h1, c1[2]], [c0[0], y + h1, c0[2]], c); } };
      for (let i = 0; i < 7; i++) box(0.1 + i * 0.35, 0.45 + i * 0.35, 0.045, i % 2 ? WHITE : BLACK);
      for (let i = 0; i < 6; i++) { const a = -1 + i / 3, b = a + 1 / 3; box(2.72 + a * 0.15, 2.72 + b * 0.15, 0.15 * Math.sqrt(1 - ((a + b) / 2) ** 2) * 0.85, AMBER); }
    }
  }
}
