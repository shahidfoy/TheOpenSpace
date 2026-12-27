import { frameOf, piece } from '../stationStairs.js';

// THE WAY OFF A PLATFORM WITH NO STAIR: one too narrow for an opening, with tracks on both sides (Nakatsu and Namba in
// Osaka), or with streets all along under it. As small stations in Japan have it: from the platform's end a few steps down
// between the tracks, a crossing at the height of the rails, and up the end of a platform that does have a stair.
const RAIL = 0.03, HW = 0.8, AHEAD = 1.2, REACH = 45;  // m: the crossing over the rail tops; its half-width; past the last platform's steps; how far along it may lie
const STEPS = 2.2;                                     // the steps' length

// A, B: platforms { T: its track, P, N, y (its floor), lo, hi }, normals(P), all: every platform of the station
// → { pieces: [{ kind 'steps' | 'way', hw, P, N, y }], cost } or null. PLAT: a platform's height over the rails
export function crossingOf(A, B, all, normals, PLAT, S) {
  const F = (X) => { const P = X.T.P, N = X.TN ||= normals(P), at = frameOf(P, N), s0 = P[0].s, o = (X.lo + X.hi) / 2; return { at: (s) => { const q = at(s - s0, o), y = X.T.y; return { x: q.x, z: q.z, y: y[q.i] + (y[q.i + 1] - y[q.i]) * q.f, i: q.i }; }, a: X.P[0].s, b: X.P.at(-1).s, s0, s1: P.at(-1).s }; };
  const a = F(A), b = F(B), hw = Math.min(HW, (A.hi - A.lo) / 2 - 0.1, (B.hi - B.lo) / 2 - 0.1);
  if (hw < 0.45) return null;
  // the place on B's line beside the point q
  const beside = (f, q) => { let best = null; for (let s = f.s0; s <= f.s1; s += 1) { const p = f.at(s), d = Math.hypot(p.x - q.x, p.z - q.z); if (!best || d < best.d) best = { d, s, p }; } return best; };
  let win = null;
  for (const e of [-1, 1]) {
    const from = e < 0 ? a.a : a.b;
    for (let k = STEPS + AHEAD; k < REACH; k += 1) {
      const s = from + e * k; if (s < a.s0 + 0.5 || s > a.s1 - 0.5) break;
      const p = a.at(s), q = beside(b, p); if (!q || q.d > 40 || q.d < 1) break;
      // (past B's end too, its steps between; and clear of every platform on the way)
      const near = Math.abs(q.s - b.a) < Math.abs(q.s - b.b) ? b.a : b.b, out = near === b.a ? near - q.s : q.s - near;
      if (out < STEPS + AHEAD || out > REACH) continue;
      if (Math.abs(p.y - q.p.y) > Math.max(0.4, q.d * 0.1)) continue;
      if ([p, q.p].some((v) => v.x < 1 || v.z < 1 || v.x > S - 1 || v.z > S - 1)) continue;
      const n = Math.ceil(q.d / 0.7);
      const hits = all.some((X) => X !== A && X !== B && Array.from({ length: n + 1 }, (_, i) => [p.x + ((q.p.x - p.x) * i) / n, p.z + ((q.p.z - p.z) * i) / n]).some(([x, z]) => { for (let i = 0; i + 1 < X.P.length; i++) { const m = (X.lo + X.hi) / 2, u = X.P[i], v = X.P[i + 1], ax = u.x + X.N[i][0] * m, az = u.z + X.N[i][1] * m, ex = v.x + X.N[i + 1][0] * m - ax, ez = v.z + X.N[i + 1][1] * m - az, f = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))); if (Math.hypot(ax + ex * f - x, az + ez * f - z) < (X.hi - X.lo) / 2 + hw + 0.2 && Math.abs(X.y[i] - PLAT - p.y) < 3) return true; } return false; }));
      if (hits) continue;
      const cost = k + q.d + out; if (win && cost >= win.cost) break;
      // from a platform's end, down to the rails and along to the crossing
      const leg = (f, end, to) => {
        const d = Math.sign(to - end), L = Math.abs(to - end), top = f.at(end - d * 0.05), foot = f.at(end + d * STEPS), P1 = [top, foot], P2 = [foot];
        for (let v = STEPS + 1.5; v < L - 0.3; v += 1.5) P2.push(f.at(end + d * v)); P2.push(f.at(to));
        return [piece('steps', hw, P1, [top.y + PLAT, foot.y + RAIL]), piece('way', hw, P2, P2.map((v) => v.y + RAIL))];
      };
      const l = q.d || 1, ux = (q.p.x - p.x) / l, uz = (q.p.z - p.z) / l, over = Array.from({ length: n + 1 }, (_, i) => ({ x: p.x - ux * hw + ((q.p.x - p.x + 2 * ux * hw) * i) / n, z: p.z - uz * hw + ((q.p.z - p.z + 2 * uz * hw) * i) / n }));
      win = { cost, pieces: [...leg(a, from, s), piece('way', hw, over, over.map((_, i) => p.y + ((q.p.y - p.y) * i) / n + RAIL)), ...leg(b, near, q.s)] };
      break;
    }
  }
  return win;
}

// the platforms that cannot be left, each joined to the nearest that can: { crossings, left: those still shut in }
export function joinPlatforms(L, normals, PLAT, S) {
  const crossings = [], shut = new Set(L.filter((X) => X.shut)), free = L.filter((X) => !X.shut);
  for (let more = true; more && shut.size;) {
    more = false; let best = null;
    for (const A of shut) for (const B of free) {
      const m = A.P[A.P.length >> 1]; if (!B.P.some((p) => Math.hypot(p.x - m.x, p.z - m.z) < 60) || Math.abs(B.y[0] - A.y[0]) > 4) continue;
      const w = crossingOf(A, B, L, normals, PLAT, S); if (w && (!best || w.cost < best.w.cost)) best = { w, A };
    }
    if (best) { crossings.push(best.w); shut.delete(best.A); free.push(best.A); more = true; }
  }
  return { crossings, left: [...shut] };
}

// drawn: stone, edge (Geo), ribbon and wall as railways.js has them
export function drawCrossing({ stone, edge, ribbon, wall }, C) {
  for (const { kind, hw, P, N, y } of C.pieces) {
    if (kind === 'way') {
      ribbon(stone, P, N, y, -hw, hw, 0, 1.2);
      for (const o of [-1, 1]) { wall(stone, P, N, y, o * hw, -0.25, 0, o); ribbon(edge, P, N, y, o * hw - (o > 0 ? 0.12 : 0), o * hw + (o < 0 ? 0.12 : 0), 0.008, 0.3); }
      continue;
    }
    const n = 7, [a, b] = P, v = N[0], h0 = Math.max(...y), q = (f, o, h) => [a.x + (b.x - a.x) * f + v[0] * o, h, a.z + (b.z - a.z) * f + v[1] * o], down = Math.min(...y), Y = (k) => h0 + ((down - h0) * k) / n;
    for (let k = 0; k < n; k++) {
      stone.quad(q(k / n, -hw, Y(k + 1)), q((k + 1) / n, -hw, Y(k + 1)), q((k + 1) / n, hw, Y(k + 1)), q(k / n, hw, Y(k + 1)), [0, 1, 0]);
      stone.quad(q(k / n, -hw, Y(k + 1)), q(k / n, hw, Y(k + 1)), q(k / n, hw, Y(k)), q(k / n, -hw, Y(k)), [v[1], 0, -v[0]]);
      for (const o of [-1, 1]) stone.quad(q(k / n, o * hw, down - 0.25), q((k + 1) / n, o * hw, down - 0.25), q((k + 1) / n, o * hw, Y(k + 1)), q(k / n, o * hw, Y(k + 1)), [v[0] * o, 0, v[1] * o]);
    }
  }
}
