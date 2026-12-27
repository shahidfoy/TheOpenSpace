// THE WAY UP TO A RAISED STATION: one stair for each platform that stands well over the street (the Chicago L, a
// viaduct in Berlin), found by trying the places it could go:
//  · down through an opening in the platform, along it, where the platform is wide enough
//  · over a footbridge from the platform's outer edge, at the platform's height, across whatever lies beside the line,
//    then down
//  · where neither fits (an island too narrow for an opening, with a track along each side: Nakajima in Nagoya): from
//    the platform's end straight on, down between the two tracks
// whichever is shortest of those that come down clear of the roadways, the other tracks and the water. One that has to
// go through a building goes through it: its pieces are halls (hallCut.js), and a passage runs on at street level
// until it is out of the building.
export const UP = 3;      // a platform this far over the street needs one (m)
const SLOPE = 0.6;        // rise per metre
const HEAD = 2.4;         // headroom (m)
export const HOLE = HEAD / SLOPE + 0.3; // how long the opening in the platform is
const HW_IN = 0.75, HW_OUT = 0.9, HW_END = 0.8; // half the stair's width: in the platform, outside it, on from its end
const CELL = 40;

// what a stair must keep clear of, in tile metres: stretches of road and track, each with its height
export class Obstacles {
  // roads: [{ pts, r, rise }], tracks: [{ P, y }]; gnd(x, z)
  // plats: [{ P, N, y, lo, hi, T }]
  constructor(roads, tracks, plats, gnd) {
    this.gnd = gnd; this.grid = new Map();
    for (const { pts, r, rise } of roads) for (let i = 0; i + 3 < pts.length; i += 2) this.put([pts[i], pts[i + 1], pts[i + 2], pts[i + 3], r, null, null, rise ? rise[i / 2] : 0, rise ? rise[i / 2 + 1] : 0]);
    for (const T of tracks) for (let i = 0; i + 1 < T.P.length; i++) this.put([T.P[i].x, T.P[i].z, T.P[i + 1].x, T.P[i + 1].z, 1.5, T.y[i], T.y[i + 1], 0, 0]);
    for (const F of plats) this.strip(F); // (the other platforms: a stair came up through the next one's floor)
  }
  strip(F) {
    for (let i = 0; i + 1 < F.P.length; i++) {
      const m = (F.lo + F.hi) / 2, a = F.P[i], b = F.P[i + 1], n = F.N[i], k = F.N[i + 1];
      this.put([a.x + n[0] * m, a.z + n[1] * m, b.x + k[0] * m, b.z + k[1] * m, (F.hi - F.lo) / 2 - 0.15, F.y[i], F.y[i + 1], 0, 0, F]);
    }
  }
  put(s) {
    const m = s[4] + 1;
    for (let i = Math.floor((Math.min(s[0], s[2]) - m) / CELL); i <= Math.floor((Math.max(s[0], s[2]) + m) / CELL); i++) for (let j = Math.floor((Math.min(s[1], s[3]) - m) / CELL); j <= Math.floor((Math.max(s[1], s[3]) + m) / CELL); j++) { const k = i * 65536 + j, l = this.grid.get(k); if (l) l.push(s); else this.grid.set(k, [s]); }
  }
  // is there room to walk at (x, z), feet at y, w to either side?
  // (own: the platform it leaves, which isn't in its way)
  clear(x, z, y, w, own = null) {
    for (const s of this.grid.get(Math.floor(x / CELL) * 65536 + Math.floor(z / CELL)) || []) {
      if (own && s[9] === own) continue;
      const ex = s[2] - s[0], ez = s[3] - s[1], u = Math.max(0, Math.min(1, ((x - s[0]) * ex + (z - s[1]) * ez) / (ex * ex + ez * ez || 1)));
      if (Math.hypot(s[0] + ex * u - x, s[1] + ez * u - z) > s[4] + w) continue;
      if (s[5] == null) { s[5] = this.gnd(s[0], s[1]) + s[7]; s[6] = this.gnd(s[2], s[3]) + s[8]; }
      const h = s[5] + (s[6] - s[5]) * u;
      if (y + HEAD > h - 1.2 && y < h + 4.6) return false;
    }
    return true;
  }
}

// a platform's own frame: at(s, o) → { x, z } s metres along it (past its ends too), o across
export { frame as frameOf, piece };
function frame(P, N) {
  const n = P.length, s0 = P[0].s;
  return (s, o) => {
    s += s0;
    let i = 0; while (i < n - 2 && P[i + 1].s < s) i++;
    const a = P[i], b = P[i + 1], f = (s - a.s) / (b.s - a.s || 1), g = Math.max(0, Math.min(1, f));
    let nx = N[i][0] + (N[i + 1][0] - N[i][0]) * g, nz = N[i][1] + (N[i + 1][1] - N[i][1]) * g;
    const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
    return { x: a.x + (b.x - a.x) * f + nx * o, z: a.z + (b.z - a.z) * f + nz * o, nx, nz, i, f: g };
  };
}
const piece = (kind, hw, pts, y) => {
  let s = 0;
  const P = pts.map((q, i) => { if (i) s += Math.hypot(q.x - pts[i - 1].x, q.z - pts[i - 1].z); return { x: q.x, z: q.z, s }; });
  const N = P.map((q, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1; return [-dz / l, dx / l]; });
  return { kind, hw, P, N, y };
};

// the best stair for a platform: { hole: [s0, s1, inner, outer] or null, pieces: [{ kind 'deck' | 'flight' | 'passage',
// hw, P, N, y, inside }], dir, in: where it leaves the platform }, or null. In steps.
// foot(x, z): what coming down there costs more (Infinity: not there); aim: where along the platform it should be;
// through: only by an opening in the platform (there is more platform beyond its edge); from(q): may it
// start there? (and then over the tile's edge too); isle: only the stair from the platform's end; on(x, z, y): is there a platform there?
// o: { P, N, y, side, o0, o1, S, obs, gnd, wet(x, z), solid(x, z, y) (in a building there?) }
export function* planStair(o) {
  const { P, N, y, side, o0, o1, S, obs, gnd } = o, at = frame(P, N), L = P[P.length - 1].s - P[0].s;
  const yAt = (q) => y[q.i] + (y[q.i + 1] - y[q.i]) * q.f;
  const edge = o.from ? -60 : 1, free = (q, h, w) => q.x > edge && q.z > edge && q.x < S - edge && q.z < S - edge && obs.clear(q.x, q.z, h, w, o.own) && (h > gnd(q.x, q.z) + 1 || !o.wet(q.x, q.z));
  // (across its whole width, and a shoulder's beyond)
  const solid = (q, h, w) => o.solid(q.x, q.z, h) || o.solid(q.x + q.nx * (w + 0.35), q.z + q.nz * (w + 0.35), h) || o.solid(q.x - q.nx * (w + 0.35), q.z - q.nz * (w + 0.35), h);
  let best = null;
  const only = o.isle; // (that one is asked for by itself, once no other way was found)
  // down from (s, off) in direction d: the flight and what it costs, or null
  const down = (s, off, d, h0, hw, limit, skip = 0) => { // (skip: so many metres of it still lie against the platform's own end)
    const pts = [at(s, off)], ys = [h0]; let cost = 0, inside = solid(pts[0], h0, hw);
    for (let k = 1; k < 70; k++) {
      let q = at(s + d * k, off), h = h0 - SLOPE * k; const g = gnd(q.x, q.z) + 0.12, end = h <= g + 0.05;
      if (end) { const p = pts[k - 1], hp = ys[k - 1], f = Math.max(0.05, Math.min(1, (hp - g) / SLOPE)); q = { ...q, x: p.x + (q.x - p.x) * f, z: p.z + (q.z - p.z) * f }; h = g; }
      if (k > skip && !free(q, h, hw)) return null;
      if (solid(q, h, hw)) { cost += 1.5; inside = true; }
      if (cost > limit) return null;
      pts.push(q); ys.push(h);
      if (end && o.foot) { cost += o.foot(q.x, q.z); if (cost > limit) return null; }
      if (end) return { piece: Object.assign(piece('flight', hw, pts, ys), { inside }), cost: cost + k * 0.2, foot: q };
    }
    return null;
  };
  // out of the building the foot is in, at street level: the shortest way, or [] when it's in the open already
  const out = (F, hw, limit) => {
    const a = F.piece.P.at(-1), b = F.piece.P.at(-2), l = Math.hypot(a.x - b.x, a.z - b.z) || 1, dx = (a.x - b.x) / l, dz = (a.z - b.z) / l;
    // (and room to step off it: not face to a wall)
    if (![0, 1, 2].some((k) => solid({ ...F.foot, x: a.x + dx * k, z: a.z + dz * k }, F.piece.y.at(-1), hw))) return { pieces: [], cost: 0 };
    let win = null;
    for (const [ux, uz] of [[dx, dz], [-dz, dx], [dz, -dx]]) {
      const pts = [{ x: a.x - (ux === dx && uz === dz ? 0 : ux * hw), z: a.z - (ux === dx && uz === dz ? 0 : uz * hw) }], ys = [F.piece.y.at(-1)];
      for (let k = 1; k <= Math.min(40, limit); k++) {
        const q = { x: a.x + ux * k, z: a.z + uz * k, nx: -uz, nz: ux }, h = gnd(q.x, q.z) + 0.12;
        if (!free(q, h, hw) || Math.abs(h - ys[k - 1]) > 0.5) break;
        pts.push(q); ys.push(h);
        if (!solid(q, h, hw)) { if (!win || k < win.cost) win = { pieces: [Object.assign(piece('passage', hw, pts, ys), { inside: true })], cost: k }; break; }
      }
    }
    return win;
  };
  const wide = Math.abs(o1 - o0);
  for (let s = 6; s <= L - 6 && !only; s += o.from ? 2 : 6) {
    yield;
    if (o.from && !o.from(at(s, 0))) continue;
    const top = yAt(at(s, 0)), away = Math.abs(s - (o.aim ?? L / 2)) * 0.05;
    for (const d of [1, -1]) {
      const lim = () => (best ? best.cost : 60);
      // down through the platform (it stays 1.35 m wide or more beside the opening)
      if (wide >= 2.95 && s + d * (HOLE + 1) > 1 && s + d * (HOLE + 1) < L - 1) {
        const F = down(s, o1 - side * (HW_IN + 0.05), d, top, HW_IN, lim() - away);
        const E = F && F.cost + away < lim() ? out(F, HW_IN + 0.15, lim() - away - F.cost) : null;
        if (E && F.cost + away + E.cost < lim()) best = { cost: F.cost + away + E.cost, hole: d > 0 ? [s, s + HOLE] : [s - HOLE, s], pieces: [F.piece, ...E.pieces], dir: d, in: at(s - d, o1 - side * (HW_IN + 0.05)) };
      }
      // over a footbridge from its outer edge
      if (o.through) continue;
      let through = 0;
      for (let w = 0, from = 0; w <= 40 && 5 + w + away + through < lim(); w += 2) {
        yield;
        const c = w + HW_OUT + 0.1, pts = [];
        let ok = true;
        for (; from <= c + HW_OUT && ok; from += 1) { const q = at(s, o1 + side * from); ok = free(q, top, HW_OUT); if (solid({ ...q, nx: -q.nz, nz: q.nx }, top, HW_OUT)) through += 1.5; }
        if (!ok) break;
        const F = down(s + d * HW_OUT, o1 + side * c, d, top, HW_OUT, lim() - 5 - w - away - through);
        if (!F) continue;
        const cost = 5 + w + away + through + F.cost, E = cost < lim() ? out(F, HW_OUT, lim() - cost) : null;
        if (!E || cost + E.cost >= lim()) continue;
        const n = Math.max(1, Math.round((c + HW_OUT) / 2));
        for (let k = 0; k <= n; k++) pts.push(at(s, o1 + side * (-0.05 + ((c + HW_OUT + 0.05) * k) / n)));
        best = { cost: cost + E.cost, hole: null, pieces: [Object.assign(piece('deck', HW_OUT, pts, pts.map(() => top)), { inside: through > 0 }), F.piece, ...E.pieces], dir: d, in: at(s, (o0 + o1) / 2) };
      }
    }
  }
  // on from the platform's end, between the tracks (o1: the island's middle)
  if (o.isle) for (const [s, d] of [[L, 1], [0, -1]]) {
    yield;
    const top = yAt(at(s, 0)), e = at(s + d, o1);
    // (it is no end where the island's other half, or the next tile's piece of it, goes on)
    if (e.x < 2 || e.z < 2 || e.x > S - 2 || e.z > S - 2 || [0.6, 2, 4].some((k) => { const q = at(s + d * k, o1); return o.on?.(q.x, q.z, top); })) continue;
    const F = down(s, o1, d, top, HW_END, best ? best.cost : 60, 1), E = F && out(F, HW_END, 40);
    if (E && (!best || F.cost + E.cost < best.cost)) best = { cost: F.cost + E.cost, hole: null, end: true, pieces: [F.piece, ...E.pieces], dir: d, in: at(s - d, o1) };
  }
  return best;
}

// a stretch [a, b] (metres from its start) of a line { P, N, y }, with points of its own at both ends
export function stretch(P, N, y, a, b) {
  const s0 = P[0].s, cut = (s) => { let i = 0; while (i < P.length - 2 && P[i + 1].s < s) i++; const f = Math.max(0, Math.min(1, (s - P[i].s) / (P[i + 1].s - P[i].s || 1))), m = (u, v) => u + (v - u) * f; return [{ ...P[i], x: m(P[i].x, P[i + 1].x), z: m(P[i].z, P[i + 1].z), s }, [m(N[i][0], N[i + 1][0]), m(N[i][1], N[i + 1][1])], m(y[i], y[i + 1])]; };
  const out = [cut(s0 + a), ...P.map((p, i) => [p, N[i], y[i]]).filter(([p]) => p.s > s0 + a + 0.05 && p.s < s0 + b - 0.05), cut(s0 + b)];
  return { P: out.map((e) => e[0]), N: out.map((e) => e[1]), y: out.map((e) => e[2]) };
}

// what keeps you on it: the stretches of a balustrade along P at offset o, no longer than 2 m each (they slope)
export function railing(out, P, N, y, o) {
  for (let i = 0; i + 1 < P.length; i++) {
    const a = P[i], b = P[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 2)), at = (u) => [a.x + (b.x - a.x) * u + (N[i][0] + (N[i + 1][0] - N[i][0]) * u) * o, a.z + (b.z - a.z) * u + (N[i][1] + (N[i + 1][1] - N[i][1]) * u) * o, y[i] + (y[i + 1] - y[i]) * u];
    for (let k = 0; k < n; k++) out.push([...at(k / n), ...at((k + 1) / n)]);
  }
}

// drawn into flat arrays. D: { rails (what railing() fills), stone, glass, frame (Geo), ribbon, wall, wallTo (railways.js), gnd, obs }
export function drawStair(D, plan) {
  const { stone, glass, frame: steel, ribbon, wall, wallTo } = D;
  const guard = (P, N, y, o) => { // a glass balustrade under a steel rail
    if (P.length < 2) return;
    railing(D.rails, P, N, y, o);
    const top = y.map((v) => v + 1.05);
    wallTo(glass, P, N, y, top, o, 1); ribbon(steel, P, N, top, o - 0.03, o + 0.03, 0, 4);
    for (let i = 0; i < P.length; i += 2) steel.box(P[i].x + N[i][0] * o, y[i], P[i].z + N[i][1] * o, 0.05, 1.05, 0.05);
  };
  const post = (x, z, y) => { const g = D.gnd(x, z); if (y - g > 3 && D.obs.clear(x, z, g + 0.1, 0.4)) stone.box(x, g, z, 0.35, y - 0.3 - g, 0.35); };
  const flight = plan.pieces.find((p) => p.kind === 'flight');
  for (const p of plan.pieces) {
    const { P, N, y, hw } = p, end = P.length - 1;
    if (p.kind === 'passage') { ribbon(stone, P, N, y, -hw, hw, 0.02, 1.2); continue; }
    ribbon(stone, P, N, y, hw, -hw, -0.3, 1.2); // its underside
    wall(stone, P, N, y, -hw, -0.3, p.kind === 'deck' ? 0 : 0.05, -1); wall(stone, P, N, y, hw, -0.3, p.kind === 'deck' ? 0 : 0.05, 1);
    if (p.kind === 'deck') {
      ribbon(stone, P, N, y, -hw, hw, 0, 1.2);
      const a = flight.P[0], b = flight.P[1], left = (b.x - a.x) * N[end][0] + (b.z - a.z) * N[end][1] > 0 ? 1 : -1; // (the side the flight leaves by: open there)
      const L = P[end].s, e = P[end], n = N[end], t = [n[1], -n[0]];
      guard(P, N, y, -left * hw);
      if (L > 2 * hw + 0.3) { const q = stretch(P, N, y, 0, L - 2 * hw); guard(q.P, q.N, q.y, left * hw); }
      guard([{ x: e.x + n[0] * hw, z: e.z + n[1] * hw, s: 0 }, { x: e.x - n[0] * hw, z: e.z - n[1] * hw, s: 2 * hw }], [t, t], [y[end], y[end]], 0);
      post(e.x - t[0] * hw, e.z - t[1] * hw, y[end]);
      if (L > 9) { const m = P[end >> 1]; post(m.x, m.z, y[0]); }
      continue;
    }
    // the steps: a tread and a riser each
    const T = P[end].s, n = Math.max(2, Math.round((y[0] - y[end]) / 0.17));
    let i = 0;
    const at = (s) => { while (i < end - 1 && P[i + 1].s < s) i++; const f = Math.min(1, (s - P[i].s) / (P[i + 1].s - P[i].s || 1)); return [P[i].x + (P[i + 1].x - P[i].x) * f, P[i].z + (P[i + 1].z - P[i].z) * f, N[i]]; };
    const Y = (k) => y[0] + ((y[end] - y[0]) * k) / n;
    let A = at(0);
    for (let k = 0; k < n; k++) {
      const B = at((T * (k + 1)) / n), h = Y(k + 1), q = (E, o, v) => [E[0] + E[2][0] * o, v, E[1] + E[2][1] * o];
      stone.quad(q(A, -hw, h), q(B, -hw, h), q(B, hw, h), q(A, hw, h), [0, 1, 0]);
      stone.quad(q(A, -hw, h), q(A, hw, h), q(A, hw, Y(k)), q(A, -hw, Y(k)), [A[2][1], 0, -A[2][0]]);
      A = B;
    }
    // (from under the platform to its foot, but for the way off to the side there)
    const g = stretch(P, N, y, plan.hole ? Math.min(HOLE, T - 1) : 0, plan.pieces.at(-1).kind === 'passage' ? Math.max(T - hw - 0.5, T * 0.6) : T);
    guard(g.P, g.N, g.y, -hw); guard(g.P, g.N, g.y, hw);
    const m = P[end >> 1]; post(m.x, m.z, y[end >> 1]);
  }
}
