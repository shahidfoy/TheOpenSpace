import { DEPTH, RUN, OPEN, WELL_HW } from './plan.js';

// THE SUBWAY AND THE ROAD TUNNELS (roadTunnels.js), clear of one another. A station's concourse lies a storey under the
// street, and so does a road tunnel: a stair of Schuman station in Brussels came down across the lanes of one. The road
// can't go lower, its ways down would be too steep. So a station by a road tunnel lies lower as a whole, concourse, stairs,
// platforms and track, by as much as it takes to pass under the road, and the line comes up again by degrees beyond it.
// Passages and the ways up to the street keep clear of the road by themselves (blocks, well: under/plan.js).
//
// T: the tile's road tunnels (t.tun), or null; S: its side (m); tubes: [{ P: [{x, z}], depth }], its subway tracks;
// stops: [{x, z}], its stations under the street; list(T, x, z, m): the tunnels' own answer to what is there (RoadTunnels.list); mouths:
// [{x, z}], where a line comes up into the open: it is on its way up there as it is. No three.js in here (test/roadsBelow.test.js).
const SLAB = 0.5, CEIL = 3.2, TUBE = 5.4, ROAD = 4.4;   // m: between one and the other; a concourse's height, a track's tube's, a road tunnel's
const FLAT = 115, BY = 26, EDGE = 50;                   // a station lies level so far round its middle; a road this near its track is over it; at the tile's edge all is as it was
const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));

export class RoadsBelow {
  constructor(T, S, tubes, stops, list, mouths = []) {
    this.list = list; this.mouths = mouths; this.stops = stops;
    this.T = T?.ways?.length ? T : null; this.S = S; this.lows = []; if (!this.T) return;
    const Q = []; // the road tunnels' points and how deep they lie
    for (const w of T.ways) for (let i = 0; i < w.run.length; i++) if (w.dep[i] > 0.3) Q.push([w.pts[i * 2], w.pts[i * 2 + 1], w.dep[i], Math.max(w.hi[i], w.lo[i])]);
    for (const s of stops) {
      // the line it is on, as far as its platforms reach
      let hit = null, bd = 60; for (const X of tubes) X.P.forEach((p) => { const d = Math.hypot(p.x - s.x, p.z - s.z); if (d < bd) { bd = d; hit = X; } });
      if (!hit) continue;
      const by = hit.P.filter((p) => Math.hypot(p.x - s.x, p.z - s.z) < FLAT + 10); let need = 0;
      for (const [x, z, d, r] of Q) {
        if (Math.abs(x - s.x) > FLAT + 40 || Math.abs(z - s.z) > FLAT + 40 || d > hit.depth + ROAD + 1) continue; // (that one goes under it all)
        if (by.some((p) => Math.hypot(p.x - x, p.z - z) < BY + r)) need = Math.max(need, d + SLAB + CEIL - DEPTH);
      }
      if (need > 0.05) this.lows.push([s.x, s.z, FLAT, Math.max(70, need * 22), need]);
    }
    // a line that crosses a deep one elsewhere: under it, too
    for (const X of tubes) { let last = null; for (const p of X.P) {
      let need = 0;
      for (const [x, z, d, r] of Q) if (Math.abs(x - p.x) < r + 5 && Math.abs(z - p.z) < r + 5 && d - ROAD - SLAB < X.depth + 0.4) need = Math.max(need, d + SLAB + 0.2 - (X.depth - TUBE));
      if (!(need > 0.05) || (last && Math.hypot(last[0] - p.x, last[1] - p.z) < 6 && last[4] >= need)) continue;
      this.lows.push((last = [p.x, p.z, 10, Math.max(60, need * 25), need]));
    } }
  }
  // how much lower than elsewhere everything of the subway's lies at (x, z)
  drop(x, z) {
    let y = 0; if (!this.lows.length) return 0;
    for (const [a, b, r, L, d] of this.lows) { const f = 1 - (Math.hypot(a - x, b - z) - r) / L; if (f > 0) y = Math.max(y, d * ease(f)); }
    if (y) for (const m of this.mouths) y *= ease((Math.hypot(m.x - x, m.z - z) - 15) / 90);
    return y && y * ease(Math.min(x, z, this.S - x, this.S - z) / EDGE);
  }
  // is a road tunnel, or the open cut down to one, within m of (x, z) somewhere from height y0 to y1?
  blocks(x, z, y0, y1, m) {
    if (!this.T) return false;
    for (const q of this.list(this.T, x, z, m)) if (q.y - SLAB < y1 && (q.open || q.y + ROAD + SLAB > y0)) return true;
    return false;
  }
  // the highest a track laid at height y may lie at (x, z) and still pass under the road tunnels over it
  roof(x, z, y) {
    let r = Infinity; if (this.T) for (const q of this.list(this.T, x, z, 2.7)) if (q.y > y + 2) r = Math.min(r, q.y - SLAB - 0.05 - TUBE);
    return r;
  }
  // the same right across a stair hw to either side, going (ux, uz): the corner of a tunnel's end may be under one side of it only
  across(x, z, [ux, uz], y0, y1, hw) {
    for (const a of [0, -hw, hw]) if (this.blocks(x - uz * a, z + ux * a, y0, y1, 0.6)) return true;
    return false;
  }
  // A TRACK STILL IN A ROAD TUNNEL once its mouths and joins are made (on its way up to a mouth it is higher than it would
  // be): over the road or under it, whichever is the smaller way, by degrees to either side. X: { P: [{x, z, s}], y }; gnd(x, z);
  // free: [at its start, at its end], how far up the end itself may go (a mouth: to the track it runs on as), 0: not at all
  clear({ P, y }, gnd, free = [0, 0]) {
    if (!this.T) return false;
    const n = P.length, end = P[n - 1].s, y0 = y.slice(); let bad = [];
    const at = () => { const R = []; for (let i = 0; i < n; i++) {
      let up = 0, dn = 0, hit = false;
      for (const q of this.list(this.T, P[i].x, P[i].z, 1.6)) { if (!(q.y - SLAB < y[i] + TUBE && (q.open || q.y + ROAD + SLAB > y[i]))) continue;
        hit = true; dn = Math.min(dn, q.y - SLAB - 0.05 - TUBE - y[i]);
        up = q.open ? Infinity : Math.max(up, q.y + ROAD + SLAB + 0.05 - y[i]); }
      if (hit && y[i] + up + TUBE > gnd(P[i].x, P[i].z) - 0.3) up = Infinity; // (no room for it under the street)
      if (hit) { const l = R[R.length - 1]; if (l && l.b === i - 1) { l.b = i; l.up = Math.max(l.up, up); l.dn = Math.min(l.dn, dn); } else R.push({ a: i, b: i, up, dn }); }
    } return R; };
    const count = (R) => R.reduce((k, r) => k + r.b - r.a + 1, 0);
    // (level by the platforms: what is there has been seen to with the whole station, see above)
    const level = P.map((p) => { let d = 1e9; for (const s of this.stops) d = Math.min(d, Math.hypot(s.x - p.x, s.z - p.z)); return ease((d - 95) / 45); });
    const first = count(bad = at()); if (!first) return false;
    let best = first, keep = y0;
    for (let k = 0; k < 3 && bad.length; k++) {
      const by = new Float32Array(n);
      for (const r of bad) {
        const d = r.up <= -r.dn ? r.up : r.dn, sa = P[r.a].s, sb = P[r.b].s, L = Math.max(45, Math.abs(d) * 25);
        for (let i = 0; i < n; i++) {
          const s = P[i].s, l = s < sa ? Math.min(L, free[0] >= d && d > 0 ? L : sa) : Math.min(L, free[1] >= d && d > 0 ? L : end - sb), o = s < sa ? sa - s : s > sb ? s - sb : 0;
          const f = o ? (l > 0 ? ease(1 - o / l) : 0) : 1, v = d * f * level[i]; if (Math.abs(v) > Math.abs(by[i])) by[i] = v;
        }
      }
      for (let i = 0; i < n; i++) y[i] += by[i];
      const c = count(bad = at()); if (c < best) { best = c; keep = y.slice(); }
    }
    for (let i = 0; i < n; i++) y[i] = keep[i];
    return best < first;
  }
  // does a road run through the stair X { m, u, run, hw, y0, y1 } between a platform and the concourse over it?
  stair(X) {
    if (!this.T) return false;
    for (let s = 0; s <= X.run + 2; s += 1.5) { const y = X.y0 + (X.y1 - X.y0) * Math.min(1, s / X.run); if (this.across(X.m[0] + X.u[0] * s, X.m[1] + X.u[1] * s, X.u, y - 0.4, y + CEIL + 0.3, X.hw)) return true; }
    return false;
  }
  // how long a stair from the street at (x, z) has to be: as steep as any other, down to a floor that lies lower
  run(x, z) { return RUN * (1 + this.drop(x, z) / DEPTH); }
  // how far inside a road tunnel, or within 0.6 m of one, (x, z) is, seen from a floor at height y (< 0: outside)
  inside(x, z, y) {
    let d = -9; for (const q of this.list(this.T, x, z, 3)) if (q.y - SLAB < y + CEIL && (q.open || q.y + ROAD + SLAB > y)) d = Math.max(d, 0.6 - q.off);
    return d;
  }
  // does a stair { m, u, run } from the street run into one? floor(x, z): the concourse's; surf(x, z): the pavement's height
  well(X, floor, surf) {
    if (!this.T) return false;
    const { m: [mx, mz], u: [ux, uz], run } = X, y0 = surf(mx, mz), y1 = floor(mx + ux * run, mz + uz * run);
    for (let s = -0.5; s <= run + 1; s += 1.5) { const x = mx + ux * s, z = mz + uz * s, y = y0 + (y1 - y0) * Math.max(0, Math.min(1, s / run)); if (this.across(x, z, X.u, y - 0.4, s < OPEN + 0.6 ? y0 + 2 : y + CEIL + 0.5, WELL_HW)) return true; }
    return false;
  }
}
